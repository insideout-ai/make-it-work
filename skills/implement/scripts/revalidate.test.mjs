import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { artifactOutputJoin } from '../../../scripts/lib/artifact-path.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { readSessionWorkspace } from '../../../scripts/lib/session-workspace.mjs';
import { resolveWorkspace } from '../../../scripts/workspace.mjs';
import { allocateSession, listSessions } from '../../../scripts/session-workspace.mjs';
import { prepareScope, approveScope, runScope } from './workspace-scope.mjs';
import { applyWorkflow } from './workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { parseState } from './render-status.mjs';
import { prepareRevalidation, answerRevalidation, startRevalidation, inspectRevalidation, readRevalidation, revalidationScript } from './revalidate.mjs';
import { startupHook } from './startup-presentation.mjs';
import { revalidationStartCommand } from './revalidation-runtime.mjs';

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
async function fixture(t, managed = false) {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'miw-revalidation-')));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const source = path.join(temp, 'project space/source'), remote = path.join(temp, 'remote.git');
  await mkdir(source, { recursive: true }); git(temp, 'init', '--bare', remote);
  git(source, 'init', '-b', 'main'); git(source, 'config', 'user.name', 'Test'); git(source, 'config', 'user.email', 'test@example.invalid');
  await writeFile(path.join(source, 'app.js'), 'export const value = 1;\n');
  await mkdir(path.join(source, '.claude/rules'), { recursive: true });
  await mkdir(path.join(source, '.claude/skills/domain-demo'), { recursive: true });
  await writeFile(path.join(source, 'CLAUDE.md'), '# Skill Loading Gate\n');
  await writeFile(path.join(source, '.claude/rules/product.md'), '# Product\n');
  await writeFile(path.join(source, '.claude/rules/architecture.md'), '# Architecture\n');
  await writeFile(path.join(source, '.claude/skills/domain-demo/SKILL.md'), '---\nname: domain-demo\n---\n');
  git(source, 'add', '.'); git(source, 'commit', '-qm', 'baseline');
  git(source, 'remote', 'add', 'origin', remote); git(source, 'push', 'origin', 'main');
  let checkout = source, oldRoot = source;
  if (managed) {
    const session = await allocateSession(source, { ticket: 'DEMO' }); oldRoot = session.artifact_root;
    const report = artifactOutputJoin(oldRoot, 'make-it-work/DEMO/DEMO-repos.md');
    await mkdir(path.dirname(report), { recursive: true }); await writeFile(report, '# Existing repository\n');
    const preview = await prepareScope(oldRoot, { ticket: 'DEMO', report: path.relative(oldRoot, report), repos: [{ id: path.basename(source), base: 'main', reason: 'app.js:1' }] });
    await approveScope(oldRoot, 'DEMO', preview.hash, { source: 'user', via: 'chat' }); await runScope(oldRoot, 'DEMO', preview.hash);
    checkout = session.repositories[0].root;
  } else git(source, 'switch', '-c', 'DEMO');
  const old = await initializeWorkflow(oldRoot, { ticket: 'DEMO', autonomy: 'autonomous', base: 'main', repos: [checkout], branch_guard: 'Existing feature branch' });
  await writeFile(old.state, (await readFile(old.state, 'utf8')).replace('status: In Progress', 'status: Complete').replace('phase: context-check', 'phase: complete'));
  // Main advanced remotely and was merged into the implementation checkout;
  // local main intentionally stays at its previous commit.
  const localMain = git(source, 'rev-parse', 'main');
  const aligned = git(source, 'commit-tree', `${localMain}^{tree}`, '-p', localMain, '-m', 'Parallel main change');
  git(source, 'push', 'origin', `${aligned}:refs/heads/main`);
  git(checkout, 'merge', '--ff-only', aligned);
  const oldBytes = await readFile(old.state, 'utf8');
  const root = path.join(source, '.claude/miw-sessions/DEMO-revalidate-one');
  const prep = () => prepareRevalidation(root, old.state);
  const approve = async preview => answerRevalidation(preview.journal, { pending_id: preview.pending.id, preview_hash: preview.preview_hash, answer: 'start', source: 'user', via: 'question' });
  return { temp, source, checkout, old, oldRoot, root, localMain, aligned, oldBytes, prep, approve };
}

test('aligned managed worktree gets new artifacts, fresh scope and normal continuation without touching history/local main', async t => {
  const f = await fixture(t, true), before = git(f.source, 'worktree', 'list', '--porcelain');
  const p = await f.prep();
  assert.equal(p.pending.options[0].id, 'start');
  assert.equal(p.preview.base_sha, f.aligned); assert.equal(p.preview.local_base_sha, f.localMain);
  await assert.rejects(answerRevalidation(p.journal, { pending_id: p.pending.id, preview_hash: p.preview_hash,
    answer: 'start', source: 'autopilot', via: 'policy' }), /explicit user answer/);
  await assert.rejects(startRevalidation(p.journal), /pending question/);
  await f.approve(p);
  const startup = await startRevalidation(p.journal);
  const state = parseState(await readFile(startup.state, 'utf8'), startup.state);
  assert.equal(state.fields.phase, 'context-check'); assert.equal(state.fields.status, 'In Progress');
  assert.equal(state.fields.autonomy, 'autonomous'); assert.equal(state.fields.spec, 'none'); assert.equal(state.fields.review, 'not-started');
  assert.equal(JSON.parse(state.fields.workspace_contract).repos[0].root, f.checkout);
  assert.equal((await readSessionWorkspace(f.root)).version, 4);
  assert.equal((await resolveWorkspace(f.checkout, { savedRoot: f.root })).artifact_root, f.root);
  assert.ok((await listSessions(f.source)).some(entry => entry.artifact_root === f.root && entry.state === startup.state));
  assert.equal(await readFile(f.old.state, 'utf8'), f.oldBytes);
  assert.equal(git(f.source, 'rev-parse', 'main'), f.localMain);
  assert.equal(git(f.source, 'worktree', 'list', '--porcelain'), before);
  assert.deepEqual(await startRevalidation(p.journal), startup);
});

test('inspection returns to pending question; silence grants nothing and stop preserves old run', async t => {
  const f = await fixture(t), p = await f.prep();
  const input = { pending_id: p.pending.id, preview_hash: p.preview_hash, answer: 'inspect', source: 'user', via: 'question' };
  const inspected = await answerRevalidation(p.journal, input);
  assert.equal(inspected.status, 'awaiting-answer'); assert.equal(inspected.pending.id, p.pending.id);
  assert.equal((await inspectRevalidation(p.journal)).pending.id, p.pending.id);
  await assert.rejects(startRevalidation(p.journal), /pending question/);
  await answerRevalidation(p.journal, { ...input, answer: 'stop' });
  await assert.rejects(startRevalidation(p.journal), /pending question/);
  assert.equal(await readFile(f.old.state, 'utf8'), f.oldBytes);
});

test('changed checkout or base invalidates approval, then prepare refreshes the saved question', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  await writeFile(path.join(f.checkout, 'app.js'), 'changed after approval');
  await assert.rejects(startRevalidation(p.journal), /changed.*refreshed preview/);
  const refreshed = await f.prep();
  assert.notEqual(refreshed.preview_hash, p.preview_hash); assert.equal(refreshed.status, 'awaiting-answer');
  await assert.rejects(f.approve(p), /exact preview hash/);
  await f.approve(refreshed); const started = await startRevalidation(p.journal);
  assert.equal(parseState(await readFile(started.state, 'utf8')).fields.phase, 'context-check');
});

test('behind or unknown base, partial delivery and competing revalidation do not start another run', async t => {
  const f = await fixture(t);
  git(f.checkout, 'reset', '--hard', f.localMain);
  await assert.rejects(f.prep(), /Alignment required/);
  git(f.checkout, 'merge', '--ff-only', f.aligned);
  const journal = artifactOutputJoin(path.dirname(f.old.state), 'DEMO-delivery-progress.json');
  await writeFile(journal, JSON.stringify({ version: 1, status: 'partial', repos: { app: { commit: f.aligned } } }));
  await assert.rejects(f.prep(), /partially executed delivery/);
  await rm(journal);
  const p = await f.prep();
  await assert.rejects(prepareRevalidation(f.root + '-other', f.old.state), /Another revalidation/);
  assert.equal((await readRevalidation(p.journal)).status, 'awaiting-answer');
});

test('startup recovery requires runtime binding, actual dashboard chat and normal stage continuation', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  const transcript = path.join(f.temp, 'transcript.jsonl'); await writeFile(transcript, '');
  const cmd = `node ${quote(revalidationScript)} start --journal ${quote(p.journal)}`;
  const runtime = { transcript_path: transcript, session_id: 'session-one' };
  const pre = { ...runtime, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 'start-one', tool_input: { command: cmd } };
  assert.deepEqual(await startupHook(pre), {});
  const startup = await startRevalidation(p.journal);
  const events = [ { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Bash', id: 'start-one', input: { command: cmd } }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'start-one', content: JSON.stringify(startup).slice(0, 150) }] } } ];
  const flush = () => writeFile(transcript, events.map(JSON.stringify).join('\n') + '\n'); await flush();
  const stop = (extra = {}) => startupHook({ ...runtime, hook_event_name: 'Stop', ...extra });
  assert.match((await stop()).reason, /ASSISTANT CHAT MESSAGE/);
  assert.match((await stop({ session_id: 'other-session' })).reason, /binding does not match/);
  const announced = await stop({ last_assistant_message: startup.startup_message });
  assert.match(announced.reason, /Continue Context check now/);
  const state = parseState(await readFile(startup.state, 'utf8'));
  await applyWorkflow({ root: f.root, statePath: startup.state, input: { id: 'pause', event: 'pause', reason: 'Technical investigation', repos: [f.checkout], expected_hash: digest(await readFile(startup.state, 'utf8')) } });
  assert.equal(state.fields.status, 'In Progress');
  assert.equal((await stop({ last_assistant_message: startup.startup_message })).decision, undefined, 'documented pause releases continuation');
  for (const suffix of [' | head -c 1500', ' > /tmp/output', '; echo done']) {
    const denied = await startupHook({ ...pre, tool_input: { command: cmd + suffix } });
    assert.equal(denied.hookSpecificOutput.permissionDecision, 'deny');
  }
});

test('interrupted state/journal finalization recovers same run instead of initializing twice', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  const result = await startRevalidation(p.journal);
  const j = await readRevalidation(p.journal); j.status = 'starting'; delete j.startup;
  await writeFile(p.journal, JSON.stringify(j));
  assert.equal((await startRevalidation(p.journal)).runId, result.runId);
  assert.equal((await readdir(path.dirname(result.state))).filter(name => name.endsWith('-state.md')).length, 1);
  const newState = await readFile(result.state, 'utf8');
  await writeFile(result.state, newState.replace(j.run_id, '2000-01-01T00:00:00.000Z'));
  await assert.rejects(startRevalidation(p.journal), /does not match/);
});

test('literal command recognition excludes shell evaluation and supports quoted paths', () => {
  const cmd = `node ${quote(revalidationScript)} start --journal ${quote('/tmp/project space/miw-revalidation.json')}`;
  assert.equal(revalidationStartCommand(cmd).journal, '/tmp/project space/miw-revalidation.json');
  assert.equal(revalidationStartCommand('echo unrelated'), null);
  assert.equal(revalidationStartCommand("rg -n 'revalidate.mjs start' ."), null, 'ordinary source inspection is unaffected');
  assert.equal(revalidationStartCommand(cmd + ' | head').invalid, true);
});

test('changed remote observation, active Git operation and unavailable remote require explicit repair', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  git(f.source, 'push', '--force', 'origin', `${f.localMain}:refs/heads/main`);
  await assert.rejects(startRevalidation(p.journal), /changed.*refreshed preview/);
  const refreshed = await f.prep(); assert.notEqual(refreshed.preview_hash, p.preview_hash);
  const mergeHead = git(f.checkout, 'rev-parse', '--path-format=absolute', '--git-path', 'MERGE_HEAD');
  await writeFile(mergeHead, f.aligned + '\n');
  await assert.rejects(f.prep(), /Finish the current Git operation/); await rm(mergeHead);
  git(f.source, 'remote', 'set-url', 'origin', path.join(f.temp, 'absent.git'));
  await assert.rejects(f.prep(), /alignment could not be verified/);
});

test('interruption before state creation reuses the reserved initialization marker and run ID', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  const startup = await startRevalidation(p.journal), j = await readRevalidation(p.journal);
  // A crash after marker reservation, before state creation, leaves precisely this intent.
  await rm(startup.state); j.status = 'starting'; delete j.startup; await writeFile(p.journal, JSON.stringify(j));
  assert.equal((await startRevalidation(p.journal)).runId, startup.runId);
  assert.equal(await readFile(f.old.state, 'utf8'), f.oldBytes);
});

test('a pending new workflow blocks another revalidation, and a stopped workflow releases discovery', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  const startup = await startRevalidation(p.journal);
  await assert.rejects(prepareRevalidation(f.root + '-next', f.old.state), /Another run uses this checkout/);
  await applyWorkflow({ root: f.root, statePath: startup.state, input: { id: 'stop', event: 'stop', reason: 'Explicit technical stop', repos: [f.checkout], expected_hash: digest(await readFile(startup.state, 'utf8')) } });
  assert.equal((await prepareRevalidation(f.root + '-next', f.old.state)).status, 'awaiting-answer');
});

test('corrupt startup journal blocks silently ending, and repairing the exact journal restores continuation', async t => {
  const f = await fixture(t), p = await f.prep(); await f.approve(p);
  const transcript = path.join(f.temp, 'recovery.jsonl'); await writeFile(transcript, '');
  const cmd = `node ${quote(revalidationScript)} start --journal ${quote(p.journal)}`;
  const runtime = { session_id: 'session', transcript_path: transcript };
  await startupHook({ ...runtime, hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_use_id: 'start', tool_input: { command: cmd } });
  const result = await startRevalidation(p.journal), saved = await readFile(p.journal, 'utf8');
  const events = [ { type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Bash', id: 'start', input: { command: cmd } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: 'start', content: 'lost output' }] } } ];
  await writeFile(transcript, events.map(JSON.stringify).join('\n'));
  await writeFile(p.journal, '{partial');
  const check = () => startupHook({ ...runtime, hook_event_name: 'Stop', last_assistant_message: result.startup_message });
  assert.match((await check()).reason, /startup could not be verified/);
  events.push({ type: 'user', promptSource: 'system', origin: { kind: 'task-notification' },
    message: { content: '<task-notification><task-id>earlier</task-id><status>completed</status></task-notification>' } });
  await writeFile(transcript, events.map(JSON.stringify).join('\n'));
  assert.match((await check()).reason, /startup could not be verified/, 'background notifications cannot clear a recovery failure');
  await writeFile(p.journal, saved);
  assert.match((await check()).reason, /Continue Context check now/);
  events[0].isSidechain = true; events[1].isSidechain = true;
  await writeFile(transcript, events.map(JSON.stringify).join('\n'));
  assert.deepEqual(await check(), {}, 'a child transcript never establishes parent startup');
});
