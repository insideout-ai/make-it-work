// The only required Epic-specific startup check. Standalone callers do no parent IO.
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { fail } from './lib/artifacts.mjs';
import { batchOf, validateBatchLaunch } from './lib/epic-batch-state.mjs';
import { git } from './lib/epic-checkpoint.mjs';

export function executionInput(input, environment = process.env) {
  if (input.epic_execution !== undefined) {
    if (!input.epic_execution || typeof input.epic_execution !== 'object') fail('Invalid required Epic execution binding.');
    return input.epic_execution;
  }
  if (!environment.MIW_EPIC_EXECUTION) return null;
  let value;
  try { value = JSON.parse(environment.MIW_EPIC_EXECUTION); }
  catch {
    let launch;
    try { launch = JSON.parse(environment.MIW_EPIC_LAUNCH); } catch { /* Unrelated inherited metadata. */ }
    if (launch?.ticket === input.ticket) fail('Invalid required Epic execution binding.');
    return null;
  }
  // A nested unrelated Implement invocation must retain normal standalone behavior.
  return value?.ticket === input.ticket ? value : null;
}
export async function validateExecution(root, input, execution) {
  if (!execution) return null;
  if (execution.version !== 1 || !execution.request) fail('Invalid required Epic execution binding.');
  const { readLaunch } = await import('./epic-implementation.mjs');
  const { request, state, record } = await readLaunch(execution.request);
  const batch = batchOf(state);
  if (!batch?.shared || !request.execution || request.artifact_root !== root || path.basename(request.slice, '.md') !== input.ticket ||
      request.attempt_id !== execution.attempt_id || request.session_id !== execution.session_id ||
      execution.approval_hash !== batch.preview_hash || execution.batch_id !== batch.id ||
      !['Session started', 'In Progress', 'Paused', 'Complete'].includes(record.status) || input.autonomy !== 'autopilot') fail('Epic execution is outside its approved scope.');
  validateBatchLaunch(state, request, { batch_id: batch.id, reference: batch.approval.reference });
  const roots = [...input.repos].sort();
  if (JSON.stringify(roots) !== JSON.stringify(request.repos.map(r => r.root).sort())) fail('Epic startup repository scope changed.');
  for (const repo of request.repos) {
    const selected = batch.workspace.repos.find(r => r.root === repo.root);
    if (git(repo.root, ['rev-parse', 'HEAD']) !== repo.sha || git(repo.root, ['symbolic-ref', '--short', 'HEAD']) !== selected.branch) fail('Epic starting checkout changed.');
  }
  return { ...execution, testing: batch.shared.testing };
}
export async function completionHandoff(statePath, { checkPackage } = {}) {
  const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  if (!state.fields.epic_execution) return { defer_delivery: false };
  const execution = JSON.parse(state.fields.epic_execution);
  if (execution.version !== 1 || !execution.request) fail('Invalid required Epic completion binding.');
  const { readLaunch } = await import('./epic-implementation.mjs');
  const { request, record } = await readLaunch(execution.request);
  if (request.attempt_id !== execution.attempt_id || record.state !== statePath || !request.execution ||
      state.fields.status !== 'Complete' || state.fields.phase !== 'complete') fail('Epic completion does not match its slice.');
  const root = request.artifact_root;
  const { assertPostImplementReady } = await import('../skills/implement/scripts/post-implement.mjs');
  await assertPostImplementReady(statePath, state.fields);
  const { checkFinalPackage } = await import('../skills/implement/scripts/final-package.mjs');
  const checked = await (checkPackage ?? checkFinalPackage)(root, statePath);
  return { defer_delivery: true, batch_id: request.batch_id, attempt_id: request.attempt_id, package_sha256: checked.sha256,
    instruction: 'Report the local slice result and exit. Do not offer delivery or commit; the Epic coordinator owns checkpointing and combined finalization.' };
}
