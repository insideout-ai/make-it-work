import { randomUUID } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { digest, fail, jsonInput, withLock } from './lib/artifacts.mjs';
import { artifactOutputJoin } from './lib/artifact-path.mjs';
import { batchBinding, batchLive, batchOf } from './lib/epic-batch-state.mjs';
import { attempts, activeAttempt } from './lib/epic-implementation-state.mjs';
import { previewShared, setupShared, checkSharedWorkspace, checkpointShared, releaseShared } from './epic-shared.mjs';
import { checkFinalPackage } from '../skills/implement/scripts/final-package.mjs';
import { inspectEpicRun, updateEpicRun } from './epic-workflow.mjs';
import { repositories, eligibleSlices, prepareLaunch, launchSession, reconcileImplementations, terminalScript } from './epic-implementation.mjs';

const script = fileURLToPath(new URL('./epic-implementation.mjs', import.meta.url));
const quote = s => `'${s.replaceAll("'", "'\\''")}'`;
const command = (root, run, id) => `${quote(process.execPath)} ${quote(script)} batch-run --root ${quote(root)} --run ${quote(run)} --batch ${quote(id)}`;
const inspect = async (root, run) => {
  const result = await inspectEpicRun({ root, run });
  if (result.problems.length) fail(result.problems.join('; '));
  return result;
};
async function save(root, run, operation, data) {
  return updateEpicRun({ root, run, event: { id: randomUUID(), type: 'implementation-batch', operation, data, at: new Date().toISOString() } });
}
export async function prepareBatch(root, run, input) {
  root = await realpath(root);
  await reconcileImplementations(root, run);
  const { state, directory } = await inspect(root, run);
  const eligibility = await eligibleSlices(root, run, input);
  const repos = eligibility.repositories;
  const id = randomUUID();
  if (input.execution && input.execution !== 'shared-checkout') fail('Unsupported batch execution mode.');
  const shared = input.execution === 'shared-checkout' ? await previewShared(repos, input, id) : null;
  if (shared && attempts(state).length) fail('Shared-checkout mode requires unattempted slices. Resume the existing execution or prepare a new Epic; historical attempts are not adopted.');
  const preview = { id, mode: 'autopilot', repos,
    ...(shared ? { shared, artifact_root: path.join(directory, 'implementation', `batch-${id}`) } : {}),
    slice_ids: state.slices.map(s => s.id), binding: batchBinding(state, repos),
    queue: eligibility.slices, first_slice: eligibility.recommended };
  const preview_hash = digest(JSON.stringify(preview));
  await save(root, run, 'prepare', { ...preview, preview_hash });
  return { ...preview, approval_hash: preview_hash, command: command(root, run, preview.id),
    instruction: shared ? 'Show all slices, dependency order, blocked items, exact checkout/branch/base/start revisions, testing scope and local commit authorization. Ask Run all slices in Autopilot / Launch one slice / Not now. Approval covers this setup and local checkpoint commits; publication is excluded.' : 'Show ordered queue, blockers, mode and repository/base SHAs. Ask Run eligible slices in Autopilot / Launch one slice / Not now. Checkout approvals and hard stops remain mandatory.' };
}
export async function startBatch(root, run, input, { resume = false, platform = process.platform, execute = execFileSync } = {}) {
  const { state } = await inspect(root, run), batch = batchOf(state);
  if (!batch) fail('Prepare a batch preview first.');
  const current = await repositories(batch.repos);
  if (JSON.stringify(current) !== JSON.stringify(batch.repos)) fail('Base moved; cancel this batch and prepare a fresh preview.');
  await save(root, run, resume ? 'resume' : 'start', { ...input, id: batch.id });
  const cmd = command(root, run, batch.id);
  if (platform !== 'darwin') return { started: false, command: cmd, warning: 'Run the coordinator command in an interactive terminal.' };
  try {
    execute('/usr/bin/osascript', ['-e', terminalScript(cmd)], { encoding: 'utf8', timeout: 15000, stdio: ['ignore', 'pipe', 'pipe'] });
    return { started: true, command: cmd, batch_id: batch.id };
  } catch {
    await save(root, run, 'progress', { id: batch.id, status: 'Paused', reason: 'Coordinator launch unconfirmed. Inspect its Terminal window before resuming.' });
    return { started: false, command: cmd, warning: 'Coordinator launch unconfirmed. Inspect before resuming; never start a second coordinator.' };
  }
}
export async function cancelBatch(root, run, input) {
  const { state } = await inspectEpicRun({ root, run });
  if (!batchOf(state)) fail('No batch to cancel.');
  const batch = batchOf(state);
  const result = await save(root, run, 'cancel', { ...input, id: batch.id });
  const current = attempts(state).find(a => a.attempt_id === batch.current_attempt);
  if (batch.shared && (!current || current.session_exit) && batch.finalization?.status !== 'running') await releaseShared(batch);
  return result;
}
// One deterministic step; the coordinator is the sole caller in production.
export async function tickBatch(root, run, id, { reconcile = reconcileImplementations, launch = launchSession, checkPackage = checkFinalPackage, finalize } = {}) {
  const before = batchOf((await inspect(root, run)).state);
  if (before?.id !== id || !batchLive(before)) return { done: true };
  const progress = async (status, reason, extra = {}) => {
    // Do not overwrite a concurrent cancellation/revision/new batch.
    const latest = batchOf((await inspect(root, run)).state);
    if (latest?.id !== id || !batchLive(latest)) return { done: true };
    if (latest.status !== status || latest.reason !== reason || JSON.stringify(latest.blockers ?? []) !== JSON.stringify(extra.blockers ?? [])
        || (Object.hasOwn(extra, 'current_attempt') && latest.current_attempt !== extra.current_attempt)) {
      await save(root, run, 'progress', { id, status, reason, ...extra });
    }
    return { done: !['Running', 'Waiting for input'].includes(status), status, reason };
  };
  const reconciled = await reconcile(root, run);
  if (reconciled.outcomes.some(o => o.warning)) return progress('Paused', 'Implementation reconciliation needs attention', { blockers: reconciled.outcomes.filter(o => o.warning) });
  const { state } = await inspect(root, run), batch = batchOf(state);
  if (batch?.id !== id || !batchLive(batch)) return { done: true };
  if (batch.binding !== batchBinding(state, batch.repos)) return progress('Paused', 'Approved slice scope changed. Cancel and prepare a fresh preview.');
  if (JSON.stringify(await repositories(batch.repos)) !== JSON.stringify(batch.repos)) return progress('Paused', 'Base moved. Cancel and approve a fresh preview before further launches.');
  if (state.pending) return progress('Waiting for input', 'Answer the saved Epic question before continuing.');
  const records = attempts(state);
  const current = records.find(a => a.attempt_id === batch.current_attempt);
  if (current?.needs_reconciliation) return progress('Paused', 'Current implementation needs reconciliation.', { current_attempt: current.attempt_id });
  if (current && ['Stopped', 'Launch failed', 'Cancelled', 'Session exited', 'Launch unconfirmed'].includes(current.status)) {
    return progress('Paused', `Inspect current implementation: ${current.status}`, { current_attempt: current.attempt_id });
  }
  if (batch.shared && current?.status === 'Paused' && current.session_exit) return progress('Paused',
    current.observation?.waiting || 'Saved slice input is required. Inspect and explicitly resume its existing session.', { current_attempt: current.attempt_id });
  if (current && activeAttempt(current) && current.status !== 'Prepared') {
    if (batch.shared && current.session_exit && current.status !== 'Paused') return progress('Paused', 'Slice worker exited before verified completion. Inspect and explicitly resume its saved session.');
    return progress(current.status === 'Paused' ? 'Waiting for input' : 'Running',
      current.observation?.waiting || `Implementing ${current.slice_id}`, { current_attempt: current.attempt_id });
  }
  if (current?.status === 'Complete' && current.observation?.waiting) return progress('Waiting for input', current.observation.waiting, { current_attempt: current.attempt_id });
  if (batch.shared) {
    try {
      if (!batch.workspace) {
        const workspace = await setupShared((await inspect(root, run)).directory, batch);
        await save(root, run, 'shared-update', { id, workspace });
        return { done: false, status: 'Running', reason: 'Shared Epic checkouts applied' };
      }
      if (current?.status === 'Complete' && !batch.checkpoints[current.slice_id]) {
        if (!current.session_exit) return progress('Running', 'Waiting for the completed slice worker to exit.');
        const changes = await checkpointShared((await inspect(root, run)).directory, batch, current, { checkPackage });
        await save(root, run, 'shared-update', { id, ...changes });
        return { done: false, status: 'Running', reason: `Checkpointed ${current.slice_id}` };
      }
      await checkSharedWorkspace(batch);
    } catch (e) { return progress('Paused', e.message); }
  }
  const latest = batch.slice_ids.map(id => records.filter(a => a.slice_id === id).at(-1));
  if (latest.every(a => a?.status === 'Complete' && !a.needs_reconciliation)) {
    if (batch.shared) {
      const { finalizeShared } = await import('./epic-finalization.mjs');
      try {
        await progress('Running', 'Validating and independently reviewing the combined Epic.');
        await save(root, run, 'shared-update', { id, finalization: { status: 'running' } });
        const finalization = await (finalize ?? finalizeShared)(root, run, batch);
        await save(root, run, 'shared-update', { id, finalization });
        const result = await progress('Complete', 'All slices checkpointed; combined validation complete; publication awaits manual handoff.');
        await releaseShared(batch); return result;
      } catch (e) { return progress('Paused', `Combined finalization: ${e.message}`); }
    }
    return progress('Complete', 'All slices implemented');
  }
  if (records.some(a => activeAttempt(a) && a !== current)) return progress('Paused', 'Another implementation owns this Epic. Reconcile before continuing.');
  let prepared;
  if (current?.status === 'Prepared' && current.batch_id === id) {
    prepared = { request: current.request, approval_hash: current.request_hash };
  } else {
    const eligibility = await eligibleSlices(root, run, { repos: batch.repos, batch_id: batch.shared ? id : undefined });
    if (!eligibility.recommended) return progress('Paused', 'No eligible slices remain. Resolve blockers, then explicitly resume or prepare a fresh preview.', { blockers: eligibility.slices.filter(s => !s.eligible && !records.some(a => a.slice_id === s.id && a.status === 'Complete' && !a.needs_reconciliation)) });
    prepared = await prepareLaunch({ root, run, input: { repos: batch.repos, slice_id: eligibility.recommended, mode: 'autopilot', batch_id: id } });
  }
  // The launch helper revalidates current batch authorization, artifacts and bases.
  const result = await launch(prepared.request, { approval_hash: prepared.approval_hash, source: 'batch', batch_id: id, reference: batch.approval.reference });
  if (!result.launched) return progress('Paused', result.warning || 'Launch unconfirmed. Reconcile the existing attempt.');
  const launched = JSON.parse(await readFile(prepared.request, 'utf8'));
  return progress('Running', `Launching ${launched.slice_id}`, { current_attempt: launched.attempt_id });
}
export async function runBatch(root, run, id, { sleep = delay, tick = tickBatch, report = () => {} } = {}) {
  const { directory, state } = await inspectEpicRun({ root, run });
  if (batchOf(state)?.id !== id) fail('Batch identity changed.');
  // Intentionally held for the coordinator lifetime. A stale lock requires explicit inspection.
  return withLock(artifactOutputJoin(directory, 'implementation-batch-coordinator'), async () => {
    let lastMessage = '';
    while (true) {
      let result;
      try { result = await tick(root, run, id); }
      catch (error) {
        const current = batchOf((await inspectEpicRun({ root, run })).state);
        if (current?.id === id && batchLive(current)) await save(root, run, 'progress', { id, status: 'Paused', reason: `Coordinator needs recovery: ${error.message.replace(/[\x00-\x1f]/g, ' ')}` });
        throw error;
      }
      const message = `${result.status ?? 'Stopped'}: ${result.reason ?? 'Coordinator finished'}`;
      if (message !== lastMessage) { report(message); lastMessage = message; }
      if (result.done) return result;
      await sleep(5000);
    }
  });
}
export async function batchCommand(o) {
  const root = o.root ?? process.cwd(), run = o.run;
  if (o.command === 'batch-prepare') return prepareBatch(root, run, await jsonInput(o.input));
  if (o.command === 'batch-start' || o.command === 'batch-resume') return startBatch(root, run, await jsonInput(o.input), { resume: o.command === 'batch-resume' });
  if (o.command === 'batch-pause') {
    const input = await jsonInput(o.input), { state } = await inspectEpicRun({ root, run });
    return save(root, run, 'pause', { ...input, id: batchOf(state)?.id });
  }
  if (o.command === 'batch-cancel') return cancelBatch(root, run, await jsonInput(o.input));
  if (o.command === 'batch-status') {
    const { state, directory, problems } = await inspectEpicRun({ root, run });
    return { batch: batchOf(state) ?? null, attempts: attempts(state), problems,
      command: batchOf(state) ? command(root, run, batchOf(state).id) : null,
      coordinator_lock: artifactOutputJoin(directory, 'implementation-batch-coordinator') + '.lock' };
  }
  if (o.command === 'batch-run') return runBatch(root, run, o.batch, { report: message => process.stderr.write(message + '\n') });
  fail('Unknown batch command.');
}
