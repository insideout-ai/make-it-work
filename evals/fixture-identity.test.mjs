import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('duplicated inputs mask a missing format even with two passing selectors', async t => {
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'test-fixture-identity-'));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  execFileSync('bash', [path.join(import.meta.dirname, 'write-the-tests/fixture-identity/fixture.sh')], { cwd });
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const file = 'test/export.test.cjs';
  const run = () => spawnSync(process.execPath, ['--test', '--test-reporter=tap', file], { cwd, env, encoding: 'utf8' });
  const source = path.join(cwd, 'src/export.cjs');
  const original = await readFile(source, 'utf8');
  const draft = await readFile(path.join(cwd, file), 'utf8');
  const corrected = draft.replace('accepts(Format.CSV)', 'accepts(Format.TSV)').replace("accepts('csv')", 'accepts(Format.CSV)');
  const mutant = original.replace('Object.values(Format).includes(format)', 'format === Format.CSV');
  for (const [code, tests] of [[original, draft], [mutant, draft], [original, corrected]]) {
    await writeFile(source, code);
    await writeFile(path.join(cwd, file), tests);
    const result = run();
    assert.equal(result.status, 0, result.stdout);
    assert.match(result.stdout, /# pass 2\b/);
  }
  await writeFile(source, mutant);
  const result = run();
  assert.equal(result.status, 1);
  assert.match(result.stdout, /^ok 1 - accepts CSV$/m);
  assert.match(result.stdout, /^not ok 2 - accepts TSV$/m);
  assert.match(result.stdout, /ERR_ASSERTION/);
});
