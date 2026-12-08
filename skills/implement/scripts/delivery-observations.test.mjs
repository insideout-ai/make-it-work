import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { inspectBase, baseLabel, aggregateChecks, observePullRequest } from './delivery-observations.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40);
const repo = { provider: 'github', name: 'service', owner: 'example', repo: 'service', branch: 'topic', base: 'release' };
const pr = { id: 7 };
const github = overrides => ({ number: 7, headRefName: 'topic', baseRefName: 'release', headRefOid: head, baseRefOid: base,
  mergeable: 'MERGEABLE', mergeStateStatus: 'CLEAN', statusCheckRollup: [], ...overrides });
const view = value => observePullRequest(repo, pr, head, { execute: (bin, args, options) => {
  assert.equal(bin, 'gh'); assert.deepEqual(args.slice(0, 3), ['pr', 'view', '7']); assert.ok(options.timeout <= 30_000);
  return JSON.stringify(value);
} });

test('follow-up GitHub reads accept advanced heads and merged receipts while retaining PR identity and missing-CI qualifications', async () => {
  const value = github({ headRefOid: base, state: 'MERGED', mergedAt: '2026-12-08T10:20:00Z',
    mergeCommit: { oid: 'c'.repeat(40) }, isCrossRepository: false, isDraft: false });
  const read = override => observePullRequest(repo, pr, head, { refresh: true, execute: () => JSON.stringify({ ...value, ...override }) });
  const result = await read({});
  assert.equal(result.head, base); assert.equal(result.lifecycle.status, 'merged');
  assert.equal(result.lifecycle.merge_commit, 'c'.repeat(40)); assert.equal(result.ci.status, 'none reported');
  assert.equal(result.mergeability.status, 'not-applicable');
  for (const override of [{ isCrossRepository: true }, { baseRefName: 'other' }, { headRefName: 'other' }, { number: 99 }, { mergeCommit: null }]) {
    assert.equal((await read(override)).lifecycle.status, 'unknown');
  }
  assert.equal((await read({ state: 'CLOSED' })).lifecycle.status, 'closed');
  assert.equal((await read({ state: 'OPEN', isDraft: true })).readiness, 'draft');
});

test('follow-up Bitbucket handles retained commit after source deletion and rejects a changing head or repository', async () => {
  const value = { id: 7, state: 'MERGED', source: { branch: { name: 'topic' }, commit: { hash: base }, repository: { full_name: 'example/service' } },
    destination: { branch: { name: 'release' }, commit: { hash: head }, repository: { full_name: 'example/service' } }, merge_commit: { hash: 'd'.repeat(40) } };
  const read = change => {
    let calls = 0;
    return observePullRequest({ ...repo, provider: 'bitbucket' }, pr, head, { refresh: true, request: async (method, url) => {
      assert.equal(method, 'GET');
      if (url.includes('/statuses')) return { values: [] };
      calls++; return change ? change(structuredClone(value), calls) : value;
    } });
  };
  const result = await read(); assert.equal(result.lifecycle.status, 'merged'); assert.equal(result.head, base);
  assert.equal(result.ci.status, 'none reported'); assert.equal(result.mergeability.status, 'not-applicable');
  assert.equal((await read((value, calls) => { if (calls > 1) value.source.commit.hash = head; return value; })).lifecycle.status, 'unknown');
  assert.equal((await read(value => { value.source.repository.full_name = 'other/service'; return value; })).lifecycle.status, 'unknown');
});
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

test('fresh remote ancestry detects non-main base movement without changing refs, index, FETCH_HEAD or worktree', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'delivery-base-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = path.join(root, 'source'), remote = path.join(root, 'remote.git'), local = path.join(root, 'local');
  await mkdir(source); git(root, 'init', '--bare', remote); git(source, 'init', '-b', 'release');
  git(source, 'config', 'user.name', 'Test'); git(source, 'config', 'user.email', 'test@example.test');
  await writeFile(path.join(source, 'code'), 'initial'); git(source, 'add', '.'); git(source, 'commit', '-qm', 'initial');
  git(source, 'remote', 'add', 'origin', remote); git(source, 'push', 'origin', 'release');
  git(root, 'clone', '-b', 'release', remote, local); git(local, 'switch', '-c', 'topic');
  const fetchHead = path.join(local, '.git', 'FETCH_HEAD');
  await writeFile(fetchHead, 'retain FETCH_HEAD exactly');
  const target = { path: local, base: 'release' };
  assert.equal(inspectBase(target).status, 'current');
  await writeFile(path.join(source, 'upstream'), 'one'); git(source, 'add', '.'); git(source, 'commit', '-qm', 'upstream'); git(source, 'push', 'origin', 'release');
  await writeFile(path.join(local, 'dirty'), 'keep me');
  const before = { refs: git(local, 'show-ref'), status: git(local, 'status', '--porcelain'), index: git(local, 'write-tree') };
  const observed = inspectBase(target);
  assert.equal(observed.status, 'behind'); assert.equal(observed.behind, 1);
  assert.equal(observed.base_sha, git(source, 'rev-parse', 'HEAD'));
  assert.notEqual(observed.base_sha, git(local, 'rev-parse', 'origin/release'));
  assert.deepEqual({ refs: git(local, 'show-ref'), status: git(local, 'status', '--porcelain'), index: git(local, 'write-tree') }, before);
  assert.equal(await readFile(fetchHead, 'utf8'), 'retain FETCH_HEAD exactly');
  assert.equal(baseLabel(observed), 'Behind base by 1 commit(s)');
  assert.equal(inspectBase({ ...target, base: 'missing' }).status, 'unknown');
  // Divergence remains behind even when the feature has its own commits.
  git(local, 'config', 'user.name', 'Test'); git(local, 'config', 'user.email', 'test@example.test');
  git(local, 'add', 'dirty'); git(local, 'commit', '-qm', 'feature');
  assert.equal(inspectBase(target).behind, 1);
  assert.equal(inspectBase(target, { head: observed.head }).head, observed.head, 'Post-PR ancestry stays bound to the published commit if the checkout moves');
  const shallow = path.join(root, 'shallow');
  git(root, 'clone', '--depth=1', '-b', 'release', `file://${remote}`, shallow);
  assert.match(inspectBase({ path: shallow, base: 'release' }).reason, /Shallow/);
});

test('base inspection has a shared timeout, suppresses raw errors and disables ref-writing fetch options', () => {
  const calls = [];
  const execute = (bin, args, options) => {
    calls.push(args); assert.ok(options.timeout > 0 && options.timeout <= 100);
    if (args.includes('rev-parse') && args.includes('HEAD')) return head;
    if (args.includes('ls-remote')) return `${base}\trefs/heads/release`;
    if (args.includes('fetch')) { assert.ok(args.includes('--no-write-fetch-head')); assert.ok(args.includes('--refmap=')); throw new Error('PRIVATE_TOKEN'); }
    return '';
  };
  const result = inspectBase({ path: '/fixture', base: 'release' }, { timeout: 100, execute });
  assert.equal(result.status, 'unknown'); assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN/);
  assert.ok(calls.some(args => args.includes('fetch')));
  assert.equal(inspectBase({ path: '/fixture', base: 'release' }, { timeout: 0, execute }).status, 'unknown');
});

test('GitHub snapshot distinguishes CI outcomes, conflicts, restrictions and missing results', async () => {
  assert.equal((await view(github())).ci.status, 'none reported');
  assert.equal((await view(github({ statusCheckRollup: null }))).ci.status, 'unknown');
  for (const [conclusion, expected] of [['SUCCESS', 'passing'], ['FAILURE', 'failing'], ['CANCELLED', 'failing'], ['SKIPPED', 'none reported']]) {
    const result = await view(github({ statusCheckRollup: [{ __typename: 'CheckRun', name: 'build', status: 'COMPLETED', conclusion }] }));
    assert.equal(result.ci.status, expected); assert.equal(result.ci.checks.length, 1);
  }
  assert.equal((await view(github({ statusCheckRollup: [{ __typename: 'StatusContext', context: 'build', state: 'PENDING' }] }))).ci.status, 'pending');
  assert.equal((await view(github({ mergeable: 'CONFLICTING', mergeStateStatus: 'DIRTY' }))).mergeability.status, 'conflicting');
  assert.equal((await view(github({ mergeStateStatus: 'BLOCKED' }))).mergeability.status, 'blocked');
  assert.equal((await view(github({ mergeStateStatus: 'UNSTABLE' }))).mergeability.status, 'mergeable', 'A non-passing check is distinct from provider merge restrictions');
  assert.equal((await view(github({ mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }))).mergeability.status, 'unknown');
  for (const override of [{ headRefOid: base }, { baseRefName: 'main' }, { number: 8 }, { baseRefOid: null }]) {
    const result = await view(github(override)); assert.equal(result.ci.status, 'unknown'); assert.equal(result.mergeability.status, 'unknown');
  }
  assert.equal((await view(github({ statusCheckRollup: Array.from({length: 100}, () => ({__typename: 'StatusContext', state: 'SUCCESS'})) }))).ci.status, 'unknown');
  const failed = await observePullRequest(repo, pr, head, { execute() { throw new Error('PRIVATE_TOKEN'); } });
  assert.equal(failed.ci.status, 'unknown'); assert.doesNotMatch(JSON.stringify(failed), /PRIVATE_TOKEN/);
  assert.equal(aggregateChecks([{ status: 'passing' }, { status: 'pending' }]).status, 'pending');
});

function bitbucketRequest({ statuses = [{ state: 'SUCCESSFUL', name: 'build' }], checks = [{ type: 'git_mergeability_check', status: 'PASSED', blocking: false }], fail, next, changeHead = false } = {}) {
  let reads = 0;
  return async (method, url, body, options) => {
    assert.equal(method, 'GET'); assert.equal(body, undefined); assert.equal(options.redirect, 'error'); assert.ok(options.signal);
    if (url.includes('/statuses')) { if (fail === 'ci') throw new Error('PRIVATE_TOKEN'); return { values: statuses, ...(next ? { next } : {}) }; }
    if (url.includes('/mergeability/checks')) { if (fail === 'merge') throw new Error('HTTP 404 PRIVATE_TOKEN'); return { values: checks }; }
    reads++;
    return { id: 7, source: { branch: { name: 'topic' }, commit: { hash: changeHead && reads > 1 ? base : head } }, destination: { branch: { name: 'release' }, commit: { hash: base } } };
  };
}
const bb = options => observePullRequest({ ...repo, provider: 'bitbucket' }, pr, head, { request: bitbucketRequest(options) });
test('Bitbucket observations are read-only, preserve independent failures, and reject changing identities and incomplete pages', async () => {
  assert.equal((await bb()).ci.status, 'passing');
  assert.equal((await bb()).mergeability.status, 'mergeable');
  assert.equal((await bb({ statuses: [{ state: 'FAILED' }, { state: 'INPROGRESS' }] })).ci.status, 'failing');
  assert.equal((await bb({ statuses: [{ state: 'INPROGRESS' }] })).ci.status, 'pending');
  assert.equal((await bb({ statuses: [] })).ci.status, 'none reported');
  assert.equal((await bb({ checks: [{ type: 'git_mergeability_check', status: 'FAILED', blocking: true }] })).mergeability.status, 'blocked');
  const unsupported = await bb({ fail: 'merge' });
  assert.equal(unsupported.ci.status, 'passing'); assert.equal(unsupported.mergeability.status, 'unknown');
  assert.doesNotMatch(JSON.stringify(unsupported), /PRIVATE_TOKEN/);
  assert.equal((await bb({ fail: 'ci' })).mergeability.status, 'mergeable');
  assert.equal((await bb({ changeHead: true })).ci.status, 'unknown');
  assert.equal((await bb({ next: 'https://attacker.example/steal' })).ci.status, 'unknown');
  assert.equal((await bb({ next: 'https://api.bitbucket.org/2.0/repositories/example/service/pullrequests/7/statuses?page=2' })).ci.status, 'unknown');
});


test('provider deadlines yield explicit unknown results without leaking request failures', async () => {
  const result = await observePullRequest({ ...repo, provider: 'bitbucket' }, pr, head, {
    timeout: 10,
    request: async (method, url, body, { signal }) => new Promise((resolve, reject) => {
      const abort = () => reject(Object.assign(new Error('PRIVATE_TOKEN'), { name: 'AbortError' }));
      if (signal.aborted) abort(); else signal.addEventListener('abort', abort, { once: true });
      // Keep the event loop alive while AbortSignal's unref'ed deadline fires.
      const timer = setTimeout(resolve, 100);
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    }),
  });
  assert.equal(result.ci.status, 'unknown'); assert.match(result.ci.reason, /timed out/);
  assert.doesNotMatch(JSON.stringify(result), /PRIVATE_TOKEN/);
});
