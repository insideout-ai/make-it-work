import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import { initLegacyEpicRun } from './test-support/legacy-epic.mjs';
import { updateEpicRun, inspectEpicRun, evolve } from './epic-workflow.mjs';
import { prepareLaunch, launchSession, readLaunch, syncImplementation, checkEligibility, terminalScript, implementationPrompt, reconcileImplementations } from './epic-implementation.mjs';
import { initializeWorkflow, applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { generateDashboard, parseState } from '../skills/implement/scripts/render-status.mjs';
import { digest } from './lib/artifacts.mjs';
import { epicStageBinding } from './epic-stage-binding.mjs';
import { renderEpicDashboard } from './epic-dashboard.mjs';
import { deliveryPaths } from '../skills/implement/scripts/delivery-progress.mjs';
import { implementArtifactJoin } from './lib/implement-layout.mjs';

const approval = hash => ({ source: 'user', via: 'question', reference: 'User selected Launch session', approval_hash: hash });
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-launch-'));
  t.after(() => rm(root, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  git(root, 'init', '-b', 'main'); git(root, 'config', 'user.email', 'test@example.invalid'); git(root, 'config', 'user.name', 'Test');
  await writeFile(path.join(root, 'source.txt'), 'original'); git(root, 'add', '.'); git(root, 'commit', '-m', 'initial');
  const f = await initLegacyEpicRun({ root, input: { title: 'Export orders', goal: 'Export records', architecture: 'skip', sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Export orders' }] } });
  let id = 0;
  const apply = e => updateEpicRun({ root, run: f.run, event: { id: `event-${++id}`, ...e } });
  await apply({ type: 'intake' });
  const shaped = await apply({ type: 'epic', input: { version: 1, title: 'Export orders', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export orders.' }, { id: 5, assessed: true, ready: true, content: 'Given records\nWhen exporting\nThen receive a file.' }] } });
  await apply({ type: 'accept', pending_id: shaped.state.pending.id, reference: 'User accepted epic.' });
  const slices = ['S-1', 'S-2', 'S-3'].map((id, i) => ({ id, title: `Export ${i}`, summary: 'Export records', content: 'Given records\nWhen exporting\nThen receive a file.', hard: i === 1 ? ['S-1'] : [], recommended: [], reasons: i === 1 ? { 'S-1': 'Uses exported data' } : {}, parallel: { suitability: 'candidate', reason: 'Separate outcome' } }));
  await apply({ type: 'slices', input: { version: 1, title: 'Export orders', goal: 'Export', approach: 'Functional', rationale: 'Useful outcomes', slices } });
  const prepare = (slice_id = 'S-1', extra = {}) => prepareLaunch({ root, run: f.run, input: { slice_id, repos: [{ root, base: 'main' }], ...extra } });
  return { ...f, root, apply, prepare, show: () => inspectEpicRun({ root, run: f.run }) };
}
async function initializedChild(f, requestFile) {
  const { request } = await readLaunch(requestFile);
  const root = path.join(f.root, 'child');
  git(f.root, 'worktree', 'add', '-b', `slice-${request.attempt_id}`, root, request.repos[0].sha);
  const metadata = { request: requestFile, attempt_id: request.attempt_id, session_id: request.session_id };
  return { root, ...await initializeWorkflow(root, { ticket: path.basename(request.slice, '.md'), autonomy: 'autonomous', base: 'main', repos: [root], branch_guard: 'Approved worktree', epic_launch: metadata }) };
}
test('launch preview binds explicit approval, quotes paths and does not alter preparation', async t => {
  const f = await fixture(t), before = (await f.show()).state;
  const preview = await f.prepare();
  assert.equal(preview.mode, null);
  assert.equal(preview.mode_label, 'Choose in new session');
  const { request } = await readLaunch(preview.request);
  assert.equal(request.mode, null);
  assert.doesNotMatch(implementationPrompt(request, preview.request), /Use (?:Interactive|Step-by-step|Autopilot) mode|--autopilot/);
  assert.match(implementationPrompt(request, preview.request), /--epic-launch/);
  assert.match(implementationPrompt(request, preview.request), /Preserve every normal approval/);
  await assert.rejects(launchSession(preview.request, approval('wrong')), /approval/);
  await assert.rejects(launchSession(preview.request, { approval_hash: preview.approval_hash }), /Explicit/);
  let called = false;
  await launchSession(preview.request, approval(preview.approval_hash), { platform: 'darwin', execute: (bin, argv) => {
    called = true; assert.equal(bin, '/usr/bin/osascript'); assert.match(argv[1], /tell application "Terminal"/);
  } });
  assert.ok(called);
  await assert.rejects(launchSession(preview.request, approval(preview.approval_hash), { platform: 'darwin', execute: () => assert.fail() }), /already attempted/);
  const after = (await f.show()).state;
  assert.equal(after.status, before.status); assert.equal(after.phase, before.phase);
  assert.deepEqual(after.history, before.history); assert.equal(after.revision, before.revision);
  assert.match(terminalScript("echo 'a\"b\\c'"), /\\"b\\\\c/);
});
test('explicit launch modes retain their preview and prompt, including saved legacy Interactive requests', async t => {
  for (const [mode, label] of [['interactive', 'Interactive'], ['guided', 'Step-by-step'], ['autopilot', 'Autopilot']]) {
    await t.test(mode, async t => {
      const f = await fixture(t), preview = await f.prepare('S-1', { mode });
      const { request } = await readLaunch(preview.request);
      assert.equal(preview.mode, mode);
      assert.equal(preview.mode_label, label);
      assert.equal(request.mode, mode);
      const prompt = implementationPrompt(request, preview.request);
      assert.ok(prompt.includes(`Use ${label} mode.`));
      assert.equal(prompt.includes('--autopilot'), mode === 'autopilot');
    });
  }
});
test('launch preparation rejects unsupported autonomy modes', async t => {
  const f = await fixture(t);
  await assert.rejects(f.prepare('S-1', { mode: 'automatic' }), /Invalid implementation mode/);
  assert.equal((await f.show()).state.implementation_orchestration?.attempts?.length ?? 0, 0);
});
test('sequential eligibility blocks unfinished prerequisites and a second active launch', async t => {
  const f = await fixture(t);
  await assert.rejects(f.prepare('S-2'), /prerequisite/);
  await f.prepare();
  await assert.rejects(f.prepare('S-3'), /One active/);
});
test('unconfirmed automation failure retains the launch for reconciliation rather than duplicating it', async t => {
  const f = await fixture(t), p = await f.prepare();
  const result = await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => { throw new Error('timeout'); } });
  assert.equal(result.launched, false); assert.match(result.warning, /unconfirmed/);
  assert.equal((await readLaunch(p.request)).record.status, 'Launch unconfirmed');
  await assert.rejects(f.prepare('S-3'), /One active/);
});
test('base changes and changed launch files cannot reuse an approval', async t => {
  const f = await fixture(t), p = await f.prepare();
  await writeFile(path.join(f.root, 'new.txt'), 'new'); git(f.root, 'add', 'new.txt'); git(f.root, 'commit', '-m', 'base moved');
  await assert.rejects(launchSession(p.request, approval(p.approval_hash)), /Base moved/);
  const raw = JSON.parse(await readFile(p.request)); raw.slice_id = 'S-3'; await writeFile(p.request, JSON.stringify(raw));
  await assert.rejects(readLaunch(p.request), /does not match/);
});
test('real child checkpoints update the Epic while its conversation is idle; missing parents never block Implement', async t => {
  const f = await fixture(t), p = await f.prepare();
  await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => '' });
  const child = await initializedChild(f, p.request);
  let a = (await readLaunch(p.request)).record;
  assert.equal(a.state, child.state); assert.equal(a.status, 'In Progress');
  let html = await readFile(path.join(f.directory, 'miw-dashboard.html'), 'utf8').catch(() => readFile(path.join(f.directory, 'dashboard.html'), 'utf8'));
  assert.match(html, /Slice implementation progress/); assert.match(html, /http-equiv="refresh"/);
  const markdown = await readFile(child.state, 'utf8');
  await writeFile(child.state, markdown.replace(/^status: In Progress$/m, 'status: Paused').replace(/^pause_reason: none$/m, 'pause_reason: Approve the plan'));
  await generateDashboard(child.state);
  a = (await readLaunch(p.request)).record;
  assert.equal(a.status, 'Paused'); assert.equal(a.observation.waiting, 'Approve the plan');
  const stateBytes = await readFile(child.state, 'utf8');
  // Delete the real parent state, leaving the child fully usable.
  const { artifactJoin } = await import('./lib/artifact-path.mjs');
  await rm(artifactJoin(f.directory, 'state.json'));
  await generateDashboard(child.state);
  assert.equal(await readFile(child.state, 'utf8'), stateBytes);
});
test('prerequisites require package-linked commits included in base; partial-scope delivery cannot unlock a dependent', async t => {
  const f = await fixture(t), p = await f.prepare();
  await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => '' });
  const child = await initializedChild(f, p.request), ticket = path.basename((await readLaunch(p.request)).request.slice, '.md');
  await writeFile(path.join(child.root, 'source.txt'), 'implemented'); git(child.root, 'add', 'source.txt'); git(child.root, 'commit', '-m', 'slice implementation');
  const commit = git(child.root, 'rev-parse', 'HEAD');
  const raw = await readFile(child.state, 'utf8');
  await writeFile(child.state, raw.replace(/^status: In Progress$/m, 'status: Complete').replace(/^phase: context-check$/m, 'phase: complete'));
  await syncImplementation(child.state);
  await assert.rejects(f.prepare('S-2'), /package-linked delivery commits/);
  const pkg = { ticket, repos: [{ name: 'repo', path: child.root }] };
  await writeFile(implementArtifactJoin(path.dirname(child.state), `${ticket}-final-package.json`), JSON.stringify(pkg));
  const plan = { version: 1, ticket, full_delivery_version: 1, package_sha256: digest(JSON.stringify(pkg)), repos: [{ name: 'repo', path: child.root, base: 'main' }] };
  const files = deliveryPaths(child.root, ticket);
  const progress = { version: 1, ticket, plan_sha256: digest(JSON.stringify(plan)), expected_repos: ['repo'], repos: { repo: { commit } }, status: 'partial' };
  await writeFile(files.plan, JSON.stringify(plan)); await writeFile(files.journal, JSON.stringify(progress));
  await syncImplementation(child.state);
  await assert.rejects(f.prepare('S-2'), /not verified in local base/);
  git(f.root, 'merge', '--ff-only', commit);
  const selected = [{ ...((await readLaunch(p.request)).request.repos[0]), sha: commit }];
  assert.equal((await checkEligibility((await f.show()).state, 'S-2', selected)).id, 'S-2');
  plan.selection_version = 1; delete plan.full_delivery_version;
  progress.plan_sha256 = digest(JSON.stringify(plan));
  await writeFile(files.plan, JSON.stringify(plan)); await writeFile(files.journal, JSON.stringify(progress));
  await assert.rejects(f.prepare('S-2'), /package-linked delivery commits/);
});
test('standalone startup ignores inherited metadata for another ticket and keeps pause/resume intact', async t => {
  const f = await fixture(t); git(f.root, 'switch', '-c', 'standalone');
  const previous = process.env.MIW_EPIC_LAUNCH;
  process.env.MIW_EPIC_LAUNCH = JSON.stringify({ request: '/nonexistent/request', attempt_id: '11111111-1111-4111-8111-111111111111', session_id: '22222222-2222-4222-8222-222222222222', ticket: 'OTHER' });
  let child;
  try { child = await initializeWorkflow(f.root, { ticket: 'STANDALONE', autonomy: 'autonomous', base: 'main', repos: [f.root], branch_guard: 'Existing feature branch' }); }
  finally { if (previous === undefined) delete process.env.MIW_EPIC_LAUNCH; else process.env.MIW_EPIC_LAUNCH = previous; }
  assert.equal(parseState(await readFile(child.state, 'utf8')).fields.epic_launch, undefined);
  const perform = async (event, extra) => applyWorkflow({ root: f.root, statePath: child.state, input: { id: event, event, expected_hash: digest(await readFile(child.state, 'utf8')), repos: [f.root], ...extra } });
  const paused = await perform('pause', { reason: 'Ordinary pause' }); assert.equal(paused.fields.status, 'Paused');
  const resumed = await perform('resume', { blocker_resolved: true }); assert.equal(resumed.fields.status, 'In Progress');
  assert.equal(resumed.fields.epic_launch, undefined);
});
test('Epic lock contention affects reporting only and reconciliation recovers', async t => {
  const f = await fixture(t), p = await f.prepare();
  await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => '' });
  const child = await initializedChild(f, p.request);
  // This case tests a missed later checkpoint. Establish the initial binding
  // explicitly: the optional startup reporter may exhaust its budget under load.
  for (let attempt = 0; ; attempt++) {
    try { await syncImplementation(child.state); break; }
    catch (error) { if (attempt >= 10 || !/Checkpoint is locked/.test(error.message)) throw error; await delay(100); }
  }
  const { artifactJoin } = await import('./lib/artifact-path.mjs');
  const lock = artifactJoin(f.directory, 'state.json') + '.lock';
  await writeFile(lock, String(process.pid));
  const before = await readFile(child.state, 'utf8');
  await writeFile(child.state, before.replace(/^current_activity: none$/m, 'current_activity: Preparing a plan'));
  const expected = await readFile(child.state, 'utf8');
  await generateDashboard(child.state);
  assert.equal(await readFile(child.state, 'utf8'), expected);
  await rm(lock);
  const result = await reconcileImplementations(f.root, f.run);
  assert.equal(result.outcomes[0].synced, true);
  assert.equal((await readLaunch(p.request)).record.observation.activity, 'Preparing a plan');
});
test('reconciliation recovers a missed initial binding by exact launch identity, never by ticket alone', async t => {
  const f = await fixture(t), p = await f.prepare();
  await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => '' });
  const { request } = await readLaunch(p.request), ticket = path.basename(request.slice, '.md');
  const { artifactJoin } = await import('./lib/artifact-path.mjs');
  const lock = artifactJoin(f.directory, 'state.json') + '.lock';
  git(f.root, 'switch', '-c', 'explicit-current-checkout');
  await writeFile(lock, String(process.pid));
  const child = await initializeWorkflow(f.root, { ticket, autonomy: 'autonomous', base: 'main', repos: [f.root], branch_guard: 'User explicitly selected current checkout',
    epic_launch: { request: p.request, attempt_id: request.attempt_id, session_id: request.session_id } });
  assert.equal((await readLaunch(p.request)).record.state, undefined);
  await rm(lock);
  const reconciled = await reconcileImplementations(f.root, f.run);
  assert.equal(reconciled.outcomes[0].synced, true);
  assert.equal((await readLaunch(p.request)).record.state, child.state);
});
test('revisions preserve attempts and invalidate affected hard dependents; observation cannot clear invalidation', async t => {
  const f = await fixture(t), p = await f.prepare();
  await f.apply({ type: 'revise', scope: ['S-1'], reason: 'Changed export requirements', reference: 'User revised the export criteria' });
  const state = (await f.show()).state;
  assert.equal(state.implementation_orchestration.attempts[0].needs_reconciliation, true);
  assert.equal(state.slices.find(s => s.id === 'S-1').implementation.status, 'Needs reconciliation');
  await assert.rejects(launchSession(p.request, approval(p.approval_hash)), /Finish Epic preparation/);
});
test('observations are monotonic and cannot change preparation decisions or stage bindings', () => {
  const state = { workflow: 'epic', phase: 'complete', status: 'Complete', stage_binding_version: 1, run: 'drive-test', created_at: 'date', revision: 1,
    sources: [], decisions: [], history: [], events: [], retired: [], slices: [{ id: 'S-1', implementation: {} }],
    implementation_orchestration: { version: 1, attempts: [{ attempt_id: 'a', slice_id: 'S-1', status: 'Session started' }] } };
  const before = epicStageBinding(state);
  const observe = (sequence, phase) => ({ type: 'implementation', id: `o-${sequence}`, at: 'now', operation: 'observe', data: { attempt_id: 'a', observation: { sequence, phase, status: 'In Progress', state: '/state', run_id: 'run' } } });
  const newer = evolve(state, observe(2, 'review'));
  const older = evolve(newer, observe(1, 'execute'));
  assert.equal(older.implementation_orchestration.attempts[0].observation.phase, 'review');
  assert.equal(epicStageBinding(older), before); assert.deepEqual(older.decisions, []);
  assert.throws(() => evolve(older, { ...observe(3, 'review'), data: { attempt_id: 'a', observation: { sequence: 3, phase: 'complete', status: 'Complete', state: '/other', run_id: 'run' } } }), /another run/);
  const claim = { type: 'implementation', id: 'claim-1', at: 'now', operation: 'claim', data: { attempt_id: 'a' } };
  const unconfirmed = structuredClone(state); unconfirmed.implementation_orchestration.attempts[0].status = 'Launch unconfirmed';
  const claimed = evolve(unconfirmed, claim);
  assert.throws(() => evolve(claimed, { ...claim, id: 'claim-2' }), /twice/);
});

test('slice observations capture run-bound cost and retain checkpoint timing', async t => {
  const f = await fixture(t), p = await f.prepare();
  await launchSession(p.request, approval(p.approval_hash), { platform: 'darwin', execute: () => '' });
  const child = await initializedChild(f, p.request);
  const { observe } = await import('./epic-implementation.mjs');
  const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
  const { feedbackStateHash } = await import('../skills/implement/scripts/feedback-handoff.mjs');
  const parsed = parseState(await readFile(child.state, 'utf8'), child.state);
  const before = await observe(child.state);
  assert.equal(before.cost, null);
  const costPath = implementArtifactJoin(path.dirname(child.state), 'implementation-cost.json');
  await writeFile(costPath, JSON.stringify({ version: 1, runId: parsed.fields.start_time,
    stateHash: feedbackStateHash(parsed.fields, parsed.audit), status: 'partial', usd: 0.42,
    startedAt: new Date().toISOString() }));
  const after = await observe(child.state);
  assert.equal(after.cost.usd, 0.42);
  assert.equal(after.cost.status, 'partial');
  assert.equal(after.cost.path, costPath);
  assert.ok(after.sequence > before.sequence, 'cost-only updates advance the saved observation');
  assert.ok(Object.hasOwn(after, 'elapsed_ms'));
});
