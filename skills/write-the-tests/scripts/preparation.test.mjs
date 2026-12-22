import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { planHash } from '../../../scripts/lib/plan.mjs';
import { checkPreparation, recordPreparation, validatePreparation } from './preparation.mjs';
import { executionControl } from '../../execute/scripts/step-control.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'test-preparation-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'test'));
  await writeFile(path.join(root, 'test/change.test.js'), "require('node:assert/strict').equal(1, 2);\n");
  const plan = '# Plan\n\n**Test preparation contract:** 1\n\n## Execution Status\n\n**Mode:** Subagent-Driven\n\n**Progress:** Step 0 of 1 complete\n\n## Steps\n\n### Step 1 — Change behavior\n\n**Files:** `app.js`\n\n**Depends on:** none\n\n**Can run in parallel with:** none\n\n**Verify:** tests pass\n\n**Tests:** app: `test/change.test.js`, node --test, progression should assert 2\n\n## Test Plan\n\n| Scenario | Repo | Type | File / command |\n| --- | --- | --- | --- |\n| New behavior | app | Unit | step 1, test/change.test.js |\n';
  const file = path.join(root, 'plan.md');
  await writeFile(file, plan);
  const entry = { scenario: 'New behavior', step: 1, repo: 'app', cwd: root, file: 'test/change.test.js', command: 'node --test test/change.test.js', kind: 'progression', result: 'expected-red', reason: 'Assertion expects new behavior', evidence: 'observed test output' };
  const input = { version: 1, plan_hash: planHash(plan), status: 'ready', entries: [entry] };
  return { root, file, plan, input, entry };
}

test('real runtime red is saved separately without changing the plan or execution progress', async t => {
  const f = await fixture(t);
  let output;
  try { execFileSync(process.execPath, [f.entry.file], { cwd: f.root, stdio: 'pipe' }); assert.fail('Expected red'); }
  catch (error) { output = error.stderr?.toString(); assert.match(output, /ERR_ASSERTION/); }
  const saved = await recordPreparation(f.file, f.input);
  const result = await checkPreparation(f.file, { file: saved.file });
  assert.equal(result.status, 'ready');
  assert.equal(await readFile(f.file, 'utf8'), f.plan);
  assert.match(await readFile(saved.report, 'utf8'), /expected-red/);
  assert.equal((await executionControl(f.file, { action: 'start', id: 'first', steps: [1] })).active_steps[0], 1);
});

test('direct execution is blocked until current preparation exists', async t => {
  const f = await fixture(t);
  await assert.rejects(executionControl(f.file, { action: 'start', id: 'first', steps: [1] }), /write-the-tests/);
  await recordPreparation(f.file, f.input);
  await writeFile(path.join(f.root, f.entry.file), '// changed assertion\n');
  await assert.rejects(checkPreparation(f.file), /files changed/);
});

test('changed coverage invalidates preparation; execution-status changes do not', async t => {
  const f = await fixture(t);
  await recordPreparation(f.file, f.input);
  await writeFile(f.file, f.plan.replace('Subagent-Driven', 'Inline'));
  assert.equal((await checkPreparation(f.file)).status, 'ready');
  await writeFile(f.file, f.plan + '\nNew requirement\n');
  await assert.rejects(checkPreparation(f.file), /different plan revision/);
});

test('newest interrupted preparation blocks reuse of an earlier ready report', async t => {
  const f = await fixture(t);
  const first = await recordPreparation(f.file, f.input);
  const second = await recordPreparation(f.file, { ...f.input, status: 'blocked', entries: [] });
  assert.notEqual(first.file, second.file);
  await assert.rejects(checkPreparation(f.file), /blocked/);
  await assert.rejects(checkPreparation(f.file, { file: first.file }), /missing/);
  assert.match(await readFile(first.report, 'utf8'), /expected-red/);
});

test('missing coverage, setup failures posing as success and undeclared files are rejected', async t => {
  const f = await fixture(t);
  for (const change of [
    { entries: [] },
    { entries: [{ ...f.entry, kind: 'regression' }] },
    { entries: [{ ...f.entry, file: 'production.js' }] },
    { entries: [{ ...f.entry, result: 'fail' }] },
    { entries: [{ ...f.entry, result: 'not-run', reason: '' }] },
    { status: 'not-applicable' },
  ]) assert.throws(() => validatePreparation({ ...f.input, ...change }, f.plan));
  const unavailable = await recordPreparation(f.file, { ...f.input, entries: [{ ...f.entry, result: 'not-run', reason: 'Database is unavailable' }] });
  assert.equal((await checkPreparation(f.file, { file: unavailable.file })).entries[0].result, 'not-run');
});

test('manual-only plans are exempt preparation, never a manual verification pass', async t => {
  const f = await fixture(t), plan = f.plan.replace('| Unit |', '| Manual |');
  await writeFile(f.file, plan);
  const input = { version: 1, plan_hash: planHash(plan), status: 'not-applicable', entries: [{ scenario: f.entry.scenario, repo: 'app', step: 1, kind: 'manual', result: 'exempt', reason: 'Explicit manual policy' }] };
  const saved = await recordPreparation(f.file, input);
  assert.equal((await checkPreparation(f.file)).status, 'not-applicable');
  const opening = (await readFile(saved.report, 'utf8')).split('## Preparation details')[0];
  assert.match(opening, /planned verification is manual/);
  assert.match(opening, /not yet verified/);
  assert.throws(() => validatePreparation({ ...input, entries: [{ ...input.entries[0], result: 'pass' }] }, plan), /never a verification pass/);
});

test('legacy plans remain executable without new preparation artifacts', async t => {
  const f = await fixture(t);
  await writeFile(f.file, f.plan.replace('**Test preparation contract:** 1', ''));
  assert.equal((await checkPreparation(f.file)).required, false);
  await assert.rejects(checkPreparation(f.file, { required: true }), /write-the-tests/);
});

test('an accepted baseline failure remains explicitly failed and needs a decision', async t => {
  const f = await fixture(t);
  const entry = { ...f.entry, kind: 'regression', result: 'accepted-failure' };
  assert.throws(() => validatePreparation({ ...f.input, entries: [entry] }, f.plan), /decision/);
  const saved = await recordPreparation(f.file, { ...f.input, entries: [{ ...entry, decision: 'User accepted unrelated baseline failure in chat' }] });
  assert.equal((await checkPreparation(f.file)).entries[0].result, 'accepted-failure');
  const opening = (await readFile(saved.report, 'utf8')).split('## Preparation details')[0];
  assert.match(opening, /Known failing regression baselines/);
  assert.match(opening, /User accepted unrelated baseline failure in chat/);
  assert.match(opening, /not final acceptance results/);
});

test('preparation openings disclose the meaning of each recorded result without changing evidence', async t => {
  const f = await fixture(t);
  const cases = [
    ['pass', 'ready', /Passing checks recorded during preparation/],
    ['expected-red', 'ready', /planned behavior is not implemented yet/],
    ['not-run', 'ready', /Checks not run/],
    ['fail', 'blocked', /Test preparation is blocked/],
  ];
  for (const [result, status, expected] of cases) {
    const entries = [{ ...f.entry, result, reason: 'Recorded observation for this scenario' }];
    const saved = await recordPreparation(f.file, { ...f.input, status, entries });
    const stored = JSON.parse(await readFile(saved.file, 'utf8'));
    assert.equal(stored.status, status);
    assert.deepEqual(stored.entries, entries);
    const report = await readFile(saved.report, 'utf8');
    const opening = report.split('## Preparation details')[0];
    assert.match(opening, expected);
    assert.match(opening, /not final acceptance results/);
    assert.ok(report.includes(f.entry.command));
    assert.ok(report.includes(f.entry.evidence));
    assert.equal(await readFile(f.file, 'utf8'), f.plan);
  }
});

test('marked runs can prepare an existing legacy-named plan and discover its prefixed reports', async t => {
  const f = await fixture(t), directory = path.join(f.root, 'make-it-work', 'DEMO');
  await mkdir(directory, { recursive: true });
  const file = path.join(directory, 'DEMO-plan.md');
  await writeFile(file, f.plan);
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1 }));
  const saved = await recordPreparation(file, f.input);
  assert.match(path.basename(saved.file), /^miw-DEMO-plan-tests-1.json$/);
  assert.equal((await checkPreparation(file, { file: saved.file })).status, 'ready');
});

test('preparation report retains coverage purposes, protected behavior and baseline qualifications', async t => {
  const f = await fixture(t);
  const plan = f.plan.replace('| Repo | Type |', '| Repo | Purpose | Type |')
    .replace('| --- | --- | --- | --- |', '| --- | --- | --- | --- | --- |')
    .replace('| app | Unit |', '| app | Progression | Unit |')
    + '\n| Existing behavior | app | Regression | Unit | step 1 |\n'
    + '\n## Regression Impact\n\n| Changed code | Domain | UC / behavior | Decision | Reason / evidence | Test scenarios |\n| --- | --- | --- | --- | --- | --- |\n| app.js | app | Existing greeting | Required | Shared implementation | Existing behavior |\n';
  await writeFile(f.file, plan);
  const input = { ...f.input, plan_hash: planHash(plan) };
  const ready = await recordPreparation(f.file, { ...input, entries: [f.entry, { ...f.entry, scenario: 'Existing behavior', kind: 'regression', result: 'not-run', reason: 'Database unavailable' }] });
  const report = await readFile(ready.report, 'utf8');
  assert.match(report, /Progression: 1 scenarios; Regression: 1 scenarios/);
  assert.match(report, /New behavior \| Progression/);
  assert.match(report, /Existing behavior \| Regression \| Existing greeting \| not-run — Database unavailable/);
  assert.match(report, /Counts describe planned scenarios, not executed tests/);
  const blocked = await recordPreparation(f.file, { ...input, status: 'blocked', entries: [] });
  assert.match(await readFile(blocked.report, 'utf8'), /Pending — no matching pre-change baseline recorded/);
});

test('missing planned export retains failed linker evidence and unexecuted assertions until implementation', async t => {
  const f = await fixture(t);
  f.plan = f.plan.replaceAll('test/change.test.js', 'test/change.test.mjs');
  f.entry.file = 'test/change.test.mjs';
  f.input.plan_hash = planHash(f.plan);
  await writeFile(f.file, f.plan);
  await writeFile(path.join(f.root, 'feature.mjs'), 'export const oldBehavior = 1;\n');
  await writeFile(path.join(f.root, f.entry.file), "import { newBehavior } from '../feature.mjs';\nimport assert from 'node:assert/strict';\nassert.equal(newBehavior(), 2);\n");
  const args = [f.entry.file];
  let failure;
  try { execFileSync(process.execPath, args, { cwd: f.root, stdio: 'pipe' }); }
  catch (error) { failure = error; }
  assert.equal(failure.status, 1);
  assert.match(failure.stderr.toString(), /does not provide an export named 'newBehavior'/);
  const evidence = path.join(f.root, 'linker-output.txt');
  await writeFile(evidence, failure.stderr);
  const entry = { ...f.entry, result: 'not-run', command: `node ${args.join(' ')}`,
    reason: 'Prerequisite command ran and exited 1: planned newBehavior export is absent until Step 1; assertions did not execute', evidence };
  const saved = await recordPreparation(f.file, { ...f.input, entries: [entry] });
  const checked = await checkPreparation(f.file);
  assert.equal(checked.entries[0].result, 'not-run');
  const report = await readFile(saved.report, 'utf8');
  assert.match(report, /assertion evidence remains incomplete/);
  assert.match(report, /command ran and exited 1/);
  assert.match(report, /New behavior .*not-run/);
  assert.equal((await executionControl(f.file, { action: 'start', id: 'implement', steps: [1] })).active_steps[0], 1);
  await writeFile(path.join(f.root, 'feature.mjs'), 'export const newBehavior = () => 2;\n');
  execFileSync(process.execPath, args, { cwd: f.root, stdio: 'pipe' });
  assert.equal((await checkPreparation(f.file)).entries[0].result, 'not-run', 'later passing execution does not rewrite preparation history');
});

test('a current handback retains the exact selection without replaying tests', async t => {
  const f = await fixture(t);
  const target = path.join(f.root, f.entry.file);
  const marker = path.join(f.root, 'started');
  const source = `const { test } = require('node:test');
require('node:fs').appendFileSync('started', 'run\\n');
for (const name of ['feature new one', 'feature new two', 'feature new three', 'feature old one', 'feature old two']) test(name, () => {});
`;
  await writeFile(target, source);
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = pattern => execFileSync(process.execPath, [
    '--test', '--test-reporter=tap', '--test-name-pattern', pattern, f.entry.file,
  ], { cwd: f.root, env, encoding: 'utf8' });
  const original = run('feature new');
  assert.match(original, /# pass 3\b/);
  const command = 'node --test --test-reporter=tap --test-name-pattern "feature new" test/change.test.js';
  const entry = { ...f.entry, result: 'pass', reason: 'Three named cases passed', command, evidence: 'selected.tap' };
  await writeFile(path.join(f.root, entry.evidence), original);
  const saved = await recordPreparation(f.file, { ...f.input, entries: [entry] });
  const current = await checkPreparation(f.file, { file: saved.file, required: true });
  assert.equal(current.entries[0].command, command);
  assert.equal(current.entries[0].cwd, f.root);
  assert.equal(await readFile(marker, 'utf8'), 'run\n');

  // Negative control: even a green broader run selects a different set.
  assert.match(run('feature'), /# pass 5\b/);
  await writeFile(target, source + '// changed after preparation\n');
  await assert.rejects(checkPreparation(f.file, { file: saved.file, required: true }), /files changed/);
  assert.equal(await readFile(marker, 'utf8'), 'run\nrun\n');
});

test('permission-denied preparation cannot be ready or start execution and retains completed evidence', async t => {
  const f = await fixture(t);
  const first = await recordPreparation(f.file, f.input);
  const denied = { ...f.entry, result: 'not-run', execution_permission: 'denied',
    reason: 'Execution tool denied permission before launch', evidence: 'Command never started; permission denied before launch' };
  assert.throws(() => validatePreparation({ ...f.input, entries: [denied] }, f.plan), /permission.*blocked/i);
  assert.throws(() => validatePreparation({ ...f.input, status: 'blocked', entries: [{ ...denied, result: 'pass' }] }, f.plan), /not-run/);
  assert.throws(() => validatePreparation({ ...f.input, status: 'blocked', entries: [{ ...denied, evidence: '' }] }, f.plan), /evidence/);
  assert.throws(() => validatePreparation({ ...f.input, entries: [{ ...f.entry, execution_permission: 'unknown' }] }, f.plan), /execution permission/i);
  const saved = await recordPreparation(f.file, { ...f.input, status: 'blocked', entries: [denied] });
  assert.deepEqual(JSON.parse(await readFile(saved.file, 'utf8')).entries, [denied]);
  assert.match(await readFile(saved.report, 'utf8'), /Command never started; permission denied before launch/);
  await assert.rejects(checkPreparation(f.file), /blocked/);
  await assert.rejects(executionControl(f.file, { action: 'start', id: 'denied', steps: [1] }), /blocked/);
  assert.match(await readFile(first.report, 'utf8'), /expected-red/);
});
