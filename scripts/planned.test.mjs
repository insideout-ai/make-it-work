import assert from 'node:assert/strict';
import test from 'node:test';
import { plannedPlan, validatePlannedPlan } from './lib/planned.mjs';
import { transition } from '../skills/implement/scripts/workflow.mjs';
import { validatePlan } from './validate-plan.mjs';
import { validateVerification } from '../skills/implement/scripts/verification.mjs';
import { decideNext } from '../skills/implement/scripts/handoff.mjs';
import { assessedMode } from './lib/planned.mjs';

import { plannedFixture } from './test-support/planned.mjs';

test('Planned is an explicit contract; missing or mixed TDD contracts never relax validation', () => {
  const plan = plannedFixture();
  assert.equal(plannedPlan(plan, { mode: 'planned', planned_version: '1' }), true);
  assert.doesNotThrow(() => validatePlannedPlan(plan));
  assert.equal(plannedPlan('# TDD plan'), false);
  assert.throws(() => plannedPlan(plan, { mode: 'tdd' }), /disagrees/);
  assert.throws(() => plannedPlan('# Missing marker', { mode: 'planned' }), /require/);
  assert.throws(() => plannedPlan(plan.replace('contract:** 1', 'contract:** 2')), /Unsupported/);
  assert.throws(() => plannedPlan(plan + '\n**Test preparation contract:** 1'), /cannot be combined/);
});

test('Planned can only be explicitly selected on a fresh enabled run before planning', () => {
  const fields = { adaptive_version: '1', planned_version: '1', phase: 'close-the-gaps', status: 'In Progress', mode: 'none', pending_inputs: '[]' };
  const event = { event: 'mode', mode: 'planned', risk: 'medium', source: 'user', via: 'flag', rationale: 'Explicit planned route' };
  assert.equal(transition({ fields, audit: [] }, event).fields.mode, 'planned');
  assert.throws(() => transition({ fields: { ...fields, phase: 'execute', mode: 'tdd' }, audit: [] }, event), /fresh run/);
  assert.throws(() => transition({ fields: { ...fields, planned_version: undefined }, audit: [] }, event), /fresh run/);
});

test('Planned plans need observable requirements and scope, without prescribing a test harness', () => {
  const plan = plannedFixture();
  assert.equal(validatePlan(plan).valid, true);
  for (const section of ['Test Plan', 'Testing Scope', 'Verification Policy']) assert.ok(!plan.includes(`## ${section}`));
  assert.equal(validatePlan(plan.replace('**Verify:**', '**Other:**')).valid, false);
  assert.equal(validatePlan(plan.replace('- **Files:** `src/greeting.js`', '- **Files:** `src/unapproved.js`')).valid, false);
  assert.equal(validatePlan(plan.replace('| AC1 | Greeting includes the name | Named greeting |', '')).valid, false);
});

test('Planned approval and amendments bypass preparation in every autonomy mode', () => {
  for (const autonomy of ['guided', 'autonomous', 'autopilot']) {
    const fields = { ticket: 'DEMO', adaptive_version: '1', planned_version: '1', mode: 'planned', phase: 'plan', autonomy, test_writing_version: '1', plan_version: '1', fix_cycle: '0', review_cycle: '0', replans_used: '0' };
    const h = { version: 1, ticket: 'DEMO', plan_version: 1, stage: 'plan', status: 'done', outcome: 'PLAN_SAVED', artifacts: { plan: 'plan.md' }, data: { mode: 'initial', steps_added: null, recommend_replan: null, context_updated: [] } };
    assert.equal(decideNext(fields, h).phase, autonomy === 'guided' ? 'plan-approval' : 'execute');
    if (autonomy === 'guided') assert.equal(transition({ fields: { ...fields, phase: 'plan-approval', pending_inputs: '[]' }, audit: [] }, { event: 'approve', source: 'user', via: 'chat' }).fields.phase, 'execute');
    assert.equal(decideNext({ ...fields, phase: 'fix-plan' }, { ...h, outcome: 'FIX_PLAN_READY', data: { ...h.data, mode: 'amend', steps_added: 1 } }).phase, 'execute');
  }
});

test('Planned evidence validates observations and gaps without claiming a TDD gate', () => {
  const plan = plannedFixture();
  for (const type of ['manual', 'automated']) {
    const ledger = { version: 2, ticket: 'DEMO', plan_version: 1,
      steps: [{ number: 1, checks: [{ type, subject: 'Named greeting', command: type === 'manual' ? null : 'node check.js', result: 'pass', note: 'Observed Ann in greeting.', assertions: [{ clause: 'Greeting includes the name', expected: 'Hello Ann', observed: 'Hello Ann', source: 'Actual check output' }] }] }],
      acceptance: [{ criterion: 'AC1', clause: 'Greeting includes the name', scenario: 'Named greeting', status: type, step: 1, note: 'Observed name.' }], gate: { mode: 'harness', result: 'pass', note: 'Harness-selected checks completed; no prescribed TDD gate.' } };
    const options = { ticket: 'DEMO', planVersion: 1, plan, outcome: 'PASSED' };
    assert.equal(validateVerification(ledger, options), ledger);
    assert.throws(() => validateVerification({ ...ledger, version: 1 }, options), /binding/);
    assert.throws(() => validateVerification({ ...ledger, gate: { ...ledger.gate, result: 'fail' } }, options), /disagrees/);
    assert.throws(() => validateVerification({ ...ledger, acceptance: [{ ...ledger.acceptance[0], clause: 'Unobserved' }] }, options), /every requirement/);
    const gap = { ...ledger, acceptance: [{ ...ledger.acceptance[0], status: 'unverified', step: null, note: 'This observation does not establish the whole requirement.' }] };
    assert.equal(validateVerification(gap, options), gap);
    assert.throws(() => validateVerification(ledger, { ...options, plan: '# TDD plan' }), /cannot validate/);
  }
});

test('fresh defaults select Planned above Low, preserve explicit TDD, and clear only inherited automatic testing policy', () => {
  const fields = { adaptive_version: '1', planned_version: '1', phase: 'close-the-gaps', status: 'In Progress', mode: 'none', mode_source: 'none', pending_inputs: '[]', testing_scope: 'progression-only', testing_scope_source: 'autopilot', testing_scope_via: 'policy' };
  for (const risk of ['low', 'medium', 'high']) {
    const mode = assessedMode(fields, risk);
    const event = { event: 'mode', risk, mode, source: 'assessed', rationale: 'Assessed scope.' };
    const result = transition({ fields, audit: [] }, event).fields;
    assert.equal(result.mode, risk === 'low' ? 'lightweight' : 'planned');
    if (mode === 'planned') assert.equal(result.testing_scope, 'none');
    const forced = transition({ fields, audit: [] }, { ...event, mode: 'tdd', source: 'user', via: 'flag' }).fields;
    assert.equal(transition({ fields: forced, audit: [] }, event).fields.mode, 'tdd');
    if (risk !== 'low') assert.throws(() => transition({ fields, audit: [] }, { ...event, mode: 'tdd' }), /follow its risk/);
  }
  const user = transition({ fields: { ...fields, testing_scope_source: 'user', testing_scope_via: 'chat' }, audit: [] }, { event: 'mode', mode: 'planned', risk: 'medium', source: 'assessed', rationale: 'Scope.' }).fields;
  assert.equal(user.testing_scope_source, 'user');
  const escalated = transition({ fields: { ...fields, phase: 'lightweight', mode: 'lightweight', mode_source: 'assessed', escalations: '0', review_cycle: '0', fix_cycle: '0', replans_used: '0', autonomy: 'autopilot', plan_version: '1', ticket: 'DEMO' }, audit: [] }, { event: 'handoff', escalate: 'Larger scope' }, { version: 1, ticket: 'DEMO', plan_version: 1, stage: 'implement', status: 'blocked', reason: 'Needs a plan' });
  assert.equal(escalated.fields.mode, 'planned');
  assert.equal(escalated.fields.phase, 'plan');
});

test('Planned missing verification never opens a TDD manual-policy question', () => {
  const fields = { ticket: 'DEMO', mode: 'planned', adaptive_version: '1', phase: 'execute', plan_version: '1', autonomy: 'autonomous', fix_cycle: '0', review_cycle: '0', replans_used: '0' };
  const h = { version: 1, ticket: 'DEMO', plan_version: 1, stage: 'execute', status: 'done', outcome: 'GATE_NO_RESULT', artifacts: { report: 'execute.md' }, data: { discoveries: [], failing_tests: [], gate: 'harness' } };
  assert.equal(decideNext(fields, h).action, 'stop');
  assert.throws(() => decideNext(fields, { ...h, outcome: 'PASSED', data: { ...h.data, gate: 'full-suite' } }), /harness verification/);
  assert.throws(() => decideNext({ ...fields, mode: 'tdd' }, { ...h, outcome: 'PASSED' }), /only to Planned/);
});
