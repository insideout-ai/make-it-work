import { regressionPlan, regressionState } from '../../../evals/fixtures/testing-scope.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { applyWorkflow } from './workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { parseState, renderStatus } from './render-status.mjs';
import { authorizePlanningTests } from './planning-tests.mjs';
import { checkTestingReadiness, readinessPaths, testingReadiness } from './testing-readiness.mjs';

const policy = '| Repo | Mode | Decision | Reason |\n| --- | --- | --- | --- |\n| app | automated | configured | Existing Node runner |';
const report = ({ status = 'ready', setup = 'existing', baseline = 'pass', evidence = 'node --test: 1 behavior assertion passed' } = {}) => `# Testing readiness\n\n## Verification Policy\n\n${policy}\n\n## Readiness results\n\n| Repo | Status | Setup | Baseline | Evidence |\n| --- | --- | --- | --- | --- |\n| app | ${status} | ${setup} | ${baseline} | ${evidence} |\n`;
async function fixture(t, split = false) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'readiness-order-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'feature');
  await writeFile(artifactJoin(root, 'app.js'), 'module.exports = 1;\n');
  await mkdir(artifactJoin(root, 'test'));
  git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Baseline');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'autopilot', base: 'main', repos: [root], branch_guard: 'Feature branch' });
  const statePath = initialized.state, dir = path.dirname(statePath), spec = 'make-it-work/DEMO/DEMO-spec.md';
  await writeFile(artifactJoin(root, spec), '# Accepted spec\n');
  await writeFile(statePath, (await readFile(statePath, 'utf8')).replace(split ? /DO_NOT_MATCH/ : /^test_writing_version: 1\n/m, '').replace('phase: context-check', 'phase: plan').replace('mode: none', 'mode: tdd').replace('mode_source: none', 'mode_source: assessed').replace('risk: none', 'risk: medium').replace('risk_rationale: none', 'risk_rationale: Changed behavior').replace('spec: none', `spec: ${spec}`).replace('spec_hash: none', `spec_hash: ${digest('# Accepted spec\n')}`));
  await writeFile(statePath, regressionState(await readFile(statePath, 'utf8')));
  const planPath = artifactJoin(dir, 'DEMO-plan.md');
  await writeFile(planPath, `# Plan\n\n**Test coverage contract:** 1\n\n## Regression Impact\n\n| Changed code | Domain | UC / behavior | Decision | Reason / evidence | Test scenarios |\n| --- | --- | --- | --- | --- | --- |\n| app:app.js | app | New behavior | Excluded | Independent fixture behavior | None |\n\n## Execution Status\n\n**Mode:** Inline — execute here.\n\n**Progress:** Step 0 of 1 complete.\n\n## Verification Policy\n\n${policy}\n\n## Steps\n\n### Step 1 — Feature\n\n**Tests:** app: \`test/progression.test.js\`, node --test, progression pending\n\n## Test Plan\n\n| Scenario | Repo | Purpose | Type | File / command |\n| --- | --- | --- | --- | --- |\n| Progression | app | Progression | Unit | test/progression.test.js; step 1 |\n\n**AC traceability:**\n\n| Acceptance criterion | Requirement clause | Test scenario |\n| --- | --- | --- |\n| AC1 | New behavior | Progression |\n`);
  await writeFile(planPath, regressionPlan(await readFile(planPath, 'utf8')));
  const state = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  const paths = readinessPaths((await state()).fields);
  const save = (text = report()) => writeFile(artifactJoin(root, paths.report), text);
  const check = async (plan = null) => checkTestingReadiness(root, await state(), { plan });
  const authorize = () => authorizePlanningTests(statePath, { repo: root, file: 'test/progression.test.js', kind: 'test-file', step: 1, reason: 'Progression assertion' });
  return { root, statePath, dir, planPath, state, paths, save, check, authorize };
}

test('pending readiness prevents planning test authorization even when a delegate has written ready text', async (t) => {
  const f = await fixture(t);
  await assert.rejects(f.authorize(), /readiness has not begun/);
  await testingReadiness(f.statePath, 'begin'); await f.save();
  await assert.rejects(f.authorize(), /readiness is pending/);
  await assert.rejects(f.check(), /readiness is pending/);
  assert.equal((await f.state()).fields.testing_readiness, 'none');
  await assert.rejects(readFile(artifactJoin(f.root, 'make-it-work/DEMO/DEMO-planning-tests.json')), /ENOENT/);
  await testingReadiness(f.statePath, 'complete');
  assert.equal((await f.check()).ready, true);
  await f.authorize();
});

test('completion is idempotent and accepts later progression-red tests without rewriting the readiness baseline', async (t) => {
  const f = await fixture(t);
  const begun = await testingReadiness(f.statePath, 'begin');
  assert.equal((await testingReadiness(f.statePath, 'begin')).reused, true);
  await f.save(); await testingReadiness(f.statePath, 'complete');
  const saved = await readFile(f.statePath, 'utf8'), sealed = await readFile(artifactJoin(f.root, begun.receipt), 'utf8');
  await testingReadiness(f.statePath, 'complete');
  assert.equal(await readFile(f.statePath, 'utf8'), saved);
  assert.equal(await readFile(artifactJoin(f.root, begun.receipt), 'utf8'), sealed);
  assert.equal((await testingReadiness(f.statePath, 'begin')).reused, true);
  await f.authorize();
  await writeFile(artifactJoin(f.root, 'test/progression.test.js'), "const assert = require('node:assert/strict'); assert.equal(require('../app'), 2);\n");
  assert.throws(() => execFileSync(process.execPath, ['test/progression.test.js'], { cwd: f.root, stdio: 'pipe' }));
  assert.equal((await f.check(await readFile(f.planPath, 'utf8'))).results[0].Baseline, 'pass');
});

test('recorded test selection stays in its report while audit results and limitations survive resume and escape markup', async t => {
  const f = await fixture(t);
  await testingReadiness(f.statePath, 'begin');
  const explanation = `\n## Tests before changes\n\nIdentify existing failures before implementation; this does not verify the new feature.\n\n| Repo | Behavior | Tests | Why these tests | Selection evidence | Result | Limitations |\n| --- | --- | --- | --- | --- | --- | --- |\n| app | Add payment details to session rows | Whole Unit and Component suites | Row display changes; no reliable focused selector exists | Spec AC1; inspected sessions.test.js assertions | 24 passed; 1 skipped | New payment behavior needs planned tests; <img src=x> |\n`;
  await f.save(report() + explanation);
  const completed = await testingReadiness(f.statePath, 'complete');
  assert.equal(completed.selection[0].Tests, 'Whole Unit and Component suites');
  const saved = await readFile(f.statePath, 'utf8');
  const receipt = JSON.parse(await readFile(artifactJoin(f.root, f.paths.receipt), 'utf8'));
  assert.deepEqual(receipt.selection, completed.selection);
  assert.deepEqual((await f.check()).selection, completed.selection);
  await testingReadiness(f.statePath, 'complete');
  assert.equal(await readFile(f.statePath, 'utf8'), saved);
  const html = renderStatus({ state: await f.state(), template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.match(html, /Tests before changes passed/);
  const detail = await readFile(artifactJoin(f.root, f.paths.report), 'utf8');
  assert.match(detail, /existing failures before implementation/);
  assert.match(detail, /Whole Unit and Component suites/);
  assert.match(detail, /no reliable focused selector exists/);
  assert.doesNotMatch(html, /Whole Unit and Component suites|no reliable focused selector exists/);
  assert.match(html, /View test report/);
  assert.match(html, /24 passed; 1 skipped/);
  assert.match(html, /New payment behavior needs planned tests; &lt;img src=x&gt;/);
  assert.match(detail, /does not verify the new feature/);
  assert.doesNotMatch(html, /<img|sha256:|selection:|Selection evidence|Technical details/);
  // The explanation belongs to the sealed evidence, so late edits still reject.
  await f.save(report() + explanation.replace('24 passed', '25 passed'));
  await assert.rejects(f.check(), /changed after completion/);
});

test('test-selection tables must cover exactly the policy repos with complete explanations', async t => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin');
  const header = '\n## Tests before changes\n\n| Repo | Behavior | Tests | Why these tests | Selection evidence | Result | Limitations |\n| --- | --- | --- | --- | --- | --- | --- |\n';
  const row = '| app | Session rows | Unit suite | Changes row display | spec; sessions.test.js | Counts not captured; passed | None |\n';
  for (const rows of ['', row + row, row.replace('| app |', '| other |'), row.replace('Changes row display', '')]) {
    await f.save(report() + header + rows);
    await assert.rejects(testingReadiness(f.statePath, 'complete'), /one complete explanation/);
  }
  // Existing reports without the new section keep their saved-run contract.
  await f.save(); await testingReadiness(f.statePath, 'complete');
  const html = renderStatus({ state: await f.state(), template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.match(html, /Test selection reason was not recorded/);
  assert.doesNotMatch(html.replace(/<[^>]*>/g, ''), /24 passed|Whole Unit/);
});

test('pending/blocked reports and failed new setup cannot be completed; existing baseline failures stay explicit', async (t) => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin');
  for (const data of [{ status: 'pending' }, { status: 'blocked' }, { setup: 'established', baseline: 'fail' }, { setup: 'established', baseline: 'not-run' }]) {
    await f.save(report(data)); await assert.rejects(testingReadiness(f.statePath, 'complete'), /readiness|setup/);
  }
  await f.save(report({ baseline: 'fail', evidence: 'Known pre-existing regression failed; configured runner retained, planning handles the baseline decision' }));
  await testingReadiness(f.statePath, 'complete');
  assert.equal((await f.check()).results[0].Baseline, 'fail');
});

test('scope/spec/plan/report and policy drift invalidate completion without advancing workflow', async (t) => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin'); await f.save(); await testingReadiness(f.statePath, 'complete');
  const savedState = await readFile(f.statePath, 'utf8'), savedReport = await readFile(artifactJoin(f.root, f.paths.report), 'utf8');
  await f.save(savedReport + '\nLate worker write\n'); await assert.rejects(f.check(), /changed after completion/);
  await f.save(savedReport);
  const plan = await readFile(f.planPath, 'utf8');
  await assert.rejects(f.check(plan.replace('Existing Node runner', 'Different choice')), /policy differs/);
  await writeFile(artifactJoin(f.dir, 'DEMO-spec.md'), '# changed\n'); await assert.rejects(f.check(), /unchanged accepted spec/);
  await writeFile(artifactJoin(f.dir, 'DEMO-spec.md'), '# Accepted spec\n');
  await writeFile(f.statePath, savedState.replace('plan_version: 1', 'plan_version: 2')); await assert.rejects(f.check(), /has not begun/);
  await writeFile(f.statePath, savedState.replace('"branch":"feature"', '"branch":"other"')); await assert.rejects(f.check(), /pending or stale/);
  await writeFile(f.statePath, savedState);
  assert.equal((await f.check()).ready, true);
});

test('controller refuses a completed plan until readiness is complete', async (t) => {
  const f = await fixture(t, true), handoffs = artifactJoin(f.dir, 'DEMO-handoffs'); await mkdir(handoffs);
  const handoff = 'make-it-work/DEMO/DEMO-handoffs/plan-1.json';
  await writeFile(artifactJoin(f.root, handoff), JSON.stringify({ version: 1, ticket: 'DEMO', stage: 'plan', plan_version: 1, status: 'done', outcome: 'PLAN_SAVED', artifacts: { plan: 'make-it-work/DEMO/DEMO-plan.md' }, data: { mode: 'initial', steps_added: null, recommend_replan: null, context_updated: [] } }));
  const before = await readFile(f.statePath, 'utf8');
  const run = () => applyWorkflow({ root: f.root, statePath: f.statePath, input: { event: 'handoff', id: 'plan-ready', handoff, repos: [f.root], expected_hash: digest(before) } });
  await assert.rejects(run(), /readiness has not begun/);
  assert.equal(await readFile(f.statePath, 'utf8'), before);
  await testingReadiness(f.statePath, 'begin'); await f.save(); await testingReadiness(f.statePath, 'complete');
  const result = await applyWorkflow({ root: f.root, statePath: f.statePath, input: { event: 'handoff', id: 'plan-ready', handoff, repos: [f.root], expected_hash: digest(await readFile(f.statePath, 'utf8')) } });
  assert.equal(result.fields.phase, 'write-tests');
});

test('explicit manual policy and legacy runs preserve their existing choices', async (t) => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin');
  await f.save(report({ status: 'manual', setup: 'manual', baseline: 'not-applicable', evidence: 'User explicitly deferred tooling' }).replace('automated | configured | Existing Node runner', 'manual | user | User explicitly deferred tooling'));
  await testingReadiness(f.statePath, 'complete'); assert.equal((await f.check()).policy[0].Mode, 'manual');
  await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace(/^testing_readiness_version:.*\n/m, ''));
  await rm(artifactJoin(f.root, f.paths.receipt));
  assert.equal((await f.check()).required, false);
  assert.equal((await testingReadiness(f.statePath, 'begin')).required, false);
});

test('Step-by-step approval cannot enter Execute with a late readiness write, and does not consume the approval', async (t) => {
  const f = await fixture(t, true); await testingReadiness(f.statePath, 'begin'); await f.save(); await testingReadiness(f.statePath, 'complete');
  await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace('autonomy: autopilot', 'autonomy: guided'));
  const handoffs = artifactJoin(f.dir, 'DEMO-handoffs'); await mkdir(handoffs);
  const handoff = 'make-it-work/DEMO/DEMO-handoffs/plan-1.json';
  await writeFile(artifactJoin(f.root, handoff), JSON.stringify({ version: 1, ticket: 'DEMO', stage: 'plan', plan_version: 1, status: 'done', outcome: 'PLAN_SAVED', artifacts: { plan: 'make-it-work/DEMO/DEMO-plan.md' }, data: { mode: 'initial', steps_added: null, recommend_replan: null, context_updated: [] } }));
  const apply = async (input) => applyWorkflow({ root: f.root, statePath: f.statePath, input: { repos: [f.root], expected_hash: digest(await readFile(f.statePath, 'utf8')), ...input } });
  const waiting = await apply({ event: 'handoff', id: 'plan-ready', handoff });
  const before = await readFile(f.statePath, 'utf8'), savedReport = await readFile(artifactJoin(f.root, f.paths.report), 'utf8');
  await f.save(savedReport + '\nLate readiness-worker update\n');
  const answer = { event: 'resolve-input', id: 'approve-plan', pending_id: waiting.pending[0].id, answer: 'approve', source: 'user', via: 'chat' };
  await assert.rejects(apply(answer), /changed after completion/);
  assert.equal(await readFile(f.statePath, 'utf8'), before);
  await f.save(savedReport);
  assert.equal((await apply(answer)).fields.phase, 'write-tests');
});

const manualDefaultReport = (mode = 'autopilot') => report({ status: 'manual', setup: 'manual', baseline: 'not-applicable', evidence: 'Inspected manifests, CI and relevant test paths; no real runner or external suite' })
  .replace('automated | configured | Existing Node runner', 'manual | autonomy-default | No strategy or usable testing setup; bounded discovery') + `\n## Default verification evidence\n\n| Repo | Autonomy | Strategy | Tooling | Evidence |\n| --- | --- | --- | --- | --- |\n| app | ${mode} | missing | absent | Inspected package manifest, CI and tests; no usable setup |\n`;

test('missing strategy and absent tooling permit an audited manual default in either unattended mode', async t => {
  for (const mode of ['autonomous', 'autopilot']) {
    const f = await fixture(t);
    await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace('autonomy: autopilot', `autonomy: ${mode}`));
    await testingReadiness(f.statePath, 'begin'); await f.save(manualDefaultReport(mode));
    await testingReadiness(f.statePath, 'complete');
    assert.equal((await f.check()).policy[0].Decision, 'autonomy-default');
    // Changing chat autonomy later must not reinterpret an already selected policy.
    await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace(`autonomy: ${mode}`, 'autonomy: guided'));
    assert.equal((await f.check()).ready, true);
    await assert.rejects(readFile(artifactJoin(f.root, '.claude/skills/test-strategy/SKILL.md')), /ENOENT/);
  }
});

test('manual defaults reject absent discovery, Step-by-step defaults, unavailable runners and existing strategies', async t => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin');
  const valid = manualDefaultReport();
  for (const invalid of [valid.split('## Default verification evidence')[0], manualDefaultReport('guided'), valid.replace('| missing | absent |', '| missing | unavailable |'), valid.replace('| missing | absent |', '| present | absent |')]) {
    await f.save(invalid);
    await assert.rejects(testingReadiness(f.statePath, 'complete'), /table|default|discovery/);
  }
  await mkdir(artifactJoin(f.root, '.claude/skills/test-strategy'), { recursive: true });
  await writeFile(artifactJoin(f.root, '.claude/skills/test-strategy/SKILL.md'), '# Existing strategy\n');
  await f.save(valid);
  await assert.rejects(testingReadiness(f.statePath, 'complete'), /existing strategy/);
});

test('restarting readiness cannot silently turn a configured failing automated baseline into manual', async t => {
  const f = await fixture(t); await testingReadiness(f.statePath, 'begin');
  await f.save(report({ baseline: 'fail', evidence: 'Existing test runner failed' }));
  await testingReadiness(f.statePath, 'complete');
  await testingReadiness(f.statePath, 'begin', { restart: true });
  await f.save(manualDefaultReport());
  await assert.rejects(testingReadiness(f.statePath, 'complete'), /automated policy cannot become manual/);
});

test('progression-only readiness permits a deliberately deferred baseline and still rejects failed new setup', async t => {
  const f = await fixture(t);
  await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace('testing_scope: progression-and-regression', 'testing_scope: progression-only'));
  await testingReadiness(f.statePath, 'begin');
  await f.save(report({ setup: 'established', baseline: 'fail', evidence: 'Runner setup check failed' }));
  await assert.rejects(testingReadiness(f.statePath, 'complete'), /actually passing behavior baseline/);
  await f.save(report({ setup: 'established', baseline: 'not-run', evidence: 'Non-test runner configuration check passed; regression baseline intentionally not requested' }));
  await testingReadiness(f.statePath, 'complete');
  assert.equal((await f.check()).ready, true);
});
