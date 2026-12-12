import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import path from 'node:path';
import { sharedEpicFixture } from './test-support/shared-epic.mjs';
import { prepareBatch, startBatch, tickBatch } from './epic-batch.mjs';
import { batchOf } from './lib/epic-batch-state.mjs';
import { git } from './lib/epic-checkpoint.mjs';
import { digest } from './lib/artifacts.mjs';
import { snapshotDeliveryRepo } from './lib/delivery-scope.mjs';
import { prepareChildScope } from './epic-shared.mjs';
import { initializeWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { implementArtifactJoin } from './lib/implement-layout.mjs';
import { prepareFinalization, saveFinalInventory, runFinalCheck, saveFinalResult, finalizeShared } from './epic-finalization.mjs';
import { checkEligibility } from './epic-implementation.mjs';
import { completionHandoff } from './epic-execution.mjs';
import { checkpointPostImplement } from '../skills/implement/scripts/post-implement.mjs';
import { withLock } from './lib/artifacts.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { setTimeout as delay } from 'node:timers/promises';
import { captureEpicEvidence } from './epic-evidence.mjs';
import { launchSession } from './epic-implementation.mjs';

test('evidence projection overlapping the first slice launch preserves both updates and starts one worker', async t => {
  const f = await sharedEpicFixture(t);
  const state = (await f.show()).state;
  state.evidence_version = 1; state.evidence_history = [];
  await writeFile(artifactJoin(f.directory, 'state.json'), JSON.stringify(state));
  const preview = await prepareBatch(f.root, f.run, { execution: 'shared-checkout', repos: f.repos });
  await startBatch(f.root, f.run, { source: 'user', via: 'chat', reference: 'Approve shared startup', approval_hash: preview.approval_hash });
  await tickBatch(f.root, f.run, preview.id);
  let workers = 0;
  const options = { reconcile: async () => ({ outcomes: [] }), launch: async (file, approval) => {
    return launchSession(file, approval, { execute() { assert.fail('Shared batch must not open Terminal'); }, start: (bin, argv, options) => {
      assert.equal(bin, 'claude'); assert.equal(argv[0], '--print');
      assert.equal(options.stdio, 'inherit');
      assert.ok(!argv.includes('--dangerously-skip-permissions'));
      workers++;
      const child = new EventEmitter();
      queueMicrotask(() => child.emit('exit', 0));
      return child;
    } });
  } };
  let concurrent;
  await withLock(artifactJoin(f.directory, 'state.json'), async () => {
    concurrent = Promise.all([
      captureEpicEvidence({ root: f.root, run: f.run, enabled: false, archive: async () => ({ status: 'unavailable', reason: 'Controlled fixture has no transcript' }) }),
      tickBatch(f.root, f.run, preview.id, options),
    ]);
    await delay(150);
  });
  const [evidence, launched] = await concurrent;
  assert.equal(evidence.cost.status, 'disabled');
  assert.equal(launched.status, 'Running');
  const saved = (await f.show()).state;
  assert.equal(saved.evidence_history.length, 1);
  assert.equal(saved.evidence_history[0].cost.status, 'disabled');
  assert.equal(saved.implementation_orchestration.attempts.length, 1);
  assert.ok(saved.events.some(e => e.id === `evidence-${evidence.stateHash}-complete`));
  assert.equal((await tickBatch(f.root, f.run, preview.id, options)).status, 'Paused');
  assert.equal(workers, 1);
});

test('two dependent slices checkpoint two repos and independently validate the combined tree without origin', async t => {
  const f = await sharedEpicFixture(t), packageChecks = [], launched = [];
  const preview = await prepareBatch(f.root, f.run, { execution: 'shared-checkout', repos: f.repos });
  await startBatch(f.root, f.run, { source: 'user', via: 'chat', reference: 'Approve these shared worktrees and local checkpoint commits', approval_hash: preview.approval_hash });
  const launch = async (file, approval) => {
    const request = JSON.parse(await readFile(file)), batch = batchOf((await f.show()).state);
    launched.push(request.slice_id);
    await f.apply({ type: 'implementation', operation: 'launch', data: { attempt_id: request.attempt_id, batch_id: batch.id, approval: { reference: approval.reference } } });
    await prepareChildScope({ ...request, request_file: file }, batch);
    await f.apply({ type: 'implementation', operation: 'claim', data: { attempt_id: request.attempt_id } });
    const initialized = await initializeWorkflow(request.artifact_root, { ticket: path.basename(request.slice, '.md'), autonomy: 'autopilot', repos: request.repos.map(r => r.root), branch_guard: 'Approved Epic scope',
      epic_launch: { request: file, attempt_id: request.attempt_id, session_id: request.session_id },
      epic_execution: { ...request.execution, request: file, attempt_id: request.attempt_id, session_id: request.session_id } });
    for (const repo of batch.workspace.repos) {
      if (request.slice_id === 'S-2') assert.equal(await readFile(path.join(repo.root, 'code.txt'), 'utf8'), 'slice one');
      await writeFile(path.join(repo.root, 'code.txt'), request.slice_id === 'S-1' ? 'slice one' : 'slice two');
    }
    // Controlled stage results isolate orchestration. Normal completion/package
    // gate behavior is covered by the unchanged controller/package test suites.
    await writeFile(initialized.state, (await readFile(initialized.state, 'utf8')).replace(/^status: .*$/m, 'status: Complete').replace(/^phase: .*$/m, 'phase: complete'));
    const pkgFile = implementArtifactJoin(path.dirname(initialized.state), `${initialized.fields.ticket}-final-package.json`);
    const pkg = { ticket: initialized.fields.ticket, draft: { commit_message: `feat: ${request.slice_id}` }, validation: { testing_scope: 'progression-only', result: 'pass' },
      acceptance: [{ criterion: 'Both services changed', scenario: 'Combined service behavior', status: 'automated', note: 'Original worker result' }],
      validation_notes: ['Regression was not requested.'], evidence: {}, repos: await Promise.all(batch.workspace.repos.map(async r => {
        const { diff, ...snapshot } = await snapshotDeliveryRepo(r.root, r.base, { name: r.id });
        const file = path.join('reports', `controlled-${r.id}.diff`);
        await writeFile(path.join(path.dirname(initialized.state), file), diff);
        return { ...snapshot, diff_file: file };
      })) };
    await writeFile(pkgFile, JSON.stringify(pkg));
    await f.apply({ type: 'implementation', operation: 'observe', data: { attempt_id: request.attempt_id, observation: {
      state: initialized.state, run_id: initialized.fields.start_time, status: 'Complete', phase: 'complete', sequence: Date.now(), package: pkgFile } } });
    await assert.rejects(completionHandoff(initialized.state, { checkPackage: async () => ({ sha256: digest(JSON.stringify(pkg)) }) }), /Settle/);
    await checkpointPostImplement(request.artifact_root, initialized.state, 'skip', { status: 'absent' });
    assert.equal((await completionHandoff(initialized.state, { checkPackage: async () => ({ sha256: digest(JSON.stringify(pkg)) }) })).defer_delivery, true);
    await f.apply({ type: 'implementation', operation: 'exit', data: { attempt_id: request.attempt_id, code: 0 } });
    return { launched: true };
  };
  let finalWorkerRuns = 0;
  const finalize = (root, run, batch) => finalizeShared(root, run, batch, { start: (_bin, argv) => {
    assert.equal(argv[0], '--print'); finalWorkerRuns++;
    const child = new EventEmitter();
    Promise.resolve().then(async () => {
      const c = await prepareFinalization(root, run), ids = c.target.requirements.map(r => r.id);
      const command = `node -e "process.exit(require('fs').readFileSync('code.txt','utf8') === 'slice two' ? 0 : 1)"`;
      await assert.rejects(saveFinalInventory(root, run, { binding: c.binding, commands: [], manual: ids.map(id => ({ id, procedure: 'Look at it' })) }), /manual checks/);
      const inventory = await saveFinalInventory(root, run, { binding: c.binding, commands: c.target.repos.map(r => ({ root: r.path, command, scope: 'progression-only', scenarios: ids, evidence: 'The inline command checks only the Epic behavior in code.txt.' })), manual: [] });
      const report = 'Verdict: CLEAN\n\nBoth complete diffs and the cross-service contract were reviewed.\n';
      await writeFile(c.files.review, report);
      const result = { binding: c.binding, outcome: 'clean', review_report: c.files.review, review_scope: c.target.repos.map(r => ({ repo: r.name, scope: 'branch', base: r.base, paths: r.paths })),
        manual: [], ui_verification: { status: 'not-applicable', note: 'This fixture changes text files only.' }, validation_notes: [], draft: { pr_title: 'Combined service changes', pr_description: 'Both slices; progression checks passed. Regression not requested.' } };
      await assert.rejects(saveFinalResult(root, run, result), /has not passed/);
      for (const check of inventory.inventory.commands) assert.equal((await runFinalCheck(root, run, { binding: c.binding, id: check.id })).result, 'pass');
      await saveFinalResult(root, run, result);
      child.emit('exit', 0);
    }).catch(error => { child.emit('error', error); });
    return child;
  } });
  const tick = () => tickBatch(f.root, f.run, preview.id, { reconcile: async () => ({ outcomes: [] }), launch, finalize,
    checkPackage: async (_root, state) => {
      packageChecks.push(state);
      const attempt = (await f.show()).state.implementation_orchestration.attempts.find(a => a.state === state);
      return { sha256: digest(JSON.stringify(JSON.parse(await readFile(attempt.observation.package)))) };
    } });
  for (let i = 0; i < 8; i++) { const result = await tick(); if (result.done) { assert.equal(result.status, 'Complete', result.reason); break; } }
  const state = (await f.show()).state, batch = batchOf(state);
  assert.equal(batch.status, 'Complete', batch.reason);
  assert.deepEqual(launched, ['S-1', 'S-2']); assert.equal(packageChecks.length, 2); assert.equal(finalWorkerRuns, 1);
  assert.equal(Object.keys(batch.checkpoints).length, 2);
  assert.match(await readFile(batch.finalization.package, 'utf8'), /Regression testing not requested; not run/);
  for (const repo of batch.workspace.repos) {
    assert.equal(git(repo.root, ['rev-list', '--count', 'HEAD']), '3');
    assert.equal(git(repo.source_root, ['symbolic-ref', '--short', 'HEAD']), 'main');
    assert.equal(git(repo.source_root, ['rev-list', '--count', 'HEAD']), '1');
    assert.equal(git(repo.root, ['remote']), '');
  }
  const target = await prepareFinalization(f.root, f.run), original = await readFile(target.files.result, 'utf8');
  const incomplete = JSON.parse(original); incomplete.checks.results = {};
  await writeFile(target.files.result, JSON.stringify(incomplete));
  await assert.rejects(finalizeShared(f.root, f.run, batch, { start: () => assert.fail('do not duplicate finalization') }), /check receipts changed/);
  await writeFile(target.files.result, original);
  // Legacy eligibility is deliberately unchanged: local receipts do not act as delivery.
  await assert.rejects(checkEligibility(state, 'S-2', batch.repos), /delivery commits/);
});
