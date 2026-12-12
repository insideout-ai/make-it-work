import { batchOf, batchLive, batchBinding, validateBatchLaunch } from './epic-batch-state.mjs';
import { digest, fail } from './artifacts.mjs';
import { handoffBinding } from '../epic-handoff.mjs';

export const activeAttempt = a => !['Complete', 'Stopped', 'Launch failed', 'Cancelled'].includes(a.status);
export const attempts = state => state.implementation_orchestration?.attempts ?? [];
export function sliceBinding(state, slice) {
  return digest(JSON.stringify([slice.id, slice.content, slice.hard, slice.open_items,
    slice.architecture_phases, slice.lld_sections, state.epic?.hash, state.architecture?.hash, state.lld?.hash]));
}
export function applyImplementation(state, event) {
  if (state.workflow !== 'epic') fail('Implementation orchestration requires an Epic.');
  const data = event.data;
  if (!data || typeof data.attempt_id !== 'string') fail('Missing implementation attempt identity.');
  state.implementation_orchestration ??= { version: 1, attempts: [] };
  const records = attempts(state);
  let record = records.find(a => a.attempt_id === data.attempt_id);
  if (event.operation === 'prepare') {
    if (state.status !== 'Complete' || state.phase !== 'complete') fail('Finish preparation first.');
    if (state.pending) fail('Resolve the pending input before preparing an implementation launch.');
    if (records.some(activeAttempt)) fail('One active implementation per Epic; reconcile the existing attempt first.');
    const slice = state.slices.find(s => s.id === data.slice_id);
    if (!slice || slice.preparation !== 'Prepared' || data.binding !== sliceBinding(state, slice)) fail('Slice is not ready or its launch binding is stale.');
    const batch = batchOf(state);
    if (data.batch_id) {
      if (!batchLive(batch) || !batch.approval || batch.id !== data.batch_id || !batch.slice_ids.includes(slice.id)
          || batch.binding !== batchBinding(state, batch.repos)) fail('Batch is not authorized for this slice.');
      validateBatchLaunch(state, data, { batch_id: data.batch_id, reference: batch.approval.reference });
      batch.current_attempt = data.attempt_id;
    } else if (batchLive(batch)) fail('An active batch owns implementation launches.');
    if (record) fail('Attempt already exists.');
    record = { ...data, status: 'Prepared', needs_reconciliation: false, handoff_binding: handoffBinding(state) };
    records.push(record);
  } else {
    if (!record) fail('Unknown implementation attempt.');
    if (event.operation === 'launch') {
      if (record.batch_id) validateBatchLaunch(state, record, { batch_id: data.batch_id, reference: data.approval?.reference });
      if (state.pending) fail('Resolve the pending input before implementation launch.');
      if (record.status !== 'Prepared') fail('Launch already attempted; reconcile before retrying.');
      record.status = 'Launch unconfirmed'; record.approval = data.approval;
    } else if (event.operation === 'claim') {
      if (record.status !== 'Launch unconfirmed') fail('Session cannot claim this attempt twice.');
      record.status = 'Session started';
    } else if (event.operation === 'launch-failed') {
      if (record.status === 'Launch unconfirmed') record.status = 'Launch failed';
      record.warning = data.warning;
    } else if (event.operation === 'cancel') {
      if (record.state || !['Prepared', 'Launch failed', 'Launch unconfirmed', 'Session started', 'Session exited'].includes(record.status)) fail('Reconcile the implementation before cancelling its launch.');
      record.status = 'Cancelled'; record.cancel_reference = data.reference;
    } else if (event.operation === 'worker-start') {
      if (!record.execution || data.pid !== null && (!Number.isSafeInteger(data.pid) || data.pid < 1)) fail('Invalid shared worker process.');
      record.worker_pid = data.pid; delete record.session_exit;
      if (!record.state) record.status = 'Session started';
    } else if (event.operation === 'exit') {
      record.session_exit = { code: data.code, at: event.at };
      if (!record.state) record.status = 'Session exited';
    } else if (event.operation === 'observe') {
      const observation = data.observation;
      if (!observation || !['In Progress', 'Paused', 'Stopped', 'Complete'].includes(observation.status)) fail('Invalid implementation observation.');
      if (!Number.isFinite(observation.sequence) || typeof observation.state !== 'string' || !observation.state.startsWith('/')
          || !observation.run_id || !observation.phase || (observation.status === 'Complete' && observation.phase !== 'complete')) fail('Incomplete implementation observation.');
      if (record.state && (record.state !== observation.state || record.run_id !== observation.run_id)) fail('Attempt is already bound to another run.');
      if (!record.observation || observation.sequence > record.observation.sequence) {
        if (observation.launch_scope_matches === false) { record.needs_reconciliation = true; record.warning = observation.scope_warning; }
        record.state = observation.state; record.run_id = observation.run_id;
        record.status = observation.status; record.observation = observation;
      }
    } else fail('Unknown implementation operation.');
  }
  const slice = state.slices.find(s => s.id === record.slice_id);
  if (slice && records.filter(a => a.slice_id === slice.id).at(-1) === record) {
    slice.implementation = { status: record.needs_reconciliation ? 'Needs reconciliation' : record.status,
      run: record.state ?? null, dashboard: record.observation?.dashboard ?? null, results: record.observation ? [record.observation] : [] };
  }
  state.implementation_orchestration.updated_at = event.at;
}

export function invalidateImplementations(state, ids) {
  for (const record of attempts(state)) if (ids.includes(record.slice_id)) record.needs_reconciliation = true;
  for (const slice of state.slices) if (ids.includes(slice.id) && attempts(state).some(a => a.slice_id === slice.id)) slice.implementation.status = 'Needs reconciliation';
}
