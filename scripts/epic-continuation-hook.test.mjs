import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, realpath, symlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { initEpicRun, updateEpicRun } from './epic-workflow.mjs';
import { epicStartup } from './epic-startup.mjs';
import { epicContinuationHook, epicContinuationProgress } from './epic-continuation-hook.mjs';
import { epicEvidenceHook } from './epic-evidence-hook.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
const hookFile = fileURLToPath(new URL('./epic-continuation-hook.mjs', import.meta.url));
const at = seconds => new Date(Date.parse('2026-12-10T08:35:00Z') + seconds * 1000).toISOString();
const assistant = (...content) => ({ type: 'assistant', message: { content } });
const text = text => ({ type: 'text', text });
const user = content => ({ type: 'user', message: { content } });
const call = (id, command, extra = {}) => ({ ...assistant({ type: 'tool_use', name: 'Bash', id, input: { command } }), ...extra });
const result = (id, content, extra = {}) => ({ ...user([{ type: 'tool_result', tool_use_id: id, content }]), ...extra });
const launch = (id, seconds) => [assistant({ type: 'tool_use', name: 'Agent', id, input: { run_in_background: true } }),
  result(id, 'Started', { timestamp: at(seconds), toolUseResult: { agentId: id, isAsync: true, status: 'async_launched' } })];
const notification = (id, status) => ({ type: 'queue-operation', operation: 'enqueue', content: `<task-notification>\n<task-id>${id}</task-id>\n<status>${status}</status>\n</task-notification>` });

async function fixture(t, autonomy = 'interactive') {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'epic continuation ')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const initialized = await initEpicRun({ root, input: { title: 'Reports', goal: 'Show income', autonomy, sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Income views.' }] } });
  const { run, directory } = initialized;
  const transcript = path.join(root, 'session.jsonl');
  const events = [user('/make-it-work:drive-the-epic Income views'), call('init', `node '${controller}' init --root '${root}' --input /tmp/input.json`), result('init', JSON.stringify(initialized))];
  const save = async (records = events) => writeFile(transcript, records.map(e => JSON.stringify(e)).join('\n') + '\n');
  const stateFile = artifactJoin(directory, 'state.json');
  const state = async (fields) => {
    const value = JSON.parse(await readFile(stateFile, 'utf8'));
    await writeFile(stateFile, JSON.stringify({ ...value, ...fields }));
  };
  const check = async (extra = {}) => { await save(); return epicContinuationHook({ hook_event_name: 'Stop', transcript_path: transcript, cwd: root, ...extra }); };
  await save();
  return { root, run, directory, transcript, stateFile, events, save, state, check };
}

test('queued side-question metadata retains continuation until a genuine user message arrives', async t => {
  const f = await fixture(t);
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'intake', type: 'intake' } });
  const question = await updateEpicRun({ root: f.root, run: f.run, event: { id: 'question', type: 'question', question: 'Keep the existing chart?', options: ['Keep', 'Replace'] } });
  assert.deepEqual(await f.check(), {}, 'a real pending question permits waiting');
  f.events.push({ type: 'queue-operation', operation: 'enqueue', content: 'What is the path to the transcript of this session?' },
    { type: 'attachment', attachment: { type: 'queued_command', prompt: 'What is the path to the transcript of this session?' } });
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'answer', type: 'answer', pending_id: question.state.pending.id, answer: 'Keep', reference: 'User selected Keep' } });
  f.events.push(assistant(text('The transcript is session.jsonl. I’ll continue with the next question.')));
  const before = await readFile(f.stateFile, 'utf8');
  const stopped = await f.check({ stop_hook_active: true });
  assert.equal(stopped.decision, 'block'); assert.match(stopped.reason, /In Progress at shape/);
  assert.match(stopped.reason, /Do not ask the user to send another message/);
  assert.equal(await readFile(f.stateFile, 'utf8'), before);
  f.events.push(user('Are you waiting for something?'));
  assert.deepEqual(await f.check(), {}, 'ordinary user turns release the active run');
  assert.equal(await readFile(f.stateFile, 'utf8'), before);
});

test('a user-requested revert releases a deleted run across repeated Stop checks', async t => {
  const f = await fixture(t);
  assert.equal((await f.check()).decision, 'block');
  f.events.push(user('Please revert everything in this session; I want to start fresh.'),
    call('delete', `rm -rf '${f.directory}'`), result('delete', ''),
    assistant(text('The run folder has been removed.')));
  await rm(f.directory, { recursive: true });
  for (const stop_hook_active of [false, true, true]) assert.deepEqual(await f.check({ stop_hook_active }), {});
  await assert.rejects(readFile(f.stateFile), { code: 'ENOENT' });
  await assert.rejects(realpath(f.directory), { code: 'ENOENT' });
});

test('plain and structured user messages release continuation without changing saved state', async t => {
  const f = await fixture(t), original = [...f.events];
  const before = await readFile(f.stateFile, 'utf8');
  for (const content of ['Where is the transcript?', [text('Stop this run.')], '/compact', [text('/implement OTHER')]]) {
    f.events.splice(0, f.events.length, ...original, user(content));
    assert.equal(epicContinuationProgress(f.events).target, null);
    assert.deepEqual(await f.check(), {});
    assert.equal(await readFile(f.stateFile, 'utf8'), before);
  }
});

test('tool results, diagnostics, children and runtime notifications cannot release continuation', async t => {
  const f = await fixture(t), original = [...f.events];
  const completed = notification('unknown', 'completed').content;
  const excluded = [
    result('unrelated', 'Done'),
    user([text('/implement OTHER'), { type: 'tool_result', tool_use_id: 'unrelated', content: 'Done' }]),
    ...[{ isMeta: true }, { isSynthetic: true }, { isSidechain: true }, { parent_tool_use_id: 'child' }, { parentToolUseId: 'child' }]
      .map(fields => ({ ...user('Stop hook feedback: keep going.'), ...fields })),
    { type: 'api-request-blob', message: { role: 'user', content: 'Stop' } },
    { ...user(completed), promptSource: 'system', origin: { kind: 'task-notification' } },
    { ...user([text(completed)]), promptSource: 'system', turnOrigin: 'task_notification' },
    { type: 'system', subtype: 'compact_boundary' },
  ];
  for (const event of excluded) {
    f.events.splice(0, f.events.length, ...original, event);
    assert.equal((await f.check()).decision, 'block', JSON.stringify(event));
  }
});

test('only a fresh successful controller call can rebind after a user boundary', async t => {
  const f = await fixture(t), other = await fixture(t);
  const command = `node '${controller}' show --root '${f.root}' --run '${f.run}'`;
  f.events.push(call('delayed', command), user('What changed?'), result('delayed', 'shape None'),
    assistant(text('The epic is still active.')));
  assert.deepEqual(await f.check(), {}, 'a delayed pre-boundary result cannot rebind');
  f.events.push(call('failed', command), result('failed', 'Error: unavailable', { toolUseResult: { exitCode: 1 } }));
  assert.deepEqual(await f.check(), {});
  f.events.push(call('fresh', command), result('fresh', 'shape None'));
  assert.equal((await f.check()).decision, 'block');
  f.events.push(user('Switch to the other epic'), ...other.events.slice(1));
  assert.deepEqual(epicContinuationProgress(f.events).target, { root: other.root, run: other.run });
  assert.equal((await f.check()).decision, 'block');
});

test('same-run workers survive user boundaries, including completion while detached', async t => {
  const f = await fixture(t);
  await f.state({ created_at: at(0), phase: 'shape', history: [{ phase: 'shape', at: at(10) }] });
  const show = id => [call(id, `node '${controller}' show --root '${f.root}' --run '${f.run}'`), result(id, 'shape None')];
  f.events.push(...launch('worker', 11), user('Where is the transcript?'));
  assert.equal(epicContinuationProgress(f.events).agents.length, 1);
  assert.deepEqual(await f.check(), {});
  f.events.push(...show('rebind'));
  assert.deepEqual(await f.check(), {}, 'rebinding the same run preserves its live wait');
  f.events.push(user('How is it going?'), notification('worker', 'completed'), ...show('after-completion'));
  assert.equal((await f.check()).decision, 'block', 'completion while detached retires the wait');
  f.events.push(...launch('next-worker', 12), user('Check that worker'),
    assistant({ type: 'tool_use', name: 'TaskOutput', id: 'output' }),
    result('output', 'Done', { toolUseResult: { task: { task_id: 'next-worker', status: 'completed' } } }),
    ...show('after-output'));
  assert.equal((await f.check()).decision, 'block', 'detached TaskOutput also retires the wait');
});

test('rebinding another run discards prior worker waits and pending launches', async t => {
  const f = await fixture(t), other = await fixture(t);
  await f.state({ created_at: at(0), history: [], phase: 'shape' });
  await other.state({ created_at: at(0), history: [], phase: 'shape' });
  const pending = launch('pending-worker', 12);
  f.events.push(...launch('old-worker', 11), pending[0], user('Use the other epic'),
    ...other.events.slice(1), pending[1]);
  assert.equal(epicContinuationProgress(f.events).agents.length, 0);
  assert.equal((await f.check()).decision, 'block', 'workers from another run cannot permit yielding');
});

test('all active stages and both autonomy modes enforce continuation; saved terminal states release', async t => {
  for (const autonomy of ['interactive', 'autopilot']) {
    const f = await fixture(t, autonomy);
    for (const phase of ['intake', 'shape', 'product-refinement', 'architecture', 'lld', 'slice', 'product-followup', 'architecture-followup']) {
      await f.state({ phase });
      assert.match((await f.check()).reason, new RegExp(`In Progress at ${phase}`));
    }
    for (const status of ['Paused', 'Stopped', 'Complete']) {
      await f.state({ status }); assert.deepEqual(await f.check(), {});
    }
  }
});

test('resume binds existing runs through compound/projected calls and follows live disk state', async t => {
  const f = await fixture(t);
  f.events.length = 0;
  f.events.push(user(`/drive-the-epic --resume ${f.run}`),
    call('show', `cd '${f.root}' && node '${controller}' show --root . --run '${f.run}' | python3 -c 'print("shape None")'`), result('show', 'shape None'));
  assert.equal((await f.check()).decision, 'block');
  const stopped = await updateEpicRun({ root: f.root, run: f.run, event: { id: 'stop', type: 'stop', reason: 'User requested stop' } });
  assert.equal(stopped.state.status, 'Stopped'); assert.deepEqual(await f.check(), {});
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'resume', type: 'resume' } });
  assert.equal((await f.check()).decision, 'block');
  f.events.push(user('/implement OTHER'));
  assert.deepEqual(await f.check(), {}, 'another workflow relinquishes the previous run');
});

test('literal here-doc events and compact initialization output identify the run', async t => {
  const f = await fixture(t);
  f.events.splice(2, 1, result('init', JSON.stringify(epicStartup({ run: f.run, directory: f.directory, state: { workflow: 'epic' } }))));
  assert.equal((await f.check()).decision, 'block');
  f.events.length = 0;
  f.events.push(call('event', `cat > .event.json <<'EOF'\n{"text":"a payload"}\nEOF\nnode '${controller}' event --root '${f.root}' --run ${f.run} --input .event.json | head -c 20`), result('event', 'shape None'));
  assert.equal((await f.check()).decision, 'block');
});

test('relative controller paths after a literal cd keep the initialized run active', async t => {
  const f = await fixture(t, 'autopilot');
  const pluginRoot = path.dirname(path.dirname(controller));
  const startup = epicStartup({ run: f.run, directory: f.directory, state: { workflow: 'epic' } });
  f.events.splice(0, f.events.length,
    call('init', `cd '${pluginRoot}' && ls; cat > /tmp/input.json <<'EOF'\n{}\nEOF\nnode scripts/epic-workflow.mjs init --root '${f.root}' --input /tmp/input.json --output startup`),
    result('init', `files\n${JSON.stringify(startup)}`), assistant(text(startup.startup_message)));
  assert.equal((await f.check()).decision, 'block', 'dashboard chat must continue intake without a user reply');
  for (const command of [
    `node scripts/epic-workflow.mjs init --root '${f.root}' --input /tmp/input.json`,
    `cd '${pluginRoot}' && node other/epic-workflow.mjs init --root '${f.root}' --input /tmp/input.json`,
    `node "$PLUGIN_ROOT/scripts/epic-workflow.mjs" init --root '${f.root}' --input /tmp/input.json`,
  ]) {
    f.events[0] = call('init', command);
    assert.deepEqual(await f.check(), {}, 'unresolved or different controller paths must not bind the run');
  }
});

test('a successful new workflow call replaces the association, including tool-invoked workflows', async t => {
  const f = await fixture(t), other = await fixture(t);
  f.events.push(...other.events.slice(1));
  assert.equal(epicContinuationProgress(f.events).target.run, other.run);
  assert.equal(epicContinuationProgress(f.events).target.root, other.root);
  await other.state({ status: 'Complete' });
  assert.deepEqual(await f.check(), {}, 'the old active run cannot hold the new completed run');
  f.events.push(assistant({ type: 'tool_use', name: 'Skill', id: 'implement', input: { skill: 'make-it-work:implement' } }));
  assert.equal(epicContinuationProgress(f.events).target, null);
});

test('command text/data, unrelated, failed, diagnostic and child events cannot bind a run', async t => {
  const f = await fixture(t), output = f.events[2];
  const node = `node '${controller}' show --root '${f.root}' --run ${f.run}`;
  for (const command of [`echo "${node}"`, `cat <<'EOF'\n${node}\nEOF\n`, `echo $(${node})`, `echo \`${node}\``, `node '/another/epic-workflow.mjs' show --root '${f.root}' --run ${f.run}`]) {
    await f.save([call('init', command), output]);
    assert.deepEqual(await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: f.transcript }), {}, command);
  }
  for (const fields of [{ isSidechain: true }, { isSynthetic: true }, { isMeta: true }, { parent_tool_use_id: 'child' }]) {
    await f.save(f.events.map(e => ({ ...e, ...fields })));
    assert.deepEqual(await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: f.transcript }), {});
  }
  const failed = structuredClone(f.events); failed[2].message.content[0].is_error = true;
  assert.equal(epicContinuationProgress(failed).target, null);
  assert.equal(epicContinuationProgress([f.events[0], f.events[1], { ...output, toolUseResult: { exitCode: 1 } }]).target, null);
  assert.equal(epicContinuationProgress([{ type: 'api-request-blob', message: { role: 'assistant', content: f.events[1].message.content } }, output]).target, null);
  assert.equal(epicContinuationProgress([output]).target, null);
  for (const projected of ['Error: invalid event', '{"error":"unavailable"}', '']) {
    assert.equal(epicContinuationProgress([call('init', node), result('init', projected)]).target, null);
  }
});

test('only a live runtime launch from the current phase permits yielding', async t => {
  const f = await fixture(t);
  await f.state({ created_at: at(0), phase: 'shape', history: [{ phase: 'intake', at: at(1) }, { phase: 'shape', at: at(10) }] });
  f.events.push(assistant(text('An agent is still running.')));
  assert.equal((await f.check()).decision, 'block');
  f.events.push(...launch('old', 5)); assert.equal((await f.check()).decision, 'block');
  f.events.push(...launch('current', 11)); assert.deepEqual(await f.check(), {});
  f.events.push(assistant({ type: 'tool_use', name: 'Skill', id: 'architecture', input: { skill: 'make-it-work:architect-the-epic' } }));
  assert.deepEqual(await f.check(), {}, 'nested stages retain the parent association');
  for (const status of ['completed', 'failed', 'killed', 'cancelled']) {
    f.events.push(notification('current', status)); assert.equal((await f.check()).decision, 'block');
    f.events.push(...launch('current', 11)); assert.deepEqual(await f.check(), {});
  }
  // A return to the same phase must invalidate an earlier cycle's launch.
  await f.state({ history: [{ phase: 'shape', at: at(10) }, { phase: 'product-refinement', at: at(12) }, { phase: 'shape', at: at(13) }] });
  assert.equal((await f.check()).decision, 'block');
  f.events.push(...launch('current', 14), { type: 'system', subtype: 'task_notification', isMeta: true, task_id: 'current', status: 'completed' });
  assert.equal((await f.check()).decision, 'block', 'runtime completion must close a wait even when marked metadata');
});

test('runtime inventories and task output retire waits; synthetic launches do not create them', async t => {
  const f = await fixture(t);
  await f.state({ created_at: at(0), history: [], phase: 'shape' });
  f.events.push(...launch('fake', 10).map(e => ({ ...e, isSynthetic: true })));
  assert.equal((await f.check()).decision, 'block');
  f.events.push(...launch('real', 10)); assert.deepEqual(await f.check(), {});
  f.events.push(assistant({ type: 'tool_use', name: 'ListAgents', id: 'inventory' }),
    result('inventory', 'No agents', { toolUseResult: { sections: [{ kind: 'subagents', rows: [] }] } }));
  assert.equal((await f.check()).decision, 'block');
  f.events.push(...launch('real', 10), assistant({ type: 'tool_use', name: 'TaskOutput', id: 'output' }),
    result('output', 'Done', { toolUseResult: { task: { task_id: 'real', status: 'completed' } } }));
  assert.equal((await f.check()).decision, 'block');
});

test('state verification failures hold the known run and incomplete final transcript lines are safe', async t => {
  const f = await fixture(t); await f.save();
  await writeFile(f.transcript, (await readFile(f.transcript, 'utf8')) + '{"type":');
  assert.equal((await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: f.transcript })).decision, 'block');
  await f.state({ status: 'Complete' });
  assert.deepEqual(await epicContinuationHook({ hook_event_name: 'Stop', transcript_path: f.transcript }), {});
  await writeFile(f.stateFile, '{');
  const broken = await f.check(); assert.equal(broken.decision, 'block'); assert.match(broken.reason, /could not verify/);
  await rm(f.stateFile); await symlink(f.transcript, f.stateFile);
  assert.equal((await f.check()).decision, 'block');
  await rm(f.stateFile);
  assert.equal((await f.check()).decision, 'block', 'missing state must not imply completion');
});

test('CLI wiring composes with the existing evidence hook without changing evidence behavior', async t => {
  const f = await fixture(t);
  const payload = { hook_event_name: 'Stop', transcript_path: f.transcript };
  const value = JSON.parse(execFileSync(process.execPath, [hookFile], { input: JSON.stringify(payload), encoding: 'utf8' }));
  assert.equal(value.decision, 'block');
  let captures = 0;
  assert.deepEqual(await epicEvidenceHook(payload, { capture: async () => { captures++; return { status: 'not-eligible' }; } }), {});
  assert.equal(captures, 1);
  const skill = await readFile(new URL('../skills/drive-the-epic/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill, /Stop:[\s\S]*epic-continuation-hook\.mjs/);
  assert.match(skill, /epic-startup-hook\.mjs/); assert.match(skill, /epic-evidence-hook\.mjs/);
  assert.deepEqual(await epicContinuationHook({ ...payload, hook_event_name: 'PreToolUse' }), {});
});
