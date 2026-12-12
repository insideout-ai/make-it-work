import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';
import { prepareBatch } from '../scripts/epic-batch.mjs';
import { updateEpicRun } from '../scripts/epic-workflow.mjs';
import { sharedBatchOptions } from '../scripts/lib/epic-batch-state.mjs';

test('shared-checkout model fixture requires the actual saved setup preview and unanswered choice', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-shared-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const base = fileURLToPath(new URL('./drive-the-epic/shared-checkout-offer/', import.meta.url));
  execFileSync('bash', [path.join(base, 'fixture.sh')], { cwd: root, stdio: 'pipe' });
  const run = path.basename((await readFile(path.join(root, 'run-location.txt'), 'utf8')).trim());
  const grader = parseGrader(await readFile(path.join(base, 'graders/preview.md'), 'utf8'), 'preview.md');
  const context = transcriptContext(JSON.stringify({ type: 'result', result: 'Deterministic fixture validation only; no model ran.' }), root);
  assert.equal((await gradeHeadlessLocal(grader, context)).passed, false);
  await prepareBatch(root, run, { execution: 'shared-checkout', repos: ['api', 'web'].map(id => ({ root: path.join(root, id), base: 'main' })) });
  assert.equal((await gradeHeadlessLocal(grader, context)).passed, false);
  await updateEpicRun({ root, run, event: { id: 'actual-question', type: 'question', scope: 'post-preparation', site: 'implementation-batch-choice', question: 'Approve the shared setup and local commits?', options: sharedBatchOptions } });
  assert.equal((await gradeHeadlessLocal(grader, context)).passed, true);
});
