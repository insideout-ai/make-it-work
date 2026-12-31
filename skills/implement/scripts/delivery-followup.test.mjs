import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { captureFollowup } from './delivery-followup.mjs';
import { deliveryPaths, readDelivery } from './delivery-progress.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const git = (repo, ...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'followup-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = path.join(root, 'repo'), remote = path.join(root, 'remote.git');
  await mkdir(repo); git(root, 'init', '--bare', remote); git(repo, 'init', '-b', 'main');
  git(repo, 'config', 'user.name', 'Test'); git(repo, 'config', 'user.email', 'test@example.invalid');
  await writeFile(path.join(repo, 'code'), 'baseline'); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'baseline');
  git(repo, 'remote', 'add', 'origin', remote); git(repo, 'push', 'origin', 'main'); git(repo, 'switch', '-c', 'feature');
  const head = git(repo, 'rev-parse', 'HEAD'), tree = git(repo, 'rev-parse', 'HEAD^{tree}');
  const plan = { version: 1, ticket: 'DEMO', repos: [{ name: 'service', provider: 'github', owner: 'example', repo: 'service',
    path: repo, base: 'main', branch: 'feature', target_tree: tree }] };
  const progress = { version: 1, ticket: 'DEMO', status: 'delivered', plan_sha256: hash(plan), repos: { service: {
    commit: head, pushed: head, pr: { id: 25, url: 'https://github.com/example/service/pull/25', status: 'ready' } } },
    observations: { service: { post_pr: { head, observed_at: '2026-01-01T00:00:00Z', mergeability: { status: 'conflicting' } } } } };
  const files = deliveryPaths(root, 'DEMO'); await mkdir(path.dirname(files.plan), { recursive: true });
  await writeFile(files.plan, JSON.stringify(plan)); await writeFile(files.journal, JSON.stringify(progress));
  const context = { files, state: { fields: { ticket: 'DEMO' } } };
  return { root, repo, head, tree, plan, progress, files, context };
}

test('refresh follows conflict, local alignment, provider push and merge without rewriting execution evidence or Git state', async t => {
  const f = await fixture(t);
  const fetchHead = path.join(f.repo, '.git/FETCH_HEAD');
  await writeFile(fetchHead, 'Preserve FETCH_HEAD exactly');
  let providerHead = f.head, state = 'open';
  const observe = async () => ({ observed_at: '2026-01-01T00:00:00Z', head: providerHead, lifecycle: { status: state, merge_commit: state === 'merged' ? 'f'.repeat(40) : null },
    ci: { status: 'none reported' }, mergeability: { status: providerHead === f.head ? 'conflicting' : 'mergeable' } });
  const originalPlan = await readFile(f.files.plan), receipts = await readFile(f.files.journal);
  const capture = async () => {
    const before = { refs: git(f.repo, 'show-ref'), status: git(f.repo, 'status', '--porcelain'), index: await readFile(path.join(f.repo, '.git/index')) };
    const result = await captureFollowup(f.context, { observe });
    assert.equal(result.repos.service.snapshots.at(-1).observed_at, '2026-01-01T00:00:00Z');
    assert.equal(git(f.repo, 'show-ref'), before.refs); assert.equal(git(f.repo, 'status', '--porcelain'), before.status);
    assert.deepEqual(await readFile(path.join(f.repo, '.git/index')), before.index);
    assert.equal(await readFile(fetchHead, 'utf8'), 'Preserve FETCH_HEAD exactly');
    assert.deepEqual(await readFile(f.files.plan), originalPlan); assert.deepEqual(await readFile(f.files.journal), receipts);
    await writeFile(f.files.followup, JSON.stringify(result)); return result.repos.service.snapshots.at(-1);
  };
  assert.equal((await capture()).review, 'original');
  const aligned = git(f.repo, 'commit-tree', f.tree, '-p', f.head, '-m', 'alignment');
  git(f.repo, 'merge', '--ff-only', aligned);
  git(f.repo, 'push', 'origin', `${aligned}:refs/heads/main`);
  let result = await capture(); assert.equal(result.review, 'changed'); assert.equal(result.head, f.head); assert.equal(result.local.head, aligned);
  assert.equal(result.base.status, 'behind'); assert.equal(result.local_base.status, 'current');
  providerHead = aligned; result = await capture(); assert.equal(result.head, aligned); assert.equal(result.mergeability.status, 'mergeable');
  assert.equal(result.base.status, 'current');
  state = 'merged'; result = await capture(); assert.equal(result.base.status, 'not-applicable');
  const summary = await readDelivery(f.root, 'DEMO'); assert.equal(summary.status, 'delivered'); assert.equal(summary.lifecycle, 'merged');
  assert.equal(summary.repos[0].commit, f.head); assert.equal(summary.repos[0].followups.length, 4);
  const saved = JSON.parse(await readFile(f.files.followup)); saved.plan_sha256 = 'tampered';
  await writeFile(f.files.followup, JSON.stringify(saved));
  assert.match((await readDelivery(f.root, 'DEMO')).followupError, /unavailable/);
  await assert.rejects(captureFollowup(f.context, { observe }), /do not match/);
});

test('failed provider refresh records unknown without replacing the last successful observation; active publication is refused', async t => {
  const f = await fixture(t);
  let result = await captureFollowup(f.context, { observe: async () => ({ head: f.head, lifecycle: { status: 'open' } }) });
  await writeFile(f.files.followup, JSON.stringify(result));
  result = await captureFollowup(f.context, { observe: async () => ({ lifecycle: { status: 'unknown', reason: 'Unavailable.' }, ci: { status: 'unknown' } }) });
  assert.equal(result.repos.service.snapshots.length, 2); assert.equal(result.repos.service.snapshots[0].lifecycle.status, 'open');
  assert.equal(result.repos.service.snapshots[1].review, 'unknown');
  await writeFile(f.files.journal, JSON.stringify({ ...f.progress, status: 'running' }));
  await assert.rejects(captureFollowup(f.context), /active/);
});

test('refresh refuses partial delivery and redirected follow-up artifacts', async t => {
  const f = await fixture(t);
  await writeFile(f.files.journal, JSON.stringify({ ...f.progress, status: 'partial' }));
  await assert.rejects(captureFollowup(f.context), /partial-delivery recovery/);
  await writeFile(f.files.journal, JSON.stringify(f.progress));
  const outside = path.join(f.root, 'outside.json'); await writeFile(outside, 'Private invalid JSON');
  await symlink(outside, f.files.followup);
  await assert.rejects(captureFollowup(f.context), /leaves the run directory/);
});

test('refresh CLI honors the execution lock, saves merged observations and preserves original artifacts', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'refresh-cli-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const plugin = process.cwd();
  execFileSync('bash', [path.join(plugin, 'evals/implement/delivery-prepare/fixture.sh')], { cwd: root, stdio: 'pipe' });
  const state = path.join(root, 'make-it-work/DEMO/DEMO-state.md'), files = deliveryPaths(root, 'DEMO');
  const cli = path.join(plugin, 'skills/implement/scripts/deliver.mjs');
  const env = { ...process.env, ...JSON.parse(await readFile(path.join(root, '.claude/settings.local.json'))).env };
  execFileSync(process.execPath, [cli, 'prepare', '--root', root, '--state', state], { env, stdio: 'pipe' });
  const plan = JSON.parse(await readFile(files.plan)), repo = plan.repos[0], head = git(root, 'rev-parse', 'HEAD');
  const progress = { version: 1, ticket: 'DEMO', status: 'delivered', plan_sha256: hash(plan), repos: {
    [repo.name]: { commit: head, pushed: head, pr: { id: 25, url: 'https://github.com/example/delivery-fixture/pull/25' } } } };
  await writeFile(files.journal, JSON.stringify(progress));
  const before = await Promise.all([files.plan, files.journal, state].map(file => readFile(file)));
  const gh = path.join(env.PATH.split(path.delimiter)[0], 'gh');
  await writeFile(gh, '#!/bin/sh\nif [ "$1 $2" != "pr view" ]; then exit 91; fi\ncat <<\'JSON\'\n' + JSON.stringify({
    number: 25, headRefName: repo.branch, baseRefName: repo.base, headRefOid: head, baseRefOid: head,
    state: 'MERGED', mergeCommit: { oid: head }, mergedAt: '2026-12-08T10:20:00Z', isCrossRepository: false,
    statusCheckRollup: [], mergeable: 'UNKNOWN', mergeStateStatus: 'UNKNOWN' }) + '\nJSON\n');
  const run = () => spawnSync(process.execPath, [cli, 'refresh', '--root', root, '--state', state], { env, encoding: 'utf8' });
  await writeFile(files.lock, 'busy');
  assert.match(run().stderr, /already running or interrupted/); await rm(files.lock);
  const result = run(); assert.equal(result.status, 0, result.stderr);
  assert.equal((await readDelivery(root, 'DEMO')).lifecycle, 'merged');
  // Status must read saved observations without requiring provider access.
  await writeFile(gh, '#!/bin/sh\nexit 91\n');
  const status = JSON.parse(execFileSync(process.execPath, [cli, 'status', '--root', root, '--state', state], { env, encoding: 'utf8' }));
  assert.equal(status.followup.lifecycle, 'merged'); assert.deepEqual(status.repos, progress.repos);
  const dashboard = await readFile(state.replace('-state.md', '-status.html'), 'utf8');
  const deliverySummary = dashboard.match(/<dt>Delivery<\/dt><dd>(.*?)<\/dd>/)?.[1];
  assert.match(deliverySummary, /^Pull requests merged\./);
  assert.match(deliverySummary, /href="https:\/\/github.com\/example\/delivery-fixture\/pull\/25"/);
  const after = await Promise.all([files.plan, files.journal, state].map(file => readFile(file)));
  assert.deepEqual(after, before);
});
