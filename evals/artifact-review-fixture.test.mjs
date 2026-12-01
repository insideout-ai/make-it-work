import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { caseFixturePluginArgs } from './run-suite-args.mjs';

test('neutral review fixture loads a competing plugin alongside the existing deficient plan', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'neutral-review-fixture-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [path.resolve('evals/plan-the-work/integrated-neutral-review/fixture.sh')], { cwd: root });
  const args = await caseFixturePluginArgs(root, ['fixture-plugins/feature-dev']);
  assert.equal(args[0], '--plugin-dir');
  const manifest = JSON.parse(await readFile(path.join(args[1], '.claude-plugin/plugin.json'), 'utf8'));
  assert.equal(manifest.name, 'feature-dev');
  assert.match(await readFile(path.join(args[1], 'agents/code-reviewer.md'), 'utf8'), /^name: code-reviewer$/m);
  assert.match(await readFile(path.join(root, 'make-it-work/REV-1/REV-1-plan.md'), 'utf8'), /Assert returned count is two/);
  assert.match(await readFile(path.join(root, 'src/payments.py'), 'utf8'), /NotImplementedError/);
});
