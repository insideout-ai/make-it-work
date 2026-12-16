import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, chmod, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { snapshotDeliveryRepo } from './delivery-scope.mjs';

async function fixture(t) {
  const repo = await mkdtemp(path.join(os.tmpdir(), 'delivery-scope-'));
  t.after(() => rm(repo, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  git('init', '-b', 'main');
  git('config', 'user.email', 'test@example.test');
  git('config', 'user.name', 'Test');
  git('config', 'core.filemode', 'true');
  for (const [file, content] of Object.entries({ 'b.txt': 'before\n', 'd.bin': Buffer.from([0, 1]), 'f.sh': 'exit 0\n', 'h.txt': 'delete\n' })) {
    await writeFile(path.join(repo, file), content);
  }
  git('add', '.'); git('commit', '-m', 'base'); git('switch', '-c', 'feature');
  return { repo, git, capture: () => snapshotDeliveryRepo(repo, 'main') };
}

test('mixed tracked and new file diffs are byte-identical before staging, after staging and after committing', async t => {
  const { repo, git, capture } = await fixture(t);
  await writeFile(path.join(repo, 'b.txt'), 'after\n');
  await writeFile(path.join(repo, 'd.bin'), Buffer.from([0, 2]));
  await chmod(path.join(repo, 'f.sh'), 0o755);
  await rm(path.join(repo, 'h.txt'));
  for (const [file, content] of Object.entries({
    'a.txt': 'first\n', 'c.bin': Buffer.from([0, 3]), 'e-empty.txt': '',
    'g space.txt': 'space\n', 'i[glob]*.txt': 'literal\n', '-option.txt': 'option\n', 'j\nquoted.txt': 'newline\n',
  })) await writeFile(path.join(repo, file), content);
  const before = await capture();
  assert.deepEqual(before.paths, [...before.paths].sort());
  assert.match(before.diff.toString(), /GIT binary patch/);
  assert.match(before.diff.toString(), /old mode 100644\nnew mode 100755/);
  assert.match(before.diff.toString(), /deleted file mode/);
  git('add', '-A');
  const staged = await capture();
  git('commit', '-m', 'delivery');
  const committed = await capture();
  assert.notEqual(committed.head, before.head);
  for (const snapshot of [staged, committed]) {
    assert.deepEqual(snapshot.paths, before.paths);
    assert.deepEqual(snapshot.diff, before.diff);
    assert.equal(snapshot.diff_sha256, before.diff_sha256);
  }
  for (const [file, content] of [['b.txt', 'another edit\n'], ['c.bin', Buffer.from([0, 4])], ['e-empty.txt', 'now populated\n']]) {
    await writeFile(path.join(repo, file), content);
    assert.notEqual((await capture()).diff_sha256, committed.diff_sha256, file);
    git('restore', '--', file);
  }
  await chmod(path.join(repo, 'f.sh'), 0o644);
  assert.notEqual((await capture()).diff_sha256, committed.diff_sha256, 'mode-only edit');
});

test('restoring a file deleted in HEAD retains both patch pieces and reconstructs its base content', async t => {
  const { repo, git, capture } = await fixture(t);
  git('rm', 'b.txt'); git('commit', '-m', 'earlier deletion');
  await writeFile(path.join(repo, 'b.txt'), 'before\n');
  const snapshot = await capture();
  assert.deepEqual(snapshot.paths, ['b.txt']);
  assert.match(snapshot.diff.toString(), /deleted file mode/);
  assert.match(snapshot.diff.toString(), /new file mode/);
  // Reconstruct the published result from the base, as delivery does, using
  // only this temporary fixture's index.
  git('read-tree', 'main');
  execFileSync('git', ['-C', repo, 'apply', '--cached', '--binary', '-'], { input: snapshot.diff });
  assert.equal(git('write-tree'), git('rev-parse', 'main^{tree}'));
});
