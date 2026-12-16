import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { baseRevision, normalizeBaseInput, resolveBaseRevision } from './base-ref.mjs';

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();

// main exists locally and on the remote; release exists only as a tracking ref.
async function fixture(t) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'base-ref-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, 'init', '-q', '-b', 'main'); git(root, 'config', 'user.name', 'Test'); git(root, 'config', 'user.email', 'test@example.invalid');
  await writeFile(path.join(root, 'source.txt'), 'baseline\n'); git(root, 'add', '.'); git(root, 'commit', '-qm', 'baseline');
  const main = git(root, 'rev-parse', 'HEAD');
  git(root, 'update-ref', 'refs/remotes/origin/main', main);
  await writeFile(path.join(root, 'source.txt'), 'release\n'); git(root, 'commit', '-qam', 'release');
  const release = git(root, 'rev-parse', 'HEAD');
  git(root, 'update-ref', 'refs/remotes/origin/release/1.2', release);
  git(root, 'reset', '-q', '--hard', main);
  return { root, main, release };
}

test('a local base branch resolves exactly as before', async t => {
  const { root, main } = await fixture(t);
  assert.deepEqual(resolveBaseRevision(root, 'main'), { sha: main, ref: 'main' });
  assert.equal(baseRevision(root, 'main'), 'main');
  assert.deepEqual(normalizeBaseInput(root, 'main'), { base: 'main' });
});

test('a base that exists only on the remote resolves through its tracking ref', async t => {
  const { root, release } = await fixture(t);
  assert.deepEqual(resolveBaseRevision(root, 'release/1.2'), { sha: release, ref: 'origin/release/1.2' });
  assert.equal(baseRevision(root, 'release/1.2'), 'refs/remotes/origin/release/1.2');
  assert.equal(git(root, 'rev-parse', `${baseRevision(root, 'release/1.2')}^{commit}`), release);
});

test('a remote-tracking ref supplied as the base is recorded as its branch name', async t => {
  const { root } = await fixture(t);
  assert.deepEqual(normalizeBaseInput(root, 'origin/release/1.2'), { base: 'release/1.2', rewritten_from: 'origin/release/1.2' });
  assert.deepEqual(normalizeBaseInput(root, 'origin/main'), { base: 'main', rewritten_from: 'origin/main' });
});

test('a real local branch whose name starts with origin/ is left alone', async t => {
  const { root, main } = await fixture(t);
  git(root, 'branch', 'origin/release/1.2', main);
  assert.deepEqual(normalizeBaseInput(root, 'origin/release/1.2'), { base: 'origin/release/1.2' });
  assert.deepEqual(resolveBaseRevision(root, 'origin/release/1.2'), { sha: main, ref: 'origin/release/1.2' });
});

test('names that are neither a branch nor a tracking ref are not rewritten and do not resolve', async t => {
  const { root } = await fixture(t);
  assert.deepEqual(normalizeBaseInput(root, 'origin/absent'), { base: 'origin/absent' });
  assert.deepEqual(normalizeBaseInput(root, 'absent'), { base: 'absent' });
  assert.throws(() => resolveBaseRevision(root, 'absent'), /absent/);
  assert.throws(() => baseRevision(root, 'absent'), /absent/);
});
