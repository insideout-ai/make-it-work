import { digest, fail, requireText } from './artifacts.mjs';
import { sliceBinding } from './epic-implementation-state.mjs';

export const batchOptions = ['Run eligible slices in Autopilot', 'Launch one slice', 'Not now'];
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
      || !batch.slice_ids.includes(request.slice_id) || JSON.stringify(request.repos) !== JSON.stringify(batch.repos)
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
    if (batch) (orchestration.batch_history ??= []).push(batch);
    orchestration.batch = { version: 1, id: data.id, status: 'Prepared', mode: 'autopilot',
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
      return a?.status === 'Complete' && !a.needs_reconciliation;
    }))) fail('Not all approved slices are implemented.');
    batch.status = data.status; batch.reason = requireText(data.reason, 'Batch progress reason');
    batch.blockers = data.blockers ?? [];
    if (Object.hasOwn(data, 'current_attempt')) batch.current_attempt = data.current_attempt;
  } else fail('Unknown batch operation.');
  batch.updated_at = event.at;
}
