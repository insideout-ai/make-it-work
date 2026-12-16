import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { snapshotDeliveryRepo } from './delivery-scope.mjs';

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();

test('a base with no local branch is compared through its origin tracking ref', async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'delivery-scope-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, 'init', '-q', '-b', 'main'); git(root, 'config', 'user.name', 'Test'); git(root, 'config', 'user.email', 'test@example.invalid');
  await writeFile(path.join(root, 'source.txt'), 'baseline\n'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'baseline');
  await writeFile(path.join(root, 'release.txt'), 'release only\n'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'release');
  const release = git(root, 'rev-parse', 'HEAD');
  git(root, 'update-ref', 'refs/remotes/origin/release/1.2', release);
  git(root, 'switch', '-qc', 'feature/DEMO'); git(root, 'branch', '-f', 'main', 'HEAD~1');
  await writeFile(path.join(root, 'source.txt'), 'changed\n');

  const snapshot = await snapshotDeliveryRepo(root, 'release/1.2');
  assert.equal(snapshot.base, 'release/1.2', 'the saved base stays the branch name delivery targets');
  assert.equal(snapshot.base_sha, release);
  assert.equal(snapshot.merge_base, release);
  assert.deepEqual(snapshot.paths, ['source.txt'], 'release-only history is not part of this change');

  const local = await snapshotDeliveryRepo(root, 'main');
  assert.equal(local.base_sha, git(root, 'rev-parse', 'main'));
  assert.deepEqual(local.paths, ['release.txt', 'source.txt']);
  await assert.rejects(snapshotDeliveryRepo(root, 'absent'));
});
