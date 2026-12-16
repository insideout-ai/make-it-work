#!/usr/bin/env node
// A new validation run, never an archive/overwrite or a Git alignment command.
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { lstat, mkdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifactOutputJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { args, atomicWrite, cli, digest, fail, jsonInput, withLock } from '../../../scripts/lib/artifacts.mjs';
import { snapshot } from '../../../scripts/lib/repo-state.mjs';
import { ignorePrivateSession, localDirectory, readSessionWorkspace, SESSION_MARKER } from '../../../scripts/lib/session-workspace.mjs';
import { listSessions } from '../../../scripts/session-workspace.mjs';
import { inspectBase } from './delivery-observations.mjs';
import { resolveBaseRevision } from '../../../scripts/lib/base-ref.mjs';
import { assertRunState } from './artifact-layout.mjs';
import { parseState, generateDashboard } from './render-status.mjs';
import { prepareScope, approveScope, runScope, readScope } from './workspace-scope.mjs';
import { initializeWorkflow, startupEnvelope } from './workflow.mjs';

export const revalidationScript = fileURLToPath(import.meta.url);
const git = (root, ...argv) => execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
const command = (action, journal) => `node ${quote(revalidationScript)} ${action} --journal ${quote(journal)}`;
const journalFile = (root, ticket) => artifactOutputJoin(root, 'make-it-work', ticket, 'revalidation.json');
const stateFile = j => artifactOutputJoin(j.root, 'make-it-work', j.ticket, `${j.ticket}-state.md`);
const save = j => atomicWrite(journalFile(j.root, j.ticket), JSON.stringify(j, null, 2) + '\n');
const question = hash => ({ id: `revalidate-${hash}`, header: 'Revalidate',
  question: 'Start a fresh validation run on this aligned branch, keeping the existing worktree and previous run?',
  options: [ { id: 'start', label: 'Start revalidation (Recommended)', description: 'Approve the exact checkout preview and start validation in this conversation.' },
    { id: 'inspect', label: 'Inspect changes', description: 'Inspect the changes since the previous run, then return to this choice.' },
    { id: 'stop', label: 'Stop here', description: 'Keep the previous result and do not start validation.' } ] });

export async function previous(file) {
  file = await realpath(artifactResolve(file));
  const state = parseState(await readFile(file, 'utf8'), file), f = state.fields;
  const root = path.dirname(path.dirname(path.dirname(file)));
  assertRunState(root, file, f.ticket);
  if (f.status !== 'Complete' || f.phase !== 'complete') fail('Revalidation requires a completed previous run; resume the existing run instead.');
  if (!['guided', 'autonomous', 'autopilot'].includes(f.autonomy)) fail('Resolve the previous autonomy before preparing revalidation.');
  const repos = f.workspace_contract ? JSON.parse(f.workspace_contract).repos : JSON.parse(f.workspace_snapshot ?? '[]');
  if (repos.length !== 1) fail('Revalidation currently supports a single repository only.');
  const repo = repos[0], checkout = await realpath(repo.root);
  const common = await realpath(git(checkout, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
  const session = await readSessionWorkspace(root);
  const source = await realpath(session?.source_root ?? repo.source_root ?? checkout);
  if (await realpath(git(source, 'rev-parse', '--path-format=absolute', '--git-common-dir')) !== common) fail('Previous source and checkout identities differ.');
  const progressFile = artifactOutputJoin(path.dirname(file), `${f.ticket}-delivery-progress.json`);
  try {
    const progress = JSON.parse(await readFile(progressFile, 'utf8'));
    if (progress.version !== 1 || progress.ticket && progress.ticket !== f.ticket || !progress.repos || Array.isArray(progress.repos) || typeof progress.repos !== 'object') fail('Invalid previous delivery journal; inspect it before revalidation.');
    if (progress.status === 'running' || progress.status === 'partial' ||
        progress.status !== 'delivered' && Object.keys(progress.repos ?? {}).length) fail('Preserve partially executed delivery and use its existing recovery path.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  try { await lstat(artifactOutputJoin(path.dirname(file), `${f.ticket}-delivery.lock`)); fail('Delivery is locked; reconcile it before revalidation.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  return { file, root, f, repo: { id: repo.id ?? path.basename(checkout), root: checkout, source_root: source, git_common_dir: common }, source };
}

export async function checkoutEvidence(p) {
  const [current] = await snapshot([p.repo.root]);
  if (current.branch !== p.f.branch || current.branch === p.f.base) fail('Keep the previous feature branch for revalidation.');
  for (const operation of ['MERGE_HEAD', 'REBASE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD']) {
    try { await lstat(git(current.root, 'rev-parse', '--path-format=absolute', '--git-path', operation)); fail('Finish the current Git operation before revalidation.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const base = inspectBase({ path: current.root, base: p.f.base });
  if (base.status !== 'current') fail(base.status === 'behind'
    ? `Alignment required: this branch is ${base.behind} commit(s) behind origin/${p.f.base}. Align it separately, then prepare again.`
    : `Remote-base alignment could not be verified: ${base.reason}`);
  return { snapshot: current, base: p.f.base, base_sha: base.base_sha,
    local_base_sha: resolveBaseRevision(current.root, p.f.base).sha, git_common_dir: p.repo.git_common_dir };
}

export async function noOtherRun(p, root) {
  for (const entry of await listSessions(p.source)) {
    if (entry.artifact_root === root || entry.artifact_root === p.root || !entry.repositories?.some(repo => repo.root === p.repo.root)) continue;
    if (entry.unavailable) fail('Another session is unavailable; inspect the explicit run roots before proceeding.');
    if (entry.state) {
      const { fields } = parseState(await readFile(entry.state, 'utf8'), entry.state);
      if (!['Complete', 'Stopped'].includes(fields.status)) fail(`Another run uses this checkout: ${entry.state}. Resume or stop it first.`);
      if (fields.post_package_exception_version === '1') {
        const other = await (await import('./post-package.mjs')).readPostPackage(artifactResolve(entry.artifact_root, fields.post_package_journal));
        let progress = null;
        try { progress = JSON.parse(await readFile(artifactOutputJoin(path.dirname(entry.state), `${fields.ticket}-delivery-progress.json`), 'utf8')); }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        if (other.status !== 'stopped' && !['declined', 'delivered'].includes(progress?.status)) fail('Another post-package exception is awaiting a decision or delivery; resume or stop it first.');
      }
      continue;
    }
    const file = journalFile(entry.artifact_root, p.f.ticket);
    try {
      const other = JSON.parse(await readFile(file, 'utf8'));
      if (other.version === 2 && other.intent === 'post-package' && other.preview?.delta?.paths?.length === 0 && !other.approval) continue;
      if (other.status !== 'stopped') fail(`Another revalidation is pending: ${file}. Inspect that run instead.`);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
}

export async function readRevalidation(file) {
  file = await realpath(artifactResolve(file));
  const j = JSON.parse(await readFile(file, 'utf8'));
  if (j.version === 2) return (await import('./post-package.mjs')).readPostPackage(file);
  if (j.version !== 1 || !j.id || !['awaiting-answer', 'approved', 'starting', 'started', 'stopped'].includes(j.status) ||
      !path.isAbsolute(j.root ?? '') || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(j.ticket ?? '') ||
      file !== journalFile(j.root, j.ticket) || !Array.isArray(j.decisions) || !j.preview ||
      j.preview_hash !== digest(JSON.stringify(j.preview)) || j.preview.artifact_root !== j.root ||
      j.preview.previous_state !== j.previous_state || j.preview.previous_run_id !== j.previous_run_id ||
      !same(j.preview.repo, j.repo) || j.preview.snapshot?.root !== j.repo?.root ||
      !['guided', 'autonomous', 'autopilot'].includes(j.autonomy)) fail('Invalid revalidation journal.');
  if (['approved', 'starting', 'started'].includes(j.status) && (j.approval?.source !== 'user' ||
      !['chat', 'question'].includes(j.approval.via) || j.approval.answer !== 'start' ||
      j.approval.preview_hash !== j.preview_hash || !j.decisions.some(decision => same(decision, j.approval)))) fail('Revalidation approval does not match its saved user decision.');
  const session = await readSessionWorkspace(j.root);
  if (session?.version !== 4 || session.previous_state !== j.previous_state || session.previous_run_id !== j.previous_run_id ||
      !same(session.repositories[0], j.repo) || session.ticket !== j.ticket) fail('Revalidation session binding changed.');
  return j;
}

function presentation(j) {
  return { journal: journalFile(j.root, j.ticket), status: j.status, artifact_root: j.root,
    previous_state: j.previous_state, previous_dashboard: j.previous_dashboard, preview: j.preview,
    preview_hash: j.preview_hash, pending: j.status === 'awaiting-answer' ? j.pending : null,
    commands: { start: command('start', journalFile(j.root, j.ticket)), inspect: command('inspect', journalFile(j.root, j.ticket)) },
    ...(j.startup ? { startup: j.startup } : {}) };
}

export async function prepareRevalidation(root, previousState) {
  const p = await previous(previousState);
  const parent = path.join(p.source, '.claude', 'miw-sessions');
  root = path.resolve(root);
  if (path.dirname(root) !== parent || !path.basename(root).startsWith(`${p.f.ticket}-revalidate-`)) fail(`Use a new explicit root under ${parent}/${p.f.ticket}-revalidate-<unique-name>.`);
  const evidence = await checkoutEvidence(p);
  await noOtherRun(p, root);
  await localDirectory(p.source, parent);
  await ignorePrivateSession(p.source, [root]);
  try { await mkdir(root); }
  catch (error) {
    if (error.code !== 'EEXIST') throw error;
    const session = await readSessionWorkspace(root);
    if (session?.version !== 4 || session.previous_state !== p.file || session.previous_run_id !== p.f.start_time || !same(session.repositories[0], p.repo)) fail('Destination occupied; preserve it and use its saved journal or another explicit root.');
  }
  const binding = { version: 4, checkout: 'reuse', artifact_root: root, source_root: p.source,
    ticket: p.f.ticket, previous_state: p.file, previous_run_id: p.f.start_time, repositories: [p.repo] };
  try { await writeFile(path.join(root, SESSION_MARKER), JSON.stringify(binding, null, 2) + '\n', { flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const directory = path.join(root, 'make-it-work', p.f.ticket);
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) fail('Revalidation directory must be a real directory.');
  const file = journalFile(root, p.f.ticket);
  return withLock(file, async () => {
    let j;
    try { j = await readRevalidation(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (j?.version === 2) fail('Use prepare --intent post-package to refresh this recovery journal.');
    if (j?.status === 'started' || j?.status === 'starting') return presentation(j);
    if (j?.status === 'stopped') fail('This revalidation was stopped; choose a new explicit root to start another attempt.');
    const preview = { previous_run_id: p.f.start_time, previous_state: p.file, artifact_root: root, repo: p.repo, ...evidence };
    const hash = digest(JSON.stringify(preview));
    if (!j) j = { version: 1, id: randomUUID(), root, ticket: p.f.ticket, previous_state: p.file,
      previous_run_id: p.f.start_time, previous_dashboard: artifactOutputJoin(path.dirname(p.file), `${p.f.ticket}-status.html`),
      repo: p.repo, autonomy: p.f.autonomy, decisions: [] };
    if (j.preview_hash !== hash) {
      j.status = 'awaiting-answer'; j.preview = preview; j.preview_hash = hash; j.approval = null; j.pending = question(hash);
    }
    await save(j);
    return presentation(j);
  });
}

export async function answerRevalidation(file, input) {
  return withLock(file, async () => {
    const j = await readRevalidation(file);
    if (j.version === 2) fail('Use the post-package answer command for this journal.');
    if (input.source !== 'user' || !['question', 'chat'].includes(input.via) || input.preview_hash !== j.preview_hash ||
        !['start', 'inspect', 'stop'].includes(input.answer)) fail('Record an explicit user answer for the exact preview hash.');
    if (j.decisions.at(-1)?.answer === input.answer && j.decisions.at(-1)?.preview_hash === input.preview_hash) return presentation(j);
    if (j.status !== 'awaiting-answer' || input.pending_id !== j.pending?.id) fail('Resolve the saved pending revalidation question.');
    if (input.answer === 'start') {
      const p = await previous(j.previous_state);
      if (!same(await checkoutEvidence(p), { snapshot: j.preview.snapshot, base: j.preview.base, base_sha: j.preview.base_sha,
        local_base_sha: j.preview.local_base_sha, git_common_dir: j.preview.git_common_dir })) fail('Checkout/base changed; prepare a refreshed preview and obtain approval again.');
    }
    const decision = { ...input, at: new Date().toISOString() };
    j.decisions.push(decision);
    if (input.answer !== 'inspect') {
      j.pending = null; j.status = input.answer === 'start' ? 'approved' : 'stopped';
      if (input.answer === 'start') j.approval = decision;
    }
    await save(j); return presentation(j);
  });
}

export async function inspectRevalidation(file) {
  const j = await readRevalidation(file);
  if (j.version === 2) return (await import('./post-package.mjs')).inspectPostPackage(file);
  return { ...presentation(j), changes_since_previous_run: git(j.repo.root, 'diff', '--stat', j.preview.previous_head ??
    parseState(await readFile(j.previous_state, 'utf8')).fields.head, '--', '.', ':!make-it-work'),
    instruction: j.status === 'awaiting-answer' ? 'Show these differences, then ask the saved pending question. Inspection does not approve startup.' : 'Use the saved status; do not initialize again.' };
}

export async function recoveredRevalidationStartup(j) {
  const file = stateFile(j);
  const state = parseState(await readFile(file, 'utf8'), file);
  if (state.fields.start_time !== j.run_id || state.fields.revalidation_id !== j.id || state.fields.previous_run !== j.previous_state ||
      state.fields.ticket !== j.ticket || state.fields.branch !== j.preview.snapshot.branch ||
      !same(JSON.parse(state.fields.workspace_contract).repos.map(repo => repo.root), [j.repo.root])) fail('New workflow state does not match this revalidation.');
  const dashboard = artifactOutputJoin(path.dirname(file), `${j.ticket}-status.html`);
  const target = encodeURI(dashboard).replace(/[?#]/g, encodeURIComponent);
  return startupEnvelope({ state: file, dashboard, startup_message: `[Open implementation dashboard](<${target}>)`, fields: state.fields,
    implementation_baseline: JSON.parse(state.fields.implementation_baseline).repos });
}

export async function startRevalidation(file) {
  return withLock(file, async () => {
    const j = await readRevalidation(file);
    if (!['approved', 'starting', 'started'].includes(j.status) || j.approval?.preview_hash !== j.preview_hash) fail('Answer the pending question and approve its exact preview before starting.');
    // State creation is authoritative even if journal finalization/output failed.
    if (j.run_id) {
      try {
        const startup = await recoveredRevalidationStartup(j);
        await generateDashboard(startup.state);
        j.startup = startup; j.status = 'started'; await save(j); return startup;
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (j.status === 'started') fail('The saved new state is missing; inspect this run instead of initializing again.');
    }
    if (j.version === 2) await (await import('./post-package.mjs')).inspectPostPackage(file);
    const p = await previous(j.previous_state);
    await noOtherRun(p, j.root);
    const evidence = await checkoutEvidence(p);
    if (!same(evidence, { snapshot: j.preview.snapshot, base: j.preview.base, base_sha: j.preview.base_sha,
      local_base_sha: j.preview.local_base_sha, git_common_dir: j.preview.git_common_dir })) fail('Checkout/base changed; prepare a refreshed preview and obtain approval again.');
    const report = artifactOutputJoin(j.root, 'make-it-work', j.ticket, `${j.ticket}-repos.md`);
    const body = `# Revalidation repository selection\n\nExisting implementation checkout: ${j.repo.root}\nPrevious run: ${j.previous_state}\nAligned remote base: ${j.preview.base_sha}\n\nSemantic Context check and artifact reuse assessment remain required.\n`;
    await atomicWrite(report, body);
    let scope;
    try { scope = await readScope(j.root, j.ticket); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (!scope || j.scope_preview_hash !== j.preview_hash) {
      scope = await prepareScope(j.root, { ticket: j.ticket, report: path.relative(j.root, report),
        repos: [{ id: j.repo.id, base: j.preview.base, target_branch: j.preview.snapshot.branch, reason: 'Revalidate the existing implementation after separately completed base alignment.' }] });
      j.scope_preview_hash = j.preview_hash; await save(j);
    }
    if (scope.status === 'awaiting-approval') await approveScope(j.root, j.ticket, scope.hash, { source: 'user', via: j.approval.via });
    await runScope(j.root, j.ticket, scope.hash);
    j.status = 'starting'; j.run_id ??= new Date().toISOString(); await save(j);
    const result = await initializeWorkflow(j.root, { ticket: j.ticket, autonomy: j.autonomy, repos: [j.repo.root],
      base: j.preview.base, branch_guard: `Decision: Start revalidation; source: user; via: ${j.approval.via}; scope: ${j.ticket}; reference: ${j.preview_hash}; previous run: ${j.previous_state}; existing checkout retained after base alignment` },
    { id: j.id, runId: j.run_id, previousState: j.previous_state });
    j.startup = startupEnvelope(result); j.status = 'started'; await save(j);
    return j.startup;
  });
}

cli(import.meta.url, async argv => {
  const o = args(argv, ['--root', '--previous-state', '--journal', '--input', '--intent']);
  if (o.intent !== undefined && (o.command !== 'prepare' || o.intent !== 'post-package')) fail('Only prepare supports --intent post-package.');
  if (o.command === 'prepare' && o.intent === 'post-package' && o.root && o['previous-state']) return (await import('./post-package.mjs')).preparePostPackage(o.root, o['previous-state']);
  if (o.command === 'prepare' && o.root && o['previous-state']) return prepareRevalidation(o.root, o['previous-state']);
  if (o.journal) {
    if (o.command === 'assess') return (await import('./post-package.mjs')).assessPostPackage(o.journal, await jsonInput(o.input));
    if (o.command === 'answer') {
      const j = await readRevalidation(o.journal);
      return j.version === 2 ? (await import('./post-package.mjs')).answerPostPackage(o.journal, await jsonInput(o.input)) : answerRevalidation(o.journal, await jsonInput(o.input));
    }
    if (o.command === 'start') return startRevalidation(o.journal);
    if (o.command === 'inspect') return inspectRevalidation(o.journal);
  }
  fail('Usage: revalidate.mjs prepare --root NEW_ROOT --previous-state STATE [--intent post-package] | assess|answer|start|inspect --journal JOURNAL [--input ANSWER.json]');
});
