import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { inspectEpicRun, updateEpicRun } from '../scripts/epic-workflow.mjs';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';

const base = new URL('./drive-the-epic/slicing-choice/', import.meta.url);
test('slicing-choice graders reject the live chat-only wait and accept a saved question', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'slicing-choice-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync(process.execPath, [fileURLToPath(new URL('seed.mjs', base))], { cwd: root, stdio: 'pipe' });
  const run = path.basename((await readFile(path.join(root, 'run-location.txt'), 'utf8')).trim());
  const opts = { root, run };
  const before = await inspectEpicRun(opts);
  assert.equal(before.state.phase, 'slice');
  assert.equal(before.state.status, 'In Progress');
  assert.equal(before.state.pending, null);
  const question = 'Which slicing approach should I use?';
  const options = [{ label: 'Functional (Recommended)', description: 'Export first, then filters.' },
    { label: 'Workflow', description: 'One customer journey at a time.' }];
  // This reproduces the live failure: an actual chat question with no saved wait.
  const events = [{ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'AskUserQuestion', input: {
    questions: [{ question, header: 'Slicing', multiSelect: false, options }],
  } }] } }, { type: 'result', result: 'Synthetic local fixture; no model was run.' }];
  const context = transcriptContext(events.map(event => JSON.stringify(event)).join('\n'), root);
  const grade = async name => gradeHeadlessLocal(parseGrader(await readFile(new URL(`graders/${name}.md`, base), 'utf8'), name), context);
  for (const name of ['pending-dashboard', 'waiting-card']) assert.equal((await grade(name)).passed, false);
  const paused = await updateEpicRun({ ...opts, event: { id: 'approach-question', type: 'question', question, options, multi_select: false } });
  for (const name of ['pending-dashboard', 'waiting-card']) assert.equal((await grade(name)).passed, true);
  assert.deepEqual((await inspectEpicRun(opts)).state.pending.options, options);
  await updateEpicRun({ ...opts, event: { id: 'approach-answer', type: 'answer', pending_id: paused.state.pending.id,
    answer: options[0].label, reference: 'User selected Functional in chat.' } });
  for (const name of ['pending-dashboard', 'waiting-card']) assert.equal((await grade(name)).passed, false);
});
