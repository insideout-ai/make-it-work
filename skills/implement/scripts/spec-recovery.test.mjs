import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { parseSteps } from '../../../scripts/lib/plan.mjs';
import { applyWorkflow, planHash } from './workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { parseState } from './render-status.mjs';
import { testingReadiness } from './testing-readiness.mjs';
import { authorizePlanningTests, planningReceiptPath, readTestRecovery, inheritedTestEntries } from './planning-tests.mjs';
import { prematureImplementation } from './implementation-guard.mjs';
import { recordPreparation } from '../../write-the-tests/scripts/preparation.mjs';

const policy = '## Verification Policy\n\n| Repo | Mode | Decision | Reason |\n| --- | --- | --- | --- |\n| app | automated | configured | Existing Node runner |\n';
const command = 'node --test test/reminder.test.js';
const testBytes = hours => `const assert = require('node:assert/strict');\nassert.equal(require('../app'), ${hours});\n`;
const embedded = hours => `def value():\n    return 0\n\ndef test_value():\n    assert value() == ${hours}\n\n# protected suffix\n`;
function plan(version, hours = 24) {
  const scope = { mode: 'progression-only', source: 'user', via: 'chat', reason: 'Isolated reminder fixture', commands: [
    { command, scope: 'progression-only', scenarios: ['Reminder timing'], evidence: 'Exact file with one timing assertion' },
  ] };
  return `# Reminder plan v${version}\n\n**Test coverage contract:** 1\n\n**Testing scope contract:** 1\n\n## Testing Scope\n\n\`\`\`json\n${JSON.stringify(scope)}\n\`\`\`\n\n${policy}\n## Regression Impact\n\nNot assessed — regression testing not requested\n\n## Execution Status\n\n**Mode:** Subagent-Driven\n\n**Progress:** Step 0 of 1 complete\n\n## Steps\n\n### Step 1 — Send reminder after ${hours} hours\n\n**Files:** \`app.js\`\n\n**Depends on:** none\n\n**Can run in parallel with:** none\n\n**Verify:** ${command}\n\n**Tests:** app: \`test/reminder.test.js\`, \`mixed.py\`, ${command}\n\n## Test Plan\n\n| Scenario | Repo | Purpose | Type | File / command |\n| --- | --- | --- | --- | --- |\n| Reminder timing | app | Progression | Unit | \`test/reminder.test.js\`; ${command} |\n\n**AC traceability:**\n\n| Acceptance criterion | Requirement clause | Test scenario |\n| --- | --- | --- |\n| AC1 | Send reminder after ${hours} hours | Reminder timing |\n`;
}

async function fixture(t, autonomy, { acceptReplan = true } = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'spec-recovery-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'feature');
  await mkdir(path.join(root, 'test'));
  await writeFile(path.join(root, 'app.js'), 'module.exports = 0;\n');
  await writeFile(path.join(root, 'test/reminder.test.js'), testBytes(0));
  await writeFile(path.join(root, 'mixed.py'), embedded(0));
  git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Baseline');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy, base: 'main', repos: [root], branch_guard: 'Existing feature branch' });
  const statePath = initialized.state, directory = path.dirname(statePath), spec = 'make-it-work/DEMO/DEMO-spec.md';
  await mkdir(path.join(directory, 'DEMO-handoffs'));
  let serial = 0;
  const state = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath, input: {
    id: `test-${++serial}`, event, expected_hash: digest(await readFile(statePath, 'utf8')), repos: [root], ...extra,
  }, render: async () => '' });
  const guard = async (override) => prematureImplementation(initialized, override ?? await state());
  const authorize = (extra = {}) => authorizePlanningTests(statePath, { repo: root, file: 'test/reminder.test.js', kind: 'test-file', step: 1, reason: 'Reminder timing assertion', ...extra });
  async function answer(answer, kind = 'approval') {
    const pending = JSON.parse((await state()).fields.pending_inputs).find(p => p.blocking && p.kind === kind);
    return apply('resolve-input', { pending_id: pending.id, answer, source: 'user', via: 'chat' });
  }
  async function approveIfPending() { if ((await state()).fields.status === 'Paused') await answer('approve'); }
  async function readiness() {
    const begun = await testingReadiness(statePath, 'begin');
    await writeFile(path.join(root, begun.report), '# Readiness\n\n' + policy + '\n## Readiness results\n\n| Repo | Status | Setup | Baseline | Evidence |\n| --- | --- | --- | --- | --- |\n| app | ready | existing | not-run | Original fixture baseline retained; no repeated baseline requested |\n');
    await testingReadiness(statePath, 'complete');
  }
  async function handoff(stage, version, body, number = version) {
    const file = path.join(directory, 'DEMO-handoffs', `${stage}-${number}.json`);
    await writeFile(file, JSON.stringify({ version: 1, ticket: 'DEMO', stage, plan_version: version, ...body }));
    return path.relative(root, file);
  }
  async function planHandoff(version, hours = 24) {
    const file = path.join(directory, version === 1 ? 'DEMO-plan.md' : `DEMO-plan-v${version}.md`);
    await writeFile(file, plan(version, hours));
    return handoff('plan', version, { status: 'done', outcome: 'PLAN_SAVED', artifacts: { plan: path.relative(root, file) }, data: { mode: version === 1 ? 'initial' : 'replan', steps_added: null, recommend_replan: null, context_updated: [] } });
  }
  await writeFile(path.join(root, spec), '# Spec\nAC1: Send reminder after 24 hours.\n');
  await apply('mode', { mode: 'tdd', risk: 'medium', source: 'user', via: 'chat', rationale: 'Behavior change needs tests' });
  await apply('context-ready', { reuse_spec: true, spec, source: 'user', via: 'chat' });
  await approveIfPending();
  await apply('testing-scope', { mode: 'progression-only', source: 'user', via: 'chat', reason: 'Isolated reminder fixture' });
  execFileSync(process.execPath, ['test/reminder.test.js'], { cwd: root, stdio: 'pipe' });
  await readiness(); await apply('handoff', { handoff: await planHandoff(1) }); await approveIfPending();
  // A reused spec enters planning without refinement in this run, so no pause is owed.
  assert.equal((await state()).fields.compaction_checkpoint, 'skipped');
  await authorize(); await authorize({ file: 'mixed.py', kind: 'embedded', start_line: 4, end_line: 5 });
  const receiptPath = planningReceiptPath(statePath, (await state()).fields), receiptBytes = await readFile(receiptPath, 'utf8');
  await writeFile(path.join(root, 'test/reminder.test.js'), testBytes(24));
  await writeFile(path.join(root, 'mixed.py'), embedded(24));
  assert.throws(() => execFileSync(process.execPath, ['test/reminder.test.js'], { cwd: root, stdio: 'pipe' }));
  const conflict = await handoff('tests', 1, { status: 'blocked', code: 'PREPARATION_PLAN_CONFLICT', reason: 'Correct the Verify sequencing; requirements unchanged' });
  await apply('handoff', { handoff: conflict });
  if ((await state()).fields.status === 'Paused') await answer('replan', 'question');
  assert.equal((await state()).fields.plan_version, '2');
  const originalRecovery = (await state()).fields.test_recovery;
  if (acceptReplan) { await readiness(); await apply('handoff', { handoff: await planHandoff(2) }); await approveIfPending(); }
  return { root, statePath, directory, spec, state, apply, guard, authorize, answer, readiness, handoff, planHandoff, approveIfPending, receiptPath, receiptBytes, originalRecovery };
}

for (const autonomy of ['autopilot', 'guided']) test(`${autonomy}: frozen test recovery survives one explicit spec revision through execution`, async t => {
  const f = await fixture(t, autonomy);
  const savedState = await f.state(), baseline = savedState.fields.implementation_baseline, runId = savedState.fields.start_time;
  const compaction = savedState.fields.compaction_checkpoint;
  const recoveryPath = path.join(f.root, JSON.parse(f.originalRecovery).path), recoveryBytes = await readFile(recoveryPath, 'utf8');
  const v2Receipt = planningReceiptPath(f.statePath, savedState.fields);
  const originalStateBytes = await readFile(f.statePath, 'utf8');
  async function unchangedReject(extra, pattern) {
    await assert.rejects(f.apply('spec-conflict', { reason: 'Owner revises timing', ...extra }), pattern);
    assert.equal(await readFile(f.statePath, 'utf8'), originalStateBytes);
  }
  // No extra permissions or changed bytes may be carried across the boundary.
  await f.authorize();
  assert.equal(JSON.parse(await readFile(v2Receipt, 'utf8')).plan_version, '2');
  await unchangedReject({}, /reauthorized/); await rm(v2Receipt);
  await writeFile(path.join(f.root, 'test/reminder.test.js'), testBytes(99));
  assert.match(await f.guard(), /Application files changed/);
  await unchangedReject({}, /Application files changed|Retained test bytes/);
  await writeFile(path.join(f.root, 'test/reminder.test.js'), testBytes(24));
  await writeFile(f.receiptPath, f.receiptBytes + ' ');
  await unchangedReject({}, /Prior test authorization changed/);
  await writeFile(f.receiptPath, f.receiptBytes);
  await assert.rejects(readTestRecovery(f.statePath, { ...savedState.fields, start_time: 'another-run' }), /another run/);
  assert.equal(await f.guard(), null);

  await f.apply('spec-conflict', { reason: 'Owner revises AC1 from 24 to 48 hours' });
  assert.equal(await f.guard(), null, 'freeze is recognized even while refinement is paused');
  const conflictState = await readFile(f.statePath, 'utf8');
  const conflictFields = (await f.state()).fields;
  const replayId = (await f.state()).audit.at(-1).outcome.match(/workflow-event: ([^;]+)/)[1];
  const replayed = await applyWorkflow({ root: f.root, statePath: f.statePath, input: { id: replayId, event: 'spec-conflict', expected_hash: digest(originalStateBytes), repos: [f.root], reason: 'Owner revises AC1 from 24 to 48 hours' }, render: async () => '' });
  assert.equal(replayed.replayed, true);
  assert.equal(await readFile(f.statePath, 'utf8'), conflictState);
  await assert.rejects(f.authorize(), /active TDD/);
  const pendingRecovery = await readTestRecovery(f.statePath, conflictFields);
  await assert.rejects(readTestRecovery(f.statePath, { ...conflictFields, start_time: 'another-run' }), /another run/);
  await assert.rejects(readTestRecovery(f.statePath, { ...conflictFields, plan_version: '4' }), /another run/);
  await assert.rejects(readTestRecovery(f.statePath, { ...conflictFields, phase: 'plan' }), /pending or changed/);
  await writeFile(recoveryPath, recoveryBytes + ' ');
  assert.match(await f.guard(), /Application files changed/);
  await writeFile(recoveryPath, recoveryBytes);
  await writeFile(path.join(f.root, 'mixed.py'), embedded(24).replace('return 0', 'return 48'));
  assert.match(await f.guard(), /Application files changed/);
  await writeFile(path.join(f.root, 'mixed.py'), embedded(24));
  await f.apply('resume', { blocker_resolved: true, source: 'user', via: 'chat' });
  await writeFile(path.join(f.root, f.spec), '# Revised spec\nAC1: Send reminder after 48 hours.\n');
  assert.equal(await f.guard(), null, 'editing the candidate spec does not invalidate the frozen tests');
  await f.apply('handoff', { handoff: await f.handoff('gaps', 3, { status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec: f.spec }, data: { tbd_items: 0, context_updated: [] } }, 1) });
  assert.equal(await f.guard(), null);
  await assert.rejects(f.apply('skip-approval'), /Resume|required|pending|approval/i);
  await writeFile(path.join(f.root, 'test/reminder.test.js'), testBytes(99));
  await assert.rejects(f.answer('approve'), /Workspace changed|Retained test bytes/);
  await writeFile(path.join(f.root, 'test/reminder.test.js'), testBytes(24));
  await f.answer('approve');
  assert.equal(await f.guard(), null);
  const approved = (await f.state()).fields;
  assert.equal(approved.plan_version, '3');
  assert.equal(approved.spec_revision_pending, 'false');
  assert.equal(approved.implementation_baseline, baseline);
  assert.equal(approved.start_time, runId);
  assert.equal(approved.compaction_checkpoint, compaction);
  assert.equal(approved.replans_used, '1');
  const active = await readTestRecovery(f.statePath, approved);
  assert.equal(active.revision_pending, false);
  assert.equal(active.revision.source_spec, pendingRecovery.revision.source_spec);
  const specBytes = await readFile(path.join(f.root, f.spec), 'utf8');
  await writeFile(path.join(f.root, f.spec), specBytes + 'Unapproved change\n');
  assert.match(await f.guard(), /Application files changed/);
  await writeFile(path.join(f.root, f.spec), specBytes);
  await assert.rejects(f.apply('spec-conflict', { reason: 'A second revision' }), /only one bounded spec revision/);
  assert.throws(() => inheritedTestEntries(active, parseSteps(plan(3).replace('`mixed.py`, ', ''))), /retained test declaration/);
  await f.readiness();
  await f.apply('handoff', { handoff: await f.planHandoff(3, 48) });
  if (autonomy === 'guided') assert.equal((await f.state()).fields.phase, 'plan-approval');
  await f.approveIfPending();
  assert.equal((await f.state()).fields.phase, 'write-tests');
  assert.equal(await f.guard(), null);
  await f.authorize();
  await assert.rejects(f.authorize({ file: 'mixed.py', kind: 'embedded', start_line: 3, end_line: 5 }), /Cannot widen or replace/);
  const renewed = JSON.parse(await readFile(planningReceiptPath(f.statePath, (await f.state()).fields), 'utf8'));
  assert.deepEqual(renewed.entries.map(e => e.before), JSON.parse(f.receiptBytes).entries.map(e => e.before));
  assert.deepEqual(renewed.entries.map(e => e.region), JSON.parse(f.receiptBytes).entries.map(e => e.region));
  await writeFile(path.join(f.root, 'test/reminder.test.js'), testBytes(48));
  await writeFile(path.join(f.root, 'mixed.py'), embedded(48));
  assert.equal(await f.guard(), null, 'renewed permissions permit changes only within original boundaries');
  const planPath = path.join(f.directory, 'DEMO-plan-v3.md');
  const preparation = await recordPreparation(planPath, { version: 1, plan_hash: planHash(await readFile(planPath, 'utf8')), status: 'ready', entries: [
    { scenario: 'Reminder timing', step: 1, repo: 'app', cwd: f.root, file: 'test/reminder.test.js', command, kind: 'progression', result: 'not-run', reason: 'Isolated lifecycle fixture; implementation not started', evidence: 'Authored file preserved and reauthorized' },
  ] });
  await f.apply('preparation-saved', { preparation: path.relative(f.root, preparation.file) });
  await f.apply('handoff', { handoff: await f.handoff('tests', 3, { status: 'done', outcome: 'TESTS_PREPARED', artifacts: { preparation: path.relative(f.root, preparation.file), report: path.relative(f.root, preparation.report) }, data: {} }, 2) });
  assert.equal((await f.state()).fields.phase, 'execute');
  assert.equal(await readFile(f.receiptPath, 'utf8'), f.receiptBytes);
  assert.equal(await readFile(recoveryPath, 'utf8'), recoveryBytes);
});

test('spec revision during recovery planning retains the current destination version', async t => {
  const f = await fixture(t, 'autopilot', { acceptReplan: false });
  assert.equal((await f.state()).fields.plan, 'none');
  await f.apply('spec-conflict', { reason: 'Owner revises timing before replacement plan acceptance' });
  assert.equal((await f.state()).fields.plan_version, '2');
  assert.equal(await f.guard(), null);
  await f.apply('resume', { blocker_resolved: true, source: 'user', via: 'chat' });
  await writeFile(path.join(f.root, f.spec), '# Revised spec\nAC1: Send reminder after 48 hours.\n');
  await f.apply('handoff', { handoff: await f.handoff('gaps', 2, { status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec: f.spec }, data: { tbd_items: 0, context_updated: [] } }, 1) });
  await f.answer('approve');
  await f.readiness();
  await f.apply('handoff', { handoff: await f.planHandoff(2, 48) });
  assert.equal((await f.state()).fields.phase, 'write-tests');
  assert.equal(await f.guard(), null);
  await f.authorize();
  assert.equal(await readFile(f.receiptPath, 'utf8'), f.receiptBytes);
});
