import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { initEpicRun } from './epic-workflow.mjs';
import { epicStartup } from './epic-startup.mjs';
import { epicStartupHook, epicStartupProgress } from './epic-startup-hook.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { epicEvidenceHook } from './epic-evidence-hook.mjs';

const controller = path.resolve('scripts/epic-workflow.mjs');
const assistant = (...content) => ({ type: 'assistant', message: { role: 'assistant', content } });
const text = text => ({ type: 'text', text });
const result = (content, extra = {}) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'init', content, ...extra }] } });
const call = () => assistant({ type: 'tool_use', id: 'init', name: 'Bash', input: { command: `node "${controller}" init --root ROOT --input INPUT --output startup` } });
async function fixture(t, autonomy = 'interactive') {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic startup # '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = { title: 'Reports', goal: 'Show income', autonomy, sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Show income.' }] };
  const initialized = await initEpicRun({ root, input });
  const startup = epicStartup(initialized);
  const transcript = path.join(root, 'session.jsonl');
  const events = [call(), result(JSON.stringify(startup))];
  const save = async (records = events) => writeFile(transcript, records.map(e => JSON.stringify(e)).join('\n') + '\n');
  await save();
  const hook = (event, extra = {}) => epicStartupHook({ hook_event_name: event, session_id: 'session', transcript_path: transcript, ...extra }, { attempts: 0 });
  return { root, input, ...initialized, startup, transcript, events, save, hook };
}

test('CLI compact startup is complete; default API and architecture retain their contracts', async t => {
  const f = await fixture(t);
  const file = path.join(f.root, 'input.json'); await writeFile(file, JSON.stringify(f.input));
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [controller, 'init', '--root', f.root, '--input', file, ...args], { encoding: 'utf8' }));
  const compact = run('--output', 'startup');
  assert.equal(compact.next_action.text, compact.startup_message);
  assert.equal(compact.next_action.delivery_status, 'not_sent');
  assert.equal(compact.state, undefined);
  assert.equal(JSON.parse(await readFile(compact.state_path)).run, compact.run);
  assert.ok((await readFile(compact.dashboard, 'utf8')).includes('<html'));
  assert.ok(JSON.stringify(compact).length < 3000);
  const full = run(); assert.equal(full.state.workflow, 'epic'); assert.equal(full.startup_version, 1);
  assert.deepEqual(Object.keys(f).includes('startup_version'), false);
  assert.deepEqual(epicStartup({ ...f, state: { ...f.state, workflow: 'architecture' } }), {});
});

test('missing chat blocks the next discovery tool and Stop in both modes', async t => {
  for (const mode of ['interactive', 'autopilot']) {
    const f = await fixture(t, mode);
    assert.equal((await f.hook('PreToolUse', { tool_name: 'AskUserQuestion' })).hookSpecificOutput.permissionDecision, 'deny');
    assert.equal((await f.hook('Stop')).decision, 'block');
    f.events.push(assistant(text(f.startup.startup_message))); await f.save();
    assert.deepEqual(await f.hook('PreToolUse'), {});
    assert.equal((await f.hook('Stop')).decision, 'block', 'sharing must automatically continue intake');
    f.state.phase = 'shape'; await writeFile(f.startup.state_path, JSON.stringify(f.state));
    assert.deepEqual(await f.hook('Stop'), {});
  }
});

test('tool output, code, thinking, child chat and wrong links cannot prove delivery', async t => {
  const f = await fixture(t), link = f.startup.startup_message;
  for (const event of [result(link), assistant({ type: 'thinking', thinking: link }), assistant(text('`' + link + '`')),
    assistant(text('```markdown\n' + link + '\n```')), assistant(text(link.replace('miw-dashboard', 'other-dashboard'))),
    { ...assistant(text(link)), isSidechain: true }]) {
    await f.save([...f.events, event]);
    assert.equal((await f.hook('PreToolUse')).hookSpecificOutput.permissionDecision, 'deny');
  }
  await f.save([call(), result(JSON.stringify(f.startup), { is_error: true })]);
  assert.deepEqual(await f.hook('PreToolUse'), {});
  await f.save([call(), result(JSON.stringify(f.startup).slice(0, 300))]);
  assert.deepEqual(await f.hook('PreToolUse'), {}, 'truncated output cannot be accepted as initialization evidence');
});

test('runtime Stop confirms buffered chat with a run/session/init-bound receipt', async t => {
  const f = await fixture(t);
  const stop = await f.hook('Stop', { last_assistant_message: f.startup.startup_message });
  assert.equal(stop.decision, 'block'); assert.match(stop.reason, /Continue source intake/);
  assert.deepEqual(await f.hook('PreToolUse'), {}, 'receipt prevents duplicate announcements before transcript flush');
  assert.equal((await f.hook('PreToolUse', { session_id: 'other' })).hookSpecificOutput.permissionDecision, 'deny');
  const receipt = artifactJoin(f.directory, 'startup-confirmation.json');
  const saved = JSON.parse(await readFile(receipt)); saved.initializationHash = 'stale'; await writeFile(receipt, JSON.stringify(saved));
  assert.equal((await f.hook('PreToolUse')).hookSpecificOutput.permissionDecision, 'deny');
});

test('PostToolUse reminds from live output before its transcript flush', async t => {
  const f = await fixture(t); await f.save([]);
  const response = await f.hook('PostToolUse', { tool_name: 'Bash', tool_input: call().message.content[0].input, tool_response: { stdout: JSON.stringify(f.startup) } });
  assert.equal(response.decision, 'block'); assert.ok(response.reason.includes(f.startup.startup_message));
});

test('bounded transcript flush releases tools; incomplete final append is tolerated', async t => {
  const f = await fixture(t);
  const pending = epicStartupHook({ hook_event_name: 'PreToolUse', transcript_path: f.transcript }, { attempts: 5 });
  await f.save([...f.events, assistant(text(f.startup.startup_message))]);
  assert.deepEqual(await pending, {});
  await writeFile(f.transcript, (await readFile(f.transcript, 'utf8')) + '{"type":');
  assert.deepEqual(await f.hook('PreToolUse'), {});
});

test('new user turns and resumed/standalone outputs do not acquire a fresh startup gate', async t => {
  const f = await fixture(t);
  await f.save([...f.events, { type: 'user', message: { content: 'Resume this run' } }]);
  assert.deepEqual(await f.hook('PreToolUse'), {});
  assert.deepEqual(await f.hook('Stop'), {});
  assert.equal(epicStartupProgress([call(), result(JSON.stringify(f))]).startup, null);
  await f.save([...f.events, assistant(text(f.startup.startup_message))]);
  f.state.status = 'Paused'; f.state.pending = { id: 'question' }; await writeFile(f.startup.state_path, JSON.stringify(f.state));
  assert.deepEqual(await f.hook('Stop'), {});
  f.state.status = 'Stopped'; await writeFile(f.startup.state_path, JSON.stringify(f.state));
  assert.deepEqual(await f.hook('Stop'), {});
});

test('compact startup remains discoverable by the existing evidence hook', async t => {
  const f = await fixture(t); let target;
  const result = await epicEvidenceHook({ hook_event_name: 'Stop', transcript_path: f.transcript }, { capture: async value => { target = value; return { status: 'not-eligible' }; } });
  // Compact output is intentionally distinct from state-bearing controller responses;
  // evidence must still locate the initialized run before later checkpoints exist.
  assert.equal(target?.run, f.run);
  assert.deepEqual(result, {});
});
