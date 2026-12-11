import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initEpicRun, inspectEpicRun, updateEpicRun, evolve } from './epic-workflow.mjs';
import { applyBoundEpicEvent } from './test-support/bound-epic.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const choices = [{ label: 'Yes (Recommended)', description: 'Include this behavior.' }, { label: 'Skip — decide later (TBD)', description: 'Keep this unresolved.' }];
const questions = (count = 4) => Array.from({ length: count }, (_, i) => ({ id: `Q-${i + 1}`, question: `Should we include capability ${i + 1}?`, options: choices, ...(i === 1 ? { multi_select: true } : {}) }));
async function fixture(t, autonomy = 'interactive') {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-interview-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const created = await initEpicRun({ root, input: { title: 'Exports', goal: 'Reconcile orders', autonomy, architecture: 'skip', sources: [{ id: 'brief', reference: 'User brief', available: true, content: 'Export own orders.' }] } });
  const options = { root, run: created.run };
  let n = 0;
  const apply = event => applyBoundEpicEvent({ ...options, event: { id: `event-${++n}`, ...event } });
  await apply({ type: 'intake' });
  return { ...created, ...options, apply, show: () => inspectEpicRun(options), html: () => readFile(artifactJoin(created.directory, 'dashboard.html'), 'utf8') };
}

test('four questions persist before prompting; partial answers survive resume and block later work', async t => {
  const f = await fixture(t);
  const event = { id: 'wave-1', type: 'question', questions: questions() };
  const waiting = await f.apply(event), pending_id = waiting.state.pending.id;
  assert.deepEqual((await f.show()).state.pending.questions, questions());
  assert.equal(waiting.state.status, 'Paused');
  assert.equal(waiting.state.history.at(-1).pending_id, pending_id);
  assert.deepEqual(waiting.state.history.at(-1).questions, questions());
  let html = await f.html();
  for (const q of questions()) assert.ok(html.includes(q.question));
  assert.ok(html.includes(choices[0].description));
  await assert.rejects(f.apply({ type: 'question', questions: questions(1) }), /pending input/);
  await assert.rejects(f.apply({ type: 'answer', pending_id, answers: {} , reference: 'Empty tool response' }), /nonempty answers/);
  assert.deepEqual((await f.show()).state, waiting.state);

  const partialEvent = { id: 'partial', type: 'answer', pending_id, answers: { 'Q-1': 'Yes (Recommended)', 'Q-2': ['Yes (Recommended)', 'Custom user selection'] }, reference: 'Actual user partial response' };
  const partial = await f.apply(partialEvent);
  assert.equal(partial.state.status, 'Paused');
  assert.deepEqual(partial.state.pending.answers, partialEvent.answers);
  assert.deepEqual(partial.state.history.at(-1).answers, partialEvent.answers);
  assert.equal(partial.state.history.at(-1).reference, partialEvent.reference);
  assert.equal(partial.state.decisions.at(-1).source, 'user');
  assert.deepEqual((await f.apply(partialEvent)).state, partial.state, 'identical retry does not duplicate answers or decisions');
  html = await f.html();
  assert.match(html, /Answered:<\/strong> Yes \(Recommended\)/);
  assert.match(html, /Custom user selection/);
  assert.match(html, /Awaiting answer/);

  await f.apply({ type: 'stop', reason: 'Session interrupted' });
  const resumed = await f.apply({ type: 'resume' });
  assert.equal(resumed.state.status, 'Paused');
  assert.deepEqual(resumed.state.pending, partial.state.pending);
  await f.apply({ type: 'answer', pending_id, answers: { 'Q-1': 'User corrected this answer' }, reference: 'Actual correction while batch is pending' });
  const complete = await f.apply({ type: 'answer', pending_id, answers: { 'Q-3': 'Skip — decide later (TBD)', 'Q-4': 'User free text <script>' }, reference: 'Actual remaining answers' });
  assert.equal(complete.state.status, 'In Progress');
  assert.equal(complete.state.phase, 'shape');
  assert.equal(complete.state.pending, null);
  assert.match(await f.html(), /User free text &lt;script&gt;/);
  assert.doesNotMatch(await f.html(), /<script>User free text/);
  assert.deepEqual((await f.apply(event)).state, complete.state, 'replaying the batch never reopens it');
  const later = await f.apply({ type: 'question', questions: [{ ...questions(1)[0], id: 'Q-5', question: 'An independent fifth question, now shown in the next batch?' }] });
  assert.equal(later.state.pending.questions.length, 1);
  assert.notEqual(later.state.pending.id, pending_id);
});

test('malformed batches and mismatched answers preserve the saved checkpoint', async t => {
  const f = await fixture(t), before = (await f.show()).state;
  for (const payload of [
    { questions: [] }, { questions: questions(5) }, { questions: [questions(1)[0], questions(1)[0]] },
    { questions: questions(1), question: 'Ambiguous single question' },
    { questions: [{ ...questions(1)[0], options: [] }] },
    { questions: [{ ...questions(1)[0], multi_select: 'yes' }] },
  ]) await assert.rejects(f.apply({ type: 'question', ...payload }));
  assert.deepEqual((await f.show()).state, before);
  const { state } = await f.apply({ type: 'question', questions: questions(2) });
  for (const payload of [
    { answers: { unknown: 'Yes' } }, { answers: { 'Q-1': '' } }, { answers: { 'Q-1': ['Yes'] } },
    { answers: { 'Q-1': 'Yes', 'Q-2': [] } }, { answers: { 'Q-1': 'Yes' }, reference: '' },
    { answer: 'Yes' }, { answers: { 'Q-1': 'Yes' }, source: 'automatic' },
    { answers: { 'Q-1': 'Yes' }, pending_id: 'stale' },
  ]) await assert.rejects(f.apply({ type: 'answer', pending_id: state.pending.id, reference: 'User response', ...payload }));
  assert.deepEqual((await f.show()).state, state);
});

test('each refinement batch entry must belong to the current round; answers retain separate dispositions', async t => {
  const f = await fixture(t);
  await f.apply({ type: 'epic', input: { version: 1, title: 'Exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export own orders.' }] } });
  const qs = questions(2).map((q, i) => ({ id: q.id, text: q.question, category: i ? 'architecture' : 'product', ...(i ? { design_scope: 'hld' } : {}), origin_stage: 'close-the-gaps', reference: 'Saved brief' }));
  await f.apply({ type: 'refinement-questions', questions: qs });
  const batch = questions(2).map(q => ({ ...q, question_id: q.id }));
  await assert.rejects(f.apply({ type: 'question', questions: questions(2) }), /registered question_id/);
  await assert.rejects(f.apply({ type: 'question', questions: batch }), /current round/);
  await assert.rejects(f.apply({ type: 'question', questions: [batch[0], { ...batch[0], id: 'duplicate-registry' }] }), /Duplicate refinement/);
  const pending = await f.apply({ type: 'question', questions: [batch[0]] });
  const answered = await f.apply({ type: 'answer', pending_id: pending.state.pending.id, answers: { 'Q-1': 'Skip — decide later (TBD)' }, reference: 'User explicitly deferred' });
  assert.equal(answered.state.questions[0].status, 'open', 'answering alone cannot claim a requirement is resolved');
  await f.apply({ type: 'refinement-result', question_id: 'Q-1', disposition: 'deferred', text: 'User explicitly deferred', source: 'user', reference: 'Actual user answer' });
  assert.equal((await f.show()).state.questions[0].status, 'deferred');
});

test('all interview phases support batches without bypassing prerequisite or approval checkpoints', async t => {
  const f = await fixture(t), state = (await f.show()).state;
  for (const phase of ['shape', 'product-refinement', 'architecture', 'lld', 'product-followup', 'architecture-followup', 'spike-resolution']) {
    const q = { ...questions(1)[0], question_id: 'registry-1' };
    const input = { ...state, phase, architecture_supporting_complete: true, questions: [{ id: 'registry-1', status: 'open', category: ['lld', 'architecture-followup'].includes(phase) ? 'architecture' : 'product' }] };
    assert.equal(evolve(input, { id: 'batch', type: 'question', questions: [q] }).pending.questions[0].question_id, 'registry-1');
  }
  assert.throws(() => evolve({ ...state, phase: 'architecture', architecture_supporting_complete: false }, { id: 'batch', type: 'question', questions: questions() }), /supporting documents/);
  assert.throws(() => evolve({ ...state, phase: 'architecture' }, { id: 'batch', type: 'question', site: 'supporting-documents', questions: questions() }), /prerequisite checkpoints/);
  for (const phase of ['intake', 'epic-review', 'architecture-repos', 'architecture-review', 'lld-review', 'slice', 'complete']) {
    assert.throws(() => evolve({ ...state, phase }, { id: 'batch', type: 'question', questions: questions() }), /prerequisite checkpoints/);
  }
});

test('Autopilot and single-question compatibility retain their existing behavior', async t => {
  const auto = await fixture(t, 'autopilot');
  await assert.rejects(auto.apply({ type: 'question', questions: questions() }), /cannot wait/);
  const f = await fixture(t);
  const paused = await f.apply({ type: 'question', question: 'Describe the users' });
  await assert.rejects(f.apply({ type: 'answer', pending_id: paused.state.pending.id, answers: { 'Q-1': 'Owners' }, reference: 'User answer' }), /single pending question/);
  const done = await f.apply({ type: 'answer', pending_id: paused.state.pending.id, answer: 'Owners', reference: 'User answer' });
  assert.equal(done.state.status, 'In Progress');
  assert.equal(done.state.decisions.at(-1).text, 'Owners');
});

test('failed dashboard refresh is repaired by replaying the identical batch event', async t => {
  const f = await fixture(t);
  const dashboard = artifactJoin(f.directory, 'dashboard.html');
  await rm(dashboard); await mkdir(dashboard);
  const event = { id: 'recover-batch', type: 'question', questions: questions() };
  await assert.rejects(updateEpicRun({ root: f.root, run: f.run, event }), /Not a regular file/);
  const saved = await f.show();
  assert.equal(saved.state.status, 'Paused');
  await rm(dashboard, { recursive: true });
  const replayed = await updateEpicRun({ root: f.root, run: f.run, event });
  assert.deepEqual(replayed.state, saved.state);
  assert.match(await f.html(), /Interview questions/);
});
