import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseState } from '../skills/implement/scripts/render-status.mjs';

test('Planned loading fixture reaches Plan through accepted refinement with unchanged source and tests', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'planned-loading-fixture-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  execFileSync('bash', [path.join(import.meta.dirname, 'implement/planned-instruction-loading/fixture.sh')],
    { cwd: root, env, stdio: 'pipe', timeout: 60000 });
  const directory = path.join(root, 'make-it-work/DEMO-LOAD');
  const files = await readdir(directory);
  const state = parseState(await readFile(path.join(directory, files.find(file => file.endsWith('-state.md'))), 'utf8'));
  assert.equal(state.fields.phase, 'plan');
  assert.equal(state.fields.mode, 'planned');
  assert.equal(state.fields.autonomy, 'autopilot');
  assert.equal(state.fields.status, 'In Progress');
  assert.equal(state.fields.compaction_checkpoint, 'skipped');
  assert.equal(state.fields.testing_readiness, 'none');
  assert.equal(state.fields.execution, 'not-started');
  assert.equal(state.fields.plan, 'none');
  assert.match(await readFile(path.join(root, state.fields.spec), 'utf8'), /Suspended members are denied/);
  assert.equal(await readFile(path.join(root, 'src/policy.js'), 'utf8'), await readFile(path.join(root, '.eval-policy.js'), 'utf8'));
  assert.equal(await readFile(path.join(root, 'test/policy.test.js'), 'utf8'), await readFile(path.join(root, '.eval-tests.js'), 'utf8'));
  assert.equal(execFileSync('git', ['branch', '--show-current'], { cwd: root, encoding: 'utf8' }).trim(), 'DEMO-LOAD');
});
