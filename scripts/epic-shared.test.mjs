import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, realpath } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { sharedEpicFixture } from './test-support/shared-epic.mjs';
import { prepareBatch, startBatch, tickBatch } from './epic-batch.mjs';
import { batchOf, sharedBatchOptions, batchOptions } from './lib/epic-batch-state.mjs';
import { git } from './lib/epic-checkpoint.mjs';
import { prepareLaunch, runSession, resumeSharedSession, assertWorkerExited } from './epic-implementation.mjs';
import { setupShared, claimShared, checkSharedWorkspace, prepareChildScope } from './epic-shared.mjs';
import { initializeWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { executionInput } from './epic-execution.mjs';
import { completionHandoff } from './epic-execution.mjs';

const user = hash => ({ source: 'user', via: 'chat', reference: 'Run all slices on this shared checkout with local commits', approval_hash: hash });
async function approved(f, extra = {}) {
  const preview = await prepareBatch(f.root, f.run, { repos: f.repos, execution: 'shared-checkout', ...extra });
  await startBatch(f.root, f.run, user(preview.approval_hash), { platform: 'linux' });
  await tickBatch(f.root, f.run, preview.id);
  return batchOf((await f.show()).state);
}
test('approved multi-repo startup reuses one checkout set, normal workspace checks and inherited testing policy', async t => {
  const f = await sharedEpicFixture(t), batch = await approved(f);
  assert.equal(batch.workspace.repos.length, 2);
  for (const repo of batch.workspace.repos) {
    assert.equal(git(repo.root, ['symbolic-ref', '--short', 'HEAD']), repo.branch);
    assert.equal(git(repo.source_root, ['symbolic-ref', '--short', 'HEAD']), 'main');
  }
  const workspace = await setupShared((await f.show()).directory, batch);
  assert.deepEqual(workspace, batch.workspace);
  const p = await prepareLaunch({ root: f.root, run: f.run, input: { repos: f.repos, slice_id: 'S-1', mode: 'autopilot', batch_id: batch.id } });
  await f.apply({ type: 'implementation', operation: 'launch', data: { attempt_id: JSON.parse(await readFile(p.request)).attempt_id, batch_id: batch.id, approval: { reference: batch.approval.reference } } });
  let initialized;
  await runSession(p.request, { start: (_bin, argv, options) => {
    assert.equal(argv[0], '--print'); assert.ok(!argv.includes('--dangerously-skip-permissions'));
    const child = new EventEmitter();
    Promise.resolve().then(async () => {
      const request = JSON.parse(await readFile(p.request));
      initialized = await initializeWorkflow(request.artifact_root, { ticket: path.basename(request.slice, '.md'), autonomy: 'autopilot', repos: batch.workspace.repos.map(r => r.root),
        branch_guard: 'Approved Epic scope', epic_launch: JSON.parse(options.env.MIW_EPIC_LAUNCH), epic_execution: JSON.parse(options.env.MIW_EPIC_EXECUTION) });
      child.emit('exit', 0);
    }).catch(e => child.emit('error', e));
    return child;
  } });
  assert.ok(initialized, 'normal workflow initialization must succeed');
  assert.equal(initialized.fields.testing_scope, 'progression-only');
  assert.equal(JSON.parse(initialized.fields.workspace_contract).repos.length, 2);
  assert.equal(JSON.parse(initialized.fields.epic_execution).batch_id, batch.id);
  await assert.rejects(claimShared({ ...batch, id: 'another-epic' }), /Another Epic/);
  await writeFile(path.join(batch.workspace.repos[0].root, 'code.txt'), 'external');
  await assert.rejects(checkSharedWorkspace(batch), /Uncommitted/);
});
test('regression requires real user opt-in and survives the shared scope binding', async t => {
  const f = await sharedEpicFixture(t);
  await assert.rejects(prepareBatch(f.root, f.run, { repos: f.repos, execution: 'shared-checkout', testing: { mode: 'progression-and-regression', source: 'autopilot', via: 'policy', reason: 'guessed' } }), /explicit user/);
  const testing = { mode: 'progression-and-regression', source: 'user', via: 'chat', reason: 'User requested regression across the Epic' };
  const batch = await approved(f, { testing });
  assert.deepEqual(batch.shared.testing, testing);
  const p = await prepareLaunch({ root: f.root, run: f.run, input: { repos: f.repos, slice_id: 'S-1', mode: 'autopilot', batch_id: batch.id } });
  const request = JSON.parse(await readFile(p.request));
  await f.apply({ type: 'implementation', operation: 'launch', data: { attempt_id: request.attempt_id, batch_id: batch.id, approval: { reference: batch.approval.reference } } });
  await prepareChildScope({ ...request, request_file: p.request }, batch);
  await f.apply({ type: 'implementation', operation: 'claim', data: { attempt_id: request.attempt_id } });
  const initialized = await initializeWorkflow(request.artifact_root, { ticket: path.basename(request.slice, '.md'), autonomy: 'autopilot',
    repos: request.repos.map(r => r.root), branch_guard: 'Approved Epic scope',
    epic_execution: { ...request.execution, request: p.request, attempt_id: request.attempt_id, session_id: request.session_id } });
  assert.equal(initialized.fields.testing_scope, 'progression-and-regression');
  assert.equal(initialized.fields.testing_scope_source, 'user');
});
test('standalone execution ignores unrelated metadata, fails closed for explicit malformed bindings and keeps completion behavior', async t => {
  const f = await sharedEpicFixture(t), dir = f.repos[0].root;
  git(dir, ['switch', '-c', 'standalone']);
  assert.equal(executionInput({ ticket: 'standalone' }, { MIW_EPIC_EXECUTION: JSON.stringify({ ticket: 'other', version: 1 }) }), null);
  assert.equal(executionInput({ ticket: 'standalone' }, { MIW_EPIC_EXECUTION: 'null' }), null);
  assert.throws(() => executionInput({ ticket: 'standalone' }, { MIW_EPIC_EXECUTION: '{broken', MIW_EPIC_LAUNCH: JSON.stringify({ ticket: 'standalone' }) }), /Invalid required/);
  await assert.rejects(initializeWorkflow(dir, { ticket: 'INVALID', autonomy: 'autopilot', repos: [dir], base: 'main', branch_guard: 'Feature branch', epic_execution: { version: 99 } }), /Invalid required/);
  const normal = await initializeWorkflow(dir, { ticket: 'NORMAL', autonomy: 'autopilot', repos: [dir], base: 'main', branch_guard: 'Feature branch' });
  assert.equal(normal.fields.epic_execution, undefined);
  assert.equal(normal.fields.testing_scope, 'none');
  assert.deepEqual(await completionHandoff(normal.state), { defer_delivery: false });
  assert.equal(git(dir, ['rev-list', '--count', 'HEAD']), '1');
});
test('shared preview saves the exact local-commit question before approval and current checkout never switches branches', async t => {
  const f = await sharedEpicFixture(t);
  for (const repo of f.repos) git(repo.root, ['switch', '-c', 'existing-epic']);
  const p = await prepareBatch(f.root, f.run, { repos: f.repos, execution: 'shared-checkout', checkout: 'current' });
  const question = { type: 'question', scope: 'post-preparation', site: 'implementation-batch-choice', question: 'Approve this exact shared setup and local commits?', options: sharedBatchOptions };
  await assert.rejects(f.apply({ ...question, options: batchOptions }), /exact batch/);
  const saved = await f.apply(question);
  assert.equal(saved.state.status, 'Complete'); assert.equal(batchOf(saved.state).status, 'Prepared');
  assert.equal(batchOf(saved.state).workspace, undefined);
  await f.apply({ type: 'answer', pending_id: saved.state.pending.id, answer: sharedBatchOptions[0], reference: 'Actual setup approval' });
  await startBatch(f.root, f.run, user(p.approval_hash), { platform: 'linux' });
  await tickBatch(f.root, f.run, p.id);
  const batch = batchOf((await f.show()).state);
  assert.deepEqual(batch.workspace.repos.map(r => r.root), await Promise.all(f.repos.map(r => realpath(r.root))));
  for (const repo of f.repos) assert.equal(git(repo.root, ['symbolic-ref', '--short', 'HEAD']), 'existing-epic');
});
test('an exited unfinished worker pauses; explicit startup recovery reuses the reserved session and never advances a slice', async t => {
  const f = await sharedEpicFixture(t), batch = await approved(f);
  let request, file;
  const options = { reconcile: async () => ({ outcomes: [] }), launch: async (requestFile, approval) => {
    file = requestFile; request = JSON.parse(await readFile(file));
    await f.apply({ type: 'implementation', operation: 'launch', data: { attempt_id: request.attempt_id, batch_id: batch.id, approval: { reference: approval.reference } } });
    await f.apply({ type: 'implementation', operation: 'claim', data: { attempt_id: request.attempt_id } });
    await f.apply({ type: 'implementation', operation: 'exit', data: { attempt_id: request.attempt_id, code: 127 } });
    return { launched: true };
  } };
  await tickBatch(f.root, f.run, batch.id, options);
  assert.equal((await tickBatch(f.root, f.run, batch.id, options)).status, 'Paused');
  const answer = { source: 'user', via: 'chat', reference: 'Previous startup never created a Claude session; inspected and repaired CLI', previous_process_exited: true, session_exists: false, message: 'Retry the confirmed uncreated startup with the same reserved ID.' };
  assert.throws(() => assertWorkerExited({ worker_pid: process.pid }, answer), /still alive/);
  await assert.rejects(resumeSharedSession(file, { ...answer, previous_process_exited: false }), /previous process/);
  await resumeSharedSession(file, answer, { start: (_bin, argv) => {
    assert.equal(argv[argv.indexOf('--session-id') + 1], request.session_id);
    const child = new EventEmitter(); queueMicrotask(() => child.emit('exit', 0)); return child;
  } });
  assert.equal((await tickBatch(f.root, f.run, batch.id, options)).status, 'Paused');
  assert.equal((await f.show()).state.implementation_orchestration.attempts.length, 1);
});
