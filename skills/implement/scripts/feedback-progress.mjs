import { implementArtifactJoin, implementRunFor } from '../../../scripts/lib/implement-layout.mjs';
import { feedbackArchiveName } from '../../../scripts/lib/feedback-archive-name.mjs';

import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { feedbackEligible, feedbackStateHash, feedbackTerminalRow } from './feedback-handoff.mjs';
import { readFeedbackFinalization } from './feedback-finalization.mjs';
import { currentReadback } from './feedback-readback.mjs';

async function artifact(file) {
  try {
    const info = await lstat(file);
    return info.isFile() ? { text: await readFile(file, 'utf8'), modified: info.mtimeMs } : null;
  } catch { return null; }
}

// Standalone feedback has no workflow log. Capture-only notes are run-bound
// and can recover a settled outcome after receipt persistence failure.
export async function recordFeedbackArchive(statePath, summary, archive, { captureOnly = false } = {}) {
  try {
    const { checkpointAuditNote } = await import('./dashboard-checkpoint.mjs');
    const { parseState } = await import('./render-status.mjs');
    const state = parseState(await readFile(statePath, 'utf8'), statePath);
    const terminal = feedbackTerminalRow(state.fields, state.audit);
    const previous = state.audit.findLast(row => row.number > (terminal?.number ?? 0) && row.note?.id.startsWith('feedback-archive-'));
    const saved = archive.status === 'saved';
    const reason = saved ? null : archive.reason ?? 'ARCHIVE_FAILED';
    const text = saved ? 'Local transcript ZIP saved (raw, potentially sensitive)' : `Local transcript ZIP unavailable (${reason})${captureOnly ? '' : '; feedback report remains saved'}`;
    const reference = saved ? implementRunFor(statePath) ? `reports/${path.basename(archive.archivePath)}` : path.basename(archive.archivePath) : captureOnly ? path.basename(statePath) : implementRunFor(statePath) ? 'reports/miw-workflow-feedback.md' : 'workflow-feedback.md';
    const id = createHash('sha256').update(JSON.stringify([summary.stateHash, archive.status, reason, previous?.note.id ?? null])).digest('hex');
    // Repeated outcomes reuse their note; a later recovery after a new failure
    // gets a fresh entry even if an older successful snapshot was recorded.
    const same = previous?.outcome === `Result: ${text}; evidence: ${reference}`;
    await checkpointAuditNote(statePath, { kind: 'result', id: captureOnly ? `feedback-archive-${archive.status}:${summary.stateHash}` : same ? previous.note.id : `feedback-archive-${archive.status}:${id}`,
      text, reference,
    }, { refresh: false });
    return { ...archive, auditRecorded: true };
  } catch {
    return { ...archive, auditRecorded: false, auditWarning: 'The transcript ZIP outcome could not be added to the audit log.' };
  }
}

// A deterministic run-bound archive audit entry is a fallback when receipt I/O
// failed after capture. Legacy report-writer notes use a different hash.
export function readCaptureAuditOutcome(statePath, state, binding) {
  const note = state.audit.findLast(row => ['saved', 'unavailable'].some(status => row.note?.id === `feedback-archive-${status}:${binding.stateHash}`));
  if (!note) return null;
  const name = feedbackArchiveName(note.outcome);
  const saved = note.note.id.startsWith('feedback-archive-saved:') && name;
  return { ...binding, kind: 'capture', status: saved ? 'saved' : 'unavailable', finalizedAt: note.time,
    archive: saved ? { status: 'saved', archivePath: path.join(path.dirname(statePath), name) }
      : { status: 'unavailable', reason: 'CAPTURE_UNAVAILABLE' },
    warning: 'Capture outcome recovered from the audit log; finalization receipt unavailable.' };
}

// Presentation for capture-only runs and legacy report-based outcomes.
export async function readFeedbackProgress(statePath, state) {
  if (!feedbackEligible(state.fields)) return null;
  const runId = state.fields.start_time;
  const stateHash = feedbackStateHash(state.fields, state.audit);
  const settled = await readFeedbackFinalization(statePath, { runId, stateHash }) ?? readCaptureAuditOutcome(statePath, state, { runId, stateHash });
  if (settled?.kind === 'capture') return { status: settled.status, captureOnly: true, finalizedAt: settled.finalizedAt, archive: settled.archive, reason: settled.reason, shareReady: false };
  const directory = path.dirname(statePath);
  const [session, cumulative, failure] = await Promise.all([
    artifact(implementArtifactJoin(directory, 'workflow-feedback.md')),
    artifact(implementArtifactJoin(path.dirname(directory), 'implement-feedback.md')),
    artifact(implementArtifactJoin(directory, 'feedback-unavailable.json')),
  ]);
  const current = value => {
    if (!value) return false;
    const start = value.text.indexOf(`<!-- run:${runId} -->`);
    const end = value.text.indexOf(`<!-- /run:${runId} -->`, start);
    const block = value.text.slice(start, end);
    return start >= 0 && end > start && block.includes(`<!-- feedback-state:${stateHash} -->`) && block.includes('\n### Session review\n');
  };
  const saved = current(session) && current(cumulative);
  const finalized = await readFeedbackFinalization(statePath, { runId, stateHash });
  if (finalized?.status === 'unavailable') return { status: 'unavailable', finalizedAt: finalized.finalizedAt, ...(finalized.reason ? { reason: finalized.reason } : {}) };
  try {
    const receipt = JSON.parse(failure?.text ?? 'null');
    if (receipt?.feedbackAttempt === 'unavailable' && receipt.runId === runId && receipt.stateHash === stateHash && receipt.reportSaved === false &&
        (!saved || failure.modified >= session.modified)) return { status: 'unavailable', ...(receipt.reason ? { reason: receipt.reason } : {}) };
  } catch { /* An invalid receipt cannot certify an unavailable outcome. */ }
  const readback = state.fields.feedback_evidence_version !== '1' || finalized?.kind === 'answered-delivery' ||
    currentReadback(finalized, session?.text ?? '', session?.modified);
  const shareReady = Boolean(saved && finalized?.status === 'saved' && currentReadback(finalized, session?.text ?? '', session?.modified));
  return { finalizedAt: finalized?.finalizedAt, status: saved && finalized?.status === 'saved' && readback ? 'saved' : 'collecting', captureOnly: !finalized, reportSaved: saved, shareReady };
}

// Only refresh dashboards generated with the feedback lifecycle marker. Supplied source
// fixtures, missing HTML and old dashboards remain untouched. This is a writer
// lifecycle update, never part of the read-only HTML evidence inspection.
export async function refreshFeedbackDashboard(statePath) {
  const dashboard = implementArtifactJoin(path.dirname(statePath), `${path.basename(statePath, '-state.md')}-status.html`);
  const existing = await artifact(dashboard);
  if (!existing?.text.includes('data-workflow-feedback-status=')) return {};
  try {
    const { generateDashboard } = await import('./render-status.mjs');
    await generateDashboard(statePath);
    return { dashboardUpdated: true };
  } catch {
    return { dashboardUpdated: false, dashboardWarning: 'Feedback outcome recorded, but the dashboard could not be refreshed.' };
  }
}

// Called only when collection actually begins, never by read-only evidence helpers.
export async function startFeedbackCollection(statePath) {
  const { parseState } = await import('./render-status.mjs');
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  if (!feedbackEligible(state.fields)) return;
  const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
  if (await readFeedbackFinalization(statePath, binding)) return;
  if (state.audit.some(row => row.note?.id === `feedback-start:${binding.stateHash}`)) return;
  const { checkpointAuditNote } = await import('./dashboard-checkpoint.mjs');
  await checkpointAuditNote(statePath, { kind: 'activity', id: `feedback-start:${binding.stateHash}`,
    text: 'Collecting session feedback' }, { refresh: false });
  await refreshFeedbackDashboard(statePath);
}
