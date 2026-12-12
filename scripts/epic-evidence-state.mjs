import { COST_FINALIZATION_TIMEOUT_MS } from './lib/cost-limits.mjs';
import path from 'node:path';
import { groupedEpic } from './lib/epic-layout.mjs';
import { fileURLToPath } from 'node:url';
import { digest, fail } from './lib/artifacts.mjs';
import { readPhaseBreakdown } from './lib/cost-phases.mjs';

export function epicEvidenceBinding(state) {
  if (state.evidence_version !== 1 || state.workflow !== 'epic' || state.status !== 'Complete' || state.phase !== 'complete') return null;
  const terminal = state.history.findLast(row => row.status === 'Complete' && ['slices', 'followup-choice', 'spike-resolution-choice', 'quality-result'].includes(row.event));
  if (!terminal || !Number.isFinite(Date.parse(state.created_at))) return null;
  const artifacts = [state.epic, state.architecture, state.lld, state.overview, ...state.slices.map(s => s.artifact)].filter(Boolean);
  const stateHash = digest(JSON.stringify([state.run, state.created_at, state.revision, terminal.id, artifacts]));
  return { runId: state.created_at, stateHash, workflow: 'drive-the-epic', revision: state.revision, terminalEvent: terminal.id };
}
export function currentEpicEvidence(state) {
  const binding = epicEvidenceBinding(state);
  const value = binding ? state.evidence_history?.find(e => e.stateHash === binding.stateHash) ?? null : null;
  if (!value) return null;
  let checked;
  try { checked = validateEpicEvidence(state, value); } catch { return null; }
  if (checked.cost.status === 'calculating' && (!Number.isFinite(Date.parse(checked.cost.startedAt)) || Date.now() - Date.parse(checked.cost.startedAt) >= COST_FINALIZATION_TIMEOUT_MS)) checked.cost = { status: 'unavailable', reason: 'Cost calculation was interrupted or timed out.' };
  return checked;
}
const safeName = name => typeof name === 'string' && /^miw-[A-Za-z0-9_.-]+$/.test(name) && !name.includes('..');
export function validateEpicEvidence(state, value) {
  const safePath = name => groupedEpic(state) ? typeof name === 'string' && name.startsWith('reports/') && safeName(name.slice(8)) : safeName(name);
  const binding = epicEvidenceBinding(state);
  if (!binding || Object.entries(binding).some(([key, v]) => value?.[key] !== v)) fail('Evidence does not match the current Epic completion.');
  if (!['capturing', 'saved', 'unavailable'].includes(value.archive?.status)) fail('Invalid archive outcome.');
  if (value.archive.status === 'saved' && (!safePath(value.archive.path) || !value.archive.path.endsWith('.zip'))) fail('Archive must be a run-local ZIP.');
  if (value.recovery && (!/^[a-f0-9]{32}$/.test(value.recovery.id) || !safePath(value.recovery.previousReceipt) ||
      !value.recovery.previousReceipt.endsWith('.json') || !Number.isFinite(Date.parse(value.recovery.requestedAt)))) fail('Invalid evidence recovery metadata.');
  const cost = value.cost;
  if (!cost || !['pending', 'calculating', 'partial', 'unavailable', 'disabled'].includes(cost.status)) fail('Invalid cost outcome.');
  if (cost.status === 'partial' && (!Number.isFinite(cost.usd) || cost.usd < 0 || !safePath(cost.path) || !cost.path.endsWith('.json'))) fail('Invalid partial Epic cost.');
  if (cost.path && (!safePath(cost.path) || !cost.path.endsWith('.json'))) fail('Cost must be run-local.');
  const checked = structuredClone(value);
  if (cost.phaseBreakdown && !readPhaseBreakdown(cost)) delete checked.cost.phaseBreakdown;
  return checked;
}
export const evidenceSettled = value => value && !['capturing'].includes(value.archive.status) && !['pending', 'calculating'].includes(value.cost.status);
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
export function epicEvidenceAction(state, root) {
  if (!epicEvidenceBinding(state) || evidenceSettled(currentEpicEvidence(state))) return {};
  const script = fileURLToPath(new URL('./epic-evidence.mjs', import.meta.url));
  return { next_action: { kind: 'capture-session', commands: { capture: `node ${quote(script)} --root ${quote(root)} --run ${quote(state.run)} --transcript <session-jsonl>` },
    instruction: 'Capture local session evidence using the actual runtime transcript path, or omit --transcript and disclose missing evidence. Reuse settled outcomes. Capture and costing never block preparation or publication. Link the ZIP and partial estimate; no automatic retrospective or sharing.' } };
}
