import { COST_FINALIZATION_TIMEOUT_MS } from '../../../scripts/lib/cost-limits.mjs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';

const execute = promisify(execFile);
const cli = fileURLToPath(new URL('./implementation-cost.mjs', import.meta.url));
const active = new Map();

async function runCli(statePath) {
  const { stdout } = await execute(process.execPath, [cli, '--state', statePath], {
    timeout: COST_FINALIZATION_TIMEOUT_MS, killSignal: 'SIGKILL', maxBuffer: 65536, encoding: 'utf8',
  });
  const result = JSON.parse(stdout);
  if (!['partial', 'unavailable', 'disabled', 'calculating', 'skipped', 'not-finalized', 'not-eligible'].includes(result?.status)) {
    throw new Error('Invalid cost CLI result');
  }
  return result;
}

// Best effort only: never grants completion, feedback or delivery authority.
// The injectable runner is for disposable integration fixtures, not a CLI option.
export async function finalizeCost(statePath, { run = runCli, archiveSettled = false } = {}) {
  if (process.env.MIW_ESTIMATE_COST === '0') return { status: 'disabled' };
  try { statePath = artifactResolve(statePath); }
  catch { return { status: 'unavailable', reason: 'Cost accounting could not read the workflow state.' }; }
  if (active.has(statePath)) return active.get(statePath);
  const pending = attempt();
  active.set(statePath, pending);
  try { return await pending; }
  finally { active.delete(statePath); }

  async function attempt() {
    let failureId;
    try {
      const { parseState } = await import('./render-status.mjs');
      const { feedbackEligible, feedbackStateHash, feedbackTerminalRow } = await import('./feedback-handoff.mjs');
      const { readFeedbackFinalization } = await import('./feedback-finalization.mjs');
      const { readImplementationCost } = await import('./implementation-cost-core.mjs');
      const state = parseState(await readFile(statePath, 'utf8'), statePath);
      if (!feedbackEligible(state.fields)) return { status: 'not-eligible' };
      const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
      const receipt = await readFeedbackFinalization(statePath, binding);
      if (!receipt) return { status: 'not-finalized' };
      const saved = await readImplementationCost(statePath, state);
      if (saved) return saved;
      failureId = `cost-finalization-unavailable:${binding.stateHash}`;
      const failure = state.audit.find(row => row.note?.id === failureId);
      if (failure) return { status: 'unavailable', reason: failure.outcome.replace(/^Result: /, '').split('; evidence: ')[0] };
      const terminal = feedbackTerminalRow(state.fields, state.audit);
      const archive = state.audit.findLast(row => row.number > (terminal?.number ?? 0) && row.note?.id.startsWith('feedback-archive-'));
      // Legacy minimal feedback writes its receipt BEFORE collecting the ZIP.
      if (!archiveSettled && !archive && receipt.status !== 'unavailable') return { status: 'not-ready' };
      const result = await run(statePath);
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
  return cost.status === 'unavailable' && !cost.version && !cost.resultPath
    ? `Estimated cost unavailable: ${cost.reason} Mention this in the completion summary; no saved cost result is claimed.` : undefined;
}
