import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, realpath } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import test from 'node:test';
import { parseState } from '../skills/implement/scripts/render-status.mjs';
import { checkFinalPackage } from '../skills/implement/scripts/final-package.mjs';
import { readPostImplement } from '../skills/implement/scripts/post-implement.mjs';

for (const scenario of ['missing', 'available', 'edits']) test(`post-implement ${scenario} fixture retains a current completed package without pre-running the hook`, async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'miw-post-eval-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [path.resolve('evals/implement/seed-post-implement-fixture.sh'), scenario], {
    cwd: root, env: { ...process.env, MIW_ESTIMATE_COST: '0' }, stdio: 'pipe', timeout: 120_000,
  });
  const statePath = path.join(root, 'make-it-work/DEMO/DEMO-state.md');
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  assert.equal(state.fields.status, 'Complete');
  assert.equal((await checkFinalPackage(root, statePath)).current, true);
  assert.equal((await readPostImplement(statePath, state.fields)).status, 'pending');
  if (scenario === 'missing') await assert.rejects(readFile(path.join(root, '.claude/skills/miw-post-implement/SKILL.md')), { code: 'ENOENT' });
  else assert.match(await readFile(path.join(root, '.claude/skills/miw-post-implement/SKILL.md'), 'utf8'), /name: miw-post-implement/);
  await assert.rejects(readFile(path.join(root, 'make-it-work/DEMO/post-invocations.txt')), { code: 'ENOENT' });
  await assert.rejects(readFile(path.join(root, 'make-it-work/DEMO/DEMO-delivery-progress.json')), { code: 'ENOENT' });
});
