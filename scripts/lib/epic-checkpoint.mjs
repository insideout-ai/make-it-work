// Epic-owned local commits. Implement and Deliver never call this module.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, realpath } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { atomicWrite, digest, fail, withLock } from './artifacts.mjs';
import { SENSITIVE_PATH } from './delivery-scope.mjs';

export const git = (root, args, options = {}) => execFileSync('git', ['-C', root, ...args], {
  encoding: 'utf8', maxBuffer: 100 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], ...options,
}).trim();
const exclusions = ['--', '.', ':(exclude)make-it-work'];
export const changedPaths = root => [...new Set([
  ...git(root, ['diff', '--name-only', '--no-renames', '-z', 'HEAD', ...exclusions]).split('\0'),
  ...git(root, ['ls-files', '--others', '--exclude-standard', '-z', ...exclusions]).split('\0'),
].filter(Boolean))].sort();
export function assertClean(root) {
  if (changedPaths(root).length || git(root, ['diff', '--cached', '--name-only', '-z'])) fail(`Uncommitted or staged changes in ${root}. Preserve and reconcile them first.`);
}
export async function repositoryIdentity(root) {
  if (await realpath(git(root, ['rev-parse', '--show-toplevel'])) !== await realpath(root)) fail('Expected a repository root.');
  return realpath(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']));
}
export async function workingTree(root, paths = changedPaths(root), head = 'HEAD') {
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'miw-epic-index-'));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(temporary, 'index') };
  try {
    git(root, ['read-tree', head], { env });
    if (paths.length) git(root, ['add', '-A', '--', ...paths.map(p => `:(literal)${p}`)], { env });
    return git(root, ['write-tree'], { env });
  } finally { await rm(temporary, { recursive: true, force: true }); }
}
const save = (file, value) => atomicWrite(file, JSON.stringify(value, null, 2) + '\n');
// Git cleans whitespace when committing. Apply the same rules to saved intents,
// including legacy journals, without changing their hashed plan or identity checks.
const normalizeMessage = (root, message) => git(root, ['stripspace'], { input: message, stdio: ['pipe', 'pipe', 'pipe'] });
export async function prepareCheckpoint(file, { attempt_id, slice_id, package_sha256, message, repos }) {
  if (!attempt_id || !slice_id || !package_sha256 || !repos?.length) fail('Checkpoint requires a validated package and attempt.');
  const entries = [];
  for (const repo of repos) {
    if (git(repo.root, ['rev-parse', 'HEAD']) !== repo.head || git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== repo.branch) fail('Checkpoint starting revision changed.');
    if (git(repo.root, ['diff', '--cached', '--name-only'])) fail('Index already contains staged changes.');
    const paths = changedPaths(repo.root);
    if (paths.some(p => SENSITIVE_PATH.test(p) || p.split('/').includes('make-it-work'))) fail('Checkpoint contains protected or sensitive paths; reconcile explicitly.');
    const tree = await workingTree(repo.root, paths);
    if (repo.expected_tree && tree !== repo.expected_tree) fail('Working tree differs from the reviewed package tree.');
    entries.push({ ...repo, common: await repositoryIdentity(repo.root), paths, tree, status: 'prepared' });
  }
  const plan = { version: 1, attempt_id, slice_id, package_sha256,
    message: normalizeMessage(entries[0].root, `${message || `feat(epic): implement ${slice_id}`}\n\nMIW-Epic-Attempt: ${attempt_id}`), repos: entries };
  const journal = { version: 1, plan, hash: digest(JSON.stringify(plan)), status: 'prepared', results: {} };
  // An existing intent is authoritative, including after an interrupted commit.
  try { await readFile(file); fail('Checkpoint intent already exists; recover it instead.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  await save(file, journal);
  return journal;
}
function inspectEntry(plan, repo, result) {
  if (git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== repo.branch) fail('Checkpoint branch changed.');
  const head = git(repo.root, ['rev-parse', 'HEAD']);
  if (head !== repo.head) {
    if (!['committing', 'complete'].includes(result?.status) || git(repo.root, ['rev-parse', 'HEAD^']) !== repo.head ||
        git(repo.root, ['rev-parse', 'HEAD^{tree}']) !== repo.tree || normalizeMessage(repo.root, git(repo.root, ['log', '-1', '--format=%B'])) !== normalizeMessage(repo.root, plan.message)) fail('Unrecognized checkpoint commit; inspect before recovery.');
    assertClean(repo.root);
    return head;
  }
  if (result?.status === 'complete' && result.commit !== head) fail('Checkpoint commit disappeared.');
  if (git(repo.root, ['diff', '--cached', '--name-only']) &&
      (result?.status !== 'committing' || git(repo.root, ['write-tree']) !== repo.tree)) fail('Unexpected staged changes during checkpoint recovery.');
  if (JSON.stringify(changedPaths(repo.root)) !== JSON.stringify(repo.paths) || repo.actual_tree !== repo.tree) fail('Validated checkpoint tree changed.');
  return null;
}
export async function runCheckpoint(file, { commit = (root, message) => git(root, ['commit', '--cleanup=whitespace', '-m', message]), afterCommit = async () => {} } = {}) {
  return withLock(file, async () => {
    const journal = JSON.parse(await readFile(file, 'utf8')), { plan } = journal;
    if (journal.version !== 1 || plan.version !== 1 || digest(JSON.stringify(plan)) !== journal.hash) fail('Invalid checkpoint journal.');
    // Inspect every repository before mutating any repository, including on recovery.
    for (const repo of plan.repos) {
      if (await repositoryIdentity(repo.root) !== repo.common) fail('Checkpoint repository identity changed.');
      const entry = { ...repo, actual_tree: await workingTree(repo.root) };
      inspectEntry(plan, entry, journal.results[repo.root]);
    }
    for (const repo of plan.repos) {
      const recovered = inspectEntry(plan, { ...repo, actual_tree: await workingTree(repo.root) }, journal.results[repo.root]);
      if (recovered) {
        journal.results[repo.root] = { status: 'complete', commit: recovered, tree: repo.tree, no_change: false };
        await save(file, journal); continue;
      }
      if (!repo.paths.length) {
        journal.results[repo.root] = { status: 'complete', commit: repo.head, tree: repo.tree, no_change: true };
        await save(file, journal); continue;
      }
      journal.status = 'partial'; journal.results[repo.root] = { status: 'committing' };
      await save(file, journal);
      git(repo.root, ['add', '-A', '--', ...repo.paths.map(p => `:(literal)${p}`)]);
      if (git(repo.root, ['write-tree']) !== repo.tree) fail('Staged tree differs from validated checkpoint.');
      await commit(repo.root, plan.message);
      await afterCommit(repo);
      const head = inspectEntry(plan, { ...repo, actual_tree: await workingTree(repo.root) }, journal.results[repo.root]);
      if (!head) fail('Commit did not advance HEAD.');
      journal.results[repo.root] = { status: 'complete', commit: head, tree: repo.tree, no_change: false };
      await save(file, journal);
    }
    journal.status = 'complete';
    await save(file, journal);
    return journal;
  });
}
export async function verifyReceipt(journal, repos) {
  if (journal?.version !== 1 || journal.status !== 'complete' || digest(JSON.stringify(journal.plan)) !== journal.hash) fail('Incomplete or invalid checkpoint receipt.');
  for (const entry of journal.plan.repos) {
    const result = journal.results[entry.root], current = repos.find(r => r.common === entry.common);
    if (!current || result?.status !== 'complete' || result.tree !== entry.tree ||
        git(current.root, ['rev-parse', `${result.commit}^{tree}`]) !== entry.tree) fail('Checkpoint result does not match its validated tree.');
    if (result.no_change ? result.commit !== entry.head || entry.paths.length :
      git(current.root, ['rev-parse', `${result.commit}^`]) !== entry.head || normalizeMessage(current.root, git(current.root, ['log', '-1', '--format=%B', result.commit])) !== normalizeMessage(current.root, journal.plan.message)) fail('Checkpoint commit identity changed.');
    git(current.root, ['merge-base', '--is-ancestor', result.commit, 'HEAD']);
  }
  return journal;
}
