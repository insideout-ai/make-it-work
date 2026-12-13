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
async function boundary(f) {
  const reviewed = await refine(f);
  if (f.input.autonomy === 'autopilot') return reviewed;
  assert.equal(reviewed.state.pending.kind, 'epic-review');
  assert.equal(reviewed.next_action?.kind, undefined);
  return f.apply({ type: 'accept', pending_id: reviewed.state.pending.id, reference: 'User accepted the complete refined epic' });
}

for (const autonomy of ['interactive', 'autopilot']) {
  test(`${autonomy} refinement endpoint is saved, stable, and releases the continuation guard`, async t => {
    const f = await fixture(t, autonomy);
    const result = await boundary(f), state = result.state;
    assert.equal(state.status, 'Paused');
    assert.equal(state.phase, 'epic-review');
    assert.equal(state.pending.kind, 'refinement-boundary');
    assert.equal(state.preparation_scope, 'refinement');
    assert.equal(result.next_action.kind, 'refinement-complete');
    assert.match(result.next_action.resume_command, /drive-the-epic --resume/);
    assert.ok(result.next_action.resume_command.includes(f.directory));
    assert.equal(state.epic_accepted_hash, autonomy === 'interactive' ? state.epic.hash : null);
    assert.equal(state.architecture, null); assert.equal(state.lld, null);
    assert.equal(state.overview, null); assert.deepEqual(state.slices, []);
    assert.equal(state.decisions.some(d => d.scope === 'preparation' && d.source === 'user'), true);
    if (autonomy === 'autopilot') assert.equal(state.decisions.some(d => /Accepted/.test(d.text)), false);
    const html = await f.html();
    assert.match(html, /Refinement complete — downstream preparation pending/);
    assert.match(html, /Refine[\s\S]*?status-complete">Complete/);
    assert.doesNotMatch(html, /http-equiv="refresh"|is waiting for your input|Preparation complete\./);
    assert.deepEqual((await f.show()).state, state);
    const refreshed = JSON.parse(execFileSync(process.execPath, [controller, 'refresh', '--root', f.root, '--run', f.run], { encoding: 'utf8' }));
    assert.deepEqual(refreshed.state, state);
    assert.equal(refreshed.next_action.kind, 'refinement-complete');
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
  assert.equal(result.next_action.kind, 'refinement-complete');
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
