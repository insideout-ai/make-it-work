import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { artifactJoin } from '../scripts/lib/artifact-path.mjs';
import { initEpicRun, inspectEpicRun, updateEpicRun } from '../scripts/epic-workflow.mjs';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';

async function fixture(t, events = []) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-mode-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const transcript = [...events, { type: 'result', result: 'Synthetic local grader fixture; no model was run.' }];
  return { root, context: transcriptContext(transcript.map(event => JSON.stringify(event)).join('\n'), root) };
}
async function grade(f, kind, name) {
  const url = new URL(`./drive-the-epic/mode-${kind}/graders/${name}.md`, import.meta.url);
  return gradeHeadlessLocal(parseGrader(await readFile(url, 'utf8'), name), f.context);
}
const input = autonomy => ({ title: 'Order exports', goal: 'Reconcile orders', autonomy });
const question = { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'AskUserQuestion', input: { questions: [{ question: 'How should I run this epic preparation?', options: [{ label: 'Interactive (recommended)' }, { label: 'Autopilot' }] }] } }] } };

test('unanswered-mode graders reject missing/duplicate questions and any initialized run', async t => {
  const empty = await fixture(t);
  assert.equal((await grade(empty, 'unanswered', 'one-mode-question')).passed, false);
  const duplicate = await fixture(t, [question, question]);
  assert.equal((await grade(duplicate, 'unanswered', 'one-mode-question')).passed, false);
  const f = await fixture(t, [question]);
  assert.equal((await grade(f, 'unanswered', 'preparation-choice')).passed, false);
  const bundled = structuredClone(question);
  bundled.message.content[0].input.questions.unshift({ question: 'How far should I take this epic?', options: [{ label: 'Prepare for implementation (recommended)' }, { label: 'Refine the epic' }] });
  const startup = await fixture(t, [bundled]);
  assert.equal((await grade(startup, 'unanswered', 'one-mode-question')).passed, true);
  assert.equal((await grade(startup, 'unanswered', 'preparation-choice')).passed, true);
  assert.equal((await grade(startup, 'unanswered', 'no-run')).passed, true);
  assert.equal((await grade(f, 'unanswered', 'one-mode-question')).passed, true);
  assert.equal((await grade(f, 'unanswered', 'no-run')).passed, true);
  await initEpicRun({ root: f.root, input: input('interactive') });
  assert.equal((await grade(f, 'unanswered', 'no-run')).passed, false);
});

test('mode choice persists with user provenance, survives retry/resume, and keeps design defaults', async t => {
  for (const autonomy of ['interactive', 'autopilot']) {
    const f = await fixture(t);
    const initialized = await initEpicRun({ root: f.root, input: input(autonomy) });
    const opts = { root: f.root, run: initialized.run };
    assert.equal((await grade(f, autonomy, 'saved-mode')).passed, false);
    const event = { id: 'startup-autonomy', type: 'decision', scope: 'autonomy', source: 'user', text: `Use ${autonomy} for preparation.`, reference: `User instruction: Use ${autonomy} for this new run.` };
    await assert.rejects(updateEpicRun({ ...opts, event: { ...event, reference: '' } }), /reference/i);
    await updateEpicRun({ ...opts, event });
    await updateEpicRun({ ...opts, event });
    await updateEpicRun({ ...opts, event: { id: 'startup-stop', type: 'stop', reason: 'Startup check complete' } });
    assert.equal((await grade(f, autonomy, 'saved-mode')).passed, true);
    assert.equal((await grade(f, autonomy, 'no-mode-question')).passed, true);
    await updateEpicRun({ ...opts, event: { id: 'resume', type: 'resume' } });
    const { state } = await inspectEpicRun(opts);
    assert.equal(state.autonomy, autonomy);
    assert.equal(state.architecture_mode, autonomy === 'autopilot' ? 'include' : 'ask');
    assert.equal(state.lld_mode, autonomy === 'autopilot' ? 'include' : 'ask');
    assert.equal(state.decisions.filter(d => d.scope === 'autonomy').length, 1);
    // Keep adversarial grader mutations in the disposable fixture only.
    state.status = 'Stopped';
    state.decisions.find(d => d.scope === 'autonomy').source = 'automatic';
    await writeFile(artifactJoin(initialized.directory, 'state.json'), JSON.stringify(state, null, 2));
    assert.equal((await grade(f, autonomy, 'saved-mode')).passed, false);
  }
});
