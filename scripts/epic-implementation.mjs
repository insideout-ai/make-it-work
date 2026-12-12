#!/usr/bin/env node
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { readFile, realpath, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { args, artifactDirectory, atomicWrite, cli, digest, fail, jsonInput, requireText, within } from './lib/artifacts.mjs';
import { artifactOutputJoin } from './lib/artifact-path.mjs';
import { activeAttempt, attempts, sliceBinding } from './lib/epic-implementation-state.mjs';
import { inspectEpicRun, updateEpicRun } from './epic-workflow.mjs';
import { parseState, timingDetails } from '../skills/implement/scripts/render-status.mjs';
import { readImplementationCost } from '../skills/implement/scripts/implementation-cost-core.mjs';
import { readFeedbackProgress } from '../skills/implement/scripts/feedback-progress.mjs';
import { implementArtifactJoin } from './lib/implement-layout.mjs';
import { readDelivery, deliveryPaths } from '../skills/implement/scripts/delivery-progress.mjs';
import { listSessions } from './session-workspace.mjs';
import { batchOf, launchRepos } from './lib/epic-batch-state.mjs';
import { checkSharedWorkspace, prepareChildScope, releaseShared } from './epic-shared.mjs';
import { verifyReceipt } from './lib/epic-checkpoint.mjs';

const pluginRoot = fileURLToPath(new URL('..', import.meta.url));
const script = fileURLToPath(import.meta.url);
const git = (root, argv) => execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value);
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
const asQuote = value => `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
const now = () => new Date().toISOString();
const fileStamp = file => stat(file).then(s => [s.mtimeMs, s.size, s.ino], error => { if (error.code === 'ENOENT') return null; throw error; });
let reportingCancelled = false;
const reportingAbort = new AbortController();
const identity = root => realpath(git(root, ['rev-parse', '--path-format=absolute', '--git-common-dir']));
const explicit = input => {
  if (input.source !== 'user' || !['chat', 'question'].includes(input.via)) fail('Explicit user launch decision required.');
  requireText(input.reference, 'Decision reference');
};
async function event(request, operation, data = {}, id = randomUUID()) {
  if (reportingCancelled) fail('Epic reporting budget expired.');
  return updateEpicRun({ root: request.root, run: request.run,
    signal: reportingAbort.signal,
    event: { type: 'implementation', id, operation, at: now(), data: { attempt_id: request.attempt_id, ...data } } });
}
async function parent(root, run) {
  const result = await inspectEpicRun({ root, run });
  if (result.problems.length) fail(result.problems.join('; '));
  return result;
}
export async function readLaunch(file) {
  const actual = await realpath(file);
  const request = JSON.parse(await readFile(actual, 'utf8'));
  if (request.version !== 1 || !uuid(request.attempt_id) || !uuid(request.session_id) || !path.isAbsolute(request.root)) fail('Invalid launch request.');
  const { state, directory } = await parent(request.root, request.run);
  const record = attempts(state).find(a => a.attempt_id === request.attempt_id);
  if (!record || request.epic_id !== state.created_at || record.request !== actual || record.request_hash !== digest(JSON.stringify(request))) fail('Launch request does not match its Epic.');
  await within(directory, path.relative(directory, actual));
  return { request, state, record };
}
export async function repositories(input) {
  if (!Array.isArray(input) || !input.length) fail('Select at least one repository and base branch.');
  const repos = [];
  for (const repo of input) {
    const root = await realpath(repo.root);
    requireText(repo.base, 'Base branch');
    git(root, ['check-ref-format', `refs/heads/${repo.base}`]);
    const sha = git(root, ['rev-parse', '--verify', `refs/heads/${repo.base}^{commit}`]);
    const common = await identity(root);
    if (repos.some(r => r.common === common)) fail('Duplicate repository.');
    repos.push({ root, base: repo.base, sha, common });
  }
  return repos;
}
function hardPrerequisites(state, slice, seen = new Set()) {
  for (const id of slice.hard ?? []) {
    if (seen.has(id)) continue;
    seen.add(id);
    const dependency = state.slices.find(s => s.id === id);
    if (!dependency) fail(`Unknown prerequisite ${id}.`);
    hardPrerequisites(state, dependency, seen);
  }
  return [...seen];
}
export async function checkEligibility(state, sliceId, repos, ownAttempt = null, batchId = null) {
  if (state.workflow !== 'epic' || state.status !== 'Complete' || state.phase !== 'complete') fail('Finish Epic preparation first.');
  if (state.pending) fail('Resolve the pending input before implementation launch.');
  const slice = state.slices.find(s => s.id === sliceId);
  if (!slice || slice.preparation !== 'Prepared' || slice.open_items?.length || slice.external?.length) fail('Slice needs refinement or revision.');
  if (attempts(state).some(a => a.attempt_id !== ownAttempt && activeAttempt(a))) fail('One active implementation per Epic.');
  const batch = batchOf(state), shared = batch?.shared && batch.id === batchId;
  for (const id of hardPrerequisites(state, slice)) {
    const a = attempts(state).filter(a => a.slice_id === id).at(-1);
    if (!a || a.status !== 'Complete' || a.needs_reconciliation) fail(`${id}: complete and reconcile the prerequisite implementation first.`);
    if (shared) {
      const receipt = batch.checkpoints[id];
      if (!receipt || receipt.plan.attempt_id !== a.attempt_id) fail(`${id}: prerequisite local checkpoint is incomplete.`);
      await verifyReceipt(receipt, batch.workspace.repos);
      continue;
    }
    // Re-read the child; an old Complete observation is not current evidence.
    const observed = await observe(a.state);
    if (observed.status !== 'Complete' || !observed.commits.length) fail(`${id}: package-linked delivery commits are unavailable.`);
    for (const commit of observed.commits) {
      const selected = repos.find(r => r.common === commit.common);
      if (!selected || selected.base !== commit.base) fail(`${id}: select its affected repository and base.`);
      try { git(selected.root, ['merge-base', '--is-ancestor', commit.commit, selected.sha]); }
      catch { fail(`${id}: prerequisite changes are not verified in local base ${selected.base}. Update/merge separately, then prepare again.`); }
    }
  }
  return slice;
}
export async function prepareLaunch({ root, run, input }) {
  const { state, directory } = await parent(root, run);
  const batch = batchOf(state), shared = batch?.shared && input.batch_id === batch.id;
  if (shared) await checkSharedWorkspace(batch);
  const repos = shared ? launchRepos(batch) : await repositories(input.repos);
  const slice = await checkEligibility(state, input.slice_id, repos, null, input.batch_id);
  if (shared && attempts(state).some(a => a.slice_id === slice.id)) fail('Resume the saved shared slice session; replacement attempts require a new Epic execution scope.');
  if (attempts(state).some(a => a.slice_id === slice.id) && input.replace !== true) fail('Existing attempt: resume it, or explicitly select a replacement.');
  const attempt_id = randomUUID();
  const folder = await artifactDirectory(directory, 'implementation');
  const requestFile = artifactOutputJoin(folder, `launch-${attempt_id}.json`);
  const request = { version: 1, root: await realpath(root), run, epic_id: state.created_at,
    attempt_id, session_id: randomUUID(), slice_id: slice.id, slice: await within(directory, slice.artifact.path),
    slice_hash: slice.artifact.hash, binding: sliceBinding(state, slice), repos,
    batch_id: input.batch_id ?? null, mode: input.mode ?? null, plugin: pluginRoot,
    ...(shared ? { artifact_root: batch.artifact_root, execution: { version: 1, batch_id: batch.id, approval_hash: batch.preview_hash } } : {}),
    context: [state.epic,
      ...(state.architecture_mode !== 'skip' && !state.architecture_stale ? [state.architecture] : []),
      ...(state.architecture_mode !== 'skip' && state.lld_mode === 'include' && !state.lld_stale ? [state.lld] : []),
    ].filter(Boolean).map(a => path.resolve(directory, a.path)), created_at: now() };
  if (request.mode !== null && !['interactive', 'guided', 'autopilot'].includes(request.mode)) fail('Invalid implementation mode.');
  await atomicWrite(requestFile, JSON.stringify(request, null, 2) + '\n');
  await event(request, 'prepare', { slice_id: slice.id, request: requestFile, request_hash: digest(JSON.stringify(request)),
    session_id: request.session_id, batch_id: request.batch_id, mode: request.mode, repos: request.repos, ...(request.execution ? { execution: request.execution } : {}), binding: request.binding, created_at: request.created_at });
  return { request: requestFile, approval_hash: digest(JSON.stringify(request)), slice: slice.id, mode: request.mode,
    mode_label: { interactive: 'Interactive', guided: 'Step-by-step', autopilot: 'Autopilot' }[request.mode] ?? 'Choose in new session',
    repositories: repos, command: launchCommand(requestFile), instruction: 'Show this exact launch preview including mode_label, then ask Launch session / Choose another slice / Not now. Worktree creation still needs Implement approval.' };
}
export async function eligibleSlices(root, run, input) {
  const { state } = await parent(root, run);
  const batch = batchOf(state), shared = batch?.shared && batch.id === input.batch_id;
  const repos = shared ? launchRepos(batch) : await repositories(input.repos), slices = [];
  for (const slice of state.slices) {
    const previous = attempts(state).filter(a => a.slice_id === slice.id).at(-1);
    if (previous) { slices.push({ id: slice.id, eligible: false, reason: previous.needs_reconciliation ? 'Needs reconciliation' : `Existing attempt: ${previous.status}` }); continue; }
    try { await checkEligibility(state, slice.id, repos, null, input.batch_id); slices.push({ id: slice.id, eligible: true }); }
    catch (error) { slices.push({ id: slice.id, eligible: false, reason: error.message }); }
  }
  const order = (state.graph?.stages ?? state.slices_input?.stages ?? []).flat();
  slices.sort((a, b) => {
    const rank = id => order.includes(id) ? order.indexOf(id) : state.slices.findIndex(s => s.id === id) + order.length;
    return rank(a.id) - rank(b.id);
  });
  return { slices, recommended: slices.find(s => s.eligible)?.id ?? null, repositories: repos };
}
export function launchCommand(file) { return `${quote(process.execPath)} ${quote(script)} session --request ${quote(file)}`; }
export function terminalScript(command) {
  return `tell application "Terminal"\nactivate\ndo script ${asQuote(command)}\nend tell`;
}
export async function launchSession(file, input, { platform = process.platform, execute = execFileSync, start = spawn } = {}) {
  const { request, state, record } = await readLaunch(file);
  if (input.source === 'batch') {
    const { validateBatchLaunch } = await import('./lib/epic-batch-state.mjs');
    validateBatchLaunch(state, request, input);
  } else explicit(input);
  if (record.request_hash !== input.approval_hash) fail('Launch approval does not match the preview.');
  const slice = await checkEligibility(state, request.slice_id, request.repos, request.attempt_id, request.execution ? request.batch_id : null);
  if (record.needs_reconciliation || sliceBinding(state, slice) !== request.binding || digest(await readFile(request.slice)) !== request.slice_hash) fail('Slice changed; prepare a fresh launch.');
  for (const repo of request.repos) if (git(repo.root, ['rev-parse', request.execution ? 'HEAD' : `refs/heads/${repo.base}`]) !== repo.sha) fail(request.execution ? 'Starting HEAD moved; prepare a fresh launch.' : 'Base moved; prepare a fresh launch.');
  const command = launchCommand(file);
  await event(request, 'launch', { batch_id: input.batch_id ?? null, approval: { hash: input.approval_hash, reference: input.reference } });
  if (request.batch_id) {
    await runSession(file, { start });
    return { launched: true, session_id: request.session_id, command };
  }
  if (platform !== 'darwin') return { launched: false, command, warning: 'Automatic launch supports macOS Terminal only. Run this command in an interactive terminal, then reconcile.' };
  try {
    execute('/usr/bin/osascript', ['-e', terminalScript(command)], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] });
    return { launched: true, session_id: request.session_id, command };
  } catch {
    // An automation timeout may have opened the window: do not assume failure.
    return { launched: false, command, warning: 'Terminal launch is unconfirmed. Reconcile before retrying; a window may already have opened.' };
  }
}
export function implementationPrompt(request, file) {
  const mode = { interactive: 'Interactive', guided: 'Step-by-step', autopilot: 'Autopilot' }[request.mode];
  if (request.execution) return `/make-it-work:implement ${quote(request.slice)} --epic-launch ${quote(file)} --continue-here --autopilot\nThis is one slice in an explicitly approved shared-checkout Epic. Read skills/implement/references/epic-reporting.md from the loaded plugin.\nUse artifact root ${JSON.stringify(request.artifact_root)} and exactly these existing repositories/starting revisions: ${JSON.stringify(request.repos)}. Reuse their applied keep-only selection; do not create/switch branches or worktrees. Use the inherited testing scope without asking again.\nRead the saved Epic/design context: ${request.context.map(p => JSON.stringify(p)).join(', ')}. Preserve all normal implementation, validation, review and completion gates. Do not commit or publish.\nAt completion call the shared-handoff command, report the result, and finish without a delivery offer. The coordinator checkpoints only after this process exits. Stop with saved actionable blockers when required; never supply user approvals or bypass runtime permissions.`;
  return `/make-it-work:implement ${quote(request.slice)} --epic-launch ${quote(file)} --worktree${request.mode === 'autopilot' ? ' --autopilot' : ''}\n${mode ? `Use ${mode} mode. ` : ''}This is one slice only; its filename-derived ticket is ${JSON.stringify(path.basename(request.slice, '.md'))}.\nRead its saved context, preserving recorded acceptance, proposals and open items: ${request.context.map(p => JSON.stringify(p)).join(', ')}.\nUse these starting revisions in the normal repository/worktree preview: ${JSON.stringify(request.repos)}. Preserve every normal approval. Never update or switch the source checkout.\nAfter normal initialization, pass the launch binding to the optional progress reporter; Epic tracking failure must not block Implement.`;
}
export async function runSession(file, { start = spawn, resume = false, recoverStartup = false, message = '' } = {}) {
  const { request, state, record } = await readLaunch(file);
  if (!resume && !['Prepared', 'Launch unconfirmed'].includes(record.status)) fail('Session already claimed; resume the saved session instead.');
  if (resume && (!request.execution || ['Prepared', 'Cancelled', 'Complete'].includes(record.status))) fail('Only an unfinished shared slice can resume.');
  await checkEligibility(state, request.slice_id, request.repos, request.attempt_id, request.execution ? request.batch_id : null);
  const slice = state.slices.find(s => s.id === request.slice_id);
  if (record.needs_reconciliation || sliceBinding(state, slice) !== request.binding || digest(await readFile(request.slice)) !== request.slice_hash) fail('Slice changed; reconcile before launching.');
  for (const repo of request.repos) if (git(repo.root, ['rev-parse', request.execution ? 'HEAD' : `refs/heads/${repo.base}`]) !== repo.sha) fail(request.execution ? 'Starting HEAD moved; prepare a fresh launch.' : 'Base moved; prepare a fresh launch.');
  if (record.status === 'Prepared') fail('Approve the launch before running the command.');
  if (request.batch_id) {
    const { validateBatchLaunch } = await import('./lib/epic-batch-state.mjs');
    validateBatchLaunch(state, request, { batch_id: request.batch_id, reference: batchOf(state)?.approval?.reference });
  }
  if (request.execution) {
    await checkSharedWorkspace(batchOf(state), { clean: !resume });
    if (!resume || recoverStartup) await prepareChildScope({ ...request, request_file: file }, batchOf(state));
  }
  if (!resume) await event(request, 'claim');
  const env = { ...process.env, MIW_EPIC_LAUNCH: JSON.stringify({ request: await realpath(file), attempt_id: request.attempt_id, session_id: request.session_id, ticket: path.basename(request.slice, '.md') }) };
  delete env.MIW_EPIC_EXECUTION;
  if (request.execution) env.MIW_EPIC_EXECUTION = JSON.stringify({ ...request.execution, request: await realpath(file), attempt_id: request.attempt_id,
    session_id: request.session_id, ticket: path.basename(request.slice, '.md') });
  // Each slice has its own Claude session. Retain all permission settings.
  delete env.CLAUDECODE;
  if (request.execution) await event(request, 'worker-start', { pid: null });
  const prompt = resume && !recoverStartup ? `Resume this saved slice using its original Epic launch ${JSON.stringify(file)} and normal Implement resume checks. The user's explicit response/remediation is: ${message}. Do not initialize another run or session. Retain the shared-checkout completion handoff.` : implementationPrompt(request, file);
  const child = start('claude', [...(request.batch_id ? ['--print'] : []), resume && !recoverStartup ? '--resume' : '--session-id', request.session_id, '--plugin-dir', request.plugin, prompt],
    { cwd: request.artifact_root ?? request.root, env, stdio: 'inherit' });
  const exited = new Promise(resolve => { child.once('error', () => resolve(127)); child.once('exit', code => resolve(code ?? 1)); });
  if (request.execution && child.pid) await event(request, 'worker-start', { pid: child.pid });
  const code = await exited;
  await event(request, 'exit', { code }).catch(() => {});
  if (request.execution) {
    const current = batchOf((await parent(request.root, request.run)).state);
    if (current?.id === request.batch_id && current.status === 'Cancelled') await releaseShared(current);
  }
  return { exit_code: code };
}
export function assertWorkerExited(record, input) {
  explicit(input);
  if (input.previous_process_exited !== true) fail('Inspect the saved session and confirm its previous process has exited before resuming.');
  if (record.worker_pid) {
    try { process.kill(record.worker_pid, 0); }
    catch (e) { if (e.code === 'ESRCH') return; throw e; }
    fail('The previous worker process is still alive; do not start a duplicate.');
  }
}
export async function resumeSharedSession(file, input, options = {}) {
  const { request, state, record } = await readLaunch(file), batch = batchOf(state);
  if (!request.execution || !batch?.shared || batch.status !== 'Paused' || record.needs_reconciliation) fail('Inspect and pause the shared batch before resuming its existing slice.');
  assertWorkerExited(record, input);
  requireText(input.message, 'Actual user response or remediation');
  if (input.session_exists === false && record.state) fail('An initialized workflow must resume its existing session.');
  await updateEpicRun({ root: request.root, run: request.run, event: { id: randomUUID(), type: 'implementation-batch', operation: 'resume', at: now(),
    data: { ...input, id: batch.id, approval_hash: batch.preview_hash } } });
  const result = await runSession(file, { ...options, resume: true, recoverStartup: input.session_exists === false, message: input.message });
  return { ...result, instruction: 'Inspect the saved child result, then run the existing batch-run command from batch-status. Do not call batch-start or create a replacement session.' };
}
export async function observe(statePath) {
  statePath = await realpath(statePath);
  const raw = await readFile(statePath, 'utf8');
  const state = parseState(raw, statePath), f = state.fields;
  const binding = JSON.parse(f.epic_launch ?? 'null');
  if (!binding || !uuid(binding.attempt_id) || !uuid(binding.session_id)) fail('Implementation is not linked to an Epic.');
  const directory = path.dirname(statePath), root = path.dirname(path.dirname(directory));
  const info = await stat(statePath);
  const costPath = implementArtifactJoin(directory, 'implementation-cost.json');
  const observedFiles = [statePath, costPath, ...Object.values(deliveryPaths(root, f.ticket)), implementArtifactJoin(directory, `${f.ticket}-final-package.json`)];
  const before = await Promise.all(observedFiles.map(fileStamp));
  const [cost, feedback] = await Promise.all([readImplementationCost(statePath, state), readFeedbackProgress(statePath, state)]);
  const timingFeedback = cost ? { ...feedback,
    status: cost.status === 'calculating' ? 'collecting' : feedback?.status,
    finalizedAt: [feedback?.finalizedAt, cost.finishedAt].filter(value => Number.isFinite(Date.parse(value))).sort().at(-1),
  } : feedback;
  const invalidTimestampFrom = state.audit.find(row => row.epoch > info.mtimeMs + 60_000)?.number ?? Infinity;
  const timing = timingDetails(state, invalidTimestampFrom, timingFeedback, null);
  const delivery = await readDelivery(root, f.ticket);
  const checkpointTime = Math.max(info.mtimeMs, ...before.filter(Boolean).map(stamp => stamp[0]));
  let commits = [], packagePath = null;
  try {
    const candidatePackage = implementArtifactJoin(directory, `${f.ticket}-final-package.json`);
    const pkg = JSON.parse(await readFile(candidatePackage, 'utf8'));
    packagePath = candidatePackage;
    const files = deliveryPaths(root, f.ticket);
    const plan = JSON.parse(await readFile(files.plan, 'utf8'));
    const progress = JSON.parse(await readFile(files.journal, 'utf8'));
    if (f.status === 'Complete' && f.post_package_exception_version !== '1' && plan.version === 1 && !pkg.exception_version
        && plan.full_delivery_version === 1 && !plan.selection_version && pkg.ticket === f.ticket
        && digest(JSON.stringify(pkg)) === plan.package_sha256 && progress.plan_sha256 === digest(JSON.stringify(plan)) && delivery.repos.length) {
      const candidates = [];
      for (const repo of plan.repos) {
        const saved = delivery.repos.find(r => r.name === repo.name);
        if (!saved?.commit) fail('Delivery commit missing.');
        const merged = saved.followups?.filter(s => s.lifecycle?.status === 'merged' && s.review === 'original').at(-1);
        candidates.push({ common: await identity(repo.path), base: repo.base, commit: merged?.lifecycle.merge_commit ?? saved.commit });
      }
      commits = candidates;
    }
  } catch { commits = []; }
  const after = await Promise.all(observedFiles.map(fileStamp));
  if (JSON.stringify(before) !== JSON.stringify(after) || await readFile(statePath, 'utf8') !== raw) fail('Implementation changed during observation; retry its next checkpoint.');
  const pending = state.pendingInputs?.filter(p => p.blocking).map(p => p.question).join('; ');
  return { binding, state: statePath, run_id: f.start_time, ticket: f.ticket,
    status: f.status, phase: f.phase, activity: f.current_activity === 'none' ? null : f.current_activity,
    waiting: pending || (f.pause_reason !== 'none' ? f.pause_reason : null),
    dashboard: statePath.replace(/-state\.md$/, '-status.html'), package: packagePath,
    elapsed_ms: timing?.elapsedMs ?? null,
    cost: cost ? { status: cost.status, usd: cost.usd ?? null, reason: cost.reason ?? null, path: costPath } : null,
    checkpoint_at: new Date(checkpointTime).toISOString(), sequence: checkpointTime,
    delivery: { status: delivery.status, lifecycle: delivery.lifecycle, repos: delivery.repos }, commits,
    workspace: JSON.parse(f.workspace_snapshot ?? '[]') };
}
export async function syncImplementation(statePath) {
  const observation = await observe(statePath);
  const { request, record } = await readLaunch(observation.binding.request);
  if (request.attempt_id !== observation.binding.attempt_id || request.session_id !== observation.binding.session_id) fail('Implementation launch identity changed.');
  const expectedTicket = path.basename(request.slice, '.md');
  if (observation.ticket !== expectedTicket) fail('Implementation ticket differs from the launched slice filename.');
  if (record.state && record.state !== observation.state) fail('Launch is already bound to another implementation.');
  if (!record.state && ['Prepared', 'Cancelled', 'Launch failed'].includes(record.status)) fail('Launch has not been authorized or is cancelled.');
  // First binding proves the normal checkout flow used the approved starting revisions.
  if (!record.state) {
    observation.launch_scope_matches = observation.workspace.length === request.repos.length;
    for (const repo of observation.workspace) {
      const selected = request.repos.find(r => r.common === git(repo.root, ['rev-parse', '--path-format=absolute', '--git-common-dir']));
      if (!selected || repo.head !== selected.sha) observation.launch_scope_matches = false;
    }
    if (!observation.launch_scope_matches) observation.scope_warning = 'Approved implementation checkout differs from the Epic launch preview; reconcile before launching dependents.';
  }
  // Child state is authoritative. Parent projection failures cannot mutate it.
  await event(request, 'observe', { observation });
  return { synced: true, slice: request.slice_id, status: observation.status };
}
export async function reconcileImplementations(root, run) {
  const { state } = await parent(root, run), outcomes = [];
  for (const record of attempts(state)) {
    if (!record.state) {
      if (['Session started', 'Session exited', 'Launch unconfirmed'].includes(record.status)) {
        // Recover a missed first report through existing, narrowly scoped managed
        // session discovery. Same ticket alone never establishes ownership.
        try {
          const { request } = await readLaunch(record.request), ticket = path.basename(request.slice, '.md');
          const sessions = request.execution ? [] : await listSessions(request.root, { ticket });
          const files = [...new Set([implementArtifactJoin(path.join(request.artifact_root ?? request.root, 'make-it-work', ticket), `${ticket}-state.md`), ...sessions.map(s => s.state).filter(Boolean)])];
          const matching = [];
          for (const file of files) {
            try {
              const saved = parseState(await readFile(file, 'utf8'), file);
              const binding = JSON.parse(saved.fields.epic_launch ?? 'null');
              if (binding?.attempt_id === record.attempt_id && binding.session_id === record.session_id && binding.request === record.request) matching.push(file);
            } catch {}
          }
          if (matching.length === 1) { outcomes.push(await syncImplementation(matching[0])); continue; }
          if (matching.length > 1) { outcomes.push({ attempt: record.attempt_id, warning: 'Several runs claim this launch. Reconcile explicitly; no run selected.' }); continue; }
        } catch {}
      }
      outcomes.push({ attempt: record.attempt_id, status: record.status, resume_command: `claude --resume ${record.session_id} --plugin-dir ${quote(pluginRoot)}`, instruction: 'Inspect/resume the named Claude session; preserve the original --epic-launch input if initialization is pending. Do not infer completion or start a duplicate.' }); continue;
    }
    try { outcomes.push(await syncImplementation(record.state)); }
    catch (error) { outcomes.push({ attempt: record.attempt_id, warning: error.message }); }
  }
  return { outcomes };
}
cli(import.meta.url, async argv => {
  const o = args(argv, ['--root', '--run', '--input', '--request', '--state', '--batch']);
  if (o.command?.startsWith('batch-')) {
    const { batchCommand } = await import('./epic-batch.mjs');
    return batchCommand(o);
  }
  if (o.command === 'prepare') return prepareLaunch({ root: o.root ?? process.cwd(), run: o.run, input: await jsonInput(o.input) });
  if (o.command === 'eligible') return eligibleSlices(o.root ?? process.cwd(), o.run, await jsonInput(o.input));
  if (o.command === 'launch') return launchSession(o.request, await jsonInput(o.input));
  if (o.command === 'session') return runSession(o.request);
  if (o.command === 'shared-resume-session') return resumeSharedSession(o.request, await jsonInput(o.input));
  if (o.command === 'shared-handoff') return (await import('./epic-execution.mjs')).completionHandoff(o.state);
  if (o.command.startsWith('finalize-')) return (await import('./epic-finalization.mjs')).finalizationCommand(o);
  if (o.command === 'sync') {
    // A timeout stops new writes, but lets an in-flight locked checkpoint release
    // its lock normally. The caller has already stopped waiting after two seconds.
    const cancel = () => { reportingCancelled = true; reportingAbort.abort(); process.exitCode = 1; };
    process.on('SIGTERM', cancel); process.on('SIGINT', cancel);
    return syncImplementation(o.state);
  }
  if (o.command === 'reconcile') return reconcileImplementations(o.root ?? process.cwd(), o.run);
  if (o.command === 'cancel') {
    const input = await jsonInput(o.input); explicit(input);
    const { request } = await readLaunch(o.request);
    return event(request, 'cancel', { reference: input.reference });
  }
  fail('Usage: epic-implementation.mjs eligible|prepare|launch|session|sync|reconcile|cancel|batch-prepare|batch-start|batch-status|batch-run|batch-pause|batch-resume|batch-cancel --root PROJECT --run RUN --input JSON --request FILE --state FILE');
});
