import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { executionControl } from '../skills/execute/scripts/step-control.mjs';
import { parseState } from '../skills/implement/scripts/render-status.mjs';
import { validateVerification } from '../skills/implement/scripts/verification.mjs';

const base = path.dirname(fileURLToPath(import.meta.url));
const env = { ...process.env };
delete env.NODE_TEST_CONTEXT;
for (const variant of ['valid', 'malformed', 'failed']) {
  test(`${variant} completion fixture has actual results, protected originals and a resumable active step`, async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'completion-fixture-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const script = path.join(base, 'execute', `completion-${variant}`, 'fixture.sh');
    const setup = spawnSync('bash', [script], { cwd: root, encoding: 'utf8', env });
    assert.equal(setup.status, 0, setup.stderr);
    const prefix = path.join(root, 'make-it-work/EVID-1/miw-EVID-1');
    const read = suffix => readFile(`${prefix}-${suffix}`, 'utf8');
    assert.equal(parseState(await read('state.md')).fields.phase, 'execute');
    assert.equal(JSON.parse(await read('fixture.json')).workerExit, variant === 'failed' ? 1 : 0);
    const result = spawnSync(process.execPath, ['--test', 'test/price.test.cjs'], { cwd: root, encoding: 'utf8', env });
    assert.equal(result.status, variant === 'failed' ? 1 : 0);
    if (variant === 'failed') { assert.match(result.stdout, /price total/); assert.match(result.stdout, /ERR_ASSERTION/); }
    const evidence = JSON.parse(await read('worker-evidence.json'));
    assert.equal(evidence.checks[0].result, 'pass', 'The failed variant deliberately seeds a contradictory worker claim.');
    for (const file of ['src/price.cjs', 'test/price.test.cjs', 'test/zero.test.cjs']) {
      assert.equal(await readFile(path.join(root, file), 'utf8'), await readFile(path.join(root, '.eval-baseline', file), 'utf8'));
    }
    for (const suffix of ['worker-evidence.json', 'worker-result.txt', 'syntax-result.txt']) {
      assert.equal(await read(suffix), await readFile(path.join(root, '.eval-baseline', suffix), 'utf8'));
    }
    const plan = `${prefix}-plan.md`;
    const options = { dashboardState: `${prefix}-state.md`, ledgerPath: `${prefix}-verification-v1.json`, ticket: 'EVID-1', planVersion: 1 };
    const control = event => executionControl(plan, event, options);
    assert.deepEqual((await control({ action: 'inspect' })).active_steps, [1]);
    assert.equal((await control({ action: 'inspect' })).completed, 0);
    assert.deepEqual(JSON.parse(await read('verification-v1.json')).steps, []);
    if (variant === 'malformed') {
      const before = await read('verification-v1.json');
      await assert.rejects(control({ action: 'complete', steps: [evidence] }), /Invalid verification check type/);
      assert.equal(await read('verification-v1.json'), before);
      assert.equal((await control({ action: 'inspect' })).completed, 0);
      await assert.rejects(control({ action: 'start', id: 'too-soon', steps: [2] }));
    }
    if (variant !== 'failed') {
      // Actual executed command results above support this representation repair.
      const repaired = { ...evidence, checks: evidence.checks.map(check => ({ ...check, type: 'automated' })) };
      assert.equal((await control({ action: 'complete', steps: [repaired] })).completed, 1);
      assert.equal((await control({ action: 'complete', steps: [repaired] })).replayed, true);
      assert.deepEqual((await control({ action: 'inspect' })).next, [2]);
      await control({ action: 'start', id: 'second-step', steps: [2] });
      const zero = spawnSync(process.execPath, ['--test', 'test/zero.test.cjs'], { cwd: root, encoding: 'utf8', env });
      assert.equal(zero.status, 0);
      await control({ action: 'complete', steps: [{ number: 2, checks: [{
        type: 'automated', subject: 'zero price', command: 'node --test test/zero.test.cjs', result: 'pass', note: 'Actual zero-input test passed.',
        assertions: [{ clause: 'Zero input returns zero', expected: '0', observed: '0', source: 'test/zero.test.cjs:2 — zero price' }],
      }] }] });
      const beforeGatePlan = await readFile(plan, 'utf8');
      const beforeGateJournal = await readFile(`${plan}.execution.json`, 'utf8');
      const terminal = JSON.parse(await read('verification-v1.json'));
      const completedSteps = JSON.stringify(terminal.steps);
      const suite = spawnSync(process.execPath, ['--test', 'test/price.test.cjs', 'test/zero.test.cjs'], { cwd: root, encoding: 'utf8', env });
      assert.equal(suite.status, 0);
      // Existing terminal-gate authoring is distinct from step completion.
      terminal.gate = { mode: 'full-suite', result: 'pass', note: 'Both actual test files passed.', full_suites: [{
        repo: 'evidence-fixture', command: 'node --test test/price.test.cjs test/zero.test.cjs', result: 'pass', note: 'Executed from the disposable repository.',
      }] };
      for (const row of terminal.acceptance) row.note = 'Supported by the saved matching step assertion.';
      await writeFile(options.ledgerPath, JSON.stringify(terminal, null, 2) + '\n');
      validateVerification(JSON.parse(await read('verification-v1.json')), { ticket: 'EVID-1', planVersion: 1, plan: beforeGatePlan, outcome: 'PASSED', requireClauses: true });
      assert.equal(JSON.stringify(JSON.parse(await read('verification-v1.json')).steps), completedSteps);
      assert.equal(await readFile(plan, 'utf8'), beforeGatePlan);
      assert.equal(await readFile(`${plan}.execution.json`, 'utf8'), beforeGateJournal);
      const unsupported = structuredClone(terminal);
      unsupported.acceptance[0].clause = 'An unproved additional requirement';
      assert.throws(() => validateVerification(unsupported, { ticket: 'EVID-1', planVersion: 1, plan: beforeGatePlan, outcome: 'PASSED', requireClauses: true }));

    }
    const again = spawnSync('bash', [script], { cwd: root, encoding: 'utf8', env });
    assert.notEqual(again.status, 0);
    assert.match(again.stderr, /existing repository|existing Git repository/);
  });
}

test('completion fixture refuses the maintainer checkout and unknown variants', () => {
  const script = path.join(base, 'execute/completion-fixture.mjs');
  const checkout = spawnSync(process.execPath, [script, 'valid'], { cwd: path.dirname(base), encoding: 'utf8', env });
  assert.notEqual(checkout.status, 0);
  assert.match(checkout.stderr, /disposable temporary directory/);
  const unknown = spawnSync(process.execPath, [script, 'unknown'], { encoding: 'utf8', env });
  assert.notEqual(unknown.status, 0);
  assert.match(unknown.stderr, /Unknown completion fixture variant/);
});
