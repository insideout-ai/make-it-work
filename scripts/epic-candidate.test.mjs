import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { applyBoundEpicEvent } from './test-support/bound-epic.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const epic = content => ({ version: 1, title: 'Order exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content }] });
async function fixture(t, autonomy) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-candidate-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const f = await initEpicRun({ root, input: { title: 'Order exports', goal: 'Export own orders', autonomy, preparation_scope: 'refinement', sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Export own orders.' }] } });
  let id = 0;
  return { ...f, root, apply: event => applyBoundEpicEvent({ root, run: f.run, event: { id: `event-${++id}`, ...event } }) };
}
for (const autonomy of ['interactive', 'autopilot']) {
  test(`${autonomy} saves corrected candidates without handoff and completes with the exact reviewed artifact`, async t => {
    const f = await fixture(t, autonomy);
    await assert.rejects(f.apply({ type: 'epic-candidate', input: epic('Premature candidate') }), /product-refinement/);
    await f.apply({ type: 'intake' });
    const draft = await f.apply({ type: 'epic', input: epic('Export own orders.') });
    const original = await readFile(artifactJoin(f.directory, draft.state.epic.path), 'utf8');
    const event = { id: 'corrected-candidate', type: 'epic-candidate', input: epic('Export only the authenticated customer’s orders; an empty CSV contains headers.') };
    const saved = await f.apply(event);
    assert.equal(saved.state.phase, 'product-refinement');
    assert.equal(saved.state.status, 'In Progress');
    assert.equal(saved.state.pending, null);
    assert.equal(saved.state.epic_accepted_hash, null);
    assert.deepEqual(saved.state.slices, []);
    assert.notEqual(saved.state.epic.path, draft.state.epic.path);
    assert.match(await readFile(artifactJoin(f.directory, saved.state.epic.path), 'utf8'), /empty CSV contains headers/);
    assert.equal(await readFile(artifactJoin(f.directory, draft.state.epic.path), 'utf8'), original);
    assert.deepEqual((await f.apply(event)).state.epic, saved.state.epic, 'an exact retry never writes another candidate');
    assert.deepEqual((await inspectEpicRun({ root: f.root, run: f.run })).state.epic, saved.state.epic);
    // Represents a completed external review of this exact saved candidate; the controller does not fabricate a review receipt.
    const complete = await f.apply({ type: 'epic-refined' });
    assert.deepEqual(complete.state.epic, saved.state.epic, 'completion does not rewrite the reviewed file or hash');
    assert.equal(complete.state.pending.kind, autonomy === 'autopilot' ? 'refinement-boundary' : 'epic-review');
    await assert.rejects(f.apply({ type: 'epic-candidate', input: epic('Too late') }));
  });
}

test('saving a candidate retains unanswered product questions and cannot bypass completion checks', async t => {
  const f = await fixture(t, 'interactive');
  await f.apply({ type: 'intake' });
  await f.apply({ type: 'epic', input: epic('Export own orders.') });
  const input = epic('Export own orders; file format remains undecided.');
  input.open_items = ['Which format?'];
  const candidate = await f.apply({ type: 'epic-candidate', input, questions: [{ id: 'Q-1', category: 'product', text: 'Which format?', origin_stage: 'close-the-gaps', reference: 'User brief', slice_ids: [] }] });
  assert.equal(candidate.state.questions[0].status, 'open');
  await assert.rejects(f.apply({ type: 'epic-refined' }), /defer pending/);
  const current = await inspectEpicRun({ root: f.root, run: f.run });
  assert.equal(current.state.phase, 'product-refinement');
  assert.deepEqual(current.state.epic, candidate.state.epic);
});
