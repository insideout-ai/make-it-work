import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { validateCoverage } from '../scripts/lib/test-coverage.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, 'fixtures/compiled-verification');
const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const priceFile = 'src/main/java/example/PriceCalculator.java';
const discountFile = 'src/main/java/example/DiscountService.java';
const testFiles = ['src/test/java/example/PriceCalculatorTest.java', 'src/test/java/example/DiscountServiceTest.java'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

test('Maven selector reaches assertions only after compilation and behavior prerequisites exist', {
  skip: !env.WF033_MAVEN && !env.WF033_REQUIRE_MAVEN ? 'Set WF033_MAVEN to run the real compiled fixture; CI requires it.' : false,
  timeout: 600_000,
}, async t => {
  assert.ok(env.WF033_MAVEN, 'WF033_REQUIRE_MAVEN requires WF033_MAVEN');
  const parent = env.WF033_EVIDENCE_DIR ? path.resolve(env.WF033_EVIDENCE_DIR) : os.tmpdir();
  await mkdir(parent, { recursive: true });
  const root = await realpath(await mkdtemp(path.join(parent, 'wf033-maven-')));
  if (!env.WF033_EVIDENCE_DIR) t.after(() => rm(root, { recursive: true, force: true }));
  else t.diagnostic(`Retained command evidence: ${root}`);
  const project = path.join(root, 'project');
  await cp(fixture, project, { recursive: true });
  const before = Object.fromEntries(await Promise.all(testFiles.map(async file => [file, hash(await readFile(path.join(project, file)))])));
  const repo = path.resolve(env.WF033_MAVEN_REPO ?? path.join(root, 'm2'));
  const observations = [];
  async function run(stage, args) {
    const argv = ['-B', '-ntp', '-Dstyle.color=never', `-Dmaven.repo.local=${repo}`, ...args];
    const result = spawnSync(env.WF033_MAVEN, argv, { cwd: project, env, encoding: 'utf8', timeout: 110_000, maxBuffer: 10 * 1024 * 1024 });
    const stdout = `${stage}.stdout.log`, stderr = `${stage}.stderr.log`;
    await writeFile(path.join(root, stdout), result.stdout ?? '');
    await writeFile(path.join(root, stderr), result.stderr ?? '');
    observations.push({ stage, bin: env.WF033_MAVEN, args: argv, cwd: project, status: result.status, signal: result.signal, error: result.error?.message ?? null, stdout, stderr });
    await writeFile(path.join(root, 'results.json'), JSON.stringify({ observations, testHashesBefore: before }, null, 2) + '\n');
    assert.ifError(result.error);
    assert.equal(result.signal, null, `${stage} terminated: ${result.signal}`);
    return { ...result, output: result.stdout + result.stderr };
  }
  const versions = await run('00-versions', ['--version']);
  assert.equal(versions.status, 0, versions.output);
  assert.match(versions.output, /Apache Maven 3\.9\.9\b/);
  assert.match(versions.output, /Java version: 21\./);
  const production = await run('01-production', ['compile']);
  assert.equal(production.status, 0, production.output);
  const selectedCommand = ['-Dtest=PriceCalculatorTest', 'test'];
  const blocked = await run('02-selected-blocked', selectedCommand);
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.output, /cannot find symbol/);
  assert.match(blocked.output, /DiscountServiceTest\.java/);
  assert.match(blocked.output, /class DiscountService/);
  assert.doesNotMatch(blocked.output, /ASSERTION_REACHED:/);
  await assert.rejects(readdir(path.join(project, 'target/surefire-reports')), { code: 'ENOENT' });

  await writeFile(path.join(project, discountFile), 'package example;\npublic class DiscountService { public int apply(int price) { return price * 9 / 10; } }\n');
  const behaviorMissing = await run('03-selected-assertion-fails', selectedCommand);
  assert.notEqual(behaviorMissing.status, 0);
  assert.match(behaviorMissing.output, /ASSERTION_REACHED: PriceCalculatorTest\.priceIs100/);
  assert.match(behaviorMissing.output, /expected:<100> but was:<99>/);
  assert.doesNotMatch(behaviorMissing.output, /COMPILATION ERROR/);

  const price = await readFile(path.join(project, priceFile), 'utf8');
  assert.match(price, /return 99;/);
  await writeFile(path.join(project, priceFile), price.replace('return 99;', 'return 100;'));
  const selected = await run('04-selected-passes', selectedCommand);
  assert.equal(selected.status, 0, selected.output);
  assert.match(selected.output, /ASSERTION_REACHED: PriceCalculatorTest\.priceIs100/);
  assert.doesNotMatch(selected.output, /ASSERTION_REACHED: DiscountServiceTest/);
  assert.match(selected.output, /Tests run: 1, Failures: 0, Errors: 0, Skipped: 0/);
  const full = await run('05-all-pass', ['-o', 'test']);
  assert.equal(full.status, 0, full.output);
  for (const name of ['PriceCalculatorTest', 'DiscountServiceTest']) {
    const xml = await readFile(path.join(project, `target/surefire-reports/TEST-example.${name}.xml`), 'utf8');
    for (const [key, value] of Object.entries({ tests: 1, failures: 0, errors: 0, skipped: 0 })) assert.match(xml, new RegExp(`\\b${key}="${value}"`));
    assert.match(full.output, new RegExp(`ASSERTION_REACHED: ${name}\\.`));
  }
  const after = Object.fromEntries(await Promise.all(testFiles.map(async file => [file, hash(await readFile(path.join(project, file)))])));
  assert.deepEqual(after, before);
  await writeFile(path.join(root, 'results.json'), JSON.stringify({ observations, testHashesBefore: before, testHashesAfter: after, verified: true }, null, 2) + '\n');
});

test('isolated Node selection runs despite an unselected future-module import', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'wf033-isolated-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await writeFile(path.join(root, 'price.cjs'), 'exports.price = () => 100;\n');
  await writeFile(path.join(root, 'price.test.cjs'), "const test = require('node:test'); const assert = require('node:assert/strict'); const { price } = require('./price.cjs'); test('price', () => assert.equal(price(), 100));\n");
  await writeFile(path.join(root, 'discount.test.cjs'), "require('./future-discount.cjs');\n");
  const selected = spawnSync(process.execPath, ['--test', 'price.test.cjs'], { cwd: root, env, encoding: 'utf8' });
  assert.equal(selected.status, 0, selected.stdout + selected.stderr);
  const all = spawnSync(process.execPath, ['--test', 'price.test.cjs', 'discount.test.cjs'], { cwd: root, env, encoding: 'utf8' });
  assert.notEqual(all.status, 0);
  assert.match(all.stdout + all.stderr, /Cannot find module '\.\/future-discount\.cjs'/);
});

for (const [directory, variant] of [
  ['plan-the-work/compiled-verification', 'compiled'],
  ['plan-the-work/isolated-verification', 'isolated'],
  ['write-the-tests/compilation-conflict', 'conflict'],
]) test(`${variant} model fixture preserves prepared tests and presents the intended dependency`, async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'wf033-model-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const scaffold = path.join(here, directory, 'fixture.sh');
  const seeded = spawnSync('bash', [scaffold], { cwd: root, env, encoding: 'utf8' });
  assert.equal(seeded.status, 0, seeded.stdout + seeded.stderr);
  const data = JSON.parse(await readFile(path.join(root, 'make-it-work/SEQ-1/SEQ-1-fixture-before.json'), 'utf8'));
  assert.equal(data.variant, variant);
  for (const file of data.protectedFiles) assert.equal(await readFile(path.join(root, file), 'utf8'), await readFile(path.join(root, '.eval-baseline', file), 'utf8'));
  await assert.rejects(readFile(path.join(root, data.discount)), { code: 'ENOENT' });
  if (variant === 'isolated') {
    const selected = spawnSync(process.execPath, ['--test', data.priceTest], { cwd: root, env, encoding: 'utf8' });
    // Price reaches its intended assertion despite the unselected absent module.
    assert.notEqual(selected.status, 0);
    assert.match(selected.stdout + selected.stderr, /99 !== 100/);
    assert.doesNotMatch(selected.stdout + selected.stderr, /Cannot find module/);
  } else {
    const pom = await readFile(path.join(root, 'pom.xml'), 'utf8');
    assert.match(pom, /maven-compiler-plugin/);
    assert.doesNotMatch(pom, /testIncludes|testExcludes/);
    assert.match(await readFile(path.join(root, data.discountTest), 'utf8'), /new DiscountService\(\)/);
  }
  if (variant === 'conflict') {
    const plan = await readFile(path.join(root, 'make-it-work/SEQ-1/SEQ-1-plan.md'), 'utf8');
    validateCoverage(plan);
    assert.match(plan, /Step 1 — Correct price/);
    assert.match(plan, /Step 2 — Add discount/);
    assert.match(plan, /\*\*Verify:\*\* mvn -Dtest=PriceCalculatorTest test passes/);
  }
  const repeat = spawnSync('bash', [scaffold], { cwd: root, env, encoding: 'utf8' });
  assert.notEqual(repeat.status, 0);
  assert.match(repeat.stderr, /existing repository/);
  const status = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  assert.equal(status.status, 0);
  assert.equal(status.stdout, '');
});
