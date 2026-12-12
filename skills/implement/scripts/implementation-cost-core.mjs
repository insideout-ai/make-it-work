import { implementArtifactJoin } from '../../../scripts/lib/implement-layout.mjs';
import { feedbackArchiveName } from '../../../scripts/lib/feedback-archive-name.mjs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { open, rename, unlink, lstat } from 'node:fs/promises';
import { COST_COMPUTE_BUDGET_MS, COST_FINALIZATION_TIMEOUT_MS } from '../../../scripts/lib/cost-limits.mjs';
import { computeCost } from '../../../scripts/lib/cost-runner.mjs';
export { computeCost } from '../../../scripts/lib/cost-runner.mjs';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { feedbackEligible, feedbackStateHash } from './feedback-handoff.mjs';
import { readFeedbackFinalization } from './feedback-finalization.mjs';
import { withCostOwnership, readCostOwner, ownerAbsent, releaseCostOwner } from './cost-ownership.mjs';
import { readPhaseBreakdown } from '../../../scripts/lib/cost-phases.mjs';

const snapshotPath = statePath => implementArtifactJoin(path.dirname(statePath), 'implementation-cost.json');
export const costEnabled = () => process.env.MIW_ESTIMATE_COST !== '0';

export async function readImplementationCost(statePath, state, { expire = true } = {}) {
  try {
    const file = snapshotPath(statePath);
    if (!(await lstat(file)).isFile()) return null;
    const result = JSON.parse(await readFile(file, 'utf8'));
    if (result.version !== 1 || result.runId !== state.fields.start_time || result.stateHash !== feedbackStateHash(state.fields, state.audit) ||
        !['calculating', 'partial', 'unavailable'].includes(result.status) || !Number.isFinite(Date.parse(result.startedAt))) return null;
    if (result.status === 'partial' && (!Number.isFinite(result.usd) || result.usd < 0)) return null;
    if (result.limitations !== undefined && (!Array.isArray(result.limitations) || result.limitations.some(s => typeof s !== 'string'))) return null;
    if (result.pricing !== undefined && (!result.pricing || typeof result.pricing.source !== 'string' || typeof result.pricing.verifiedAt !== 'string')) return null;
    if (result.models !== undefined && (!result.models || typeof result.models !== 'object' || Array.isArray(result.models) ||
        Object.values(result.models).some(row => !row || !Number.isFinite(row.usd) || row.usd < 0 || !Number.isSafeInteger(row.requests) || row.requests < 0 ||
          !row.tokens || !row.rates || ['input', 'output', 'write5m', 'write1h', 'read'].some(key =>
            !Number.isSafeInteger(row.tokens[key]) || row.tokens[key] < 0 || !Number.isFinite(row.rates[key]) || row.rates[key] < 0)))) return null;
    if (result.phaseBreakdown !== undefined && !readPhaseBreakdown(result)) delete result.phaseBreakdown;
    // A killed command must not leave a permanent Finalizing spinner.
    if (expire && result.status === 'calculating' && (Date.now() < Date.parse(result.startedAt) || Date.now() - Date.parse(result.startedAt) >= COST_FINALIZATION_TIMEOUT_MS)) return { ...result, status: 'unavailable', reason: 'Cost calculation was interrupted or timed out.' };
    return result;
  } catch { return null; }
}

async function save(file, value) {
  try { if (!(await lstat(file)).isFile()) throw new Error('Cost result must be a regular file'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temporary = `${file}.${randomUUID()}.tmp`;
  try { await writeFile(temporary, JSON.stringify(value, null, 2) + '\n', { flag: 'wx', mode: 0o600 }); await rename(temporary, file); }
  finally { await unlink(temporary).catch(() => {}); }
}

// Called only by finalization writers. Readers keep their stale-record fallback
// without changing files. A terminated adapter child can also fail before save.
export async function settleInterruptedCost(statePath, { attemptToken, expectedBinding,
  startedAt, reason = 'Cost calculation was interrupted; its owner is no longer running.' } = {}) {
  const { parseState } = await import('./render-status.mjs');
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  if (!feedbackEligible(state.fields)) return null;
  const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
  if (expectedBinding && (binding.runId !== expectedBinding.runId || binding.stateHash !== expectedBinding.stateHash)) return null;
  if (!await readFeedbackFinalization(statePath, binding)) return null;
  const file = snapshotPath(statePath);
  const result = await withCostOwnership(file, async () => {
    const current = await readImplementationCost(statePath, state, { expire: false });
    const owner = await readCostOwner(file);
    if (attemptToken && owner && owner.token !== attemptToken) return null;
    if (current && current.status !== 'calculating') {
      if (owner && ownerAbsent(owner) && owner.token === current.attemptToken) await releaseCostOwner(file, owner.token);
      return current;
    }
    if (owner) {
      if (!ownerAbsent(owner) || owner.runId !== binding.runId || owner.stateHash !== binding.stateHash ||
          (current && current.attemptToken !== owner.token)) return null;
      if (!attemptToken && Date.now() - Date.parse(current?.startedAt ?? owner.createdAt) < COST_FINALIZATION_TIMEOUT_MS) return null;
    } else {
      // Empty, symlinked and unverifiable legacy locks are never reclaimed.
      try { await lstat(`${file}.lock`); return null; }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (attemptToken) {
        if (current && current.attemptToken !== attemptToken) return null;
      } else if (!current || Date.now() - Date.parse(current.startedAt) < COST_FINALIZATION_TIMEOUT_MS ||
          !Number.isSafeInteger(current.ownerPid) || current.ownerPid <= 0 || !ownerAbsent({ pid: current.ownerPid })) return null;
    }
    const result = { ...current, version: 1, ...binding, status: 'unavailable', usd: null,
      startedAt: current?.startedAt ?? owner?.createdAt ?? startedAt ?? new Date().toISOString(), finishedAt: new Date().toISOString(),
      reason, diagnostics: { stage: attemptToken ? 'subprocess' : 'interrupted-owner' } };
    await save(file, result);
    if (owner) await releaseCostOwner(file, owner.token);
    return result;
  });
  if (result?.diagnostics?.stage === 'subprocess' || result?.diagnostics?.stage === 'interrupted-owner') await recordCostResult(statePath, result);
  return result;
}

async function recordCostResult(statePath, result) {
  try {
    const { checkpointAuditNote } = await import('./dashboard-checkpoint.mjs');
    await checkpointAuditNote(statePath, { kind: 'result', id: `cost-result:${result.stateHash}`,
      text: result.status === 'partial' ? `Estimated implementation cost: ~$${result.usd.toFixed(2)} (partial)` : `Implementation cost unavailable: ${result.reason}`,
      reference: path.relative(path.dirname(statePath), snapshotPath(statePath)).split(path.sep).join('/') }, { refresh: false });
  } catch { /* Informational audit I/O never changes completion or delivery. */ }
}

// Called by the bounded finalization adapter or the explicit CLI after feedback
// settles. Rendering never calculates; no transcript discovery or rewrite.
export async function calculateImplementationCost(statePath, { enabled = costEnabled(), compute = computeCost,
  deadline = Date.now() + COST_FINALIZATION_TIMEOUT_MS, attemptToken = randomUUID(), expectedBinding, startedAt } = {}) {
  if (!enabled) return { status: 'disabled' };
  statePath = artifactResolve(statePath);
  const launchedAt = Number.isFinite(Date.parse(startedAt)) ? Date.parse(startedAt) : Date.now();
  let lock;
  const lockPath = `${snapshotPath(statePath)}.lock`;
  try {
    const { parseState, costPhaseIntervals } = await import('./render-status.mjs');
    const { checkpointAuditNote } = await import('./dashboard-checkpoint.mjs');
    const state = parseState(await readFile(statePath, 'utf8'), statePath);
    if (!feedbackEligible(state.fields)) return { status: 'not-eligible' };
    const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
    if (expectedBinding && (binding.runId !== expectedBinding.runId || binding.stateHash !== expectedBinding.stateHash)) return { status: 'skipped', reason: 'Workflow boundary changed.' };
    if (!await readFeedbackFinalization(statePath, binding)) return { status: 'not-finalized' };
    const existing = await readImplementationCost(statePath, state);
    const file = snapshotPath(statePath);
    if (existing) {
      if (existing.status === 'calculating') return existing;
      return await settleInterruptedCost(statePath).catch(() => null) ?? existing;
    }
    const { readDelivery } = await import('./delivery-progress.mjs');
    const delivery = await readDelivery(path.dirname(path.dirname(path.dirname(statePath))), state.fields.ticket);
    if (delivery.status !== 'not-started') return { status: 'skipped', reason: 'Delivery has already been offered or started; finalization is not reopened.' };
    const initial = { version: 1, ...binding, status: 'calculating', startedAt: new Date().toISOString(), attemptToken, ownerPid: process.pid };
    // Guard the recheck and acquisition together with interrupted-owner recovery.
    const raced = await withCostOwnership(file, async () => {
      const current = await readImplementationCost(statePath, state);
      if (current) return current;
      lock = await open(lockPath, 'wx', 0o600);
      await lock.writeFile(JSON.stringify({ version: 1, pid: process.pid, token: attemptToken, createdAt: initial.startedAt, ...binding }));
      await save(file, initial);
      return null;
    });
    if (raced) return raced;
    try {
      await checkpointAuditNote(statePath, { kind: 'activity', id: `cost-start:${binding.stateHash}`, text: 'Calculating implementation cost' }, { refresh: false });
    } catch { /* Optional audit recording must not prevent calculation from settling. */ }
    const archiveNote = state.audit.findLast(row => row.note?.id.startsWith('feedback-archive-'));
    const archiveName = feedbackArchiveName(archiveNote?.outcome);
    let phaseIntervals = [];
    try { phaseIntervals = costPhaseIntervals(state); }
    catch { /* Missing phase evidence affects attribution, never the total. */ }
    let estimate;
    const setupMs = Date.now() - launchedAt;
    try {
      const budget = deadline - (COST_FINALIZATION_TIMEOUT_MS - COST_COMPUTE_BUDGET_MS) - Date.now();
      estimate = budget <= 0
        ? { status: 'unavailable', usd: null, reason: 'Cost setup exhausted the calculation budget.', diagnostics: { stage: 'setup', setupMs: Date.now() - launchedAt } }
        : archiveName && archiveNote.note.id.startsWith('feedback-archive-saved:')
        ? await compute({ ...binding, ticket: state.fields.ticket, phaseIntervals, archivePath: path.join(path.dirname(statePath), archiveName) }, Math.min(COST_COMPUTE_BUDGET_MS, budget))
        : { status: 'unavailable', usd: null, reason: 'No current saved transcript archive is available.' };
    } catch { estimate = { status: 'unavailable', usd: null, reason: 'Cost calculator failed.' }; }
    const result = { ...estimate, ...binding, version: 1, attemptToken, ownerPid: process.pid, startedAt: initial.startedAt, finishedAt: new Date().toISOString(),
      diagnostics: { ...estimate.diagnostics, setupMs, totalFinalizationMs: Date.now() - launchedAt } };
    await save(file, result);
    await recordCostResult(statePath, result);
    return result;

  } catch (error) {
    return { status: 'unavailable', usd: null, reason: error.code === 'EEXIST' ? 'Cost accounting is locked; ownership could not be verified. The lock was preserved.' : 'Optional cost accounting could not persist its result; implementation status is unchanged.', diagnostics: { stage: 'persistence-or-ownership' } };
  } finally {
    if (lock) {
      await lock.close().catch(() => {});
      await withCostOwnership(snapshotPath(statePath), () => releaseCostOwner(snapshotPath(statePath), attemptToken)).catch(() => {});
    }
  }
}
