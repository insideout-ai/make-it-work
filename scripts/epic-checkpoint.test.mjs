import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, rm, chmod } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { digest } from './lib/artifacts.mjs';
import { git, prepareCheckpoint, runCheckpoint, verifyReceipt, repositoryIdentity } from './lib/epic-checkpoint.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-checkpoint-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repos = [];
  for (const name of ['api', 'web']) {
    const dir = path.join(root, name); await mkdir(dir);
    git(dir, ['init', '-b', 'main']); git(dir, ['config', 'user.email', 'test@example.invalid']); git(dir, ['config', 'user.name', 'Test']);
    await writeFile(path.join(dir, 'code.txt'), 'original');
    git(dir, ['add', '.']); git(dir, ['commit', '-m', 'initial']); git(dir, ['switch', '-c', 'epic']);
    repos.push({ root: dir, branch: 'epic', head: git(dir, ['rev-parse', 'HEAD']), common: await repositoryIdentity(dir) });
  }
  return { root, repos, file: path.join(root, 'checkpoint.json') };
}
const prepare = f => prepareCheckpoint(f.file, { attempt_id: 'attempt-1', slice_id: 'S-1', package_sha256: 'validated-package', repos: f.repos });
test('draft whitespace is normalized before checkpointing regardless of commit.cleanup config', async t => {
  const f = await fixture(t);
  for (const repo of f.repos) {
    await writeFile(path.join(repo.root, 'code.txt'), 'changed');
    git(repo.root, ['config', 'commit.cleanup', 'verbatim']);
  }
  const plan = await prepareCheckpoint(f.file, { attempt_id: 'attempt-1', slice_id: 'S-1', package_sha256: 'validated-package',
    message: 'Implement slice\n\nDetails.  \n\n', repos: f.repos });
  assert.equal(plan.plan.message, 'Implement slice\n\nDetails.\n\nMIW-Epic-Attempt: attempt-1');
  await verifyReceipt(await runCheckpoint(f.file), f.repos);
});
test('legacy unnormalized journal recovers an existing Git-cleaned commit without rewriting intent or duplicating commits', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.repos[0].root, 'code.txt'), 'changed');
  const legacy = await prepare(f);
  legacy.plan.message = 'Implement slice\n\nDetails.\n\n\nMIW-Epic-Attempt: attempt-1';
  legacy.hash = digest(JSON.stringify(legacy.plan));
  await writeFile(f.file, JSON.stringify(legacy));
  await assert.rejects(runCheckpoint(f.file, { afterCommit: () => { throw Error('interrupted'); } }), /interrupted/);
  const head = git(f.repos[0].root, ['rev-parse', 'HEAD']);
  const recovered = await runCheckpoint(f.file);
  await verifyReceipt(recovered, f.repos);
  await runCheckpoint(f.file);
  assert.equal(recovered.hash, legacy.hash);
  assert.deepEqual(recovered.plan, legacy.plan);
  assert.equal(recovered.results[f.repos[0].root].commit, head);
  assert.equal(git(f.repos[0].root, ['rev-list', '--count', 'HEAD']), '2');
});
test('normalizing whitespace still rejects changed commit text or attempt marker', async t => {
  for (const replacement of ['Different slice\n\nMIW-Epic-Attempt: attempt-1', 'feat(epic): implement S-1\n\nMIW-Epic-Attempt: another-attempt']) {
    const f = await fixture(t);
    await writeFile(path.join(f.repos[0].root, 'code.txt'), 'changed');
    await prepare(f);
    await assert.rejects(runCheckpoint(f.file, { commit: root => git(root, ['commit', '-m', replacement]) }), /Unrecognized checkpoint/);
  }
});
test('multi-repo commits unlock local ancestry and repeat recovery does not duplicate commits', async t => {
  const f = await fixture(t);
  for (const repo of f.repos) await writeFile(path.join(repo.root, 'code.txt'), 'slice one');
  await prepare(f); const receipt = await runCheckpoint(f.file);
  await verifyReceipt(receipt, f.repos);
  await runCheckpoint(f.file);
  for (const repo of f.repos) assert.equal(git(repo.root, ['rev-list', '--count', 'HEAD']), '2');
  // Slice two sees both changes; advancing the shared branch preserves the first receipt.
  for (const repo of f.repos) {
    assert.equal(await readFile(path.join(repo.root, 'code.txt'), 'utf8'), 'slice one');
    await writeFile(path.join(repo.root, 'code.txt'), 'slice two'); git(repo.root, ['add', '.']); git(repo.root, ['commit', '-m', 'slice two']);
  }
  await verifyReceipt(receipt, f.repos);
});
test('partial commit failure blocks completion and recovers with the first repository preserved', async t => {
  const f = await fixture(t);
  for (const repo of f.repos) await writeFile(path.join(repo.root, 'code.txt'), 'changed');
  await prepare(f);
  await assert.rejects(runCheckpoint(f.file, { commit: (root, message) => {
    if (root === f.repos[1].root) throw Error('hook rejected');
    git(root, ['commit', '-m', message]);
  } }), /hook rejected/);
  const partial = JSON.parse(await readFile(f.file));
  await assert.rejects(verifyReceipt(partial, f.repos), /Incomplete/);
  assert.equal(git(f.repos[0].root, ['rev-list', '--count', 'HEAD']), '2');
  const recovered = await runCheckpoint(f.file);
  await verifyReceipt(recovered, f.repos);
  for (const repo of f.repos) assert.equal(git(repo.root, ['rev-list', '--count', 'HEAD']), '2');
});
test('crash between commit and receipt recovers the exact commit', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.repos[0].root, 'code.txt'), 'changed'); await prepare(f);
  await assert.rejects(runCheckpoint(f.file, { afterCommit: () => { throw Error('interrupted'); } }), /interrupted/);
  const head = git(f.repos[0].root, ['rev-parse', 'HEAD']);
  const result = await runCheckpoint(f.file);
  assert.equal(result.results[f.repos[0].root].commit, head);
  assert.equal(result.results[f.repos[1].root].no_change, true);
});
test('external edits are rejected in every repo before the first commit', async t => {
  const f = await fixture(t);
  for (const repo of f.repos) await writeFile(path.join(repo.root, 'code.txt'), 'validated');
  await prepare(f); await writeFile(path.join(f.repos[1].root, 'code.txt'), 'external');
  await assert.rejects(runCheckpoint(f.file), /tree changed/);
  for (const repo of f.repos) assert.equal(git(repo.root, ['rev-list', '--count', 'HEAD']), '1');
});
test('hook-modified content cannot produce a receipt or unlock a dependent', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.repos[0].root, 'code.txt'), 'validated'); await prepare(f);
  await assert.rejects(runCheckpoint(f.file, { commit: async (root, message) => {
    await writeFile(path.join(root, 'code.txt'), 'hook changed'); git(root, ['add', '.']); git(root, ['commit', '-m', message]);
  } }), /Unrecognized checkpoint/);
  await assert.rejects(verifyReceipt(JSON.parse(await readFile(f.file)), f.repos), /Incomplete/);
});
test('real Git hook failure preserves a partial checkpoint and recovers after explicit remediation', async t => {
  const f = await fixture(t), root = f.repos[1].root;
  for (const repo of f.repos) await writeFile(path.join(repo.root, 'code.txt'), 'validated');
  const hook = path.join(root, '.git', 'hooks', 'pre-commit');
  await writeFile(hook, '#!/bin/sh\nexit 1\n'); await chmod(hook, 0o755);
  await prepare(f);
  await assert.rejects(runCheckpoint(f.file));
  assert.equal(git(f.repos[0].root, ['rev-list', '--count', 'HEAD']), '2');
  assert.equal(git(root, ['rev-list', '--count', 'HEAD']), '1');
  await rm(hook); // Explicit fixture remediation; the coordinator never disables hooks.
  await verifyReceipt(await runCheckpoint(f.file), f.repos);
});
test('a tree changed after package validation cannot be adopted as a new checkpoint target', async t => {
  const f = await fixture(t);
  const expected_tree = git(f.repos[0].root, ['rev-parse', 'HEAD^{tree}']);
  await writeFile(path.join(f.repos[0].root, 'code.txt'), 'unreviewed change');
  await assert.rejects(prepareCheckpoint(f.file, { attempt_id: 'attempt-1', slice_id: 'S-1', package_sha256: 'validated-package', repos: [{ ...f.repos[0], expected_tree }] }), /reviewed package tree/);
  assert.equal(git(f.repos[0].root, ['rev-list', '--count', 'HEAD']), '1');
});
