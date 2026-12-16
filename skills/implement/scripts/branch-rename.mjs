#!/usr/bin/env node
import { implementLayoutVersion } from '../../../scripts/lib/implement-layout.mjs';
// Explicit, pre-review name changes. Historical approvals and baselines stay intact.
import { execFileSync } from 'node:child_process';
import { readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { args, atomicWrite, cli, digest, fail, jsonInput, requireText, withLock, within } from '../../../scripts/lib/artifacts.mjs';
import { snapshot } from '../../../scripts/lib/repo-state.mjs';
import { checkSessionRepositories } from '../../../scripts/lib/session-workspace.mjs';
import { pendingInputs } from './pending-input.mjs';
import { parseState, generateDashboard } from './render-status.mjs';
import { assertRunState, runArtifact } from './artifact-layout.mjs';
import { readScope } from './workspace-scope.mjs';
import { assertNoPendingRename, renamePointer, renameRecord } from './branch-rename-guard.mjs';
import { baseRevision, resolveBaseRevision } from '../../../scripts/lib/base-ref.mjs';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const git = (root, argv) => execFileSync('git', ['-C', root, ...argv], { maxBuffer: 100 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], timeout: 15000 });
const text = (root, argv) => git(root, argv).toString('utf8').trim();
async function optional(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}
function workers(input) {
  // This is a coordinator observation of the actual runtime, not a helper's claim
  // to inventory runtime agents. Persisted dispatch evidence is checked as well.
  if (!Array.isArray(input.workers) || input.workers.length) fail('Check the current runtime worker inventory and pass workers: [] only after all workers have finished.');
}
async function context(root, statePath) {
  root = await realpath(root);
  statePath = await within(root, statePath);
  const markdown = await readFile(statePath, 'utf8'), state = parseState(markdown, statePath);
  assertRunState(root, statePath, state.fields.ticket);
  return { root, statePath, markdown, state, f: state.fields };
}
async function eligible(c) {
  const { f, state, statePath, root } = c;
  if (f.branch_rename_version !== '1' || f.workspace_version !== '1') fail('This saved run does not support branch renaming; do not migrate its metadata.');
  if (f.code_review_started !== 'false' || !state.audit.length || state.audit[0].from !== 'start' ||
      state.audit.some(row => row.from === 'review' || row.to === 'review') || Number(f.review_cycle) !== 0) fail('The branch name is locked once code review has started.');
  if (!['context-check', 'close-the-gaps', 'spec-approval', 'plan', 'plan-approval', 'write-tests', 'execute', 'lightweight'].includes(f.phase) ||
      f.status !== 'Paused' || pendingInputs(f).some(item => item.blocking)) fail('Pause the run at a safe checkpoint and resolve blocking inputs before renaming.');
  const names = await readdir(path.dirname(statePath));
  if (implementLayoutVersion(f)) for (const category of ['artifacts', 'reports']) names.push(...await readdir(path.join(path.dirname(statePath), category)));
  const prefix = `${f.artifact_naming_version === '1' ? 'miw-' : ''}${f.ticket}-`;
  if (names.some(name => name.startsWith(prefix) && /^(review(?:[.-])|final-package[.-]|delivery[.-])/.test(name.slice(prefix.length)))) fail('Review, package or delivery artifacts already exist; the branch name is locked.');
  const refinement = await optional(artifactJoin(path.dirname(statePath), `${f.ticket}-refinement-worker.json`));
  if (refinement && !['returned', 'cancelled'].includes(refinement.status)) fail('Reconcile the recorded refinement worker before renaming.');
  if (f.plan && f.plan !== 'none') {
    const execution = await optional(`${artifactResolve(root, f.plan)}.execution.json`);
    if (execution?.active_steps?.length || execution?.active_dispatch) fail('An execution dispatch is still active; reconcile its workers before renaming.');
  }
  const contract = JSON.parse(f.workspace_contract);
  if (contract.checkout !== 'worktree') fail('Branch renaming currently supports managed worktrees only.');
  await checkSessionRepositories(contract);
  const scope = await readScope(root, f.ticket);
  if (scope.status !== 'applied' || scope.hash !== contract.approval_hash || scope.approval?.hash !== scope.hash || scope.approval?.source !== 'user') fail('The workspace selection is not applied and approved.');
  await validateRenameHistory(c, contract, scope);
  return contract;
}
export async function validateRenameHistory(c, contract, scope) {
  if (scope.status !== 'applied' || scope.hash !== contract.approval_hash || scope.approval?.hash !== scope.hash || scope.approval?.source !== 'user') fail('Rename history requires the applied, approved workspace selection.');
  const branches = new Map(scope.plan.repos.map(repo => [repo.id, repo.branch]));
  let expected = { ...contract, repos: contract.repos.map(repo => ({ ...repo, branch: branches.get(repo.id) })) };
  delete expected.branch_renames;
  const previous = [];
  for (const ref of contract.branch_renames ?? []) {
    if (typeof ref.path !== 'string' || path.dirname(ref.path) !== path.relative(c.root, path.dirname(c.statePath))) fail('Invalid branch rename history path.');
    const record = JSON.parse(await readFile(await within(c.root, ref.path), 'utf8'));
    const p = record.plan;
    if (record.version !== 1 || record.status !== 'applied' || ref.hash !== record.hash || record.hash !== digest(JSON.stringify(p)) ||
        record.approval?.hash !== record.hash || record.approval?.source !== 'user' || !['chat', 'question'].includes(record.approval?.via) ||
        p.run_id !== c.f.start_time || p.root !== c.root || p.scope_hash !== contract.approval_hash || branches.get(p.repo_id) !== p.from ||
        expected.repos.find(repo => repo.id === p.repo_id)?.root !== p.repo_root) fail('Invalid approved branch rename history.');
    const original = parseState(record.original_state, c.statePath);
    if (digest(record.original_state) !== p.state_hash || !same(JSON.parse(original.fields.workspace_contract), expected) ||
        record.result_hash !== digest(record.result_state) || record.result_state !== updatedState({ ...c, markdown: record.original_state, state: original, f: original.fields }, p, ref, record.approval)) fail('Branch rename changed more than its approved name binding.');
    previous.push(original.fields.workspace_contract);
    expected = JSON.parse(parseState(record.result_state, c.statePath).fields.workspace_contract);
    branches.set(p.repo_id, p.to);
  }
  if (!same(expected, contract)) fail('Workspace branch differs from its approved selection and rename history.');
  return previous;
}
// Earlier readiness/impact artifacts retain their bytes. Only the workspace
// contract may project back through verified, name-only transitions; every
// other binding field is recomputed from the current state and compared exactly.
export async function matchesRenamedBinding(root, fields, binding, actual) {
  if (fields.branch_rename_version !== '1' || fields.workspace_version !== '1') return false;
  const contract = JSON.parse(fields.workspace_contract);
  if (!contract.branch_renames?.length) return false;
  root = await realpath(root);
  const statePath = artifactJoin(root, runArtifact(fields.ticket, `${fields.ticket}-state.md`, fields));
  const previous = await validateRenameHistory({ root, statePath, f: fields }, contract, await readScope(root, fields.ticket));
  return previous.some(workspace_contract => same(binding({ ...fields, workspace_contract }), actual));
}
async function captures(contract) {
  const repos = await snapshot(contract.repos.map(repo => repo.root));
  return Promise.all(repos.map(async repo => {
    const selected = contract.repos.find(item => item.root === repo.root);
    return { ...repo,
      git_dir: await realpath(text(repo.root, ['rev-parse', '--absolute-git-dir'])),
      common_dir: await realpath(text(repo.root, ['rev-parse', '--path-format=absolute', '--git-common-dir'])),
      index: digest(git(repo.root, ['ls-files', '--stage', '-z'])),
      base: selected.base, base_sha: resolveBaseRevision(repo.root, selected.base).sha,
      merge_base: text(repo.root, ['merge-base', baseRevision(repo.root, selected.base), 'HEAD']) };
  }));
}
function hasBranch(root, branch) {
  try { git(root, ['show-ref', '--verify', '--quiet', `refs/heads/${branch}`]); return true; }
  catch (error) { if (error.status === 1) return false; throw error; }
}
function targetFree(root, branch) {
  // Avoid platform-dependent ref collisions, including case-only renames.
  const target = branch.toLowerCase();
  const existing = text(root, ['for-each-ref', '--format=%(refname:strip=2)', 'refs/heads']).toLowerCase().split('\n');
  if (existing.some(name => name === target || name.startsWith(`${target}/`) || target.startsWith(`${name}/`))) fail('The proposed branch name already exists or conflicts with an existing branch namespace.');
}
function configText(repo, argv) {
  try { return text(repo, ['config', ...argv]); }
  catch (error) { if (error.status === 1) return ''; throw error; }
}
function remoteCheck(repo, from, to) {
  for (const branch of [from, to]) {
    const escaped = branch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (configText(repo, ['--get-regexp', `^branch\\.${escaped}\\.`])) fail('Upstream-bound or configured branches are not supported by branch rename.');
  }
  const remotes = text(repo, ['remote']).split('\n').filter(Boolean);
  for (const remote of remotes) {
    const urls = text(repo, ['remote', 'get-url', '--push', '--all', remote]).split('\n').filter(Boolean);
    for (const url of urls) {
      let refs;
      try { refs = text(repo, ['ls-remote', '--heads', '--', url, `refs/heads/${from}`, `refs/heads/${to}`]); }
      catch { fail(`Cannot verify unpublished branch names on remote ${remote}. Preserve the saved rename state, restore remote access and retry.`); }
      if (refs) fail(`The old or proposed branch name is published on ${remote}; published branch renaming is unsupported.`);
    }
  }
}
function updatedState(c, plan, ref, approval) {
  const f = { ...c.f }, contract = JSON.parse(f.workspace_contract);
  contract.repos = contract.repos.map(repo => repo.id === plan.repo_id ? { ...repo, branch: plan.to } : repo);
  contract.branch_renames = [...(contract.branch_renames ?? []), ref];
  f.workspace_contract = JSON.stringify(contract);
  const repos = JSON.parse(f.workspace_snapshot).map(repo => repo.root === plan.repo_root ? { ...repo, branch: plan.to } : repo);
  f.workspace_snapshot = JSON.stringify(repos);
  f.worktree_fingerprint = digest(JSON.stringify(repos));
  f.branch = repos[0].branch;
  const body = c.markdown.replace(/(^# Workflow state[^\n]*\n\s*```[^\n]*\n)[\s\S]*?(\n```)/m,
    (_match, begin, end) => begin + Object.entries(f).map(([key, value]) => `${key}: ${value}`).join('\n') + end);
  const row = `| ${c.state.audit.length + 1} | ${approval.at} | ${f.phase} | ${f.phase} | Branch renamed: ${plan.from} → ${plan.to}; source: user; via: ${approval.via}; record: ${ref.path}; sha256: ${ref.hash} |\n`;
  const result = body.trimEnd() + '\n' + row;
  parseState(result, c.statePath);
  return result;
}
const renameLock = (c, run) => withLock(c.statePath, () =>
  withLock(artifactJoin(path.dirname(c.statePath), `${c.f.ticket}-workspace.json`), run));

export async function prepareRename(root, statePath, input) {
  const initial = await context(root, statePath);
  return renameLock(initial, async () => {
    const c = await context(initial.root, initial.statePath);
    await assertNoPendingRename(c.statePath);
    workers(input);
    const contract = await eligible(c);
    const repo = contract.repos.find(repo => repo.id === input.repo_id);
    if (!repo) fail('Select one repository ID from the saved workspace contract.');
    requireText(input.branch, 'Desired branch name');
    try { git(repo.root, ['check-ref-format', `refs/heads/${input.branch}`]); }
    catch { fail('Invalid desired branch name.'); }
    if (input.branch.startsWith('-') || /[|\x7f]/.test(input.branch) || input.branch === repo.branch || input.branch === repo.base) fail('Choose a different, non-base branch name.');
    targetFree(repo.root, input.branch);
    const before = await captures(contract);
    if (before.some(current => current.branch !== contract.repos.find(repo => repo.root === current.root).branch) ||
        !same(await snapshot(contract.repos.map(repo => repo.root)), JSON.parse(c.f.workspace_snapshot))) fail('Workspace changed since its checkpoint; reconcile it before renaming.');
    remoteCheck(repo.root, repo.branch, input.branch);
    const plan = { version: 1, root: c.root, state: path.relative(c.root, c.statePath), ticket: c.f.ticket, run_id: c.f.start_time,
      state_hash: digest(c.markdown), scope_hash: contract.approval_hash, repo_id: repo.id, repo_root: repo.root, from: repo.branch, to: input.branch, before };
    const hash = digest(JSON.stringify(plan));
    const file = artifactJoin(path.dirname(c.statePath), `${c.f.ticket}-branch-rename-${hash}.json`);
    const prior = await optional(file);
    if (prior && (prior.hash !== hash || prior.status !== 'prepared')) fail('An existing rename operation must be reconciled first.');
    if (!prior) await atomicWrite(file, JSON.stringify({ version: 1, hash, plan, status: 'prepared' }, null, 2) + '\n');
    await atomicWrite(renamePointer(c.statePath), JSON.stringify({ version: 1, hash, record: path.basename(file) }) + '\n');
    return { hash, record: path.relative(c.root, file), repo_id: repo.id, from: repo.branch, to: input.branch, status: 'prepared' };
  });
}
export async function runRename(root, statePath, hash, input, { render = generateDashboard } = {}) {
  const initial = await context(root, statePath);
  return renameLock(initial, async () => {
    const c = await context(initial.root, initial.statePath);
    workers(input);
    if (input.source !== 'user' || !['chat', 'question'].includes(input.via)) fail('Branch renaming requires an explicit user naming decision.');
    const saved = await renameRecord(c.statePath);
    if (!saved || saved.record.hash !== hash) fail('Approve the exact prepared rename hash.');
    const { record, file } = saved, p = record.plan;
    if (p.root !== c.root || p.state !== path.relative(c.root, c.statePath) || p.run_id !== c.f.start_time) fail('Rename record belongs to another saved run.');
    if (record.status === 'applied') {
      const contract = JSON.parse(c.f.workspace_contract);
      await checkSessionRepositories(contract);
      if (!contract.branch_renames?.some(ref => ref.hash === hash) || text(p.repo_root, ['symbolic-ref', '--quiet', '--short', 'HEAD']) !== p.to) fail('The applied rename no longer matches the current workspace.');
      const display = await render(c.statePath);
      return { status: 'applied', branch: p.to, replayed: true, dashboard: display?.dashboard ?? display };
    }
    const recovering = record.status === 'running';
    if (recovering && (record.approval?.hash !== hash || record.approval?.source !== input.source || record.approval?.via !== input.via)) fail('Retry with the original explicit rename approval.');
    const expected = recovering && digest(c.markdown) === record.result_hash;
    if (digest(c.markdown) !== p.state_hash && !expected) fail('Workflow state changed; inspect the saved rename before retrying.');
    // For post-state-write recovery, validate eligibility against the recorded
    // original state. Its hash is bound before any Git mutation occurs.
    const original = recovering ? record.original_state : c.markdown;
    if (digest(original) !== p.state_hash) fail('Rename recovery state changed.');
    const old = { ...c, markdown: original, state: parseState(original, c.statePath) };
    old.f = old.state.fields;
    const contract = await eligible(old);
    const actual = await captures(contract);
    const target = actual.find(repo => repo.root === p.repo_root);
    const normalized = actual.map(repo => repo.root === p.repo_root ? { ...repo, branch: p.from } : repo);
    if (!target || !same(normalized, p.before) || ![p.from, ...(recovering ? [p.to] : [])].includes(target.branch)) fail('Rename snapshot changed; preserve the worktree and reconcile it.');
    if (target.branch === p.from) targetFree(p.repo_root, p.to);
    remoteCheck(p.repo_root, p.from, p.to);
    if ((target.branch === p.from && hasBranch(p.repo_root, p.to)) || (target.branch === p.to && hasBranch(p.repo_root, p.from))) fail('Rename branch collision; preserve both branches and reconcile.');
    if (await readFile(c.statePath, 'utf8') !== c.markdown) fail('Workflow state changed during rename validation.');
    if (!same(await captures(contract), actual)) fail('Rename snapshot changed during validation.');
    if (!recovering) {
      record.approval = { hash, source: 'user', via: input.via, at: new Date().toISOString() };
      record.original_state = original;
      record.result_state = updatedState(old, p, { path: path.relative(c.root, file), hash }, record.approval);
      record.result_hash = digest(record.result_state);
      record.status = 'running';
      await atomicWrite(file, JSON.stringify(record, null, 2) + '\n');
    }
    if (digest(record.result_state) !== record.result_hash || record.result_state !== updatedState(old, p, { path: path.relative(c.root, file), hash }, record.approval)) fail('Rename recovery result changed.');
    if (target.branch === p.from) git(p.repo_root, ['branch', '-m', p.to]);
    const after = await captures(contract);
    const expectedAfter = p.before.map(repo => repo.root === p.repo_root ? { ...repo, branch: p.to } : repo);
    if (!same(after, expectedAfter) || hasBranch(p.repo_root, p.from)) fail('Post-rename snapshot differs; rename recovery remains pending.');
    if (await readFile(c.statePath, 'utf8') !== c.markdown) fail('Workflow state changed during rename; reconcile the pending operation.');
    await atomicWrite(c.statePath, record.result_state);
    record.status = 'applied';
    await atomicWrite(file, JSON.stringify(record, null, 2) + '\n');
    const display = await render(c.statePath);
    return { status: 'applied', branch: p.to, dashboard: display?.dashboard ?? display };
  });
}
export async function renameStatus(root, statePath) {
  const c = await context(root, statePath), saved = await renameRecord(c.statePath);
  return saved ? { status: saved.record.status, hash: saved.record.hash, from: saved.record.plan.from, to: saved.record.plan.to, record: path.relative(c.root, saved.file) } : { status: 'none' };
}
cli(import.meta.url, async argv => {
  const o = args(argv, ['--root', '--state', '--input', '--hash']);
  if (!o.root || !o.state) fail('--root and --state are required.');
  if (o.command === 'prepare') return prepareRename(o.root, o.state, await jsonInput(o.input));
  if (o.command === 'run') return runRename(o.root, o.state, o.hash, await jsonInput(o.input));
  if (o.command === 'status') return renameStatus(o.root, o.state);
  fail('Usage: branch-rename.mjs prepare|run|status --root ROOT --state STATE [--input JSON] [--hash HASH]');
});
