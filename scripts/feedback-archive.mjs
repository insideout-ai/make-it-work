#!/usr/bin/env node
import { open, lstat, readdir, readFile, realpath, link, unlink } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import { implementRunFor } from './lib/implement-layout.mjs';
import { args, cli, within, artifactDirectory } from './lib/artifacts.mjs';
import { resolveArtifactOutput } from './artifact-output.mjs';
import { zip } from './lib/zip.mjs';

const agentPattern = /^agent-([A-Za-z0-9_-]{1,128})\.jsonl$/;
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const hash = data => createHash('sha256').update(data).digest('hex');

// Capture only the bytes present when each file is opened. Never wait for agents
// or the transcript's own archive command/result to be appended.
async function snapshot(file, budget) {
  if (!(await lstat(file)).isFile()) throw Object.assign(new Error('Not a regular file.'), { code: 'NOT_REGULAR' });
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) throw Object.assign(new Error('Not a regular file.'), { code: 'NOT_REGULAR' });
    if (stat.size > budget.remaining) throw Object.assign(new Error('Snapshot budget exceeded.'), { code: 'SIZE_LIMIT' });
    const data = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset);
      if (!bytesRead) throw Object.assign(new Error('File shrank during capture.'), { code: 'CHANGED' });
      offset += bytesRead;
    }
    budget.remaining -= data.length;
    return { data, modifiedAt: stat.mtime.toISOString(), capturedAt: new Date().toISOString() };
  } finally { await handle.close(); }
}

function agentReferences(data, parentId, references, limitations) {
  const calls = new Set();
  let malformed = false;
  for (const line of data.toString('utf8').split('\n')) {
    if (!line.trim()) continue;
    let event;
    try { event = JSON.parse(line); } catch { malformed = true; continue; }
    if (!event || !['user', 'assistant'].includes(event.type)) continue;
    const content = event.message?.content;
    if (!Array.isArray(content)) continue;
    for (const block of content) {
      if (!block || typeof block !== 'object') continue;
      if (event.type === 'assistant' && block.type === 'tool_use' && ['Agent', 'Task'].includes(block.name)) calls.add(block.id);
      if (event.type !== 'user' || block.type !== 'tool_result' || !calls.has(block.tool_use_id)) continue;
      const id = event.toolUseResult?.agentId;
      if (!validId(id) || id === parentId) continue;
      if (!references.has(id)) references.set(id, new Set());
      references.get(id).add(parentId);
    }
  }
  if (malformed) limitations.push(`${parentId}: unparseable or incomplete JSONL records retained; relationship discovery may be incomplete.`);
}

export async function createFeedbackArchive({ root, reportPath, runDirectory, outputDirectory, run, transcriptPath, maxBytes = 256 * 1024 * 1024 }) {
  if (Boolean(reportPath) === Boolean(runDirectory)) throw new Error('Supply exactly one reportPath or runDirectory.');
  const requested = path.resolve(root, reportPath ?? runDirectory);
  root = await realpath(root);
  let directory;
  if (reportPath) {
    reportPath = await within(root, path.join(await realpath(path.dirname(requested)), path.basename(requested)));
    directory = path.dirname(reportPath);
  } else {
    if (!(await lstat(requested)).isDirectory()) throw new Error('Run directory must be a regular directory.');
    directory = await realpath(requested);
    if (path.dirname(directory) !== path.join(root, 'make-it-work')) throw new Error('Run directory must be scoped to make-it-work.');
    const names = await readdir(directory);
    if (!names.includes('miw-run.json') && !names.includes(`${path.basename(directory)}-state.md`) && !names.includes('state.json')) throw new Error('Run directory is not identified.');
  }
  let destination = directory;
  if (outputDirectory) {
    if (!runDirectory) throw new Error('Archive output directory requires a run.');
    const target = path.resolve(outputDirectory);
    if (target !== directory && !target.startsWith(directory + path.sep)) throw new Error('Archive output must remain within its run.');
    destination = await artifactDirectory(directory, path.relative(directory, target));
  }
  const stem = reportPath ? path.basename(reportPath, '.md').replace(/^miw-/, '') : 'workflow-feedback';
  const timestamp = new Date().toISOString().replace(/[-:.]/g, '');
  const suffix = randomUUID().replaceAll('-', '').slice(0, 12);
  const baseName = stem === 'workflow-feedback' ? 'miw-session-debug' : `miw-${stem}-session-debug`;
  const output = await resolveArtifactOutput({ root, directory: path.relative(root, destination),
    name: `${baseName}-${timestamp}-${suffix}.zip` });
  const budget = { remaining: maxBytes }, files = [], entries = [], limitations = [];
  const references = new Map(), capturedAgents = new Set();
  async function capture(file, name, role, agentId = null) {
    const entry = { name, role, ...(agentId ? { agentId } : {}) };
    try {
      const saved = await snapshot(file, budget);
      files.push({ name, data: saved.data });
      entries.push({ ...entry, status: 'captured', bytes: saved.data.length, sha256: hash(saved.data),
        modifiedAt: saved.modifiedAt, capturedAt: saved.capturedAt });
      if (['main', 'agent'].includes(role) && path.extname(file) === '.jsonl') agentReferences(saved.data, agentId ?? 'main', references, limitations);
      return true;
    } catch (error) {
      if (role === 'report') throw error;
      entries.push({ ...entry, status: 'unavailable', reason: error.code ?? 'READ_FAILED' });
      return false;
    }
  }
  if (reportPath) await capture(reportPath, 'miw-workflow-feedback.md', 'report');
  if (!transcriptPath) {
    entries.push({ name: 'miw-main-transcript.jsonl', role: 'main', status: 'unavailable', reason: 'TRANSCRIPT_PATH_NOT_SUPPLIED' });
    limitations.push('No runtime transcript path supplied; main and sub-agent transcripts could not be discovered.');
  } else {
    const transcript = path.resolve(transcriptPath);
    const extension = ['.jsonl', '.txt', '.md'].includes(path.extname(transcript)) ? path.extname(transcript) : '.txt';
    await capture(transcript, `miw-main-transcript${extension}`, 'main');
    if (path.extname(transcript) !== '.jsonl') limitations.push('Input is not a JSONL runtime transcript; automatic sub-agent discovery is unavailable.');
    else {
      // The documented Claude session layout. No global history scan and no
      // execution or following of paths found in transcript content.
      const sessionDirectory = transcript.slice(0, -'.jsonl'.length);
      const discovered = new Map();
      async function scan(folder, depth = 0) {
        try {
          if (!(await lstat(folder)).isDirectory()) throw Object.assign(new Error('Not a directory.'), { code: 'NOT_DIRECTORY' });
          if (depth > 16) throw Object.assign(new Error('Directory nesting limit.'), { code: 'DEPTH_LIMIT' });
          for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
            const file = path.join(folder, item.name), match = item.name.match(agentPattern);
            if (item.isDirectory()) await scan(file, depth + 1);
            else if (match) {
              if (discovered.has(match[1])) limitations.push(`${match[1]}: duplicate agent transcript omitted.`);
              else discovered.set(match[1], file);
            } else if (item.isSymbolicLink()) limitations.push('A symlink in the session sub-agent directory was skipped.');
          }
        } catch (error) { limitations.push(`Sub-agent directory discovery incomplete: ${error.code ?? 'READ_FAILED'}.`); }
      }
      try {
        // Reject a symlink at the session root before descending into subagents.
        if (!(await lstat(sessionDirectory)).isDirectory()) throw Object.assign(new Error('Not a directory.'), { code: 'NOT_DIRECTORY' });
        await scan(path.join(sessionDirectory, 'subagents'));
      } catch (error) { limitations.push(`Session sub-agent directory unavailable: ${error.code ?? 'READ_FAILED'}.`); }
      for (const [id, file] of discovered) {
        await capture(file, `miw-agent-${id}-transcript.jsonl`, 'agent', id);
        capturedAgents.add(id);
      }
    }
  }
  for (const [id] of references) if (!capturedAgents.has(id)) entries.push({ name: `miw-agent-${id}-transcript.jsonl`, role: 'agent', agentId: id,
    status: 'unavailable', reason: 'REFERENCED_TRANSCRIPT_NOT_FOUND' });
  for (const entry of entries) if (entry.role === 'agent') entry.parentIds = [...(references.get(entry.agentId) ?? [])].sort();
  // Workflow artifacts belong to this identified run. Never scan
  // the shared artifact root, sibling runs, or paths mentioned in file contents.
  const runName = path.basename(directory);
  const runScoped = path.dirname(directory) === path.join(root, 'make-it-work');
  const isFile = async name => { try { return (await lstat(path.join(directory, name))).isFile(); } catch { return false; } };
  const modernRun = runScoped && await isFile('miw-run.json');
  const legacyRun = runScoped && !modernRun && (await isFile(`${runName}-state.md`) || await isFile('state.json'));
  const artifacts = { status: modernRun || legacyRun ? 'scoped' : 'unavailable',
    ...(modernRun || legacyRun ? { directory: path.relative(root, directory).split(path.sep).join('/') } : { reason: 'RUN_DIRECTORY_NOT_IDENTIFIED' }) };
  if (modernRun || legacyRun) {
    try {
      const implement = implementRunFor(path.join(directory, 'probe.json'));
      let grouped = Boolean(implement), designLayout = false;
      if (modernRun) {
        try {
          const state = JSON.parse(await readFile(path.join(directory, 'miw-state.json'), 'utf8'));
          grouped ||= state.workflow === 'epic' && state.artifact_layout_version === 1;
          designLayout = state.design_layout_version === 1;
        } catch { /* Existing non-Epic archive behavior. */ }
      }
      async function collect(folder, relative = '') {
        for (const item of (await readdir(folder, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
          const source = relative + item.name;
          const file = path.join(folder, item.name);
          if (((implement && (relative || ['artifacts', 'reports'].includes(item.name))) || (grouped && !relative && ['artifacts', 'slices', 'reports'].includes(item.name)) || (designLayout && !relative && item.name === 'artifacts') || (designLayout && relative === 'artifacts/' && ['design', 'design-history'].includes(item.name))) && item.isDirectory()) { await collect(file, source + '/'); continue; }
          if (grouped && !relative && item.name === 'previews' && item.isDirectory()) continue;
          if (file === reportPath) continue; // Already captured under the report role.
          const name = `miw-artifact-${relative.replaceAll('/', '--')}${item.name.replace(/^miw-/, '')}`;
          let reason;
          if (item.isSymbolicLink()) reason = 'SYMLINK';
          else if (!item.isFile()) reason = 'NOT_REGULAR';
          else if (/\.(?:zip|gz|tgz|tar|7z|rar)$/i.test(item.name)) reason = 'ARCHIVE_EXCLUDED';
          else if (/\.(?:tmp|temp|lock|bak)(?:\.|$)|~$/i.test(item.name) || /^\.?miw-write-probe/.test(item.name) || item.name.startsWith('.')) reason = 'TEMPORARY_EXCLUDED';
          else if (modernRun && !item.name.startsWith('miw-')) reason = 'NOT_MIW_ARTIFACT';
          else if (!/^miw-[A-Za-z0-9_.-]+$/.test(name)) reason = 'UNSUPPORTED_FILENAME';
          else if (entries.some(entry => entry.name === name)) reason = 'DUPLICATE_NAME';
          if (reason) entries.push({ name, source, role: 'artifact', status: 'skipped', reason });
          else {
            await capture(file, name, 'artifact');
            entries.at(-1).source = source;
          }
        }
      }
      await collect(directory);
    } catch (error) { limitations.push(`Run artifact discovery incomplete: ${error.code ?? 'READ_FAILED'}.`); }
  } else limitations.push('Run artifact directory could not be identified; no neighboring artifacts were collected.');
  limitations.push('Snapshot of files available at capture time; later messages and running-agent output are excluded.',
    'Run artifacts cover direct files and, for grouped runs, their content folders only; later finalization receipts and dashboard updates are excluded. Files are captured individually, not as an atomic workflow snapshot.',
    'Agent relationships are inferred only from paired Agent/Task results. Empty parentIds means unknown.',
    'Discovery covers the selected Claude session subagents directory only; deleted, external or unsupported-runtime transcripts may be unavailable.');
  const manifest = { version: 1, capturedAt: new Date().toISOString(), snapshotByteLimit: maxBytes, sensitive: true, sanitized: false,
    ...(run ? { run } : {}), artifacts, entries, limitations, sharing: 'Local raw transcript and run artifact archive. Review before deliberately sharing; never attach or upload automatically.' };
  files.push({ name: 'miw-manifest.json', data: JSON.stringify(manifest, null, 2) + '\n' });
  const temporary = path.join(directory, `miw-session-debug-${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await open(temporary, 'wx', 0o600);
    await handle.writeFile(zip(files));
    await handle.close(); handle = null;
    // Publish the finished snapshot without replacing an existing archive.
    await link(temporary, output.file);
  } finally { await handle?.close(); await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
  return { status: 'saved', archivePath: output.file, capturedTranscripts: entries.filter(e => ['main', 'agent'].includes(e.role) && e.status === 'captured').length,
    unavailableTranscripts: entries.filter(e => ['main', 'agent'].includes(e.role) && e.status === 'unavailable').length,
    capturedArtifacts: entries.filter(e => e.role === 'artifact' && e.status === 'captured').length,
    unavailableArtifacts: entries.filter(e => e.role === 'artifact' && e.status === 'unavailable').length,
    skippedArtifacts: entries.filter(e => e.role === 'artifact' && e.status === 'skipped').length, limitations, sensitive: true };
}

// Archive failure never invalidates a successfully saved feedback report.
export async function prepareFeedbackArchive(options) {
  try { return await createFeedbackArchive(options); }
  catch (error) { return { status: 'unavailable', reason: error.code ?? 'ARCHIVE_FAILED',
    warning: `${options.reportPath ? 'Feedback report saved; session' : 'Session'} transcript ZIP could not be prepared. Any older ZIP is stale.` }; }
}

cli(import.meta.url, argv => {
  const o = args(argv, ['--root', '--report', '--transcript']);
  if (o.command !== 'create' || !o.root || !o.report) throw new Error('Usage: feedback-archive.mjs create --root PROJECT --report REPORT [--transcript SESSION_JSONL]');
  return prepareFeedbackArchive({ root: o.root, reportPath: o.report, transcriptPath: o.transcript });
});
