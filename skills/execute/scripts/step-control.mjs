#!/usr/bin/env node
import { plannedPlan } from '../../../scripts/lib/planned.mjs';
import { checkPreparation } from '../../write-the-tests/scripts/preparation.mjs';
import { logicalArtifactName } from '../../../scripts/lib/artifact-path.mjs';
import { planTestingScope } from '../../../scripts/lib/testing-scope.mjs';
import { artifactJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat } from 'node:fs/promises';
import path from 'node:path';
import { implementRunFor, implementReportDirectory } from '../../../scripts/lib/implement-layout.mjs';
import { randomUUID } from 'node:crypto';
import { args, atomicWrite, cli, digest, fail, integer, jsonInput, requireText, withLock } from '../../../scripts/lib/artifacts.mjs';
import { parseSteps, nextBatch, planHash } from '../../../scripts/lib/plan.mjs';
import { inspectPlan, updatePlan, executionDashboardState, checkpointExecutionActivity, completedActivity } from './plan-status.mjs';
import { traceability, validateVerification } from '../../implement/scripts/verification.mjs';
import { checkpointResult } from '../../implement/scripts/dashboard-checkpoint.mjs';
import { parseState } from '../../implement/scripts/render-status.mjs';

function diagnosisRecord(input, repeated) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) fail('A fix-attempt diagnosis is required.');
  const record = {};
  for (const field of ['failure', 'evidence', 'cause', 'next_change', 'expected_result', ...(repeated ? ['prior_result'] : [])]) {
    requireText(input[field], `Diagnosis ${field}`);
    if (/[\x00-\x1f\x7f]/.test(input[field])) fail(`Diagnosis ${field} must be a single line.`);
    record[field] = input[field].trim();
  }
  return record;
}

export function mutateExecution(journal, event, steps, completed) {
  const value = structuredClone(journal);
  if (event.action === 'resolve-stop') {
    if (!value.stopped) fail('There is no stopped execution to resolve.');
    if (event.source !== 'user' || !['chat', 'question'].includes(event.via)) fail('Resolving a correctness stop requires explicit user guidance.');
    requireText(event.reason, 'Resolution guidance');
    (value.history ??= []).push({ stopped: value.stopped, attempts: value.attempts, attempt_events: value.attempt_events, diagnoses: value.diagnoses,
      stop_id: value.stop_id ?? randomUUID(), stop_detail: value.stop_detail ?? null,
      affected_steps: value.last_active_steps ?? [], stopped_at: value.stopped_at ?? null,
      resolved_at: new Date().toISOString(), source: event.source, via: event.via, reason: event.reason });
    value.stopped = null; value.stop_detail = null; value.attempts = {}; value.attempt_events = {};
    delete value.stop_id; delete value.stopped_at;
    value.diagnoses = {};
    value.active_steps = []; value.active_dispatch = null;
    return value;
  }
  if (event.action === 'stop' && value.stopped === event.reason && (value.stop_detail ?? null) === (event.detail ?? null)) return value;
  if (value.stopped) fail(`Execution stopped: ${value.stopped}. Resolve it before a fresh invocation.`);
  if (event.action === 'start') {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(event.id ?? '')) fail('A stable dispatch id is required.');
    const ids = event.steps, eligible = nextBatch(steps, completed, ids?.length > 1);
    if (!Array.isArray(ids) || !ids.length || ids.length > eligible.length || ids.some((id, i) => id !== eligible[i])) fail('Dispatch is not the next eligible step/batch.');
    if (value.receipts?.some((receipt) => receipt.checkpointed === false || receipt.steps.some((id) => id > completed))) fail('Recover the pending completion checkpoint before dispatch.');
    const prior = Object.hasOwn(value.dispatch_events ?? {}, event.id) ? value.dispatch_events[event.id] : null;
    if (prior) {
      if (JSON.stringify(prior) !== JSON.stringify(ids) || value.active_dispatch !== event.id) fail('Dispatch id is no longer active or belongs to other steps.');
      return value;
    }
    if (value.active_steps?.length) fail('A step/batch is already active; inspect it before dispatching again.');
    value.active_steps = [...ids]; value.active_dispatch = event.id;
    value.started_at = new Date().toISOString();
    (value.dispatch_events ??= {})[event.id] = [...ids];
  } else if (event.action === 'begin-attempt') {
    if (!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(event.id ?? '')) fail('A stable fix-attempt id is required.');
    const number = integer(event.step, 'Step', 1);
    const prior = value.attempt_events?.[event.id];
    if (prior !== undefined) {
      if (prior !== number) fail('Attempt id belongs to another step.');
      const saved = value.diagnoses?.[event.id];
      if (saved && event.diagnosis !== undefined && JSON.stringify(diagnosisRecord(event.diagnosis, saved.attempt > 1)) !== JSON.stringify(saved.diagnosis)) fail('Attempt id already records a different diagnosis.');
      return value;
    }
    if (number <= completed || !steps[number - 1]) fail('Attempt requires an unfinished existing step.');
    if (!nextBatch(steps, completed, event.parallel === true).includes(number)) fail('Attempt is outside the next eligible batch.');
    if (value.active_steps?.length && !value.active_steps.includes(number)) fail('Attempt is outside the active step/batch.');
    if (steps[number - 1].depends.some((dep) => dep > completed)) fail('Step dependencies are incomplete.');
    const attempts = value.attempts[number] ?? 0;
    if (attempts >= 5) fail('Retry limit reached; no sixth fix attempt.');
    const diagnosis = diagnosisRecord(event.diagnosis, attempts > 0);
    value.attempts[number] = attempts + 1;
    (value.attempt_events ??= {})[event.id] = number;
    (value.diagnoses ??= {})[event.id] = { step: number, attempt: attempts + 1, diagnosis };
  } else if (event.action === 'stop') {
    if (!['guardrail', 'retry-limit', 'execution-failed'].includes(event.reason)) fail('Invalid execution stop.');
    if (event.reason === 'execution-failed' || event.detail !== undefined) {
      requireText(event.detail, 'Execution failure detail');
      if (/[\r\n]/.test(event.detail)) fail('Execution failure detail must be one concise line.');
    }
    if (event.reason === 'retry-limit' && !Object.values(value.attempts).some((n) => n === 5)) fail('Retry limit has not been reached.');
    value.stopped = event.reason;
    value.stop_id = randomUUID(); value.stopped_at = new Date().toISOString();
    value.stop_detail = event.detail ?? null;
    value.last_active_steps = value.active_steps ?? []; value.active_steps = []; value.active_dispatch = null;
  } else fail('Unsupported execution event.');
  return value;
}

// Journal first, then idempotent audit checkpoints. Inspect/start repairs an
// interrupted audit write before another dispatch; no legacy dashboard is created.
async function checkpointGuardrails(planPath, supplied, journal) {
  const records = [...(journal.history ?? []).filter((item) => item.stopped === 'guardrail' && item.stop_id)];
  if (journal.stopped === 'guardrail' && journal.stop_id) records.push({ ...journal, affected_steps: journal.last_active_steps });
  if (!records.length) return;
  const dashboard = await executionDashboardState(planPath, supplied, true);
  const statePath = supplied || dashboard?.path;
  if (!statePath) return;
  for (const item of records) {
    await checkpointResult(statePath, {
      id: `guardrail-stop:${item.stop_id}`,
      text: `Guardrail stop. Steps: ${item.affected_steps?.join(', ') || 'unavailable'}. Stopped at: ${item.stopped_at ?? 'unavailable'}. ${item.stop_detail ?? 'Original detail unavailable.'}`,
      reference: `${planPath}.execution.json#${item.stop_id}`,
    });
    if (item.resolved_at) await checkpointResult(statePath, {
      id: `guardrail-resolve:${item.stop_id}`,
      text: `Guardrail resolved with user guidance via ${item.via}. Resolved at: ${item.resolved_at}. ${item.reason.replace(/\s+/g, ' ').trim()}`,
      reference: `${planPath}.execution.json#${item.stop_id}`,
    });
  }
}
async function readJournal(file, hash, steps, completed, allowEditedStop = false) {
  const stepHashes = steps.map((step) => digest(JSON.stringify(step)));
  let journal;
  try { journal = JSON.parse(await readFile(file, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; return { version: 1, plan_hash: hash, step_hashes: stepHashes, attempts: {}, stopped: null, receipts: [] }; }
  if (journal.version !== 1 || !journal.attempts || !Array.isArray(journal.receipts) || !Array.isArray(journal.step_hashes) || Object.values(journal.attempts).some((value) => !Number.isSafeInteger(value) || value < 1 || value > 5)) fail('Execution journal is malformed or belongs to a changed plan.');
  if (journal.active_steps !== undefined && (!Array.isArray(journal.active_steps) || new Set(journal.active_steps).size !== journal.active_steps.length || journal.active_steps.some((n) => !Number.isSafeInteger(n) || n <= completed || n > steps.length))) fail('Execution journal has invalid active steps.');
  if (journal.plan_hash !== hash) {
    const prior = journal.step_hashes;
    const editedStop = journal.stopped && allowEditedStop && prior.slice(0, completed).every((value, i) => value === stepHashes[i]) && stepHashes.length >= completed;
    const appended = !journal.stopped && completed === prior.length && prior.length < stepHashes.length && prior.every((value, i) => value === stepHashes[i]);
    if (!editedStop && !appended) fail('Execution journal belongs to a changed plan; only an append-only fix amendment or explicitly resolved stop may retain it.');
    journal.plan_hash = hash; journal.step_hashes = stepHashes; journal.amendment_pending = true;
    await atomicWrite(file, JSON.stringify(journal, null, 2) + '\n');
  }
  return journal;
}
export async function executionControl(planPath, event, { ledgerPath, ticket, planVersion = 1, dashboardState, requireClauses = false } = {}) {
  if (!(await lstat(planPath)).isFile()) fail('Execution plan must be a regular file.');
  if (ledgerPath && (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(ticket ?? '') || !Number.isSafeInteger(planVersion) || planVersion < 1 || path.dirname(artifactResolve(ledgerPath)) !== implementReportDirectory(artifactResolve(planPath)) || path.basename(artifactResolve(ledgerPath)) !== path.basename(artifactJoin(path.dirname(artifactResolve(planPath)), `${ticket}-verification-v${planVersion}.json`)))) fail('Verification ledger must match ticket/version beside its plan.');
  const journalPath = `${planPath}.execution.json`;
  return withLock(journalPath, async () => {
    const plan = await readFile(planPath, 'utf8');
    const planned = plannedPlan(plan);
    let owner = null;
    if (dashboardState) {
      try { owner = parseState(await readFile(dashboardState, 'utf8'), dashboardState).fields; }
      catch (error) {
        // Non-Planned starts persist their dispatch intent before a missing
        // dashboard checkpoint fails. Replay must retain that start timestamp.
        // Planned must establish its owning state before any journal mutation.
        if (planned || event.action !== 'start' || error.code !== 'ENOENT') throw error;
      }
    }
    plannedPlan(plan, owner);
    if (planned) {
      if (!dashboardState) fail('Planned execution requires its owning workflow state.');
      const fields = owner;
      if (fields.phase !== 'execute' || fields.status !== 'In Progress' || fields.ticket !== ticket || Number(fields.plan_version) !== planVersion || artifactResolve(path.dirname(path.dirname(path.dirname(dashboardState))), fields.plan) !== artifactResolve(planPath) || fields.plan_hash !== planHash(plan)) fail('Planned execution must use the active approved plan.');
    }
    const steps = parseSteps(plan);
    const status = inspectPlan(plan);
    if (status.total !== steps.length) fail('Progress total does not match numbered steps.');
    const hash = planHash(plan);
    const resolving = event.action === 'resolve-stop';
    if (resolving && (event.source !== 'user' || !['chat', 'question'].includes(event.via) || !event.reason)) fail('Resolving a correctness stop requires explicit user guidance.');
    let journal = await readJournal(journalPath, hash, steps, status.completed, resolving);
    const waiving = event.action === 'waive-manual';
    if (!waiving && event.steps?.some(step => step.checks?.some(check => check.type === 'skipped'))) fail('Skipped checks must use the authorized waive-manual action.');
    if (waiving) {
      if (!dashboardState || !ledgerPath) fail('Manual waiver requires the controller state and verification ledger.');
      const state = parseState(await readFile(dashboardState, 'utf8'), dashboardState).fields;
      const waiver = JSON.parse(state.manual_verification_waiver ?? 'null');
      if (state.phase !== 'execute' || state.status !== 'In Progress' || state.ticket !== ticket || Number(state.plan_version) !== planVersion ||
          !waiver || waiver.source !== 'user' || !['chat', 'question'].includes(waiver.via) || waiver.plan_version !== planVersion || waiver.plan_hash !== hash || waiver.step !== steps.length ||
          steps.at(-1).title !== 'Verify manual scenarios' || steps.at(-1).files.length || ![steps.length - 1, steps.length].includes(status.completed)) fail('No current controller authorization for this manual-verification step.');
      const evidence = JSON.parse(await readFile(ledgerPath, 'utf8'));
      validateVerification(evidence, { ticket, planVersion, plan, requireClauses });
      for (let n = 1; n < waiver.step; n++) if (!evidence.steps.some(step => step.number === n)) fail(`Implementation step ${n} has no evidence.`);
      if (evidence.gate?.result === 'fail' || journal.stopped && journal.stopped !== 'execution-failed') fail('Manual waiver cannot waive a failed gate or correctness stop.');
      if (journal.stopped) {
        journal = mutateExecution(journal, { action: 'resolve-stop', source: waiver.source, via: waiver.via, reason: waiver.reason }, steps, status.completed);
        await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
      }
      const authorization = { id: waiver.id, source: waiver.source, via: waiver.via, reason: waiver.reason };
      event = { action: 'complete', steps: [{ number: waiver.step, checks: waiver.scenarios.map(subject => ({ type: 'skipped', subject, command: null, result: 'skipped', note: `Not performed: ${waiver.reason}`, authorization })) }] };
    }
    await checkpointGuardrails(planPath, dashboardState, journal);
    if (event.action === 'complete' || status.completed || journal.amendment_pending) {
      const directory = implementRunFor(planPath)?.directory ?? path.dirname(artifactResolve(planPath));
      const inferredTicket = logicalArtifactName(planPath).match(/^(.+)-plan(?:-v\d+)?\.md$/)?.[1];
      const statePath = dashboardState ?? (path.basename(directory) === inferredTicket && path.basename(path.dirname(directory)) === 'make-it-work' ? artifactJoin(directory, `${inferredTicket}-state.md`) : null);
      if (statePath) {
        try { requireClauses ||= parseState(await readFile(statePath, 'utf8'), statePath).fields.acceptance_evidence_version === '1'; }
        catch (error) { if (error.code !== 'ENOENT' || dashboardState) throw error; }
      }
    }
    if (journal.amendment_pending) {
      if (!ledgerPath || !ticket) fail('Fix amendment requires the existing verification ledger.');
      let ledger;
      try { ledger = JSON.parse(await readFile(ledgerPath, 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT' || status.completed) throw error; }
      if (ledger) {
      validateVerification(ledger, { ticket, planVersion, plan, requireClauses });
      const expected = traceability(plan, { requireClauses });
      if (ledger.acceptance.some((row) => !expected.some((item) => item.criterion === row.criterion && item.clause === row.clause && item.scenario === row.scenario))) fail('Amendment changed prior AC traceability; reassess evidence before continuing.');
      for (const row of expected) if (!ledger.acceptance.some((item) => item.criterion === row.criterion && item.clause === row.clause && item.scenario === row.scenario)) ledger.acceptance.push({ ...row, status: 'unverified', step: null, note: 'New amendment scenario awaits evidence.' });
      ledger.gate = null;
      await atomicWrite(ledgerPath, JSON.stringify(ledger, null, 2) + '\n');
      }
      delete journal.amendment_pending;
      await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
    }
    if (!planned && event.action === 'start') await checkPreparation(planPath, { checkFiles: status.completed === 0 && !journal.active_steps?.length });
    if (['inspect', 'start'].includes(event.action)) {
      if (status.completed) {
        if (!ledgerPath || !ticket) fail('Resume requires the verification ledger.');
        const evidence = JSON.parse(await readFile(ledgerPath, 'utf8'));
        validateVerification(evidence, { ticket, planVersion, plan, requireClauses });
        for (let n = 1; n <= status.completed; n += 1) if (!evidence.steps.some((step) => step.number === n)) fail(`Completed step ${n} has no evidence.`);
      }
      if (event.action === 'inspect') return { ...status, attempts: journal.attempts, diagnoses: journal.diagnoses ?? {}, stopped: journal.stopped,
        stop_detail: journal.stop_detail ?? null, stopped_at: journal.stopped_at ?? null, history: journal.history ?? [],
        active_steps: journal.active_steps ?? [], active_dispatch: journal.active_dispatch ?? null, started_at: journal.active_steps?.length ? journal.started_at : null, next: journal.stopped ? [] : nextBatch(steps, status.completed, event.parallel === true) };
    }
    if (event.action !== 'complete') {
      journal = mutateExecution(journal, event, steps, status.completed);
      await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
      await checkpointGuardrails(planPath, dashboardState, journal);
      if (event.action === 'start') {
        const ids = journal.active_steps;
        const subject = ids.length === 1 ? `step ${ids[0]}` : `steps ${ids.join(', ')}`;
        const activity = journal.activity_dispatch === event.id ? undefined : `Running ${subject} of ${status.total} — ${ids.map((id) => steps[id - 1].title).join('; ')}. ${status.completed} of ${status.total} steps verified complete.`;
        if (await checkpointExecutionActivity(planPath, dashboardState, activity, false, ids.length === 1 ? 'coding' : 'unclassified')) {
          journal.activity_dispatch = event.id;
          await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
        }
      } else if (event.action === 'begin-attempt' && journal.diagnoses?.[event.id]) {
        // The journal persists first; replay repairs a failed audit/render checkpoint.
        const dashboard = await executionDashboardState(planPath, dashboardState);
        const statePath = dashboardState || dashboard?.path;
        if (statePath) {
          const { step, attempt, diagnosis: d } = journal.diagnoses[event.id];
          await checkpointResult(statePath, {
            id: `fix-diagnosis-${digest(JSON.stringify([artifactResolve(planPath), journal.history?.length ?? 0, event.id]))}`,
            text: `Step ${step}, fix attempt ${attempt}: ${d.failure}; cause: ${d.cause}; next: ${d.next_change}; expected: ${d.expected_result}${d.prior_result ? `; previous result: ${d.prior_result}` : ''}`,
            reference: `${journalPath}#${event.id}; ${d.evidence}`,
          });
        }
      } else if (event.action === 'stop') {
        await checkpointExecutionActivity(planPath, dashboardState, `Execution stopped${journal.last_active_steps?.length ? ` at step ${journal.last_active_steps.join(', ')}` : ''}: ${journal.stopped}${journal.stop_detail ? ` — ${journal.stop_detail}` : ''}. ${status.completed} of ${status.total} steps verified complete.`, true);
      } else if (event.action === 'resolve-stop') {
        await checkpointExecutionActivity(planPath, dashboardState, `Execution stop resolved with user guidance. ${completedActivity(status.completed, status.total)}`, true);
      }
      return journal;
    }
    if (journal.stopped) fail(`Execution stopped: ${journal.stopped}.`);
    if (!ledgerPath || !ticket) fail('Step completion requires a verification ledger and ticket.');
    if (!Array.isArray(event.steps) || !event.steps.length) fail('Completion requires step evidence.');
    const ids = event.steps.map((step) => step.number);
    const receiptHash = digest(JSON.stringify(event.steps));
    const receipt = journal.receipts.find((item) => item.hash === receiptHash);
    const dashboard = await executionDashboardState(planPath, dashboardState);
    if (!waiving && !receipt && (dashboard?.state.fields.controller_version === '1' || journal.active_steps?.length) && JSON.stringify(journal.active_steps) !== JSON.stringify(ids)) fail('Start the exact step/batch before recording completion.');
    if (receipt && journal.active_steps?.length) fail('Completion receipt is older than the active dispatch.');
    let ledger;
    try { ledger = JSON.parse(await readFile(ledgerPath, 'utf8')); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      ledger = { version: planned ? 2 : 1, ticket, plan_version: planVersion, steps: [], gate: null,
        acceptance: traceability(plan, { requireClauses }).map((row) => ({ ...row, status: 'unverified', step: null, note: 'No evidence recorded yet.' })) };
    }
    if (!receipt) {
      const eligible = nextBatch(steps, status.completed, ids.length > 1);
      if (ids.length > eligible.length || ids.some((id, i) => id !== eligible[i])) fail('Completion is not the next eligible step/batch.');
      if (event.steps.some((step) => !step.checks?.length || step.checks.some((check) => check.result !== (check.type === 'exempt' ? 'exempt' : waiving && check.type === 'skipped' ? 'skipped' : 'pass')))) fail('Every batch member requires passing evidence; failed batches do not advance.');
      for (const step of event.steps) {
        const existing = ledger.steps.find((item) => item.number === step.number);
        if (existing && JSON.stringify(existing) !== JSON.stringify(step)) fail('Step already has different evidence.');
        if (!existing) ledger.steps.push(step);
      }
      ledger.steps.sort((a, b) => a.number - b.number);
      for (const item of ledger.acceptance) {
        const matches = (check) => check.subject === item.scenario && ['automated', 'manual'].includes(check.type) && (!item.clause || check.assertions?.some((assertion) => assertion.clause === item.clause));
        const step = event.steps.find((s) => s.checks.some(matches));
        if (step) { item.step = step.number; item.status = step.checks.find(matches).type; item.note = 'Recorded step evidence.'; }
        else if (waiving && event.steps[0].checks.some(check => check.subject === item.scenario) && item.status === 'unverified') item.note = event.steps[0].checks.find(check => check.subject === item.scenario).note;
      }
      validateVerification(ledger, { ticket, planVersion, plan, requireClauses });
      await atomicWrite(ledgerPath, JSON.stringify(ledger, null, 2) + '\n');
      journal.receipts.push({ hash: receiptHash, steps: ids, checkpointed: false });
      journal.active_steps = []; journal.active_dispatch = null;
      await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
    } else {
      validateVerification(ledger, { ticket, planVersion, plan, requireClauses });
      for (const step of event.steps) if (JSON.stringify(ledger.steps.find((saved) => saved.number === step.number)) !== JSON.stringify(step)) fail('Saved verification evidence changed.');
    }
    const through = ids.at(-1);
    if (status.completed < through) {
      if (status.completed !== ids[0] - 1) fail('Progress changed during completion recovery.');
      await updatePlan(planPath, ids.length === 1 ? 'complete-step' : 'complete-batch', ids.length === 1 ? { step: through, dashboardState } : { through, dashboardState });
    } else if (status.completed !== through) fail('Completion receipt is older than current Progress.');
    else await checkpointExecutionActivity(planPath, dashboardState, receipt?.checkpointed ? undefined : completedActivity(through, status.total));
    const savedReceipt = journal.receipts.find((item) => item.hash === receiptHash);
    if (!savedReceipt.checkpointed) {
      savedReceipt.checkpointed = true;
      await atomicWrite(journalPath, JSON.stringify(journal, null, 2) + '\n');
    }
    if (waiving) await checkpointExecutionActivity(planPath, dashboardState, `Manual verification skipped by explicit user decision; acceptance remains unverified. Run the automated completion gate before review.`, true);
    return { completed: through, ...(waiving ? { manual_verification: 'skipped', acceptance: 'unverified' } : {}), ledger: ledgerPath, replayed: Boolean(receipt) };
  });
}
cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--plan', '--input', '--ledger', '--ticket', '--plan-version', '--dashboard-state', '--require-clauses']);
  if (!o.plan) fail('--plan is required.');
  if (!['inspect', 'apply'].includes(o.command)) fail('Use inspect or apply.');
  if (o['require-clauses'] !== undefined && o['require-clauses'] !== '1') fail('--require-clauses must be 1.');
  const plan = await readFile(o.plan, 'utf8');
  if (!plannedPlan(plan)) planTestingScope(plan, { required: true });
  const event = o.command === 'inspect' ? { action: 'inspect' } : await jsonInput(o.input);
  return executionControl(o.plan, event, { ledgerPath: o.ledger, ticket: o.ticket, planVersion: Number(o['plan-version'] ?? 1), dashboardState: o['dashboard-state'], requireClauses: o['require-clauses'] === '1' });
});
