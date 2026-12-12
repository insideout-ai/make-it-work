import { prepareBatch, cancelBatch } from './epic-batch.mjs';
import { batchOptions } from './lib/epic-batch-state.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { initEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { applyBoundEpicEvent } from './test-support/bound-epic.mjs';
import { captureEpicEvidence } from './epic-evidence.mjs';
import { epicContinuationHook } from './epic-continuation-hook.mjs';
import { prepareLaunch, launchSession } from './epic-implementation.mjs';
import { epicEvidenceBinding } from './epic-evidence-state.mjs';
import { launchOptions } from './epic-handoff.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
const backlog = { version: 1, title: 'Reports', approach: 'Functional', slices: [{ id: 'S-1', title: 'Sessions chart', kind: 'story', summary: 'See logged income.', content: 'Given logged sessions\nWhen I open Reports\nThen I see monthly income.', hard: [], parallel: { suitability: 'sequential', reason: 'One chart.' } }] };
async function fixture(t, autonomy = 'interactive') {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'epic-handoff-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' });
  git('init', '-b', 'main'); git('config', 'user.name', 'Fixture'); git('config', 'user.email', 'fixture@example.invalid');
  await writeFile(path.join(root, 'source.txt'), 'Reports'); git('add', '.'); git('commit', '-m', 'Initial');
  const created = await initEpicRun({ root, input: { title: 'Reports', goal: 'See income', architecture: 'skip', autonomy, sources: [{ id: 'brief', reference: 'chat', available: true, content: 'See monthly income.' }] } });
  let n = 0;
  const apply = event => applyBoundEpicEvent({ root, run: created.run, event: { id: `handoff-${++n}`, ...event } });
  await apply({ type: 'intake' });
  await apply({ type: 'epic', input: { version: 1, title: 'Reports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'See monthly income.' }] } });
  const review = await apply({ type: 'epic-refined' });
  if (review.state.pending) await apply({ type: 'accept', pending_id: review.state.pending.id, reference: 'User accepted epic.' });
  const completed = await apply({ type: 'slices', input: backlog });
  const transcript = path.join(root, 'session.jsonl');
  const events = [
    { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', id: 'completion', input: { command: `node '${controller}' show --root '${root}' --run '${created.run}'` } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'completion', content: JSON.stringify(completed) }] } },
  ];
  const check = async () => {
    await writeFile(transcript, events.map(e => JSON.stringify(e)).join('\n') + '\n');
    return epicContinuationHook({ hook_event_name: 'Stop', cwd: root, transcript_path: transcript });
  };
  const show = () => inspectEpicRun({ root, run: created.run });
  const capture = () => captureEpicEvidence({ root, run: created.run, enabled: false, archive: async () => ({ status: 'unavailable', reason: 'Fixture transcript unavailable.' }) });
  const prepare = () => prepareLaunch({ root, run: created.run, input: { slice_id: 'S-1', repos: [{ root, base: 'main' }] } });
  const ask = pending => events.push({ type: 'assistant', timestamp: new Date(Date.now() + 1000).toISOString(), message: { content: [{ type: 'tool_use', id: `ask-${pending.id}`, name: 'AskUserQuestion', input: { questions: [{ question: pending.question, header: 'Implement', multiSelect: false, options: pending.options.map(o => typeof o === 'string' ? { label: o, description: o } : o) }] } }] } });
  return { ...created, root, apply, completed, show, check, capture, prepare, ask, events };
}
const launchQuestion = { type: 'question', scope: 'post-preparation', site: 'implementation-launch', question: 'Launch the prepared S-1 implementation session?', options: launchOptions };

test('interactive completion returns capture then concrete launch action, including evidence replay; a generic closing offer cannot finish', async t => {
  const f = await fixture(t);
  assert.equal(f.completed.state.status, 'Complete');
  assert.equal(f.completed.next_action.kind, 'capture-session');
  f.events.push({ type: 'assistant', timestamp: new Date().toISOString(), message: { content: [{ type: 'text', text: 'I can launch S-1 if you want. Run /make-it-work:implement slice.md.' }] } });
  assert.equal((await f.check()).decision, 'block');
  const receipt = await f.capture();
  assert.equal(receipt.next_action.kind, 'offer-implementation');
  assert.match(receipt.next_action.commands.reconcile, /epic-implementation.mjs.*reconcile/);
  assert.equal((await f.show()).next_action.kind, 'offer-implementation');
  assert.equal((await f.capture()).next_action.kind, 'offer-implementation');
  assert.match((await f.check()).reason, /Keep preparation Complete/);
  assert.equal((await f.show()).state.status, 'Complete');
});

test('prepare alone and a saved but unpresented launch question do not release the guard; presenting it does', async t => {
  const f = await fixture(t); await f.capture();
  await assert.rejects(f.apply(launchQuestion), /Prepare a current implementation launch/);
  const preview = await f.prepare();
  assert.equal(preview.slice, 'S-1'); assert.equal(preview.repositories[0].base, 'main');
  assert.match(preview.repositories[0].sha, /^[a-f0-9]{40}$/);
  assert.equal((await f.check()).decision, 'block');
  await assert.rejects(f.apply({ ...launchQuestion, options: ['Yes', 'No'] }), /Use Launch session/);
  const question = await f.apply(launchQuestion);
  assert.equal(question.state.status, 'Complete');
  assert.equal((await f.check()).decision, 'block');
  f.ask(question.state.pending);
  const presented = f.events.at(-1);
  presented.isSidechain = true;
  assert.equal((await f.check()).decision, 'block', 'a child cannot present the parent question');
  delete presented.isSidechain;
  const timestamp = presented.timestamp;
  presented.timestamp = '2020-01-01T00:00:00Z';
  assert.equal((await f.check()).decision, 'block', 'an older presentation cannot release a new wait');
  presented.timestamp = timestamp;
  f.events.push({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: `ask-${question.state.pending.id}`, is_error: true, content: 'Question tool unavailable.' }] } });
  assert.equal((await f.check()).decision, 'block', 'a failed question tool requires the text fallback');
  f.events.pop();
  assert.deepEqual(await f.check(), {});
  assert.equal((await f.show()).state.implementation_orchestration.attempts[0].status, 'Prepared');
  await assert.rejects(launchSession(preview.request, { approval_hash: preview.approval_hash }), /Explicit/);
  await f.apply({ type: 'answer', pending_id: question.state.pending.id, answer: 'Not now', reference: 'User selected Not now.' });
  assert.deepEqual(await f.check(), {});
  assert.equal((await f.show()).next_action, undefined);
});

test('an unavailable optional evidence receipt still returns a launch action without reopening preparation', async t => {
  const f = await fixture(t);
  const binding = epicEvidenceBinding((await f.show()).state);
  const receipt = `miw-epic-evidence-r${binding.revision}-${binding.stateHash.slice(0, 16)}.json`;
  await writeFile(path.join(f.directory, 'reports', receipt), '{invalid receipt');
  const result = await f.capture();
  assert.equal(result.status, 'unavailable');
  assert.equal(result.next_action.kind, 'offer-implementation');
  assert.equal((await f.show()).state.status, 'Complete');
});

test('missing base and publication questions permit real waits and resume the launch offer after their answers', async t => {
  const f = await fixture(t); await f.capture();
  for (const question of ['Which local base should this use?', 'Publish the backlog to Jira?']) {
    const saved = await f.apply({ type: 'question', scope: 'post-preparation', question, options: ['main', 'Choose'] });
    assert.equal((await f.check()).decision, 'block');
    f.ask(saved.state.pending); assert.deepEqual(await f.check(), {});
    await f.apply({ type: 'answer', pending_id: saved.state.pending.id, answer: 'main', reference: 'User answer.' });
    assert.equal((await f.check()).decision, 'block');
    assert.equal((await f.show()).next_action.kind, 'offer-implementation');
  }
});

test('a concrete audited blocker releases the handoff, and a revised completion requires a fresh offer', async t => {
  const f = await fixture(t); await f.capture();
  await assert.rejects(f.apply({ type: 'implementation-handoff-blocked', text: 'No eligible slices.' }), /Blocker evidence/);
  const blocked = await f.apply({ type: 'implementation-handoff-blocked', text: 'No eligible slices: required external schema is unavailable.', reference: 'Eligibility check: external schema missing.' });
  assert.equal(blocked.state.status, 'Complete'); assert.equal(blocked.next_action, undefined);
  assert.equal(blocked.state.history.at(-1).event, 'implementation-handoff-blocked');
  assert.deepEqual(await f.check(), {});
  await f.apply({ type: 'revise', scope: 'slices', reason: 'Schema now available.', reference: 'User update.' });
  await f.apply({ type: 'slices', input: backlog });
  await f.capture();
  assert.equal((await f.show()).next_action.kind, 'offer-implementation');
  assert.equal((await f.check()).decision, 'block');
});

test('new Autopilot offers optional shared implementation; older saved routes do not acquire the offer', async t => {
  const auto = await fixture(t, 'autopilot');
  const receipt = await auto.capture(); assert.equal(receipt.next_action.kind, 'offer-implementation');
  assert.match(receipt.next_action.instruction, /execution: shared-checkout/);
  assert.equal((await auto.check()).decision, 'block');
  const previous = (await auto.show()).state; delete previous.implementation_execution_version;
  await writeFile(artifactJoin(auto.directory, 'state.json'), JSON.stringify(previous));
  assert.equal((await auto.show()).next_action, undefined);
  assert.deepEqual(await auto.check(), {});
  await assert.rejects(auto.apply({ type: 'implementation-handoff-blocked', text: 'No offer.', reference: 'Autopilot.' }), /completed interactive/);
  const old = await fixture(t); await old.capture();
  const state = (await old.show()).state; delete state.implementation_handoff_version; delete state.implementation_handoff;
  await writeFile(artifactJoin(old.directory, 'state.json'), JSON.stringify(state));
  assert.equal((await old.show()).next_action, undefined);
  assert.deepEqual(await old.check(), {});
});


test('batch handoff requires the concrete saved preview and actual question presentation; decline leaves preparation complete', async t => {
  const f = await fixture(t); await f.capture();
  const question = { type: 'question', scope: 'post-preparation', site: 'implementation-batch-choice', question: 'Run the displayed eligible slices in Autopilot?', options: batchOptions };
  await assert.rejects(f.apply(question), /batch preview/);
  const preview = await prepareBatch(f.root, f.run, { repos: [{ root: f.root, base: 'main' }] });
  const asked = await f.apply(question);
  assert.equal((await f.check()).decision, 'block');
  f.ask(asked.state.pending);
  assert.deepEqual(await f.check(), {});
  await f.apply({ type: 'answer', pending_id: asked.state.pending.id, answer: 'Not now', reference: 'User chose Not now.' });
  await cancelBatch(f.root, f.run, { source: 'user', via: 'question', reference: 'User chose Not now.' });
  const final = await f.show();
  assert.equal(final.state.status, 'Complete');
  assert.equal(final.state.implementation_orchestration.batch.status, 'Cancelled');
  assert.equal(final.state.implementation_orchestration.attempts.length, 0);
  assert.equal(final.next_action, undefined);
  assert.equal(preview.mode, 'autopilot');
});
