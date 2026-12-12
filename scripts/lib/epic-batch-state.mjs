import { digest, fail, requireText } from './artifacts.mjs';
import { sliceBinding } from './epic-implementation-state.mjs';
import { validateScopeDecision } from './testing-scope.mjs';
import { isDeepStrictEqual } from 'node:util';

export const batchOptions = ['Run eligible slices in Autopilot', 'Launch one slice', 'Not now'];
export const sharedBatchOptions = ['Run all slices in Autopilot', 'Launch one slice', 'Not now'];
export const launchRepos = batch => batch?.shared ? (batch.workspace?.repos ?? []).map(r => ({ root: r.root, base: r.base, sha: r.head, common: r.common })) : batch.repos;
export const batchOf = state => state.implementation_orchestration?.batch;
export const batchLive = batch => ['Running', 'Waiting for input'].includes(batch?.status);
export function batchBinding(state, repos) {
  return digest(JSON.stringify([state.created_at, state.revision, repos,
    state.slices.map(s => [s.id, sliceBinding(state, s), s.artifact?.hash, s.preparation, s.external]),
    state.graph?.stages, state.slices_input?.stages]));
}
const userDecision = data => {
  if (data.source !== 'user' || !['chat', 'question'].includes(data.via)) fail('Explicit user batch decision required.');
  requireText(data.reference, 'Batch decision reference');
};
export function validateBatchLaunch(state, request, input) {
  const batch = batchOf(state);
  if (!batchLive(batch) || !batch.approval || request.batch_id !== batch.id || input.batch_id !== batch.id
      || input.reference !== batch.approval.reference || request.mode !== 'autopilot'
      || !batch.slice_ids.includes(request.slice_id) || JSON.stringify(request.repos) !== JSON.stringify(launchRepos(batch))
      || (batch.shared && (request.execution?.version !== 1 || request.execution.approval_hash !== batch.preview_hash))
      || batch.binding !== batchBinding(state, batch.repos)) fail('Batch launch is outside its approved scope.');
}
export function applyBatch(state, event) {
  const data = event.data ?? {};
  if (state.workflow !== 'epic') fail('Batch execution requires an Epic.');
  const stopping = ['cancel', 'pause'].includes(event.operation) || (event.operation === 'progress' && data.status === 'Paused');
  if (!stopping && (state.status !== 'Complete' || state.phase !== 'complete')) fail('Finish Epic preparation first.');
  state.implementation_orchestration ??= { version: 1, attempts: [] };
  const orchestration = state.implementation_orchestration;
  let batch = batchOf(state);
  if (event.operation === 'prepare') {
    if (state.pending || batchLive(batch) || orchestration.attempts.some(a => !['Complete', 'Stopped', 'Cancelled', 'Launch failed'].includes(a.status))) fail('Reconcile the active implementation or batch first.');
    if (batch?.status === 'Prepared') fail('Resolve the existing batch preview first.');
    requireText(data.id, 'Batch ID');
    requireText(data.preview_hash, 'Batch preview hash');
    if (!Array.isArray(data.repos) || !data.repos.length || data.binding !== batchBinding(state, data.repos)
        || JSON.stringify(data.slice_ids) !== JSON.stringify(state.slices.map(s => s.id))) fail('Invalid batch preview scope.');
    if (data.shared) {
      const { preview_hash, ...preview } = data;
      if (preview_hash !== digest(JSON.stringify(preview)) || data.shared.version !== 1 || data.shared.local_commits !== true ||
          !['isolated', 'current'].includes(data.shared.checkout) || !data.artifact_root?.startsWith('/') ||
          data.shared.repos?.length !== data.repos.length || data.shared.repos.some((r, i) => r.source_root !== data.repos[i].root ||
            r.common !== data.repos[i].common || r.base !== data.repos[i].base || r.base_sha !== data.repos[i].sha ||
            !r.root?.startsWith('/') || !r.branch || r.branch === r.base || !r.head)) fail('Invalid shared checkout preview.');
      validateScopeDecision(data.shared.testing);
    }
    if (batch) (orchestration.batch_history ??= []).push(batch);
    orchestration.batch = { version: 1, id: data.id, status: 'Prepared', mode: 'autopilot',
      ...(data.shared ? { shared: data.shared, checkpoints: {}, artifact_root: data.artifact_root } : {}),
      queue: data.queue ?? [], first_slice: data.first_slice ?? null, repos: data.repos, slice_ids: data.slice_ids, binding: data.binding, preview_hash: data.preview_hash,
      created_at: event.at, updated_at: event.at, reason: 'Waiting for batch approval', current_attempt: null };
    return;
  }
  if (!batch || data.id !== batch.id) fail('Batch identity changed; inspect the current batch.');
  if (event.operation === 'start' || event.operation === 'resume') {
    userDecision(data);
    if (state.pending) fail('Resolve the pending question first.');
    const allowed = event.operation === 'start' ? ['Prepared'] : ['Paused'];
    if (!allowed.includes(batch.status) || data.approval_hash !== batch.preview_hash
        || batch.binding !== batchBinding(state, batch.repos)) fail('Batch approval is stale; prepare a fresh preview.');
    batch.approval = { source: 'user', via: data.via, reference: data.reference, hash: data.approval_hash };
    batch.status = 'Running'; batch.reason = 'Selecting the next eligible slice';
  } else if (event.operation === 'shared-update') {
    if (!batch.shared || !batch.approval || !batchLive(batch)) fail('Shared execution is not active.');
    if (data.workspace) {
      const expected = batch.workspace?.repos ?? batch.shared.repos;
      if (data.workspace.version !== 1 || data.workspace.repos?.length !== expected.length || data.workspace.repos.some((r, i) => {
        const before = expected[i];
        return Object.keys(before).some(key => key !== 'head' && !isDeepStrictEqual(r[key], before[key])) ||
          r.head !== (data.checkpoint?.results?.[r.root]?.commit ?? before.head);
      })) fail('Shared workspace update changed approved scope or HEAD without a checkpoint.');
    }
    if (data.checkpoint) {
      const attempt = orchestration.attempts.find(a => a.attempt_id === data.checkpoint.plan?.attempt_id);
      if (!attempt || attempt.batch_id !== batch.id || attempt.status !== 'Complete' || attempt.needs_reconciliation ||
          data.checkpoint.status !== 'complete' || data.checkpoint.plan.slice_id !== attempt.slice_id ||
          digest(JSON.stringify(data.checkpoint.plan)) !== data.checkpoint.hash ||
          data.checkpoint.plan.repos?.length !== batch.workspace.repos.length || data.checkpoint.plan.repos.some(r => {
            const expected = batch.workspace.repos.find(e => e.root === r.root), result = data.checkpoint.results?.[r.root];
            return !expected || r.head !== expected.head || r.branch !== expected.branch || r.common !== expected.common || result?.status !== 'complete' || !result.commit;
          })) fail('Invalid shared checkpoint.');
      batch.checkpoints[attempt.slice_id] = data.checkpoint;
    }
    if (data.workspace) batch.workspace = data.workspace;
    if (data.finalization) batch.finalization = data.finalization;
  } else if (event.operation === 'pause') {
    userDecision(data);
    if (!batchLive(batch)) fail('Batch is not running.');
    batch.status = 'Paused'; batch.reason = 'Future launches paused by user; running work is preserved';
  } else if (event.operation === 'cancel') {
    userDecision(data);
    batch.status = 'Cancelled'; batch.reason = 'Future launches cancelled; running work is preserved';
  } else if (event.operation === 'progress') {
    if (!batchLive(batch)) fail('Batch is not running.');
    if (!['Running', 'Waiting for input', 'Paused', 'Complete'].includes(data.status)) fail('Invalid batch status.');
    if (data.status === 'Complete' && (batch.binding !== batchBinding(state, batch.repos) || !batch.slice_ids.every(id => {
      const a = orchestration.attempts.filter(a => a.slice_id === id).at(-1);
      return a?.status === 'Complete' && !a.needs_reconciliation && (!batch.shared || batch.checkpoints[id]?.plan.attempt_id === a.attempt_id);
    }) || batch.shared && batch.finalization?.status !== 'complete')) fail('Not all approved slices are implemented and finalized.');
    batch.status = data.status; batch.reason = requireText(data.reason, 'Batch progress reason');
    batch.blockers = data.blockers ?? [];
    if (Object.hasOwn(data, 'current_attempt')) batch.current_attempt = data.current_attempt;
  } else fail('Unknown batch operation.');
  batch.updated_at = event.at;
}
