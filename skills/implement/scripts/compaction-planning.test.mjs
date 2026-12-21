// compaction_version 2: one pause when refinement ends, before planning starts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, realpath, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { plannedFixture } from '../../../scripts/test-support/planned.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { implementReference } from '../../../scripts/lib/implement-layout.mjs';
import { initializeWorkflow, applyWorkflow } from './workflow.mjs';
import { parseState } from './render-status.mjs';
import { compactionRequired, compactionHold } from './compaction.mjs';
import { compactionPresentationHold } from './compaction-presentation.mjs';

async function fixture(t, autonomy = 'autonomous') {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'miw compact plan ')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-b', 'main'); git('config', 'user.email', 'test@example.invalid'); git('config', 'user.name', 'Fixture');
  await writeFile(path.join(root, '.gitignore'), '/make-it-work/\n');
  await writeFile(path.join(root, 'app.js'), '// baseline\n'); git('add', '.'); git('commit', '-m', 'fixture'); git('switch', '-c', 'DEMO');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy, base: 'main', repos: [root], branch_guard: 'Existing feature branch' });
  const statePath = initialized.state, directory = path.dirname(statePath);
  const ref = name => implementReference('DEMO', `DEMO-${name}`, initialized.fields);
  const file = name => artifactJoin(root, ref(name));
  let sequence = 0;
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath, input: { event, id: `pause-${++sequence}`, expected_hash: digest(await readFile(statePath, 'utf8')), repos: [root], ...extra } });
  const counts = {};
  const handoff = async (stage, body) => {
    const dir = artifactJoin(directory, 'DEMO-handoffs'); await mkdir(dir, { recursive: true });
    const target = artifactJoin(dir, `${stage}-${counts[stage] = (counts[stage] ?? 0) + 1}.json`);
    await writeFile(target, JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1, stage, status: 'done', ...body }));
    return path.relative(root, target);
  };
  const current = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  const answer = (result, value, extra = {}) => apply('resolve-input', { pending_id: result.pending.find(p => p.blocking).id, answer: value, source: 'user', via: 'chat', ...extra });
  // Leave refinement the way a real run does: mode, saved spec, routed gaps handoff, any required approval.
  const refine = async ({ mode = 'planned', risk = 'medium', queueAutopilot = false } = {}) => {
    await apply('context-ready');
    if (queueAutopilot) await apply('autonomy', { mode: 'autopilot', source: 'user', via: 'chat' });
    await apply('mode', { mode, risk, source: autonomy === 'autopilot' ? 'assessed' : 'user', ...(autonomy === 'autopilot' ? {} : { via: 'flag' }), rationale: 'Fixture route.' });
    await writeFile(file('spec.md'), '# Greeting\nAC1: Include the supplied name in the greeting.\n');
    let result = await apply('handoff', { handoff: await handoff('gaps', { outcome: 'SPEC_SAVED', artifacts: { spec: ref('spec.md') }, data: { tbd_items: 0, context_updated: [] } }) });
    if (result.fields.phase === 'spec-approval') result = await answer(result, 'approve');
    return result;
  };
  const planHandoff = async () => {
    await writeFile(file('plan.md'), plannedFixture());
    return apply('handoff', { handoff: await handoff('plan', { outcome: 'PLAN_SAVED', artifacts: { plan: ref('plan.md') }, data: { mode: 'initial', steps_added: null, recommend_replan: null, context_updated: [] } }) });
  };
  return { root, statePath, initialized, apply, answer, current, refine, planHandoff, file, git };
}

test('new runs default to the planning-start pause and wait for the boundary to decide it', async t => {
  const f = await fixture(t);
  const state = await f.current();
  assert.equal(state.fields.compaction_version, '2');
  assert.equal(state.fields.compaction_checkpoint, 'pending');
  assert.equal(compactionRequired(state.fields), false);
  await assert.rejects(f.apply('compaction-checkpoint'), /start of planning/);
});

for (const autonomy of ['guided', 'autonomous']) test(`${autonomy}: leaving refinement makes the pause due before any planning`, async t => {
  const f = await fixture(t, autonomy);
  const entered = await f.refine();
  assert.equal(entered.fields.phase, 'plan');
  assert.equal(entered.fields.compaction_checkpoint, 'due');
  assert.equal(compactionRequired(entered.fields), true);
  assert.equal(entered.next_action.type, 'compaction');
  assert.equal(entered.next_action.checkpoint, 'due');
  assert.match(entered.next_action.instruction, /before any planning work/);
  assert.equal(entered.next_action.compact_command, undefined);
  await assert.rejects(f.planHandoff(), /compaction checkpoint before planning/);
});

test('Interactive with Autopilot queued still gets the pause, although Autopilot is now in effect', async t => {
  const f = await fixture(t, 'autonomous');
  const entered = await f.refine({ queueAutopilot: true });
  assert.equal(entered.fields.autonomy, 'autopilot');
  assert.equal(entered.fields.compaction_checkpoint, 'due');
  const paused = await f.apply('compaction-checkpoint');
  assert.equal(paused.fields.status, 'Paused');
  assert.equal(paused.fields.compaction_checkpoint, 'awaiting-continuation');
  // Policy cannot answer for the user, in any mode.
  await assert.rejects(f.answer(paused, 'continue', { source: 'policy', via: 'policy' }), /explicit answer/);
  const continued = await f.answer(paused, 'continue');
  assert.equal(continued.fields.compaction_checkpoint, 'continued');
  assert.equal(continued.fields.autonomy, 'autopilot');
});

test('a run that started as Autopilot skips the pause without a question', async t => {
  const f = await fixture(t, 'autopilot');
  const entered = await f.refine();
  assert.equal(entered.fields.phase, 'plan');
  assert.equal(entered.fields.compaction_checkpoint, 'skipped');
  assert.equal(entered.next_action, undefined);
  assert.deepEqual(entered.pending, []);
  await assert.rejects(f.apply('compaction-checkpoint'), /start of planning/);
  assert.equal((await f.planHandoff()).fields.phase, 'execute');
});

test('Lightweight never reaches the pause', async t => {
  const f = await fixture(t);
  const entered = await f.refine({ mode: 'lightweight', risk: 'low' });
  assert.equal(entered.fields.phase, 'lightweight');
  assert.equal(entered.fields.compaction_checkpoint, 'pending');
  assert.equal(compactionRequired(entered.fields), false);
});

test('the pause shows the command at once, saves a spec-bound recovery note and resumes at planning', async t => {
  const f = await fixture(t);
  const entered = await f.refine();
  const paused = await f.apply('compaction-checkpoint', { notes: 'Keep the rejected-alternative rationale in the accepted spec.' });
  assert.equal(paused.fields.phase, 'plan'); assert.equal(paused.fields.status, 'Paused');
  assert.equal(paused.fields.compaction_checkpoint, 'awaiting-continuation');
  const pending = paused.pending.find(p => p.kind === 'compaction');
  assert.match(pending.question, /Refinement is complete and saved\. Run the displayed \/compact command, then say continue to start planning\.$/);
  assert.deepEqual(pending.choices.map(choice => choice.id), ['continue']);
  assert.match(paused.next_action.compact_command, /^\/compact /);
  assert.ok(paused.next_action.compact_command.includes(f.statePath));
  assert.match(paused.next_action.compact_command, /Next phase: Planning\./);
  assert.match(paused.next_action.resume_invocation, /implement DEMO$/);
  assert.doesNotMatch(paused.next_action.instruction, /AskUserQuestion with/);
  const recovery = JSON.parse(await readFile(path.join(f.root, paused.fields.compaction_recovery), 'utf8'));
  assert.equal(recovery.version, 2); assert.equal(recovery.next, 'plan');
  assert.equal(recovery.spec_hash, entered.fields.spec_hash);
  assert.equal(recovery.plan, undefined); assert.equal(recovery.testing_readiness, undefined);
  assert.match(recovery.notes, /rejected-alternative/);
  assert.match(await readFile(f.initialized.dashboard, 'utf8'), /Refinement is complete and saved/);
  // Resume redisplays the same wait; a new context continues from disk alone.
  const redisplayed = await f.apply('resume', { blocker_resolved: true });
  assert.deepEqual(redisplayed.pending, paused.pending);
  assert.ok(redisplayed.next_action.compact_command);
  const saved = await f.current();
  const continued = await applyWorkflow({ root: f.root, statePath: f.statePath, input: { id: 'new-context-continue', event: 'resolve-input',
    expected_hash: digest(await readFile(f.statePath)), pending_id: saved.pendingInputs[0].id, answer: 'continue', source: 'user', via: 'chat' } });
  assert.equal(continued.fields.compaction_checkpoint, 'continued'); assert.equal(continued.fields.status, 'In Progress');
  assert.equal(continued.fields.spec_hash, entered.fields.spec_hash);
  assert.deepEqual(continued.pending, []); assert.equal(compactionRequired(continued.fields), false);
  assert.equal(continued.next_action, undefined);
  await assert.rejects(f.apply('compaction-checkpoint'), /start of planning/);
  assert.equal((await f.planHandoff()).fields.phase, 'execute');
});

for (const changed of ['spec', 'source', 'recovery', 'missing-recovery']) test(`continuation rejects ${changed} drift without accepting it`, async t => {
  const f = await fixture(t);
  await f.refine();
  const paused = await f.apply('compaction-checkpoint');
  if (changed === 'spec') await writeFile(f.file('spec.md'), '# changed\n');
  if (changed === 'source') await writeFile(path.join(f.root, 'app.js'), '// changed\n');
  const recovery = path.join(f.root, paused.fields.compaction_recovery);
  if (changed === 'recovery') await writeFile(recovery, '{}');
  if (changed === 'missing-recovery') await rm(recovery);
  const before = await readFile(f.statePath, 'utf8');
  await assert.rejects(f.answer(paused, 'continue'), /changed|stale|ENOENT|does not match/);
  assert.equal(await readFile(f.statePath, 'utf8'), before);
});

test('stopping the wait cancels it and never repeats it', async t => {
  const f = await fixture(t);
  await f.refine();
  await f.apply('compaction-checkpoint');
  const stopped = await f.apply('stop', { reason: 'Revalidate changed requirements before continuing.' });
  assert.equal(stopped.fields.compaction_checkpoint, 'cancelled');
  assert.equal(compactionRequired(stopped.fields), false);
});

test('hooks hold planning work until the pause is settled, and leave undecided and legacy runs alone', () => {
  const due = { compaction_version: '2', compaction_checkpoint: 'due', phase: 'plan' };
  assert.match(compactionHold({ tool_name: 'Agent' }, due), /before dispatching/);
  const activity = { tool_name: 'Bash', tool_input: { command: 'node dashboard-checkpoint.mjs activity --state s --activity "Tracing" --planning-activity discovery' } };
  assert.match(compactionHold(activity, due), /before planning/);
  assert.match(compactionHold(activity, { ...due, compaction_checkpoint: 'awaiting-continuation' }), /before planning/);
  const checkpoint = { tool_name: 'Bash', tool_input: { command: 'node workflow.mjs apply --input compaction-checkpoint.json' } };
  assert.equal(compactionHold(checkpoint, due), null);
  assert.match(compactionHold(checkpoint, due, { agents: [{}] }), /prior workers/);
  assert.equal(compactionHold({ tool_name: 'AskUserQuestion' }, due), null);
  for (const settled of ['pending', 'continued', 'skipped', 'cancelled']) assert.equal(compactionHold({ tool_name: 'Agent' }, { ...due, compaction_checkpoint: settled }), null);
  assert.equal(compactionHold({ tool_name: 'Agent' }, { ...due, phase: 'execute' }), null);
  // A version 1 run in planning is not held; its boundary is Write Tests.
  assert.equal(compactionHold({ tool_name: 'Agent' }, { compaction_version: '1', compaction_checkpoint: 'pending', phase: 'plan' }), null);
  assert.equal(compactionHold(activity, { compaction_version: '1', compaction_checkpoint: 'pending', phase: 'write-tests' }), null);
});

test('Stop is held until the saved compact command has been shown in chat', async t => {
  const f = await fixture(t);
  await f.refine();
  const paused = await f.apply('compaction-checkpoint');
  const state = await f.current();
  const at = new Date(Date.now() + 1000).toISOString();
  const assistant = text => ({ type: 'assistant', timestamp: at, message: { role: 'assistant', content: [{ type: 'text', text }] } });
  const stop = { hook_event_name: 'Stop' };
  const reason = compactionPresentationHold(stop, state, [assistant('Refinement is saved. Compact now, then say continue.')]);
  assert.match(reason, /compact_command/);
  assert.ok(reason.includes(paused.pending[0].id));
  assert.equal(compactionPresentationHold(stop, state, [assistant(`Run this, then say continue:\n\n\`\`\`\n${paused.next_action.compact_command}\n\`\`\``)]), null);
  // The final message can reach Stop before its transcript record is flushed.
  assert.equal(compactionPresentationHold({ ...stop, last_assistant_message: paused.next_action.compact_command }, state, []), null);
  // A command shown before this wait was saved does not count.
  const early = { ...assistant(paused.next_action.compact_command), timestamp: new Date(Date.parse(state.pendingInputs[0].requested_at) - 60000).toISOString() };
  assert.match(compactionPresentationHold(stop, state, [early]), /compact_command/);
  assert.equal(compactionPresentationHold({ hook_event_name: 'PreToolUse' }, state, []), null);
});
