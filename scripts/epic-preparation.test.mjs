import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initEpicRun, inspectEpicRun, evolve } from './epic-workflow.mjs';
import { applyBoundEpicEvent } from './test-support/bound-epic.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { epicContinuationHook } from './epic-continuation-hook.mjs';
import { epicStageBinding } from './epic-stage-binding.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
const epic = () => ({ version: 1, title: 'Exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export own orders.' }] });
async function fixture(t, autonomy = 'interactive', extra = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'epic-preparation-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = { title: 'Exports', goal: 'Export orders', autonomy, preparation_scope: 'refinement',
    sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Export own orders.' }], ...extra };
  const created = await initEpicRun({ root, input });
  let sequence = 0;
  return { ...created, root, input,
    apply: event => applyBoundEpicEvent({ root, run: created.run, event: { id: `event-${++sequence}`, ...event } }),
    show: () => inspectEpicRun({ root, run: created.run }),
    html: () => readFile(artifactJoin(created.directory, 'dashboard.html'), 'utf8') };
}
async function refine(f, input = epic()) {
  await f.apply({ type: 'decision', scope: 'preparation', source: 'user', text: 'Refine the epic', reference: 'Startup scope selection' });
  await f.apply({ type: 'intake' });
  const draft = await f.apply({ type: 'epic', input });
  assert.equal(draft.state.phase, 'product-refinement');
  return f.apply({ type: 'epic-refined' });
}
async function boundary(f, settle = true) {
  const reviewed = await refine(f);
  if (f.input.autonomy === 'autopilot') return reviewed;
  assert.equal(reviewed.state.pending.kind, 'epic-review');
  assert.equal(reviewed.next_action?.kind, undefined);
  const result = await f.apply({ type: 'accept', pending_id: reviewed.state.pending.id, reference: 'User accepted the complete refined epic' });
  if (!settle) return result;
  return f.apply({ type: 'refinement-publication', binding: result.state.epic.hash, outcome: 'unavailable', text: 'No Jira connector in this fixture.', reference: 'Fixture connector inventory' });
}

for (const autonomy of ['interactive', 'autopilot']) {
  test(`${autonomy} refinement endpoint is saved, stable, and releases the continuation guard`, async t => {
    const f = await fixture(t, autonomy);
    const result = await boundary(f), state = result.state;
    assert.equal(state.status, 'Paused');
    assert.equal(state.phase, 'epic-review');
    assert.equal(state.pending.kind, 'refinement-boundary');
    assert.equal(state.pending.question, 'Refinement complete.');
    assert.equal(state.preparation_scope, 'refinement');
    assert.equal(result.next_action.kind, 'refinement-complete');
    assert.match(result.next_action.resume_command, /drive-the-epic --resume/);
    assert.ok(result.next_action.resume_command.includes(f.directory));
    assert.match(result.next_action.instruction, /^Refinement complete\./);
    assert.match(result.next_action.instruction, /only when the user asks/);
    assert.doesNotMatch(result.next_action.instruction, /show the resume command|--resume|downstream preparation pending/);
    assert.equal(state.epic_accepted_hash, autonomy === 'interactive' ? state.epic.hash : null);
    assert.equal(state.architecture, null); assert.equal(state.lld, null);
    assert.equal(state.overview, null); assert.deepEqual(state.slices, []);
    assert.equal(state.decisions.some(d => d.scope === 'preparation' && d.source === 'user'), true);
    if (autonomy === 'autopilot') assert.equal(state.decisions.some(d => /Accepted/.test(d.text)), false);
    const html = await f.html();
    assert.match(html, /<strong>Refinement complete\.<\/strong>/);
    assert.doesNotMatch(html, /Resume (?:this run|after refinement|drive-the-epic)|drive-the-epic --resume|downstream preparation pending/);
    assert.match(html, /Refine[\s\S]*?status-complete">Complete/);
    assert.doesNotMatch(html, /http-equiv="refresh"|is waiting for your input|Preparation complete\./);
    const shown = await f.show();
    assert.deepEqual(shown.state, state);
    assert.deepEqual(shown.next_action, result.next_action);
    const refreshed = JSON.parse(execFileSync(process.execPath, [controller, 'refresh', '--root', f.root, '--run', f.run], { encoding: 'utf8' }));
    assert.deepEqual(refreshed.state, state);
    assert.equal(refreshed.next_action.kind, 'refinement-complete');
    assert.deepEqual(refreshed.next_action, result.next_action);
    const transcript = path.join(f.root, 'session.jsonl');
    await writeFile(transcript, [
      { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', id: 'show', input: { command: `node '${controller}' show --root '${f.root}' --run '${f.run}'` } }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'show', content: JSON.stringify(result) }] } },
    ].map(e => JSON.stringify(e)).join('\n') + '\n');
    assert.deepEqual(await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: transcript, cwd: f.root }), {});
    for (const event of [
      { type: 'answer', pending_id: state.pending.id, answer: 'Continue', reference: 'User answer' },
      { type: 'accept', pending_id: state.pending.id, reference: 'Accept again' },
      { type: 'architecture-choice', pending_id: state.pending.id, include: true },
      { type: 'slices', input: {} },
      { type: 'question', scope: 'post-preparation', question: 'Launch implementation?' },
      { type: 'revise', scope: 'architecture', reason: 'Bypass boundary', reference: 'Request' },
    ]) await assert.rejects(f.apply(event));
    assert.deepEqual((await f.show()).state, state);
  });
}

for (const [autonomy, configuration, phase] of [
  ['interactive', {}, 'architecture-choice'],
  ['interactive', { architecture: 'include', lld: 'include' }, 'architecture-repos'],
  ['autopilot', {}, 'architecture-repos'],
  ['autopilot', { architecture: 'skip' }, 'slice'],
]) {
  test(`${autonomy} explicit resume preserves downstream choices and enters ${phase}`, async t => {
    const f = await fixture(t, autonomy, configuration), before = (await boundary(f)).state;
    await assert.rejects(f.apply({ type: 'resume' }), /reference/);
    await assert.rejects(f.apply({ type: 'resume', reference: 'Automatic continuation', source: 'automatic' }), /explicit user/);
    const event = { id: 'resume-boundary', type: 'resume', reference: 'User ran drive-the-epic --resume' };
    const resumed = await f.apply(event);
    assert.equal(resumed.state.preparation_scope, 'full'); assert.equal(resumed.state.phase, phase);
    assert.doesNotMatch(await f.html(), /Path: Refinement only|class="phase-step outside-scope"|class="scope-note"/);
    assert.equal(resumed.state.architecture_mode, before.architecture_mode);
    assert.equal(resumed.state.lld_mode, before.lld_mode);
    assert.deepEqual(resumed.state.epic, before.epic);
    assert.equal(resumed.state.epic_accepted_hash, before.epic_accepted_hash);
    assert.equal(resumed.state.decisions.at(-1).scope, 'preparation');
    assert.equal(resumed.state.decisions.at(-1).source, 'user');
    assert.notEqual(resumed.next_action?.kind, 'refinement-complete');
    assert.deepEqual((await f.apply(event)).state, resumed.state, 'exact retries are idempotent');
    await assert.rejects(f.apply({ type: 'resume', reference: 'Repeat resume' }), /Only stopped/);
  });
}

test('failure stop/resume preserves the boundary; epic revision retains refinement scope', async t => {
  const f = await fixture(t), before = (await boundary(f)).state;
  await f.apply({ type: 'stop', reason: 'External interruption' });
  const restored = await f.apply({ type: 'resume' });
  assert.deepEqual(restored.state.pending, before.pending);
  assert.equal(restored.state.preparation_scope, 'refinement');
  assert.equal(restored.next_action.kind, 'refinement-complete');
  await f.apply({ type: 'revise', scope: 'epic', reason: 'Clarify export behavior', reference: 'User revision request' });
  await f.apply({ type: 'epic', input: epic() });
  const reviewed = await f.apply({ type: 'epic-refined' });
  const accepted = await f.apply({ type: 'accept', pending_id: reviewed.state.pending.id, reference: 'Accepted revision' });
  assert.equal(accepted.next_action.kind, 'refinement-complete');
});

test('unresolved explicitly deferred requirements remain visible at the endpoint', async t => {
  const f = await fixture(t);
  await f.apply({ type: 'intake' });
  const input = epic(); input.open_items = ['Which export format?'];
  await f.apply({ type: 'epic', input });
  await f.apply({ type: 'refinement-questions', questions: [{ id: 'Q-1', category: 'product', text: 'Which export format?', origin_stage: 'close-the-gaps', reference: 'User brief' }] });
  await assert.rejects(f.apply({ type: 'epic-refined' }), /defer pending/);
  await f.apply({ type: 'refinement-result', question_id: 'Q-1', disposition: 'deferred', text: 'User explicitly deferred', reference: 'Actual user deferral', source: 'user' });
  const reviewed = await f.apply({ type: 'epic-refined' });
  const result = await f.apply({ type: 'accept', pending_id: reviewed.state.pending.id, reference: 'Accepted with deferral' });
  assert.equal(result.next_action.kind, 'offer-refinement-publication');
  assert.deepEqual(result.state.open_items, ['Which export format?']);
  assert.match(await f.html(), /Which export format\?/);
});

test('full, omitted and legacy scope retain the full route; invalid scope is rejected', async t => {
  for (const preparation_scope of ['full', undefined]) {
    const f = await fixture(t, 'autopilot', { preparation_scope, architecture: 'skip' });
    assert.equal(f.state.preparation_scope, 'full');
    const result = await refine(f);
    assert.equal(result.state.phase, 'slice');
    const legacy = structuredClone(result.state);
    delete legacy.preparation_scope;
    legacy.phase = 'product-refinement';
    const next = evolve(legacy, { id: 'legacy-refined', type: 'epic-refined', stage_binding: epicStageBinding(legacy) });
    assert.equal(next.phase, 'slice');
    assert.equal(next.preparation_scope, undefined);
    for (const extra of [{ preparation_scope: 'unknown' }, { workflow: 'architecture', preparation_scope: 'refinement' }]) {
      await assert.rejects(initEpicRun({ root: f.root, input: { ...f.input, ...extra } }), /preparation_scope/);
    }
  }
});

function pub(state, outcome, extra = {}) {
  return { type: 'refinement-publication', binding: state.epic.hash, outcome,
    text: `Jira publication ${outcome}`, reference: 'Actual user selection or connector evidence', ...extra };
}
test('publication consent is separate from the boundary and survives interruption', async t => {
  const f = await fixture(t), result = await boundary(f, false), original = result.state.pending;
  assert.equal(result.next_action.kind, 'offer-refinement-publication');
  const q = await f.apply(pub(result.state, 'question', { question: 'Replace ABC-1 description with the linked requirement?', options: ['Save to Jira', 'Keep local'] }));
  assert.deepEqual(q.state.pending, original);
  assert.equal(q.next_action.kind, 'refinement-publication-pending');
  const transcript = path.join(f.root, 'publication-session.jsonl');
  const records = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', id: 'show-publication', input: { command: `node '${controller}' show --root '${f.root}' --run '${f.run}'` } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'show-publication', content: JSON.stringify(q) }] } },
  ];
  await writeFile(transcript, records.map(r => JSON.stringify(r)).join('\n') + '\n');
  assert.equal((await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: transcript, cwd: f.root })).decision, 'block');
  records.push({ type: 'assistant', timestamp: new Date(Date.now() + 1000).toISOString(), message: { content: [{ type: 'text', text: `${q.state.refinement_publication.question} Save to Jira / Keep local` }] } });
  await writeFile(transcript, records.map(r => JSON.stringify(r)).join('\n') + '\n');
  assert.deepEqual(await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: transcript, cwd: f.root }), {});
  assert.match(await f.html(), /Replace ABC-1|http-equiv="refresh"/);
  await assert.rejects(f.apply(pub(q.state, 'answer', { pending_id: 'wrong', answer: 'Save to Jira' })), /match/);
  await assert.rejects(f.apply({ type: 'resume', reference: 'Continue' }), /Settle/);
  await f.apply({ type: 'stop', reason: 'Interruption' });
  const restored = await f.apply({ type: 'resume' });
  assert.deepEqual(restored.state.refinement_publication, q.state.refinement_publication);
  const declined = await f.apply(pub(q.state, 'answer', { pending_id: q.state.refinement_publication.pending_id, answer: 'Keep local' }));
  assert.deepEqual(declined.state.pending, original);
  assert.equal(declined.next_action.kind, 'refinement-complete');
  assert.doesNotMatch(await f.html(), /http-equiv="refresh"/);
});
test('publication journals lost create responses and prevents duplicate writes', async t => {
  const f = await fixture(t), { state } = await boundary(f, false);
  const question = await f.apply(pub(state, 'question', { question: 'Create one Epic in ABC?', options: ['Save to Jira', 'Keep local'] }));
  const authorized = await f.apply(pub(state, 'answer', { pending_id: question.state.refinement_publication.pending_id, answer: 'Save to Jira' }));
  assert.equal(authorized.next_action.kind, 'refinement-publication-pending');
  const intent = pub(state, 'intent', { operation: 'create', target: 'ABC Epic', consent_reference: 'User approved concrete create preview' });
  await f.apply(intent);
  await assert.rejects(f.apply(intent), /reconcile/);
  await f.apply(pub(state, 'uncertain'));
  await assert.rejects(f.apply(intent), /Reconcile/);
  await assert.rejects(f.apply(pub(state, 'declined')), /Reconcile/);
  const saved = await f.apply(pub(state, 'saved', { url: 'https://jira.example/browse/ABC-1', verified: true }));
  assert.equal(saved.state.refinement_publication.status, 'saved');
  assert.match(await f.html(), /href="https:\/\/jira.example\/browse\/ABC-1"/);
  assert.equal(saved.state.status, 'Paused');
  assert.equal(saved.state.architecture, null);
  await assert.rejects(f.apply(intent), /reconcile/);
});
test('stale requirement consent and unverified Jira saves are rejected', async t => {
  const f = await fixture(t), { state } = await boundary(f, false);
  await assert.rejects(f.apply(pub(state, 'intent', { binding: 'old', operation: 'update', target: 'ABC-1', consent_reference: 'Old preview' })), /Stale/);
  await assert.rejects(f.apply(pub(state, 'intent', { operation: 'update', target: 'ABC-1', preview_remote_hash: 'remote-v1', current_remote_hash: 'remote-v2', consent_reference: 'User approved previous preview' })), /Remote description changed/);
  await f.apply(pub(state, 'intent', { operation: 'update', target: 'ABC-1', preview_remote_hash: 'remote-v1', current_remote_hash: 'remote-v1', consent_reference: 'User approved replacing description' }));
  await assert.rejects(f.apply(pub(state, 'saved', { url: 'https://jira.example/browse/ABC-1' })), /read-back/);
  await f.apply(pub(state, 'failed'));
  assert.equal((await f.show()).state.epic.hash, state.epic.hash);
  const auto = await fixture(t, 'autopilot'), end = await boundary(auto);
  await assert.rejects(auto.apply(pub(end.state, 'unavailable')), /Interactive/);
});

test('legacy endpoints acquire no offer; changed requirements require fresh publication', async t => {
  const f = await fixture(t), { state } = await boundary(f);
  const legacy = structuredClone(state);
  delete legacy.refinement_publication_version;
  delete legacy.refinement_publication;
  const { refinementAction } = await import('./lib/epic-preparation.mjs');
  assert.equal(refinementAction(legacy, f.root).next_action.kind, 'refinement-complete');
  await f.apply({ type: 'revise', scope: 'epic', reason: 'Add JSON support', reference: 'User request' });
  const input = epic(); input.categories[0].content = 'Export own orders in CSV or JSON.';
  await f.apply({ type: 'epic', input });
  const reviewed = await f.apply({ type: 'epic-refined' });
  const accepted = await f.apply({ type: 'accept', pending_id: reviewed.state.pending.id, reference: 'User accepted new requirement' });
  assert.equal(accepted.next_action.kind, 'offer-refinement-publication');
  await assert.rejects(f.apply(pub(state, 'intent', { operation: 'update', target: 'ABC-1', consent_reference: 'Old consent' })), /Stale/);
});
