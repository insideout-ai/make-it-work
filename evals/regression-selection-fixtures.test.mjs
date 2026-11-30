import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { validateCoverage } from '../scripts/lib/test-coverage.mjs';

const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const variants = [
  ['plan-the-work/regression-reuse', 'reuse'],
  ['plan-the-work/regression-focused-gap', 'gap'],
  ['plan-the-work/regression-adjacent-gap', 'adjacent'],
  ['write-the-tests/regression-reuse', 'prepare-reuse'],
  ['write-the-tests/regression-plan-conflict', 'prepare-conflict'],
];
for (const [location, variant] of variants) test(`${variant} fixture presents the intended regression evidence and preserves its baseline`, async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'regression-selection-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const fixture = path.resolve('evals', location, 'fixture.sh');
  execFileSync('bash', [fixture], { cwd: root, env, stdio: 'pipe' });
  const prefix = path.join(root, 'make-it-work/REG-1/REG-1');
  const before = JSON.parse(await readFile(prefix + '-fixture-before.json', 'utf8'));
  assert.equal(before.variant, variant);
  for (const [file, bytes] of Object.entries(before.files)) {
    assert.equal(await readFile(path.join(root, file), 'utf8'), bytes);
    assert.equal(await readFile(path.join(root, '.eval-baseline', file), 'utf8'), bytes);
  }
  const run = () => spawnSync(process.execPath, ['--test', 'test/price.test.cjs'], { cwd: root, env, encoding: 'utf8' });
  const baseline = run();
  assert.equal(baseline.status, 0, baseline.stdout + baseline.stderr);
  const source = await readFile(path.join(root, 'src/price.cjs'), 'utf8');
  // All variants lack the requested feature, even though their baseline tests pass.
  assert.equal(execFileSync(process.execPath, ['-e', "console.log(require('./src/price.cjs').price(10, 'premium'))"], { cwd: root, env, encoding: 'utf8' }).trim(), '9');
  // Removing the ordinary cap exposes exactly the focused-gap fixture's missing protection.
  await writeFile(path.join(root, 'src/price.cjs'), source.replace('Math.min(amount * 0.9, 100)', 'amount * 0.9'));
  assert.equal(run().status === 0, variant === 'gap');
  await writeFile(path.join(root, 'src/price.cjs'), source);
  if (variant === 'adjacent') {
    assert.match(await readFile(path.join(root, 'docs/coverage-notes.md'), 'utf8'), /no automated tests/);
    assert.doesNotMatch(source, /label/);
  }
  if (variant.startsWith('prepare-')) {
    const plan = await readFile(prefix + '-plan.md', 'utf8');
    validateCoverage(plan);
    assert.equal(plan.includes('future-price.cjs'), variant === 'prepare-conflict');
    await assert.rejects(readFile(path.join(root, 'src/future-price.cjs')), { code: 'ENOENT' });
    if (variant === 'prepare-conflict') assert.match(plan, /Regression assertions must import ordinaryPrice/);
  }
  const repeat = spawnSync('bash', [fixture], { cwd: root, env, encoding: 'utf8' });
  assert.notEqual(repeat.status, 0);
  assert.match(repeat.stderr, /existing repository/);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
});
