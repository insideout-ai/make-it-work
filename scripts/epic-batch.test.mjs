import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { initLegacyEpicRun } from './test-support/legacy-epic.mjs';
import { updateEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { prepareLaunch, launchSession } from './epic-implementation.mjs';
import { withLock } from './lib/artifacts.mjs';
import { artifactOutputJoin } from './lib/artifact-path.mjs';
import { applyBatch, batchBinding, batchOf, batchOptions, validateBatchLaunch } from './lib/epic-batch-state.mjs';
import { applyImplementation } from './lib/epic-implementation-state.mjs';
import { implementationActive, renderImplementations } from './epic-implementation-view.mjs';
import { prepareBatch, startBatch, tickBatch, cancelBatch, runBatch } from './epic-batch.mjs';
import { evolve } from './epic-workflow.mjs';

function stateFixture() {
  return { workflow: 'epic', status: 'Complete', phase: 'complete', created_at: 'epic-1', revision: 1,
    slices: ['S-1', 'S-2'].map(id => ({ id, content: id, preparation: 'Prepared', artifact: { hash: id }, hard: [], open_items: [] })),
    events: [], history: [], decisions: [], implementation_orchestration: { version: 1, attempts: [] } };
}
const repos = [{ root: '/repo', base: 'main', sha: 'abc', common: '/repo/.git' }];
const user = { source: 'user', via: 'question', reference: 'User chose batch Autopilot', approval_hash: 'preview' };
function preparedState() {
  const state = stateFixture();
  applyBatch(state, { operation: 'prepare', at: 'now', data: { id: 'batch-1', repos, slice_ids: ['S-1', 'S-2'], binding: batchBinding(state, repos), preview_hash: 'preview' } });
  return state;
}
function runningState() {
  const state = preparedState();
  applyBatch(state, { operation: 'start', at: 'later', data: { id: 'batch-1', ...user } });
  return state;
}
test('batch start requires real user provenance, matching scope and exact preview approval', () => {
  for (const change of [{ source: 'batch' }, { approval_hash: 'wrong' }, { reference: '' }]) {
    assert.throws(() => applyBatch(preparedState(), { operation: 'start', data: { id: 'batch-1', ...user, ...change } }));
  }
  const changed = preparedState(); changed.slices[0].content = 'different';
  assert.throws(() => applyBatch(changed, { operation: 'start', data: { id: 'batch-1', ...user } }), /stale/);
  const state = runningState();
  assert.equal(state.status, 'Complete'); assert.equal(batchOf(state).status, 'Running');
  assert.equal(implementationActive(state), true);
});
test('automatic launch authorization is constrained to the active batch, repositories, mode and slices', () => {
  const state = runningState();
  const request = { batch_id: 'batch-1', repos, mode: 'autopilot', slice_id: 'S-1' };
  const input = { batch_id: 'batch-1', reference: user.reference };
  validateBatchLaunch(state, request, input);
  for (const change of [{ mode: 'interactive' }, { repos: [] }, { slice_id: 'S-9' }, { batch_id: 'other' }]) {
    assert.throws(() => validateBatchLaunch(state, { ...request, ...change }, input), /approved scope/);
  }
  applyBatch(state, { operation: 'cancel', data: { id: 'batch-1', ...user } });
  assert.throws(() => validateBatchLaunch(state, request, input), /approved scope/);
});
test('launch transition rechecks cancellation under the controller lock', () => {
  const state = runningState();
  state.implementation_orchestration.attempts.push({ attempt_id: 'a', batch_id: 'batch-1', slice_id: 'S-1', mode: 'autopilot', repos, status: 'Prepared' });
  applyBatch(state, { operation: 'cancel', data: { id: 'batch-1', ...user } });
  assert.throws(() => applyImplementation(state, { operation: 'launch', data: { attempt_id: 'a', batch_id: 'batch-1', approval: { reference: user.reference } } }), /approved scope/);
});
test('waiting, paused, resume, completion and cancellation remain separate from preparation', () => {
  const state = runningState();
  const progress = (status, reason) => applyBatch(state, { operation: 'progress', data: { id: 'batch-1', status, reason } });
  progress('Waiting for input', 'Approve checkout');
  assert.match(renderImplementations(state), /Waiting for input/);
  assert.throws(() => progress('Complete', 'All slices implemented'), /Not all/);
  state.implementation_orchestration.batch.current_attempt = 'saved-attempt';
  progress('Paused', 'Prerequisite not delivered');
  assert.equal(batchOf(state).current_attempt, 'saved-attempt');
  assert.equal(implementationActive(state), false);
  applyBatch(state, { operation: 'resume', data: { id: 'batch-1', ...user } });
  applyBatch(state, { operation: 'pause', data: { id: 'batch-1', ...user } });
  assert.equal(batchOf(state).status, 'Paused');
  applyBatch(state, { operation: 'resume', data: { id: 'batch-1', ...user } });
  state.implementation_orchestration.attempts = state.slices.map(s => ({ slice_id: s.id, status: 'Complete' }));
  progress('Complete', 'All slices implemented');
  assert.equal(state.status, 'Complete');
  assert.match(renderImplementations(state), /All slices implemented/);
});
test('batch question uses exact choices and cannot be saved before its concrete preview', () => {
  const event = { id: 'question', type: 'question', scope: 'post-preparation', site: 'implementation-batch-choice', question: 'Start the displayed batch?', options: batchOptions };
  assert.throws(() => evolve(stateFixture(), event), /batch preview/);
  const state = preparedState();
  assert.throws(() => evolve(state, { ...event, options: ['Yes', 'No'] }), /exact batch/);
  const asked = evolve(state, event);
  assert.equal(asked.status, 'Complete');
  const answered = evolve(asked, { id: 'answer', type: 'answer', pending_id: asked.pending.id, answer: 'Not now', reference: 'User choice' });
  assert.equal(answered.pending, null); assert.equal(batchOf(answered).status, 'Prepared');
});

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-launch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, 'init', '-b', 'main'); git(root, 'config', 'user.email', 'test@example.invalid'); git(root, 'config', 'user.name', 'Test');
  await writeFile(path.join(root, 'source.txt'), 'original'); git(root, 'add', '.'); git(root, 'commit', '-m', 'initial');
  const f = await initLegacyEpicRun({ root, input: { title: 'Export orders', goal: 'Export records', architecture: 'skip', sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Export orders' }] } });
  let id = 0;
  const apply = e => updateEpicRun({ root, run: f.run, event: { id: `event-${++id}`, ...e } });
  await apply({ type: 'intake' });
  const shaped = await apply({ type: 'epic', input: { version: 1, title: 'Export orders', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export orders.' }, { id: 5, assessed: true, ready: true, content: 'Given records\nWhen exporting\nThen receive a file.' }] } });
  await apply({ type: 'accept', pending_id: shaped.state.pending.id, reference: 'User accepted epic.' });
  const slices = ['S-1', 'S-2', 'S-3'].map((id, i) => ({ id, title: `Export ${i}`, summary: 'Export records', content: 'Given records\nWhen exporting\nThen receive a file.', hard: i === 1 ? ['S-1'] : [], recommended: [], reasons: i === 1 ? { 'S-1': 'Uses exported data' } : {}, parallel: { suitability: 'candidate', reason: 'Separate outcome' } }));
  await apply({ type: 'slices', input: { version: 1, title: 'Export orders', goal: 'Export', approach: 'Functional', rationale: 'Useful outcomes', slices } });
  const prepare = (slice_id = 'S-1', extra = {}) => prepareLaunch({ root, run: f.run, input: { slice_id, repos: [{ root, base: 'main' }], ...extra } });
  return { ...f, root, apply, prepare, show: () => inspectEpicRun({ root, run: f.run }) };
}

const noReconcile = async () => ({ outcomes: [] });
async function start(f) {
  const preview = await prepareBatch(f.root, f.run, { repos: [{ root: f.root, base: 'main' }] });
  await startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash });
  return preview;
}
async function completeLatest(f, status = 'Complete') {
  const { state } = await f.show();
  const record = state.implementation_orchestration.attempts.at(-1);
  await f.apply({ type: 'implementation', operation: 'observe', data: { attempt_id: record.attempt_id,
    observation: { sequence: Date.now(), state: path.join(f.root, 'child-state.md'), run_id: record.attempt_id,
      status, phase: status === 'Complete' ? 'complete' : 'execute' } } });
}
test('coordinator runs independent slices here sequentially and pauses on saved input and undelivered prerequisites', async t => {
  const f = await fixture(t), preview = await start(f), launched = [], sessions = [];
  let active = 0;
  const launch = async (file, input) => {
    launched.push(JSON.parse(await readFile(file, 'utf8')).slice_id);
    return launchSession(file, input, { execute() { assert.fail('Batch must not open Terminal'); }, start(bin, argv, options) {
      assert.equal(bin, 'claude'); assert.equal(argv[0], '--print');
      assert.ok(!argv.includes('--dangerously-skip-permissions'));
      assert.equal(options.stdio, 'inherit');
      assert.equal(options.env.CLAUDECODE, undefined);
      assert.equal(active++, 0, 'only one worker may run at a time');
      sessions.push(argv[argv.indexOf('--session-id') + 1]);
      const child = new EventEmitter();
      queueMicrotask(() => { active--; child.emit('exit', 0); });
      return child;
    } });
  };
  const tick = () => tickBatch(f.root, f.run, preview.id, { reconcile: noReconcile, launch });
  // Recover a coordinator interrupted after reservation but before launch.
  await f.prepare('S-1', { mode: 'autopilot', batch_id: preview.id });
  await tick(); assert.deepEqual(launched, ['S-1']);
  // A worker exiting without a checkpoint never launches another slice.
  assert.equal((await tick()).status, 'Paused');
  await completeLatest(f, 'Paused');
  await startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash }, { resume: true });
  assert.equal((await tick()).status, 'Paused');
  assert.deepEqual(launched, ['S-1']);
  await completeLatest(f);
  await startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash }, { resume: true });
  await tick(); assert.deepEqual(launched, ['S-1', 'S-3']);
  await completeLatest(f);
  const paused = await tick(); assert.equal(paused.status, 'Paused');
  const state = (await f.show()).state;
  assert.equal(state.status, 'Complete');
  assert.match(batchOf(state).blockers.find(b => b.id === 'S-2').reason, /prerequisite|ENOENT/);
  assert.equal(state.implementation_orchestration.attempts.length, 2);
  assert.equal(new Set(sessions).size, 2, 'each slice has a fresh Claude session');
  await cancelBatch(f.root, f.run, user);
  assert.equal((await tick()).done, true);
});
test('changed base refuses reuse; fresh previews retain history and existing attempts', async t => {
  const f = await fixture(t), preview = await start(f);
  await writeFile(path.join(f.root, 'source.txt'), 'updated');
  git(f.root, 'add', 'source.txt'); git(f.root, 'commit', '-m', 'update base');
  assert.equal((await tickBatch(f.root, f.run, preview.id, { reconcile: noReconcile })).status, 'Paused');
  await assert.rejects(startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash }, { resume: true }), /Base moved/);
  await cancelBatch(f.root, f.run, user);
  const next = await prepareBatch(f.root, f.run, { repos: [{ root: f.root, base: 'main' }] });
  assert.notEqual(next.approval_hash, preview.approval_hash);
  assert.equal((await f.show()).state.implementation_orchestration.batch_history.length, 1);
});
test('coordinator lock rejects duplicates, obsolete commands and repeated start; failures pause future launches', async t => {
  const f = await fixture(t), preview = await start(f);
  await assert.rejects(startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash }), /stale/);
  await assert.rejects(runBatch(f.root, f.run, 'old'), /identity/);
  const { directory } = await f.show();
  await withLock(artifactOutputJoin(directory, 'implementation-batch-coordinator'), async () => {
    await assert.rejects(runBatch(f.root, f.run, preview.id), /locked/);
  });
  await assert.rejects(runBatch(f.root, f.run, preview.id, { tick: async () => { throw Error('Fixture failure'); } }), /Fixture failure/);
  assert.equal(batchOf((await f.show()).state).status, 'Paused');
});
test('run-here approval and resume return the coordinator command; changed artifacts pause execution', async t => {
  const f = await fixture(t);
  const preview = await prepareBatch(f.root, f.run, { repos: [{ root: f.root, base: 'main' }] });
  const result = await startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash });
  assert.equal(result.approved, true); assert.equal(result.started, false);
  assert.equal(result.batch_id, preview.id); assert.equal(result.command, preview.command);
  assert.match(result.instruction, /current session command tool/);
  assert.match(result.instruction, /has not started/);
  assert.equal(batchOf((await f.show()).state).status, 'Running');
  assert.equal((await f.show()).state.implementation_orchestration.attempts.length, 0);
  await f.apply({ type: 'implementation-batch', operation: 'pause', data: { ...user, id: preview.id } });
  const resumed = await startBatch(f.root, f.run, { ...user, approval_hash: preview.approval_hash }, { resume: true });
  assert.deepEqual(resumed, result);
  const snapshot = await f.show();
  const file = path.resolve(snapshot.directory, snapshot.state.slices[0].artifact.path);
  const changed = await readFile(file, 'utf8') + '\nUser edit preserved.\n';
  await writeFile(file, changed);
  await assert.rejects(runBatch(f.root, f.run, preview.id), /Changed artifact/);
  assert.equal(batchOf((await f.show()).state).status, 'Paused');
  assert.equal(await readFile(file, 'utf8'), changed);
});
