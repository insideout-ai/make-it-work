import path from 'node:path';
import { implementOutputPath, implementRunFor } from '../../../scripts/lib/implement-layout.mjs';
import { args, cli, withLock } from '../../../scripts/lib/artifacts.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { prepareFeedbackArchive } from '../../../scripts/feedback-archive.mjs';
import { parseState } from './render-status.mjs';
import { feedbackEligible, feedbackStateHash } from './feedback-handoff.mjs';
import { finalizeFeedback, readFeedbackFinalization } from './feedback-finalization.mjs';
import { recordFeedbackArchive, refreshFeedbackDashboard, readCaptureAuditOutcome } from './feedback-progress.mjs';
import { finalizeCost } from './finalization-cost.mjs';

const active = new Map();
const unsettled = new Map();

// No report, source analysis or transcript interpretation is required. The
// archive helper only snapshots bytes and discovers known agent relationships.
export async function captureSession(statePath, { transcriptPath, archive: collectArchive = prepareFeedbackArchive, cost: calculateCost = finalizeCost,
  refreshDashboard = refreshFeedbackDashboard } = {}) {
  statePath = artifactResolve(statePath);
  if (active.has(statePath)) return active.get(statePath);
  const pending = capture();
  active.set(statePath, pending);
  try { return await pending; }
  finally { active.delete(statePath); }

  async function capture() {
    let binding;
    try {
      const state = parseState(await readFile(statePath, 'utf8'), statePath);
      if (!feedbackEligible(state.fields)) return { status: 'not-eligible', reused: true };
      if (!Number.isFinite(Date.parse(state.fields.start_time))) throw new Error('Run identity unavailable.');
      binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
      const key = `${statePath}:${binding.stateHash}`;
      if (unsettled.has(key)) return { ...unsettled.get(key), reused: true };
      const settled = await readFeedbackFinalization(statePath, binding) ?? readCaptureAuditOutcome(statePath, state, binding);
      if (settled) return { ...settled, reused: true };
      // Serialize independent CLI/hook invocations and check the binding again
      // under the lock so a replay never creates another snapshot.
      return await withLock(`${statePath}.capture`, async () => {
        const latest = parseState(await readFile(statePath, 'utf8'), statePath);
        const previous = await readFeedbackFinalization(statePath, binding) ?? readCaptureAuditOutcome(statePath, latest, binding);
        if (previous) return { ...previous, reused: true };
        const run = { ...binding, pluginVersion: state.fields.plugin_version ?? 'not captured (legacy run)' };
        const directory = path.dirname(statePath);
        const archive = await recordFeedbackArchive(statePath, binding, await collectArchive({
          root: path.dirname(path.dirname(directory)), runDirectory: directory, ...(implementRunFor(statePath) ? { outputDirectory: path.dirname(implementOutputPath(directory, 'archive.zip', 'reports')) } : {}), transcriptPath, run,
        }), { captureOnly: true });
        const outcome = { ...binding, status: archive.status, kind: 'capture', archive,
          ...(archive.status === 'unavailable' ? { reason: archive.reason } : {}) };
        try { await finalizeFeedback(statePath, outcome, { refresh: false }); }
        catch {
          outcome.warning = 'The capture outcome could not be persisted; disclose this limitation. Completion remains available.';
          unsettled.set(key, outcome);
        }
        const cost = await calculateCost(statePath, { archiveSettled: true, refresh: false });
        let dashboard;
        try { dashboard = await refreshDashboard(statePath); }
        catch { dashboard = { dashboardUpdated: false, dashboardWarning: 'Dashboard refresh failed; session capture and accounting outcomes are unchanged.' }; }
        return { ...outcome, cost, ...dashboard };
      });
    } catch (error) {
      const outcome = { ...binding, status: 'unavailable', kind: 'capture', reason: error.code ?? 'CAPTURE_FAILED',
        warning: 'Session capture could not finish or persist its outcome. Disclose the limitation; do not block completion or delivery.' };
      if (binding) unsettled.set(`${statePath}:${binding.stateHash}`, outcome);
      return outcome;
    }
  }
}

cli(import.meta.url, argv => {
  const options = args(['capture', ...argv], ['--state', '--transcript']);
  if (!options.state) throw new Error('Usage: capture-session.mjs --state STATE [--transcript SESSION_JSONL]');
  return captureSession(options.state, { transcriptPath: options.transcript });
});
