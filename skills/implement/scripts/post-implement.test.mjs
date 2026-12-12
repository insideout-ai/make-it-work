import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile, realpath, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { snapshot } from '../../../scripts/lib/repo-state.mjs';
import { checkpointPostImplement, readPostImplement, assertPostImplementReady, postImplementAction, postImplementHold } from './post-implement.mjs';
import { parseState, renderPostImplement } from './render-status.mjs';
import { captureSession } from './capture-session.mjs';
import { startupHook } from './startup-presentation.mjs';

process.env.MIW_ESTIMATE_COST = '0';
const helper = path.resolve('skills/implement/scripts');
const git = (root, ...argv) => execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', stdio: 'pipe' }).trim();
const command = (file, op, root, state, ...argv) => execFileSync(process.execPath, [path.join(helper, file), op, '--root', root, '--state', state, ...argv], { encoding: 'utf8', stdio: 'pipe' });

async function fixture(t, { multi = false, capture = true } = {}) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'post-implement-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repos = multi ? [path.join(root, 'api'), path.join(root, 'web')] : [root];
  for (const repo of repos) {
    await mkdir(repo, { recursive: true });
    git(repo, 'init', '-qb', 'main');
    await writeFile(path.join(repo, '.gitignore'), '/make-it-work/\n');
    await writeFile(path.join(repo, 'app.txt'), 'before\n');
    git(repo, 'add', '.');
    git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'fixture');
    git(repo, 'switch', '-qc', 'feature');
    await writeFile(path.join(repo, 'app.txt'), 'reviewed change\n');
  }
  const directory = path.join(root, 'make-it-work/DEMO');
  await mkdir(directory, { recursive: true });
  for (const role of ['spec', 'plan', 'execute', 'review']) await writeFile(path.join(directory, `DEMO-${role}.md`), `# ${role}\n`);
  const state = path.join(directory, 'DEMO-state.md');
  const fields = { ticket: 'DEMO', status: 'In Progress', phase: 'final-approval', final_package_version: '1', post_implement_version: '1',
    autonomy: 'autonomous', start_time: '2026-01-01T10:00:00Z', execution_mode: 'inline', inline_pause_mode: 'run-straight-through',
    spec: 'make-it-work/DEMO/DEMO-spec.md', spec_hash: 'spec', plan: 'make-it-work/DEMO/DEMO-plan.md', plan_version: '1', plan_hash: 'plan',
    execution: 'passed', review: 'clean', review_cycle: '1', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none', replans_used: '0', gate: 'full-suite', pause_reason: 'none',
    branch: 'feature', base: 'main', head: git(repos[0], 'rev-parse', 'HEAD'), worktree_fingerprint: 'fixture',
    workspace_snapshot: JSON.stringify(await snapshot(repos)), execute_report: 'make-it-work/DEMO/DEMO-execute.md',
    context_updated: 'none', current_activity: 'none', real_rows_from: '1', feedback_evidence_version: '1' };
  await writeFile(state, `# Workflow state — DEMO\n\n\`\`\`\n${Object.entries(fields).map(([k,v]) => `${k}: ${v}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | final-sync | final-approval | Reviewed |\n`);
  const draft = path.join(directory, 'draft.json');
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Change', pr_title: 'DEMO Change', pr_description: 'Reviewed change; fixture evidence.' }));
  // Build a real single-repository package. The multi-repo test verifies the
  // full context/snapshot independently without inventing workspace approval.
  command('final-package.mjs', 'build', root, state, '--draft', draft, '--repo', repos[0]);
  const builtState = await readFile(state, 'utf8');
  const row = parseState(builtState, state).audit.length + 1;
  await writeFile(state, builtState.replace('status: In Progress', 'status: Complete').replace('phase: final-approval', 'phase: complete') + `| ${row} | ${new Date().toISOString()} | final-approval | complete | Completed |\n`);
  if (capture) await captureSession(state, { archive: async () => ({ status: 'unavailable', reason: 'FIXTURE_NO_TRANSCRIPT' }) });
  const readState = async () => parseState(await readFile(state, 'utf8'), state);
  const checkpoint = (op, input) => checkpointPostImplement(root, state, op, input);
  return { root, repos, directory, state, readState, checkpoint };
}

test('missing skill is silent and permits the normal delivery offer; settled absence is not rediscovered', async t => {
  const f = await fixture(t);
  const before = await readFile(f.state, 'utf8');
  await assert.rejects(assertPostImplementReady(f.state, (await f.readState()).fields), /Settle/);
  assert.throws(() => command('deliver.mjs', 'offer', f.root, f.state), /Settle/);
  const skipped = await f.checkpoint('skip', { status: 'absent' });
  assert.equal(skipped.status, 'absent');
  assert.equal(renderPostImplement(skipped), '');
  assert.equal((await f.checkpoint('start', { identity: 'newly installed skill' })).invoke, false);
  await assertPostImplementReady(f.state, (await f.readState()).fields);
  assert.equal(JSON.parse(command('deliver.mjs', 'offer', f.root, f.state)).status, 'offered');
  assert.equal(await readFile(f.state, 'utf8'), before, 'post-implement does not rewrite completion timing/state');
});

test('one invocation receives context and settles success without repeating on resume', async t => {
  const f = await fixture(t);
  const started = await f.checkpoint('start', { identity: '~/.claude/skills/miw-post-implement/SKILL.md' });
  assert.equal(started.next_action.skill, 'miw-post-implement');
  assert.deepEqual(JSON.parse(started.next_action.args), started.next_action.context);
  assert.deepEqual(started.next_action.context.repos, f.repos);
  assert.equal(started.next_action.context.final_package, path.join(f.directory, 'DEMO-final-package.md'));
  assert.equal((await f.checkpoint('start', { identity: 'same' })).invoke, false);
  await assert.rejects(f.checkpoint('retry', { identity: 'same', source: 'user', via: 'chat' }), /Reconcile/);
  assert.match(await postImplementHold(f.state, (await f.readState()).fields), /started/);
  const done = await f.checkpoint('finish', { attempt: started.attempt, status: 'succeeded' });
  assert.equal(done.freshness, 'current');
  assert.match(renderPostImplement(done), /succeeded/);
  assert.equal((await f.checkpoint('inspect')).status, 'succeeded');
  assert.equal((await f.checkpoint('start', { identity: 'same' })).invoke, false);
  await assertPostImplementReady(f.state, (await f.readState()).fields);
});

test('edits made even by a failed skill stale the package and block delivery without modifying the package', async t => {
  const f = await fixture(t, { multi: true });
  const pkg = await readFile(path.join(f.directory, 'DEMO-final-package.json'), 'utf8');
  const started = await f.checkpoint('start', { identity: 'project miw-post-implement' });
  assert.deepEqual(started.next_action.context.repos, f.repos);
  await writeFile(path.join(f.repos[1], 'new-code.txt'), 'unreviewed\n');
  const done = await f.checkpoint('finish', { attempt: started.attempt, status: 'failed', reason: 'Failed after editing' });
  assert.equal(done.freshness, 'stale');
  assert.match(renderPostImplement(done), /delivery blocked/);
  await assert.rejects(assertPostImplementReady(f.state, (await f.readState()).fields), /stale/);
  assert.throws(() => command('deliver.mjs', 'offer', f.root, f.state), /stale/);
  assert.throws(() => command('deliver.mjs', 'prepare', f.root, f.state), /stale/);
  assert.equal(await readFile(path.join(f.directory, 'DEMO-final-package.json'), 'utf8'), pkg);
  assert.equal((await f.readState()).fields.status, 'Complete');
});

for (const status of ['disabled', 'denied', 'failed', 'interrupted']) test(`${status} is separate from implementation success and never auto-retried`, async t => {
  const f = await fixture(t);
  let result;
  if (status === 'disabled') result = await f.checkpoint('skip', { status, reason: 'User disabled automatic invocation' });
  else {
    const start = await f.checkpoint('start', { identity: 'user skill' });
    await assert.rejects(f.checkpoint('finish', { attempt: 'wrong', status }), /does not match/);
    result = await f.checkpoint('finish', { attempt: start.attempt, status, reason: 'Actual fixture outcome' });
  }
  assert.equal(result.freshness, 'current');
  assert.equal((await f.checkpoint('start', { identity: 'same' })).invoke, false);
  await assert.rejects(f.checkpoint('retry', { identity: 'same' }), /explicit user/);
  await assertPostImplementReady(f.state, (await f.readState()).fields);
  if (status === 'interrupted') {
    const retry = await f.checkpoint('retry', { identity: 'same', source: 'user', via: 'chat' });
    assert.equal(retry.invoke, true);
    assert.equal(retry.attempts.length, 2);
  }
});

test('missing evidence prevents invocation; a missing package after execution leaves freshness unknown', async t => {
  const f = await fixture(t, { capture: false });
  await assert.rejects(f.checkpoint('start', { identity: 'user skill' }), /evidence capture/);
  await captureSession(f.state, { archive: async () => ({ status: 'unavailable', reason: 'FIXTURE' }) });
  const start = await f.checkpoint('start', { identity: 'user skill' });
  await rm(path.join(f.directory, 'DEMO-final-package.json'));
  const result = await f.checkpoint('finish', { attempt: start.attempt, status: 'succeeded' });
  assert.equal(result.freshness, 'unknown');
  await assert.rejects(assertPostImplementReady(f.state, (await f.readState()).fields), /unknown/);
});

test('completion Stop enforces pending checkpoint and releases after a silent absent skip', async t => {
  const f = await fixture(t);
  const action = postImplementAction(f.state, (await f.readState()).fields);
  const transcript = path.join(f.root, '.git/hook.jsonl');
  await writeFile(transcript, [
    { type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id: 'completed', name: 'Bash', input: { command: 'workflow inspect' } }] } },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'completed', content: JSON.stringify(action) }] } },
  ].map(x => JSON.stringify(x)).join('\n') + '\n');
  const input = { hook_event_name: 'Stop', transcript_path: transcript };
  assert.equal((await startupHook(input)).decision, 'block');
  const offer = { ...input, hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion',
    tool_input: { questions: [{ question: 'Prepare delivery for this completed run?', options: [{ label: 'Prepare delivery' }, { label: 'Not now' }] }] } };
  assert.equal((await startupHook(offer)).hookSpecificOutput.permissionDecision, 'deny');
  await f.checkpoint('skip', { status: 'absent' });
  assert.notEqual((await startupHook(input)).decision, 'block');
  assert.notEqual((await startupHook(offer)).hookSpecificOutput?.permissionDecision, 'deny');
});

test('legacy completed runs are untouched and malformed run journals cannot authorize delivery', async t => {
  const f = await fixture(t);
  const fields = (await f.readState()).fields;
  assert.equal(await readPostImplement(f.state, { ...fields, post_implement_version: undefined }), null);
  await assertPostImplementReady(f.state, { ...fields, post_implement_version: undefined });
  await writeFile(path.join(f.directory, 'post-implement.json'), JSON.stringify({ version: 1, runId: 'wrong', status: 'absent' }));
  await assert.rejects(assertPostImplementReady(f.state, fields), /Invalid/);
  assert.match(await postImplementHold(f.state, fields), /could not be verified/);
});
