import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, readFile, readdir, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { renderApproachPreview } from './slices.mjs';
import { slicingPresentationHook } from './slicing-presentation-hook.mjs';

const controller = fileURLToPath(new URL('./slices.mjs', import.meta.url));
const assistant = (...content) => ({ type: 'assistant', message: { content } });
const text = text => ({ type: 'text', text });
const call = (id, command) => assistant({ type: 'tool_use', id, name: 'Bash', input: { command } });
const result = (id, content, extra = {}) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content, ...extra }] } });
const options = { title: 'Order exports', options: [
  { label: 'Functional', recommended: true, fit: 'Direct download first.', tradeoff: 'Email comes later.', examples: ['Download own orders', 'Email large exports'] },
  { label: 'Risk first', fit: 'Confirm delivery first.', tradeoff: 'Customer value follows.', examples: ['Spike email capacity', 'Download CSV'] },
] };
const summary = '| Slice | Outcome |\n|---|---|\n| S-1 | Download own orders |\n\nRecommended starting slice: S-1.\n\n[Saved overview](</tmp/overview.md>)';
const written = value => JSON.stringify({ saved_files_verified: true, chat_summary: value });
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'slicing chat # '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const input = path.join(root, 'slices.json'), preview = path.join(root, 'approaches.json'), transcript = path.join(root, 'session.jsonl');
  await writeFile(input, JSON.stringify({ title: options.title, approach: 'Functional _(autopilot)_' }));
  await writeFile(preview, JSON.stringify(options));
  const command = action => `node '${controller}' ${action} --input '${action === 'preview' ? preview : input}'`;
  const previewText = renderApproachPreview(options);
  const previewEvents = [call('preview', command('preview')), result('preview', previewText)];
  const writeEvents = [call('write', command('write')), result('write', written(summary))];
  const save = async events => writeFile(transcript, events.map(e => JSON.stringify(e)).join('\n') + '\n');
  const hook = async (events, event = 'PreToolUse', extra = {}) => {
    await save(events);
    return slicingPresentationHook({ hook_event_name: event, cwd: root, transcript_path: transcript,
      tool_name: 'Bash', tool_input: { command: command('write') }, ...extra });
  };
  return { root, input, preview, transcript, command, previewText, previewEvents, writeEvents, save, hook };
}

test('automatic slicing cannot generate backlog before the validated preview is delivered as chat', async t => {
  const f = await fixture(t);
  const denied = await f.hook([]);
  assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  assert.match(denied.hookSpecificOutput.permissionDecisionReason, /without waiting/);
  assert.equal((await f.hook(f.previewEvents)).hookSpecificOutput.permissionDecision, 'deny');
  const delivered = [...f.previewEvents, assistant(text(f.previewText + "\nI'll use Functional automatically."))];
  for (const action of ['check', 'render', 'write']) {
    assert.deepEqual(await f.hook(delivered, 'PreToolUse', { tool_input: { command: f.command(action) } }), {});
  }
});

test('tool payloads, code examples, failed results and child chat do not prove preview delivery', async t => {
  const f = await fixture(t);
  for (const events of [
    [assistant(text(f.previewText))], // No verified preview helper result.
    [...f.previewEvents, assistant(text('```md\n' + f.previewText + '\n```'))],
    [...f.previewEvents, { ...assistant(text(f.previewText)), parent_tool_use_id: 'worker' }],
    [...f.previewEvents, { ...assistant(text(f.previewText)), isSynthetic: true }],
    [f.previewEvents[0], result('preview', f.previewText, { is_error: true }), assistant(text(f.previewText))],
    [f.previewEvents[1], assistant(text(f.previewText))],
    [...f.previewEvents, call('payload', `echo '${f.previewText}'`)],
  ]) assert.equal((await f.hook(events)).hookSpecificOutput.permissionDecision, 'deny');
});

test('a complete preview can include explanatory prose without causing a denial loop', async t => {
  const f = await fixture(t);
  const withContext = f.previewText.replace(':\n\n', ':\n\nNo design documents were available; the proposed slices remain provisional.\n\n');
  assert.deepEqual(await f.hook([...f.previewEvents, assistant(text(withContext))]), {});
  const rewritten = withContext.replace('Direct download first.', 'Start with the simplest download.').replace('Email comes later.', 'Large exports follow later.');
  assert.deepEqual(await f.hook([...f.previewEvents, assistant(text(rewritten))]), {});
  const formatted = rewritten.replace('Slicing approaches for **Order exports**:', '**Slicing approaches for "Order exports"**')
    .replaceAll('Fit:', '**Fit:**').replaceAll('Tradeoff:', '**Tradeoff:**');
  assert.deepEqual(await f.hook([...f.previewEvents, assistant(text(formatted))]), {});
  assert.deepEqual(await f.hook([...f.previewEvents, assistant(text(formatted.replace('Order exports', 'Order exports — proposed approaches')))]), {});
  const rewordedExamples = formatted.replace('Download own orders', 'Download my own orders').replace('Email large exports', 'Email the large exports');
  assert.deepEqual(await f.hook([...f.previewEvents, assistant(text(rewordedExamples))]), {});
  for (const incomplete of [withContext.replace('Download own orders', ''), withContext.replace('Tradeoff: Email comes later.', '')]) {
    assert.equal((await f.hook([...f.previewEvents, assistant(text(incomplete))])).hookSpecificOutput.permissionDecision, 'deny');
  }
});

test('Stop confirms buffered standalone chat and resumes generation before the transcript flushes', async t => {
  const f = await fixture(t);
  const stop = await f.hook(f.previewEvents, 'Stop', { last_assistant_message: f.previewText });
  assert.equal(stop.decision, 'block'); assert.match(stop.reason, /Continue backlog generation now/);
  // The long chat message is intentionally absent from the transcript.
  assert.deepEqual(await f.hook(f.previewEvents), {});
  assert.equal((await f.hook(f.previewEvents, 'PreToolUse', { session_id: 'another-session' })).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal((await f.hook([...f.previewEvents, { type: 'user', uuid: 'new-turn', message: { content: 'Start again' } }])).hookSpecificOutput.permissionDecision, 'deny');
  assert.equal((await f.hook([], 'PreToolUse', { last_assistant_message: f.previewText })).hookSpecificOutput.permissionDecision, 'deny');
  const directory = path.join(f.root, 'make-it-work');
  const file = path.join(directory, (await readdir(directory))[0]);
  const receipt = JSON.parse(await readFile(file, 'utf8')); receipt.source = 'PreToolUse';
  await writeFile(file, JSON.stringify(receipt));
  assert.equal((await f.hook(f.previewEvents)).hookSpecificOutput.permissionDecision, 'deny');
});

test('renderer title decorations do not strand an otherwise complete standalone preview', async t => {
  const f = await fixture(t);
  const decorated = { ...options, title: 'Order exports — candidate slicing approaches' };
  await writeFile(f.preview, JSON.stringify(decorated));
  const events = [f.previewEvents[0], result('preview', renderApproachPreview(decorated))];
  const delivered = renderApproachPreview(options);
  assert.equal((await f.hook(events, 'Stop', { last_assistant_message: delivered })).decision, 'block');
  assert.deepEqual(await f.hook(events), {});
});

test('a truncated renderer output can still certify complete delivered chat, but incomplete chat cannot', async t => {
  const f = await fixture(t);
  const events = [f.previewEvents[0], result('preview', f.previewText.split('\n')[0])];
  assert.equal((await f.hook(events)).hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(await f.hook([...events, assistant(text(f.previewText))]), {});
});

test('previews are specific to the current epic and user turn, including compound shell calls', async t => {
  const f = await fixture(t), delivered = [...f.previewEvents, assistant(text(f.previewText))];
  assert.deepEqual(await f.hook(delivered, 'PreToolUse', { tool_input: { command: `cd '${f.root}' && node '${controller}' check --input slices.json && node '${controller}' write --input slices.json` } }), {});
  assert.equal((await f.hook([...delivered, { type: 'user', message: { content: 'Slice another epic now' } }])).hookSpecificOutput.permissionDecision, 'deny');
  await writeFile(f.input, JSON.stringify({ title: 'Different epic', approach: 'Risk _(autopilot)_' }));
  assert.equal((await f.hook(delivered)).hookSpecificOutput.permissionDecision, 'deny');
});

test('explicit user choices, preview/read tools, and shell payload examples retain their existing routes', async t => {
  const f = await fixture(t);
  for (const command of [f.command('preview'), 'cat approaches.json', `cat <<'EOF'\n${f.command('write')}\nEOF`]) {
    assert.deepEqual(await f.hook([], 'PreToolUse', { tool_input: { command } }), {});
  }
  await writeFile(f.input, JSON.stringify({ title: options.title, approach: 'User chose workflow slicing' }));
  assert.deepEqual(await f.hook([]), {});
  assert.deepEqual(await f.hook([], 'PreToolUse', { tool_name: 'Read' }), {});
});

test('Stop requests the exact latest saved summary and accepts actual chat or buffered final text', async t => {
  const f = await fixture(t);
  const missing = await f.hook(f.writeEvents, 'Stop');
  assert.equal(missing.decision, 'block'); assert.ok(missing.reason.includes(summary));
  assert.match(missing.reason, /slice count, chosen approach/);
  assert.deepEqual(await f.hook([...f.writeEvents, assistant(text(summary))], 'Stop'), {});
  assert.deepEqual(await f.hook(f.writeEvents, 'Stop', { last_assistant_message: summary }), {});
  for (const wrong of [summary.replace('Download own orders', 'Export customer orders'), '```md\n' + summary + '\n```']) {
    assert.equal((await f.hook([...f.writeEvents, assistant(text(wrong))], 'Stop')).decision, 'block');
  }
  assert.equal((await f.hook([...f.writeEvents, assistant(text(summary)), call('revision', f.command('write')), result('revision', written(summary.replace('S-1', 'S-2')))], 'Stop')).decision, 'block');
});

test('unpaired, failed, nested or unrelated writes cannot impose a summary obligation', async t => {
  const f = await fixture(t);
  for (const events of [
    [f.writeEvents[1]], [f.writeEvents[0], result('write', written(summary), { is_error: true })],
    f.writeEvents.map(e => ({ ...e, isSidechain: true })),
    [call('write', `echo '${controller} write'`), f.writeEvents[1]],
    [...f.writeEvents, { type: 'user', message: { content: 'Thanks, switch tasks.' } }],
  ]) assert.deepEqual(await f.hook(events, 'Stop'), {});
});

test('partial transcript appends, unavailable paths and symlinks retain repair tools', async t => {
  const f = await fixture(t);
  await f.save([...f.writeEvents, assistant(text(summary))]);
  await writeFile(f.transcript, (await readFile(f.transcript, 'utf8')) + '{partial');
  assert.deepEqual(await slicingPresentationHook({ hook_event_name: 'Stop', transcript_path: f.transcript, cwd: f.root }), {});
  assert.deepEqual(await slicingPresentationHook({ hook_event_name: 'Stop' }), {});
  const linked = path.join(f.root, 'linked.jsonl'); await symlink(f.transcript, linked);
  assert.match((await slicingPresentationHook({ hook_event_name: 'Stop', transcript_path: linked })).systemMessage, /unavailable/);
  const skill = await readFile(new URL('../skills/slice-the-epic/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill.split('  Stop:')[0], /slicing-presentation-hook\.mjs/);
  assert.match(skill.split('  Stop:')[1], /slicing-presentation-hook\.mjs/);
});

test('the registered CLI hook denies an unannounced automatic write through stdin', async t => {
  const f = await fixture(t); await f.save([]);
  const output = execFileSync(process.execPath, [fileURLToPath(new URL('./slicing-presentation-hook.mjs', import.meta.url))], {
    input: JSON.stringify({ hook_event_name: 'PreToolUse', cwd: f.root, transcript_path: f.transcript,
      tool_name: 'Bash', tool_input: { command: f.command('write') } }), encoding: 'utf8',
  });
  assert.equal(JSON.parse(output).hookSpecificOutput.permissionDecision, 'deny');
});
