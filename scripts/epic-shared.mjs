// Shared-checkout execution belongs to Drive the Epic, not to standalone Implement.
import { mkdir, readFile, open, unlink, lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { artifactDirectory, atomicWrite, digest, fail, slug } from './lib/artifacts.mjs';
import { artifactOutputJoin } from './lib/artifact-path.mjs';
import { implementArtifactJoin } from './lib/implement-layout.mjs';
import { fullDeliveryScope } from '../skills/implement/scripts/delivery-full-tree.mjs';
import { ignorePrivateSession, localDirectory } from './lib/session-workspace.mjs';
import { snapshot } from './lib/repo-state.mjs';
import { validateScopeDecision } from './lib/testing-scope.mjs';
import { git, assertClean, repositoryIdentity, prepareCheckpoint, runCheckpoint, verifyReceipt } from './lib/epic-checkpoint.mjs';

export async function previewShared(repos, input, id) {
  const checkout = input.checkout ?? 'isolated';
  if (!['isolated', 'current'].includes(checkout)) fail('Choose isolated or current checkout.');
  const testing = input.testing ?? { mode: 'progression-only', source: 'autopilot', via: 'policy', reason: 'Epic Autopilot default; regression was not requested.' };
  validateScopeDecision(testing);
  const selected = [];
  for (const [index, repo] of repos.entries()) {
    const name = input.repos[index].id ?? path.basename(repo.root), short = id.slice(0, 8);
    const role = input.repos[index].role ?? 'product';
    if (!['product', 'test', 'support'].includes(role)) fail('Invalid shared repository role.');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) || selected.some(r => r.id === name)) fail('Repository names must be distinct safe identifiers.');
    const branch = checkout === 'current' ? git(repo.root, ['symbolic-ref', '--short', 'HEAD']) : `epic/${slug(input.title ?? 'slices')}-${short}`;
    const root = checkout === 'current' ? repo.root : path.join(repo.root, '.claude', 'worktrees', `epic-${short}`);
    const head = checkout === 'current' ? git(root, ['rev-parse', 'HEAD']) : repo.sha;
    if (branch === repo.base) fail('Use a feature branch for current-checkout Epic execution.');
    if (checkout === 'current') assertClean(root);
    else {
      try { await lstat(root); fail('Epic checkout destination is occupied.'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
      if (git(repo.root, ['for-each-ref', '--format=%(refname)', `refs/heads/${branch}`])) fail('Epic branch is occupied.');
    }
    const [behind, ahead] = git(repo.root, ['rev-list', '--left-right', '--count', `${repo.sha}...${head}`]).split(/\s+/).map(Number);
    let remote_base = null;
    try {
      const ref = `refs/remotes/origin/${repo.base}`, sha = git(repo.root, ['rev-parse', '--verify', ref]);
      const [local_behind, local_ahead] = git(repo.root, ['rev-list', '--left-right', '--count', `${sha}...${repo.sha}`]).split(/\s+/).map(Number);
      remote_base = { ref, sha, local_behind, local_ahead };
    } catch { /* Saved local tracking refs are advisory, never a fresh fetch. */ }
    selected.push({ id: name, role, source_root: repo.root, root, branch, head, base: repo.base, base_sha: repo.sha, common: repo.common,
      start_relation: { ahead, behind }, remote_base });
  }
  return { version: 1, checkout, local_commits: true, testing, repos: selected };
}
const write = (file, value) => atomicWrite(file, JSON.stringify(value, null, 2) + '\n');
const exists = async file => { try { await lstat(file); return true; } catch (e) { if (e.code === 'ENOENT') return false; throw e; } };
const ownerFiles = batch => batch.shared.repos.flatMap(r => [
  path.join(r.common, `miw-epic-branch-${digest(r.branch).slice(0, 24)}.lock`),
  path.join(r.common, `miw-epic-checkout-${digest(r.root).slice(0, 24)}.lock`),
]).sort();
export async function claimShared(batch) {
  const acquired = [];
  try {
    for (const file of ownerFiles(batch)) {
      let handle;
      try { handle = await open(file, 'wx'); }
      catch (e) {
        if (e.code !== 'EEXIST') throw e;
        const owner = JSON.parse(await readFile(file, 'utf8'));
        if (owner.batch_id !== batch.id || owner.scope !== digest(JSON.stringify(batch.shared))) fail('Another Epic owns the checkout or branch.');
        continue;
      }
      try { await handle.writeFile(JSON.stringify({ batch_id: batch.id, scope: digest(JSON.stringify(batch.shared)) })); }
      finally { await handle.close(); }
      acquired.push(file);
    }
  } catch (e) { for (const file of acquired) await unlink(file); throw e; }
}
export async function releaseShared(batch) {
  for (const file of ownerFiles(batch)) {
    if (await exists(file) && JSON.parse(await readFile(file, 'utf8')).batch_id === batch.id) await unlink(file);
  }
}
export async function setupShared(directory, batch) {
  if (!batch.approval || batch.approval.hash !== batch.preview_hash) fail('Approve the exact shared-checkout and local-commit preview.');
  if (batch.status !== 'Complete') await claimShared(batch);
  await artifactDirectory(directory, path.relative(directory, batch.artifact_root));
  const file = artifactOutputJoin(directory, `shared-workspace-${batch.id}.json`);
  let journal;
  if (await exists(file)) journal = JSON.parse(await readFile(file, 'utf8'));
  else { journal = { binding: digest(JSON.stringify(batch.shared)), repos: {} }; await write(file, journal); }
  if (journal.binding !== digest(JSON.stringify(batch.shared))) fail('Shared workspace intent changed.');
  for (const repo of batch.shared.repos) {
    if (await repositoryIdentity(repo.source_root) !== repo.common || git(repo.source_root, ['rev-parse', `refs/heads/${repo.base}`]) !== repo.base_sha) fail('Approved source repository or base changed.');
    if (journal.repos[repo.id] === 'applied') continue;
    if (batch.shared.checkout === 'isolated') {
      if (await exists(repo.root)) {
        if (journal.repos[repo.id] !== 'creating' || await realpath(repo.root) !== repo.root ||
            await repositoryIdentity(repo.root) !== repo.common || git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== repo.branch ||
            git(repo.root, ['rev-parse', 'HEAD']) !== repo.head) fail('Occupied or changed Epic checkout; reconcile explicitly.');
      } else {
        await localDirectory(repo.source_root, path.dirname(repo.root));
        await ignorePrivateSession(repo.source_root, [repo.root]);
        const branchExists = git(repo.source_root, ['for-each-ref', '--format=%(refname)', `refs/heads/${repo.branch}`]);
        if (branchExists && (journal.repos[repo.id] !== 'creating' || git(repo.source_root, ['rev-parse', `refs/heads/${repo.branch}`]) !== repo.head)) fail('Epic branch now exists outside its creation intent.');
        journal.repos[repo.id] = 'creating'; await write(file, journal);
        git(repo.source_root, branchExists ? ['worktree', 'add', repo.root, repo.branch] : ['worktree', 'add', '-b', repo.branch, repo.root, repo.head]);
      }
    }
    assertClean(repo.root);
    if (git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== repo.branch || git(repo.root, ['rev-parse', 'HEAD']) !== repo.head) fail('Approved starting checkout changed.');
    journal.repos[repo.id] = 'applied'; await write(file, journal);
  }
  return batch.workspace ?? { version: 1, repos: batch.shared.repos };
}
export async function checkSharedWorkspace(batch, { clean = true } = {}) {
  if (!batch.shared || !batch.workspace?.repos?.length) fail('Shared workspace is not applied.');
  if (batch.status !== 'Complete') await claimShared(batch);
  for (const repo of batch.workspace.repos) {
    if (await realpath(repo.root) !== repo.root || await repositoryIdentity(repo.root) !== repo.common ||
        git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== repo.branch || git(repo.root, ['rev-parse', 'HEAD']) !== repo.head ||
        git(repo.root, ['rev-parse', `refs/heads/${repo.base}`]) !== repo.base_sha) fail(`Epic checkout, HEAD or base changed in ${repo.id}.`);
    if (clean) assertClean(repo.root);
  }
}

// Materialize the ordinary controller's applied, keep-only selection. No generic
// workspace approval or event validation is bypassed or changed.
export async function prepareChildScope(request, batch) {
  await checkSharedWorkspace(batch);
  const ticket = path.basename(request.slice, '.md'), root = request.artifact_root;
  const directory = path.join(root, 'make-it-work', ticket);
  if (await exists(artifactOutputJoin(directory, `${ticket}-state.md`))) fail('Child state already exists; resume its saved session instead of overwriting it.');
  await mkdir(directory, { recursive: true });
  const reportFile = artifactOutputJoin(directory, `${ticket}-epic-scope.md`);
  await atomicWrite(reportFile, `# Approved Epic repository scope\n\nBatch: ${batch.id}\nApproval: ${batch.preview_hash}\nReference: ${batch.approval.reference}\n\n${batch.workspace.repos.map(r => `- ${r.id}: ${r.root}; ${r.branch}; ${r.head}`).join('\n')}\n`);
  const snapshots = await snapshot(batch.workspace.repos.map(r => r.root));
  const positions = Object.fromEntries(batch.workspace.repos.map(r => {
    const [behind, ahead] = git(r.root, ['rev-list', '--left-right', '--count', `${r.base_sha}...${r.head}`]).split(/\s+/).map(Number);
    return [r.root, { behind, ahead }];
  }));
  const plan = { ticket, artifact_root: root, layout: 'workspace', repo_naming_version: 1,
    report: { path: path.relative(root, reportFile), sha256: digest(await readFile(reportFile)) },
    repos: batch.workspace.repos.map(r => ({ id: r.id, root: r.root, role: r.role, reason: `Approved Epic scope: ${batch.approval.reference}`,
      base: r.base, base_sha: r.base_sha, branch: r.branch, action: 'keep', target_head: null,
      baseline: snapshots.find(s => s.root === r.root), start_point: { sha: r.head, ...positions[r.root] }, remote_base: r.remote_base })) };
  const hash = digest(JSON.stringify(plan));
  const journal = { version: 1, plan, hash, status: 'applied', approval: { hash, source: 'user', via: batch.approval.via,
    reference: batch.approval.reference, epic_batch: batch.id },
    progress: Object.fromEntries(plan.repos.map(r => [r.id, { status: 'applied', snapshot: r.baseline }])) };
  const file = artifactOutputJoin(directory, `${ticket}-workspace.json`);
  if (await exists(file)) {
    const old = JSON.parse(await readFile(file));
    if (old.hash !== hash || old.approval?.epic_batch !== batch.id) fail('Child scope already belongs to another selection; preserve it.');
  } else await write(file, journal);
  return { version: 1, batch_id: batch.id, approval_hash: batch.preview_hash, request: request.request_file,
    testing: batch.shared.testing };
}
export async function checkpointShared(directory, batch, attempt, { checkPackage } = {}) {
  if (attempt.status !== 'Complete' || attempt.needs_reconciliation || attempt.session_exit?.code !== 0) fail('A successful exited worker is required before checkpointing.');
  const file = artifactOutputJoin(directory, `shared-checkpoint-${attempt.attempt_id}.json`);
  if (!await exists(file)) {
    const root = batch.artifact_root;
    const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
    const state = parseState(await readFile(attempt.state, 'utf8'), attempt.state);
    const { assertPostImplementReady } = await import('../skills/implement/scripts/post-implement.mjs');
    await assertPostImplementReady(attempt.state, state.fields);
    const execution = JSON.parse(state.fields.epic_execution ?? 'null');
    if (execution?.batch_id !== batch.id || execution.attempt_id !== attempt.attempt_id || execution.approval_hash !== batch.preview_hash ||
        state.fields.testing_scope !== batch.shared.testing.mode) fail('Completed worker does not carry the approved Epic execution policy.');
    const checked = await checkPackage(root, attempt.state);
    const pkgFile = attempt.observation?.package;
    if (!pkgFile) fail('Completed child package is unavailable.');
    const pkg = JSON.parse(await readFile(pkgFile));
    if (digest(JSON.stringify(pkg)) !== checked.sha256) fail('Child package identity changed.');
    if (pkg.validation?.testing_scope && pkg.validation.testing_scope !== batch.shared.testing.mode) fail('Child package testing policy differs from the Epic policy.');
    const expected = batch.workspace.repos.map(r => r.root).sort();
    if (JSON.stringify(pkg.repos.map(r => r.path).sort()) !== JSON.stringify(expected)) fail('Child package repository coverage differs from the approved Epic.');
    const repos = [];
    for (const repo of batch.workspace.repos) {
      const saved = pkg.repos.find(r => r.path === repo.root);
      if (saved.head !== repo.head || saved.branch !== repo.branch || saved.base !== repo.base) fail('Child package checkout differs from its approved starting revision.');
      const diff = await readFile(implementArtifactJoin(path.dirname(attempt.state), saved.diff_file));
      const full = await fullDeliveryScope(saved, diff);
      repos.push({ ...repo, expected_tree: full.scope.reviewed_tree });
    }
    await prepareCheckpoint(file, { attempt_id: attempt.attempt_id, slice_id: attempt.slice_id, package_sha256: checked.sha256,
      message: pkg.draft.commit_message, repos });
  }
  const receipt = await runCheckpoint(file);
  await verifyReceipt(receipt, batch.workspace.repos);
  return { checkpoint: { ...receipt, file }, workspace: { ...batch.workspace,
    repos: batch.workspace.repos.map(r => ({ ...r, head: receipt.results[r.root].commit })) } };
}
