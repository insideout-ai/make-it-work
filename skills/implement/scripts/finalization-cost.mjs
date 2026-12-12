import { COST_FINALIZATION_TIMEOUT_MS } from '../../../scripts/lib/cost-limits.mjs';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';

const execute = promisify(execFile);
const cli = fileURLToPath(new URL('./implementation-cost.mjs', import.meta.url));
const active = new Map();

async function runCli(statePath, { binding } = {}) {
  const execution = { attemptToken: randomUUID(), deadline: Date.now() + COST_FINALIZATION_TIMEOUT_MS,
    startedAt: new Date().toISOString(), expectedBinding: binding };
  try {
    const { stdout } = await execute(process.execPath, [cli, '--state', statePath], {
      timeout: COST_FINALIZATION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 65536, encoding: 'utf8',
      env: { ...process.env, MIW_COST_EXECUTION: JSON.stringify(execution) },
    });
    const result = JSON.parse(stdout);
    if (!['partial', 'unavailable', 'disabled', 'calculating', 'skipped', 'not-finalized', 'not-eligible'].includes(result?.status)) {
      throw new Error('Invalid cost CLI result');
    }
    return result;
  } catch (error) {
    // execFile settles after the child exits. Reconcile only its token, and
    // preserve a result saved before a later audit write stalled the child.
    const { settleInterruptedCost } = await import('./implementation-cost-core.mjs');
    const result = await settleInterruptedCost(statePath, { ...execution,
      reason: error.killed ? 'Cost subprocess reached its fifteen-second execution limit.' : 'Cost subprocess exited before returning a result.' });
    if (result) return result;
    throw error;
  }
}

// Best effort only: never grants completion, feedback or delivery authority.
// The injectable runner is for disposable integration fixtures, not a CLI option.
export async function finalizeCost(statePath, { run = runCli, archiveSettled = false, refresh = true,
  refreshDashboard = async file => (await import('./feedback-progress.mjs')).refreshFeedbackDashboard(file) } = {}) {
  if (process.env.MIW_ESTIMATE_COST === '0') return { status: 'disabled' };
  try { statePath = artifactResolve(statePath); }
  catch { return { status: 'unavailable', reason: 'Cost accounting could not read the workflow state.' }; }
  if (active.has(statePath)) return active.get(statePath);
  let updated = false;
  const pending = (async () => {
    const result = await attempt();
    // Rendering is outside the bounded child and never changes its outcome.
    if (refresh && updated && (result.version || result.resultPath)) {
      try {
        return { ...result, ...await refreshDashboard(statePath) };
      } catch { return { ...result, dashboardUpdated: false, dashboardWarning: 'Cost outcome saved, but the dashboard could not be refreshed.' }; }
    }
    return result;
  })();
  active.set(statePath, pending);
  try { return await pending; }
  finally { active.delete(statePath); }

  async function attempt() {
    let failureId;
    try {
      const { parseState } = await import('./render-status.mjs');
      const { feedbackEligible, feedbackStateHash, feedbackTerminalRow } = await import('./feedback-handoff.mjs');
      const { readFeedbackFinalization } = await import('./feedback-finalization.mjs');
      const { readImplementationCost, settleInterruptedCost } = await import('./implementation-cost-core.mjs');
      const state = parseState(await readFile(statePath, 'utf8'), statePath);
      if (!feedbackEligible(state.fields)) return { status: 'not-eligible' };
      const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
      const receipt = await readFeedbackFinalization(statePath, binding);
      if (!receipt) return { status: 'not-finalized' };
      failureId = `cost-finalization-unavailable:${binding.stateHash}`;
      const saved = await readImplementationCost(statePath, state);
      if (saved) {
        if (saved.status === 'calculating') return saved;
        const recovered = await settleInterruptedCost(statePath).catch(() => null);
        updated = Boolean(recovered && recovered.finishedAt !== saved.finishedAt);
        if (!recovered && saved.status === 'unavailable') {
          const recoveryWarning = 'Cost record is interrupted or expired, but its writer is active or its ownership could not be verified. Existing files and locks were preserved.';
          await unavailable(recoveryWarning);
          return { ...saved, recoveryWarning };
        }
        return recovered ?? saved;
      }
      const recovered = await settleInterruptedCost(statePath);
      if (recovered) { updated = true; return recovered; }
      const failure = state.audit.find(row => row.note?.id === failureId);
      if (failure) return { status: 'unavailable', reason: failure.outcome.replace(/^Result: /, '').split('; evidence: ')[0] };
      const terminal = feedbackTerminalRow(state.fields, state.audit);
      const archive = state.audit.findLast(row => row.number > (terminal?.number ?? 0) && row.note?.id.startsWith('feedback-archive-'));
      // Legacy minimal feedback writes its receipt BEFORE collecting the ZIP.
      if (!archiveSettled && !archive && receipt.status !== 'unavailable') return { status: 'not-ready' };
      const result = await run(statePath, { binding });
      updated = Boolean(result.version || result.resultPath);
      if (result.status !== 'unavailable' || result.resultPath || result.version) return result;
      return await unavailable(result.reason);
    } catch {
      return await unavailable('Cost accounting could not finish within its execution limit or persist its result; implementation is unchanged.');
    }

    async function unavailable(reason) {
      const result = { status: 'unavailable', reason: reason || 'Optional cost accounting is unavailable.' };
      if (failureId) {
        try {
          const { checkpointAuditNote } = await import('./dashboard-checkpoint.mjs');
          await checkpointAuditNote(statePath, { kind: 'result', id: failureId, text: result.reason,
            reference: path.basename(statePath) }, { refresh: false });
        } catch { /* Even diagnostic persistence cannot block completion. */ }
      }
      return result;
    }
  }
}

export function costWarning(cost) {
  if (cost.recoveryWarning) return cost.recoveryWarning;
  return cost.status === 'unavailable' && !cost.version && !cost.resultPath
    ? `Estimated cost unavailable: ${cost.reason} Mention this in the completion summary; no saved cost result is claimed.` : undefined;
}
