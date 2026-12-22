import { regressionPlan, regressionState } from '../../../evals/fixtures/testing-scope.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, writeFile, rm, realpath, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { applyWorkflow, planHash } from './workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { parseState } from './render-status.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { compactionRequired, compactionHold } from './compaction.mjs';
import { authorizePlanningTests } from './planning-tests.mjs';
import { collectUsage, bindUsage, captureUsage } from '../../../scripts/usage.mjs';
import { startupHook } from './startup-presentation.mjs';
import { readHookEvents } from './hook-feedback.mjs';

// Runs saved with compaction_version: 1 keep the offer before Write Tests.
// The planning-start pause of new runs is covered by compaction-planning.test.mjs.
async function fixture(t, autonomy = 'autonomous', phase = 'write-tests') {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'miw compact ')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-b', 'main'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Fixture');
  await writeFile(path.join(root, 'app.js'), '// baseline\n'); git('add', '.'); git('commit', '-m', 'fixture'); git('switch', '-c', 'DEMO');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy, base: 'main', repos: [root], branch_guard: 'Feature branch' });
  const statePath = initialized.state, dir = path.dirname(statePath);
  const spec = artifactJoin(dir, 'DEMO-spec.md'), plan = artifactJoin(dir, 'DEMO-plan.md');
  await writeFile(spec, '# Accepted requirement\n'); await writeFile(plan, regressionPlan('# Accepted plan\n'));
  let state = regressionState(await readFile(statePath, 'utf8'));
  const fields = { compaction_version: '1', phase, mode: 'tdd', mode_source: 'assessed', risk: 'medium', risk_rationale: 'Fixture risk assessment', spec: path.relative(root, spec), plan: path.relative(root, plan),
    spec_hash: digest(await readFile(spec)), plan_hash: planHash(await readFile(plan, 'utf8')) };
  for (const [k, v] of Object.entries(fields)) state = state.replace(new RegExp(`^${k}:.*$`, 'm'), `${k}: ${v}`);
  // Readiness itself is covered by its integration suite; this fixture isolates the boundary.
  state = state.replace(/^testing_readiness(?:_version)?:.*\n/gm, '');
  await writeFile(statePath, state);
  let count = 0;
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath, input: {
    id: `compact-${++count}`, event, expected_hash: digest(await readFile(statePath)), repos: [root], ...extra } });
  const current = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  const answer = (result, value, extra = {}) => apply('resolve-input', { pending_id: result.pending[0].id,
    answer: value, source: 'user', via: 'chat', ...extra });
  return { root, statePath, spec, plan, initialized, apply, answer, current, git };
}

for (const scenario of ['available', 'zero', 'no-capacity', 'no-percentage', 'unbound', 'corrupt', 'invalid-timestamp', 'missing-timestamp']) test(`compaction context: ${scenario}`, async t => {
  const f = await fixture(t);
  const run = path.dirname(f.statePath);
  const payload = percent => ({ session_id: 'current', workspace: { project_dir: f.root },
    context_window: { used_percentage: percent, ...(scenario === 'no-capacity' ? {} : { context_window_size: 200000 }) } });
  const reading = await collectUsage(f.root, payload(scenario === 'zero' ? 0 : scenario === 'no-percentage' ? -1 : 72));
  if (scenario !== 'unbound') await bindUsage(f.root, run, 'current');
  if (['corrupt', 'invalid-timestamp', 'missing-timestamp'].includes(scenario)) {
    // Leave a valid old snapshot behind: an invalid cache must not reuse it.
    await captureUsage(run);
    const cache = path.join(f.root, 'make-it-work', 'miw-usage-cache');
    const file = path.join(cache, (await readdir(cache))[0]);
    await writeFile(file, scenario === 'corrupt' ? '{broken' : JSON.stringify({ ...reading, captured_at: scenario === 'missing-timestamp' ? undefined : 'invalid' }));
  }
  const offered = await f.apply('compaction-checkpoint');
  const prompt = offered.pending[0].question;
  if (['no-percentage', 'unbound', 'corrupt', 'invalid-timestamp', 'missing-timestamp'].includes(scenario)) {
    assert.match(prompt, /^Context usage unavailable\./);
    assert.doesNotMatch(prompt, /72%|captured at/);
  } else {
    assert.ok(prompt.startsWith(`Latest recorded context: ${scenario === 'zero' ? 0 : 72}% used`));
    assert.ok(prompt.includes(`captured at ${reading.captured_at}`));
    if (scenario === 'no-capacity') assert.doesNotMatch(prompt, /token capacity/);
    else assert.match(prompt, /200,000-token capacity/);
  }
  assert.match(prompt, /Compact before implementation\?$/);
  assert.deepEqual(offered.pending[0].choices.map(choice => choice.id), ['compact', 'continue']);
});

test('compaction uses the latest bound-session reading and preserves it across replay and resume', async t => {
  const f = await fixture(t);
  const run = path.dirname(f.statePath);
  const payload = (session_id, percent) => ({ session_id, workspace: { project_dir: f.root },
    context_window: { used_percentage: percent, context_window_size: 200000 } });
  await collectUsage(f.root, payload('current', 10));
  await bindUsage(f.root, run, 'current'); await captureUsage(run);
  await collectUsage(f.root, payload('current', 72));
  await collectUsage(f.root, payload('other', 99));
  const input = { id: 'context-offer', event: 'compaction-checkpoint', expected_hash: digest(await readFile(f.statePath)), repos: [f.root] };
  const offered = await applyWorkflow({ root: f.root, statePath: f.statePath, input });
  assert.match(offered.pending[0].question, /^Latest recorded context: 72%/);
  await collectUsage(f.root, payload('current', 80));
  const replay = await applyWorkflow({ root: f.root, statePath: f.statePath, input });
  assert.deepEqual(replay.pending, offered.pending);
  const resumed = await f.apply('resume', { blocker_resolved: true });
  assert.deepEqual(resumed.pending, offered.pending);
  const continued = await f.answer(resumed, 'continue');
  assert.equal(continued.fields.compaction_checkpoint, 'declined');
});

for (const mode of ['guided', 'autonomous']) test(`${mode}: saves offer and continuation, resumes without losing accepted revisions`, async t => {
  const f = await fixture(t, mode, mode === 'guided' ? 'plan-approval' : 'write-tests');
  if (mode === 'guided') {
    await assert.rejects(f.apply('compaction-checkpoint'), /first active TDD/);
    await f.apply('approve', { source: 'user', via: 'chat' });
  }
  await assert.rejects(authorizePlanningTests(f.statePath, {}), /compaction checkpoint/);
  const before = await f.current();
  const offered = await f.apply('compaction-checkpoint', { notes: 'Keep the rejected-alternative rationale in the accepted spec.' });
  assert.equal(offered.fields.phase, 'write-tests'); assert.equal(offered.fields.status, 'Paused');
  assert.equal(offered.pending[0].kind, 'compaction');
  assert.equal(offered.fields.compaction_checkpoint, 'offered');
  assert.equal(offered.next_action.state, f.statePath);
  assert.equal(offered.next_action.runId, before.fields.start_time);
  assert.match(offered.next_action.instruction, /AskUserQuestion/);
  assert.equal(offered.next_action.compact_command, undefined);
  assert.equal(offered.next_action.resume_invocation, undefined);
  assert.ok(offered.next_action.recovery);
  assert.match(await readFile(f.initialized.dashboard, 'utf8'), /Compact before implementation/);
  const recoveryPath = path.join(f.root, offered.fields.compaction_recovery);
  const recovery = JSON.parse(await readFile(recoveryPath, 'utf8'));
  assert.equal(recovery.runId, before.fields.start_time); assert.equal(recovery.plan_hash, before.fields.plan_hash);
  assert.match(recovery.notes, /rejected-alternative/);
  const redisplayed = await f.apply('resume', { blocker_resolved: true });
  assert.deepEqual(redisplayed.pending, offered.pending);
  const waiting = await f.answer(offered, 'compact');
  assert.equal(waiting.fields.compaction_checkpoint, 'awaiting-continuation');
  assert.equal(waiting.fields.status, 'Paused');
  assert.match(waiting.next_action.compact_command, /^\/compact /);
  assert.ok(waiting.next_action.compact_command.includes(f.statePath));
  // A new invocation recovers from disk only, with no inherited conversation objects.
  const saved = await f.current();
  const resumed = await applyWorkflow({ root: f.root, statePath: f.statePath, input: {
    id: 'new-context-continue', event: 'resolve-input', expected_hash: digest(await readFile(f.statePath)),
    pending_id: saved.pendingInputs[0].id, answer: 'continue', source: 'user', via: 'chat' } });
  assert.equal(resumed.fields.compaction_checkpoint, 'continued'); assert.equal(resumed.fields.status, 'In Progress');
  assert.equal(resumed.fields.plan_hash, before.fields.plan_hash); assert.equal(resumed.fields.spec_hash, before.fields.spec_hash);
  assert.deepEqual(resumed.pending, []); assert.equal(compactionRequired(resumed.fields), false);
  await assert.rejects(f.apply('compaction-checkpoint'), /first active TDD/);
});
test('declining continues once; queued autonomy does not answer or change the current wait', async t => {
  const f = await fixture(t);
  const offered = await f.apply('compaction-checkpoint');
  await f.apply('autonomy', { mode: 'autopilot', source: 'user', via: 'chat' });
  await assert.rejects(f.answer(offered, 'continue', { source: 'policy', via: 'policy' }), /explicit answer/);
  const result = await f.answer(offered, 'continue');
  assert.equal(result.fields.compaction_checkpoint, 'declined');
  assert.equal(result.fields.autonomy, 'autonomous'); assert.equal(result.fields.queued_autonomy, 'autopilot');
});
test('Autopilot skips without a question; legacy and Lightweight retain their routes', async t => {
  const f = await fixture(t, 'autopilot');
  const result = await f.apply('compaction-checkpoint');
  assert.equal(result.fields.compaction_checkpoint, 'skipped'); assert.deepEqual(result.pending, []);
  assert.equal(result.fields.compaction_recovery, 'none');
  assert.equal(compactionRequired({ phase: 'write-tests' }), false);
  assert.equal(compactionRequired({ ...result.fields, phase: 'lightweight', compaction_checkpoint: 'pending' }), false);
});
for (const changed of ['spec', 'plan', 'source', 'branch', 'recovery', 'missing-recovery']) test(`rejects ${changed} drift without accepting it into a baseline`, async t => {
  const f = await fixture(t);
  const offer = await f.apply('compaction-checkpoint');
  const waiting = await f.answer(offer, 'compact');
  if (changed === 'spec' || changed === 'plan') await writeFile(f[changed], '# changed\n');
  if (changed === 'source') await writeFile(path.join(f.root, 'app.js'), '// changed\n');
  if (changed === 'branch') f.git('switch', '-c', 'other');
  const recovery = path.join(f.root, waiting.fields.compaction_recovery);
  if (changed === 'recovery') await writeFile(recovery, '{}');
  if (changed === 'missing-recovery') await rm(recovery);
  const before = await readFile(f.statePath, 'utf8');
  await assert.rejects(f.answer(waiting, 'continue'), /changed|stale|ENOENT/);
  assert.equal(await readFile(f.statePath, 'utf8'), before);
});

test('stopping a stale optional wait cancels it without recording an answer or repeating the offer', async t => {
  const f = await fixture(t);
  const offer = await f.apply('compaction-checkpoint');
  await f.answer(offer, 'compact');
  const stopped = await f.apply('stop', { reason: 'Revalidate changed requirements before continuing.' });
  assert.equal(stopped.fields.compaction_checkpoint, 'cancelled');
  assert.equal(stopped.fields.status, 'Stopped'); assert.deepEqual(stopped.pending, []);
  assert.equal(compactionRequired(stopped.fields), false);
  assert.match((await f.current()).audit.at(-1).outcome, /cancelled without an answer/);
});

test('checkpoint render failure is recoverable by replaying the same event without duplicating its question', async t => {
  const f = await fixture(t);
  const input = { id: 'render-replay', event: 'compaction-checkpoint', expected_hash: digest(await readFile(f.statePath)), repos: [f.root] };
  await assert.rejects(applyWorkflow({ root: f.root, statePath: f.statePath, input, render: async () => { throw new Error('render failed'); } }), /render failed/);
  const before = await f.current();
  const replay = await applyWorkflow({ root: f.root, statePath: f.statePath, input });
  assert.equal(replay.replayed, true); assert.equal(replay.pending.length, 1);
  assert.equal(replay.next_action.checkpoint, 'offered'); assert.equal((await f.current()).audit.length, before.audit.length);
});

test('native hook evidence blocks dispatch and unsafe compaction while leaving questions and legacy runs usable', () => {
  const fields = { compaction_version: '1', compaction_checkpoint: 'pending', phase: 'write-tests' };
  assert.match(compactionHold({ tool_name: 'Agent' }, fields), /before dispatching/);
  const checkpoint = { tool_name: 'Bash', tool_input: { command: 'node workflow.mjs apply --input compaction-checkpoint.json' } };
  assert.match(compactionHold(checkpoint, fields, { agents: [{}] }), /prior workers/);
  assert.equal(compactionHold(checkpoint, fields), null);
  assert.equal(compactionHold({ tool_name: 'AskUserQuestion' }, fields), null);
  assert.equal(compactionHold({ tool_name: 'Agent' }, { phase: 'write-tests' }), null);
  assert.equal(compactionHold({ tool_name: 'Agent' }, { ...fields, compaction_checkpoint: 'continued' }), null);
});

for (const mode of ['guided', 'autonomous']) test(`${mode}: Stop requires the saved compaction question, including after Resume`, async t => {
  const f = await fixture(t, mode);
  const offered = await f.apply('compaction-checkpoint');
  const transcript = path.join(f.root, 'make-it-work', 'transcript.jsonl');
  const events = [];
  const assistant = (...content) => ({ type: 'assistant', timestamp: new Date().toISOString(), message: { role: 'assistant', content } });
  const output = value => [assistant({ type: 'tool_use', name: 'Bash', id: 'checkpoint', input: { command: 'node workflow.mjs apply' } }),
    { type: 'user', timestamp: new Date().toISOString(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'checkpoint', content: JSON.stringify(value) }] } }];
  // No initializer: both complete results and a projected action bind the resumed run.
  events.push(...output(mode === 'guided' ? offered : offered.next_action), assistant({ type: 'text', text: 'Compact first (Recommended) or Continue.' }));
  const save = () => writeFile(transcript, events.map(JSON.stringify).join('\n') + '\n');
  const stop = extra => startupHook({ hook_event_name: 'Stop', transcript_path: transcript, cwd: f.root, ...extra });
  const before = await readFile(f.statePath, 'utf8');
  await save();
  assert.equal((await stop()).decision, 'block');
  assert.equal((await stop()).decision, 'block');
  assert.equal(await readFile(f.statePath, 'utf8'), before);
  assert.equal((await readHookEvents(f.statePath)).filter(e => e.kind === 'compaction-presentation').length, 1);
  events.push(assistant({ type: 'tool_use', id: 'offer-question', name: 'AskUserQuestion', input: { questions: [{
    question: offered.pending[0].question, multiSelect: false,
    options: offered.pending[0].choices.map(({ label }) => ({ label, description: 'Consequence' })) }] } }));
  // Let a late JSONL flush release an already-running Stop check.
  const checking = stop();
  const flushed = new Promise((resolve, reject) => setTimeout(() => save().then(resolve, reject), 150));
  assert.deepEqual(await checking, {}); await flushed;
  const observed = await readHookEvents(f.statePath);
  assert.equal(observed.at(-1).kind, 'clear');
  assert.equal((await f.current()).pendingInputs[0].id, offered.pending[0].id);
  // A real error invalidates native presentation; only then can full chat substitute.
  events.push({ type: 'user', timestamp: new Date().toISOString(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'offer-question', is_error: true, content: 'Tool unavailable' }] } });
  await save(); assert.equal((await stop()).decision, 'block');
  const fallback = `The question tool failed. ${offered.pending[0].question}\n${offered.pending[0].choices.map(c => c.label).join('\n')}`;
  assert.deepEqual(await stop({ last_assistant_message: fallback }), {});
  if (mode === 'autonomous') {
    // A chat answer needs no new prompt, even when no successful native prompt exists.
    const continued = await f.answer(offered, 'continue');
    events.push(...output(continued)); await save();
    assert.equal(continued.fields.compaction_checkpoint, 'declined');
    assert.deepEqual(await stop(), {});
    return;
  }
  const waiting = await f.answer(offered, 'compact');
  events.push(...output(waiting)); await save(); assert.deepEqual(await stop(), {});
  assert.ok(waiting.next_action.compact_command);
  const continued = await f.answer(waiting, 'continue');
  assert.equal(continued.fields.compaction_checkpoint, 'continued');
  assert.equal(continued.fields.status, 'In Progress');
});
