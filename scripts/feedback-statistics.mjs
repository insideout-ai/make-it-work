#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { extractStatistics, newIdentityMap, newStatisticsStore, recordStatistics, statisticsMarkdown } from './lib/feedback-statistics.mjs';

const usage = 'feedback-statistics.mjs extract --root CHECKOUT --out IGNORED.json [--recursive] INPUT... | record --root CHECKOUT --candidate IGNORED.json [--jira IGNORED.json] | report --root CHECKOUT';
const args = process.argv.slice(2), command = args.shift(), options = {}, inputs = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--recursive') options.recursive = true;
  else if (['--root', '--out', '--candidate', '--jira'].includes(arg)) {
    if (!args[i + 1] || args[i + 1].startsWith('--') || options[arg.slice(2)]) throw new Error(usage);
    options[arg.slice(2)] = args[++i];
  } else if (arg.startsWith('--')) throw new Error(usage);
  else inputs.push(arg);
}
async function readJson(file, optional = false) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (e) { if (optional && e.code === 'ENOENT') return null; if (e instanceof SyntaxError) throw new Error('Invalid statistics JSON; inspect the input locally.'); throw e; }
}
async function noLinks(root, file) {
  const relative = path.relative(root, file);
  if (!relative || relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative)) throw new Error('Output must be inside the confirmed checkout.');
  let current = root;
  for (const component of relative.split(path.sep)) {
    current = path.join(current, component);
    try { if ((await fs.lstat(current)).isSymbolicLink()) throw new Error('Statistics paths must not contain symbolic links.'); }
    catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
}
async function privatePath(root, name) {
  const file = path.resolve(root, name);
  await noLinks(root, file);
  const relative = path.relative(root, file);
  if (!relative.startsWith('make-it-work' + path.sep)) throw new Error('Private statistics inputs/outputs must be under ignored make-it-work/.');
  const check = spawnSync('git', ['check-ignore', '--quiet', '--', relative], { cwd: root });
  if (check.status !== 0) throw new Error('Private statistics path is not Git-ignored.');
  const tracked = spawnSync('git', ['ls-files', '--error-unmatch', '--', relative], { cwd: root, stdio: 'pipe' });
  if (tracked.status === 0) throw new Error('Private statistics path is tracked; refusing to write.');
  return file;
}
async function atomic(file, content, mode = 0o644) {
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(temporary, content, { flag: 'wx', mode });
    await fs.rename(temporary, file);
    if (await fs.readFile(file, 'utf8') !== content) throw new Error('Statistics readback failed.');
  } finally { await fs.rm(temporary, { force: true }); }
}
async function main() {
  if (!options.root || !['extract', 'record', 'report'].includes(command)) throw new Error(usage);
  if (command !== 'extract' && (inputs.length || options.recursive || options.out)) throw new Error(usage);
  if (command === 'extract' && (options.candidate || options.jira)) throw new Error(usage);
  if (command === 'report' && (options.candidate || options.jira)) throw new Error(usage);
  const root = await fs.realpath(options.root);
  const plugin = await readJson(path.join(root, '.claude-plugin/plugin.json'));
  if (plugin.name !== 'make-it-work') throw new Error('Not the make-it-work maintainer checkout.');
  const directory = path.join(root, 'docs/workflow-statistics');
  const dataFile = path.join(directory, 'data.json'), reportFile = path.join(directory, 'summary.md');
  for (const file of [dataFile, reportFile]) await noLinks(root, file);
  if (command === 'extract') {
    if (!inputs.length || !options.out) throw new Error(usage);
    const out = await privatePath(root, options.out);
    const reader = fileURLToPath(new URL('./lib/feedback-statistics-input.py', import.meta.url));
    const result = spawnSync('python3', [reader], { input: JSON.stringify({ inputs: inputs.map(p => path.resolve(p)), recursive: !!options.recursive }), encoding: 'utf8', maxBuffer: 512 * 1024 * 1024 });
    if (result.error || result.status !== 0) throw new Error('Archive reader unavailable or failed; review can continue with statistics unavailable.');
    const candidate = extractStatistics(JSON.parse(result.stdout));
    await atomic(out, JSON.stringify(candidate, null, 2) + '\n', 0o600);
    console.log(JSON.stringify({ attachments: candidate.attachments.length, sessions: candidate.sessions.length, limitations: candidate.limitations }));
    return;
  }
  const previous = await readJson(dataFile, true);
  if (command === 'report') {
    if (!previous) throw new Error('No statistics have been recorded.');
    process.stdout.write(statisticsMarkdown(previous, previous.batches.at(-1)?.id)); return;
  }
  if (!options.candidate) throw new Error(usage);
  const candidate = await readJson(await privatePath(root, options.candidate));
  if (!candidate.sessions?.length) { console.log('No supported session records; no statistics files changed.'); return; }
  const jira = options.jira ? await readJson(await privatePath(root, options.jira)) : {};
  const identityFile = await privatePath(root, 'make-it-work/feedback-statistics/identities.json');
  await fs.mkdir(path.dirname(identityFile), { recursive: true, mode: 0o700 });
  const lock = path.join(path.dirname(identityFile), 'record.lock');
  await noLinks(root, lock);
  await fs.mkdir(lock); // Do not overwrite another recorder or silently remove a stale lock.
  try {
    const identities = await readJson(identityFile, true);
    if (previous && !identities) throw new Error('Private identity map missing. Restore/reconcile it; no cumulative records changed.');
    const map = identities ?? newIdentityMap();
    // Read again under the lock so a concurrent completed writer cannot be lost.
    const current = await readJson(dataFile, true) ?? newStatisticsStore(map);
    const updated = recordStatistics(current, map, candidate, jira);
    if (!updated.store.sessions.length) { console.log('Session identities unresolved; no cumulative records changed.'); return; }
    const markdown = statisticsMarkdown(updated.store, updated.batchId);
    await atomic(identityFile, JSON.stringify(updated.identities, null, 2) + '\n', 0o600);
    await atomic(dataFile, JSON.stringify(updated.store, null, 2) + '\n');
    await atomic(reportFile, markdown);
    console.log(JSON.stringify({ report: path.relative(root, reportFile), batchId: updated.batchId, sessions: updated.store.sessions.length, tickets: updated.store.tickets.length }));
  } finally { await fs.rmdir(lock); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
