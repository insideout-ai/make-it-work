import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { planTestingScope, validateScopeDecision, assertScopedCommand, assertStateTestingScope } from './testing-scope.mjs';
import { validateCoverage } from './test-coverage.mjs';
import { digest } from './artifacts.mjs';
import { runRegression } from '../regression.mjs';
import { parseState } from '../../skills/implement/scripts/render-status.mjs';
import { resolveDecision } from '../autonomy-policy.mjs';
import { planHash } from './plan.mjs';
import { validateVerification } from '../../skills/implement/scripts/verification.mjs';
import { validatePreparation, recordPreparation, checkPreparation } from '../../skills/write-the-tests/scripts/preparation.mjs';
import { executionControl } from '../../skills/execute/scripts/step-control.mjs';
import { transition, workflowDefaults, initializeWorkflow, applyWorkflow } from '../../skills/implement/scripts/workflow.mjs';
import { validateImpactPolicy, impactRegressionManifest } from '../../skills/implement/scripts/repo-impact.mjs';
import { summarizeAssurance } from '../../skills/implement/scripts/assurance-summary.mjs';
import { validateHandoff } from '../../skills/implement/scripts/handoff.mjs';
import { createPendingInput } from '../../skills/implement/scripts/pending-input.mjs';

const command = "node --test --test-name-pattern='new behavior' test/feature.test.cjs";
const decision = (mode = 'progression-only') => ({ mode, source: 'user', via: 'question', reason: 'User selected this scope' });
const scope = () => ({ ...decision(), commands: [
  { command, scope: 'progression-only', scenarios: ['New behavior'], evidence: 'Inspected node runner: only named progression test executes; existing cases are skipped' },
  { command: 'node --check app.cjs', scope: 'non-test', scenarios: [], evidence: 'Node syntax check; no test execution' },
] });
const block = config => `**Testing scope contract:** 1\n\n## Testing Scope\n\n\`\`\`json\n${JSON.stringify(config)}\n\`\`\`\n\n`;
const plan = (config = scope()) => `# Plan\n\n${block(config)}**Test preparation contract:** 1
**Test coverage contract:** 1

## Execution Status
**Mode:** Inline
**Progress:** Step 0 of 1 complete

## Affected Code
### \`app\`
| File | Change | Summary |
| --- | --- | --- |
| \`app.cjs\` | Modify | Requested behavior |

## Verification Policy
| Repo | Mode | Decision | Reason |
| --- | --- | --- | --- |
| app | automated | configured | Existing runner |

## Steps
### Step 1 — Implement requested behavior
**Files:** \`app.cjs\`
**Depends on:** none
**Can run in parallel with:** none
**Verify:** Named progression check passes.
**Tests:** app: \`test/feature.test.cjs\`; ${command}

## Regression Impact
Not assessed — regression testing not requested

## Test Plan
| Scenario | Repo | Purpose | Type | File / command |
| --- | --- | --- | --- | --- |
| New behavior | app | Progression | Unit | \`test/feature.test.cjs\`; ${command}; Step 1 |

**AC traceability:**
| Acceptance criterion | Test scenario |
| --- | --- |
| Requested behavior | New behavior |

## Definition of Done
Requested behavior passes.
`;
const ledger = () => ({ version: 1, ticket: 'DEMO', plan_version: 1,
  steps: [{ number: 1, checks: [{ type: 'automated', subject: 'New behavior', command, result: 'pass', note: 'Named test actually passed' }] }],
  gate: { mode: 'progression-only', result: 'pass', note: 'All required progression checks passed; regression not requested' },
  acceptance: [{ criterion: 'Requested behavior', scenario: 'New behavior', status: 'automated', step: 1, note: 'Observed requested result' }],
});
const verify = (value, text = plan(), outcome = 'PASSED') => validateVerification(value, { ticket: 'DEMO', planVersion: 1, plan: text, outcome });

test('scope requires explicit regression opt-in and rejects old contracts at entry', () => {
  assert.equal(planTestingScope(plan(), { required: true }).mode, 'progression-only');
  assert.throws(() => planTestingScope('# Old plan', { required: true }), /fresh run.*fresh plan/);
  assert.throws(() => planTestingScope(plan().replace('scope contract:** 1', 'scope contract:** 2')), /Unsupported/);
  assert.throws(() => validateScopeDecision({ ...decision('progression-and-regression'), source: 'autopilot', via: 'policy' }), /explicit user/);
  assert.doesNotThrow(() => validateScopeDecision({ ...decision(), source: 'autopilot', via: 'policy' }));
  assert.throws(() => validateScopeDecision({ ...decision(), via: 'policy' }), /actual decision source/);
});

test('coverage cannot smuggle automated or manual regression into progression-only scope', () => {
  assert.doesNotThrow(() => validateCoverage(plan()));
  for (const type of ['Unit', 'Manual']) assert.throws(() => validateCoverage(plan().replace('| Progression | Unit |', `| Regression | ${type} |`)), /Regression scenarios/);
  assert.throws(() => validateCoverage(plan().replace('Not assessed — regression testing not requested', 'None')), /not assessed/);
  const missing = scope(); missing.commands = [];
  assert.throws(() => validateCoverage(plan(missing)), /Missing isolated command/);
  const mixed = scope(); mixed.commands[0].scope = 'regression';
  assert.throws(() => planTestingScope(plan(mixed)), /not authorized/);
  assert.throws(() => assertScopedCommand(scope(), 'node --test', 'New behavior'), /not authorized/);
  assert.throws(() => assertScopedCommand(scope(), 'node --check app.cjs', 'New behavior'), /not authorized/);
});

test('progression completion requires named passing checks and forbids full-suite claims', () => {
  assert.equal(verify(ledger()).gate.mode, 'progression-only');
  const missing = ledger(); missing.steps[0].checks = [{ type: 'automated', subject: 'Build', command: 'node --check app.cjs', result: 'pass', note: 'Syntax passes' }]; missing.acceptance[0] = { ...missing.acceptance[0], status: 'unverified', step: null };
  assert.throws(() => verify(missing), /Missing passing progression evidence/);
  const broad = ledger(); broad.steps[0].checks[0].command = 'node --test';
  assert.throws(() => verify(broad), /not authorized/);
  const falseFull = ledger(); falseFull.gate.full_suites = [{ repo: 'app', command: 'node --test', result: 'pass', note: 'Claimed suite' }];
  assert.throws(() => verify(falseFull), /cannot claim regression/);
  const wrongGate = ledger(); wrongGate.gate.mode = 'full-suite';
  assert.throws(() => verify(wrongGate), /cannot claim regression/);
});

function regressionPlan() {
  const config = { ...decision('progression-and-regression'), commands: [] };
  return plan(config).replace('Not assessed — regression testing not requested', '| Changed code | Domain | UC / behavior | Decision | Reason / evidence | Test scenarios |\n| --- | --- | --- | --- | --- | --- |\n| app:app.cjs | local | Existing behavior | Excluded | No dependency affected | None |');
}

test('regression opt-in retains existing full-suite requirements and coverage assessment', () => {
  const text = regressionPlan();
  const value = ledger(); value.gate.mode = 'full-suite';
  assert.throws(() => verify(value, text), /every automated product repo full suite/);
  value.gate.full_suites = [{ repo: 'app', command: 'node --test', result: 'pass', note: 'Actual full suite passed' }];
  assert.doesNotThrow(() => verify(value, text));
  value.gate.result = 'fail'; value.gate.full_suites[0].result = 'fail';
  assert.throws(() => verify(value, text), /passing gate/);
});

test('manual and mixed progression completion still need actual manual observations', () => {
  const config = scope(); config.commands = [];
  const text = plan(config).replace('| automated | configured |', '| manual | user |').replace('| Progression | Unit |', '| Progression | Manual |');
  const value = ledger(); value.gate = { mode: 'none', result: 'manual-accepted', note: 'Manual progression observed; regression intentionally omitted' };
  value.steps[0].checks[0] = { type: 'manual', subject: 'New behavior', command: null, result: 'pass', note: 'Actually observed changed behavior' };
  value.acceptance[0].status = 'manual';
  assert.doesNotThrow(() => verify(value, text, 'VERIFIED_MANUALLY'));
  value.steps[0].checks[0].subject = 'Different observation'; value.acceptance[0] = { ...value.acceptance[0], status: 'unverified', step: null };
  assert.throws(() => verify(value, text, 'VERIFIED_MANUALLY'), /Missing passing progression evidence/);
  const mixedText = plan().replace('## Definition of Done', '## Definition of Done').replace('**AC traceability:**', '| Manual observation | app | Progression | Manual | Exercise changed behavior; observe result; Step 1 |\n\n**AC traceability:**');
  const mixed = ledger();
  assert.throws(() => verify(mixed, mixedText), /Manual observation/);
  mixed.steps[0].checks.push({ type: 'manual', subject: 'Manual observation', command: null, result: 'pass', note: 'Observed changed behavior' });
  assert.doesNotThrow(() => verify(mixed, mixedText));
});

test('controller records choice, supports pending input, preserves scope across mode selection, and rejects automatic expansion', async () => {
  const fields = { ...await workflowDefaults(), ticket: 'DEMO', mode: 'tdd', phase: 'plan', autonomy: 'autonomous' };
  const input = { event: 'testing-scope', ...decision() };
  const saved = transition({ fields }, input);
  assert.equal(saved.fields.testing_scope, 'progression-only');
  assert.match(saved.reason, /source: user; via: question/);
  assertStateTestingScope(saved.fields, scope());
  assert.throws(() => assertStateTestingScope(saved.fields, { ...scope(), mode: 'progression-and-regression' }), /disagrees/);
  assert.throws(() => transition({ fields }, { ...input, source: 'autopilot', via: 'policy' }), /explicit answer/);
  assert.throws(() => transition({ fields: { ...fields, autonomy: 'autopilot' } }, { ...input, mode: 'progression-and-regression', source: 'autopilot', via: 'policy' }), /explicit user/);
  assert.equal(transition({ fields: { ...fields, autonomy: 'autopilot' } }, { ...input, source: 'autopilot', via: 'policy' }).fields.testing_scope, 'progression-only');
  assert.equal(transition({ fields: { ...saved.fields, plan_hash: 'old', test_preparation: 'old' } }, { ...input, mode: 'progression-and-regression' }).fields.test_preparation, 'none');
  assert.throws(() => transition({ fields: { ...saved.fields, phase: 'execute' } }, { ...input, mode: 'progression-and-regression' }), /returning to planning/);
  const pending = createPendingInput({ id: 'testing-scope', kind: 'question', question: 'What testing scope should this TDD run use?', choices: ['progression-only', 'progression-and-regression'].map(id => ({ id, label: id })), continuation: { event: 'testing-scope' } }, 'plan', new Date().toISOString());
  assert.equal(pending.continuation.event, 'testing-scope');
});

test('impact policy allows scoped progression for changed repos but rejects full/regression checks', () => {
  const impact = { version: 1, repos: [{ repo: 'app', role: 'product', classification: 'change', reason: 'Requested change', planned_paths: ['app.cjs'], evidence: [{ repo: 'app', path: 'app.cjs' }] }], checks: [{ id: 'new', purpose: 'Progression', scope: 'scoped', repos: ['app'], run_repo: 'app', source: 'configured', scenario: 'New behavior', expected: 'New result', prerequisites: 'Node', reason: 'Requested behavior', command: { bin: 'node', args: ['--test'] } }] };
  const rows = [{ Repo: 'app', Mode: 'automated' }];
  assert.doesNotThrow(() => validateImpactPolicy(impact, rows, { testingScope: { mode: 'progression-only' } }));
  assert.throws(() => validateImpactPolicy(impact, rows), /full-suite gate/);
  assert.throws(() => validateImpactPolicy({ ...impact, checks: [{ ...impact.checks[0], scope: 'full' }] }, rows, { testingScope: { mode: 'progression-only' } }), /cannot require full/);
  assert.throws(() => impactRegressionManifest(impact, { testing_scope: 'progression-only' }), /not requested/);
});

test('progression-only handoff is accepted and assurance still discloses omitted regression', () => {
  assert.equal(validateHandoff({ version: 1, ticket: 'DEMO', stage: 'execute', plan_version: 1, status: 'done', outcome: 'PASSED', artifacts: { report: 'make-it-work/DEMO/DEMO-execute.md', verification: 'make-it-work/DEMO/DEMO-verification-v1.json' }, data: { discoveries: [], failing_tests: [], gate: 'progression-only' } }).data.gate, 'progression-only');
  const result = summarizeAssurance({ acceptance: [], review_scope: [], repos: [], validation: { mode: 'progression-only', result: 'pass' }, open_nits: [], known_regressions: [] });
  assert.equal(result.label, 'Limited');
  assert.ok(result.limitations.includes('regression testing not requested; not run'));
});

test('real isolated red/green and preparation/step completion never execute the existing regression case', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-progression-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'test'));
  await writeFile(path.join(root, 'app.cjs'), 'module.exports = 0;\n');
  await writeFile(path.join(root, 'test/feature.test.cjs'), `const test = require('node:test');\nconst assert = require('node:assert/strict');\ntest('new behavior', () => assert.equal(require('../app.cjs'), 20));\ntest('existing regression', () => { require('node:fs').writeFileSync('regression-ran', 'yes'); assert.fail('Must not run'); });\n`);
  const file = path.join(root, 'DEMO-plan.md'); await writeFile(file, plan());
  const args = ['--test', '--test-name-pattern=new behavior', 'test/feature.test.cjs'];
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  const red = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', env });
  assert.equal(red.status, 1, red.stdout + red.stderr); assert.match(red.stdout, /ERR_ASSERTION/);
  await writeFile(path.join(root, 'red.log'), red.stdout);
  const input = { version: 1, plan_hash: planHash(plan()), status: 'ready', entries: [{ scenario: 'New behavior', repo: 'app', step: 1, cwd: root, file: 'test/feature.test.cjs', command, kind: 'progression', result: 'expected-red', reason: 'Actual expected assertion failed', evidence: path.join(root, 'red.log') }] };
  const bad = structuredClone(input); bad.entries[0].command = 'node --test';
  assert.throws(() => validatePreparation(bad, plan()), /not authorized/);
  await recordPreparation(file, input); assert.equal((await checkPreparation(file)).status, 'ready');
  const options = { ledgerPath: path.join(root, 'DEMO-verification-v1.json'), ticket: 'DEMO' };
  await executionControl(file, { action: 'start', id: 'implement', steps: [1] }, options);
  await writeFile(path.join(root, 'app.cjs'), 'module.exports = 20;\n');
  execFileSync(process.execPath, args, { cwd: root, env });
  await executionControl(file, { action: 'complete', steps: ledger().steps }, options);
  const evidence = JSON.parse(await readFile(options.ledgerPath, 'utf8')); evidence.gate = ledger().gate;
  assert.doesNotThrow(() => verify(evidence, plan()));
  await assert.rejects(access(path.join(root, 'regression-ran')));
});


test('interactive scope choice uses durable pending input and same-version resume retains it without another question', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-scope-controller-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-q', '-b', 'feature');
  await writeFile(path.join(root, 'app.js'), 'module.exports = 1;\n');
  git('add', '.'); git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'Baseline');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'autonomous', base: 'main', repos: [root], branch_guard: 'Feature branch' });
  const statePath = initialized.state;
  const apply = async input => applyWorkflow({ root, statePath, input: { repos: [root], ...input, expected_hash: digest(await readFile(statePath, 'utf8')) }, render: async () => null });
  await apply({ id: 'mode', event: 'mode', mode: 'tdd', source: 'user', via: 'chat', risk: 'medium', rationale: 'Changed behavior' });
  const pending = { id: 'testing-scope-question', kind: 'question', question: 'What testing scope should this TDD run use?', choices: [
    { id: 'progression-only', label: 'Progression only (default)' },
    { id: 'progression-and-regression', label: 'Progression + regression' },
  ], continuation: { event: 'testing-scope' } };
  await apply({ id: 'ask-scope', event: 'await-input', pending });
  let state = parseState(await readFile(statePath, 'utf8'), statePath);
  assert.equal(state.fields.status, 'Paused');
  assert.equal(state.fields.testing_scope, 'none');
  assert.equal(JSON.parse(state.fields.pending_inputs)[0].continuation.event, 'testing-scope');
  await apply({ id: 'answer-scope', event: 'resolve-input', pending_id: pending.id, answer: 'progression-only', source: 'user', via: 'question' });
  state = parseState(await readFile(statePath, 'utf8'), statePath);
  assert.equal(state.fields.status, 'In Progress');
  assert.equal(state.fields.testing_scope, 'progression-only');
  assert.equal(state.fields.testing_scope_source, 'user');
  assert.deepEqual(JSON.parse(state.fields.pending_inputs), []);
  assert.equal(state.audit.filter(row => row.outcome.startsWith('Input testing-scope-question resolved:')).length, 1);
  await apply({ id: 'pause', event: 'pause', reason: 'User requested pause' });
  await apply({ id: 'resume', event: 'resume', blocker_resolved: true });
  state = parseState(await readFile(statePath, 'utf8'), statePath);
  assert.equal(state.fields.testing_scope, 'progression-only');
  assert.deepEqual(JSON.parse(state.fields.pending_inputs), []);
  await assert.rejects(runRegression({ version: 1, mode: 'full', runs: [] }, { statePath, auditId: 'unauthorized-regression' }), /explicit user opt-in/);
});

test('Autopilot defaults scope but stops when isolation is unavailable; Interactive still asks', () => {
  const input = { skill: 'implement', mode: 'autopilot', phase: 'Plan', site: 'testing-scope', question: 'What testing scope should this TDD run use?', options: [
    { id: 'progression-only', label: 'Progression only (default)' },
    { id: 'progression-and-regression', label: 'Progression + regression' },
  ] };
  assert.equal(resolveDecision(input).choice_id, 'progression-only');
  for (const mode of ['guided', 'autonomous']) assert.equal(resolveDecision({ ...input, mode }).action, 'ask');
  assert.equal(resolveDecision({ ...input, site: 'progression-isolation' }).action, 'stop');
  assert.equal(resolveDecision({ ...input, skill: 'plan-the-work' }).choice_id, 'progression-only');
});

test('execution entry rejects a previous-version plan before changing files', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-old-plan-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'old-plan.md');
  const old = '# Previous plugin plan\n'; await writeFile(file, old);
  const result = spawnSync(process.execPath, ['skills/execute/scripts/step-control.mjs', 'inspect', '--plan', file], { encoding: 'utf8' });
  assert.notEqual(result.status, 0); assert.match(result.stderr, /fresh run.*fresh plan/);
  assert.equal(await readFile(file, 'utf8'), old);
});

test('command preflight authorizes the exact isolated command and rejects expansion before execution', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-command-scope-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'plan.md'), input = path.join(root, 'command.json');
  await writeFile(file, plan());
  const argv = ['skills/implement/scripts/testing-policy.mjs', 'authorize-command', '--plan', file, '--input', input];
  await writeFile(input, JSON.stringify({ command, scenario: 'New behavior' }));
  const allowed = spawnSync(process.execPath, argv, { encoding: 'utf8' });
  assert.equal(allowed.status, 0, allowed.stderr);
  assert.deepEqual(JSON.parse(allowed.stdout), {
    authorized: true, testing_scope: 'progression-only', command, execution_permission: 'not-checked',
  });
  await writeFile(input, JSON.stringify({ command: 'node --test', scenario: 'New behavior' }));
  const denied = spawnSync(process.execPath, argv, { encoding: 'utf8' });
  assert.notEqual(denied.status, 0); assert.match(denied.stderr, /not authorized/);
  await writeFile(input, JSON.stringify({ command: 'node --check app.cjs', scenario: 'New behavior' }));
  assert.notEqual(spawnSync(process.execPath, argv, { encoding: 'utf8' }).status, 0);
  await writeFile(input, JSON.stringify({ command: 'node --check app.cjs' }));
  const build = spawnSync(process.execPath, argv, { encoding: 'utf8' });
  assert.equal(build.status, 0, build.stderr);
  assert.equal(JSON.parse(build.stdout).execution_permission, 'not-checked');
  const checked = spawnSync(process.execPath, ['skills/implement/scripts/testing-policy.mjs', 'check', '--plan', file, '--required'], { encoding: 'utf8' });
  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(JSON.parse(checked.stdout).testing_scope.mode, 'progression-only');
});

test('regression opt-in reports unchecked execution permission and preflight never launches the command', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-command-permission-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'plan.md'), input = path.join(root, 'command.json');
  const marker = path.join(root, 'ran');
  const command = "node -e \"require('node:fs').writeFileSync(process.env.MIW_TEST_MARKER, 'ran')\"";
  await writeFile(file, regressionPlan());
  await writeFile(input, JSON.stringify({ command, scenario: 'New behavior' }));
  const args = ['skills/implement/scripts/testing-policy.mjs', 'authorize-command', '--plan', file, '--input', input];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8', env: { ...process.env, MIW_TEST_MARKER: marker } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    authorized: true, testing_scope: 'progression-and-regression', command, execution_permission: 'not-checked',
  });
  await assert.rejects(access(marker), { code: 'ENOENT' });
});
