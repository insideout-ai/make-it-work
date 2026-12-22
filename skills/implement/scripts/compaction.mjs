// A manual, once-per-run boundary. Never claims to invoke /compact.
// Version 2 (new runs): one wait when refinement ends, before planning starts.
// Version 1 (runs saved with that marker): an offer before initial Write Tests.
import path from 'node:path';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { atomicWrite, digest, fail, within } from '../../../scripts/lib/artifacts.mjs';
import { resolveArtifactOutput } from '../../../scripts/artifact-output.mjs';
import { pendingInputs } from './pending-input.mjs';
import { planHash } from '../../../scripts/lib/plan.mjs';
import { captureUsage } from '../../../scripts/usage.mjs';

const planningPause = f => f.compaction_version === '2';
// Version 2 stays 'pending' until the controller decides it at the refinement boundary:
// 'due' when a present user leaves refinement for planning, 'skipped' otherwise.
export const compactionRequired = f => planningPause(f)
  ? f.phase === 'plan' && ['due', 'awaiting-continuation'].includes(f.compaction_checkpoint)
  : f.compaction_version === '1' && f.phase === 'write-tests'
    && !['declined', 'continued', 'skipped', 'cancelled'].includes(f.compaction_checkpoint);

// Called when a transition changes the phase. Decides the version 2 pause once.
export function decidePlanningPause(f, before, audit = []) {
  if (!planningPause(f) || f.compaction_checkpoint !== 'pending' || f.phase !== 'plan' || before.phase === 'plan') return;
  const refined = ['close-the-gaps', 'spec-approval'].includes(before.phase) && audit.some(row => row.to === 'close-the-gaps');
  f.compaction_checkpoint = refined && before.autonomy !== 'autopilot' ? 'due' : 'skipped';
}

function question(id, question, choices, recovery) {
  return { id, kind: 'compaction', question, choices, continuation: { event: 'resume-stage' },
    binding: { kind: 'artifact', path: recovery, strict: true } };
}

async function contextSummary(statePath) {
  const usage = await captureUsage(path.dirname(statePath));
  if (usage?.context_percent == null || !Number.isFinite(Date.parse(usage.captured_at))) return 'Context usage unavailable.';
  const capacity = usage.context_capacity > 0 ? ` · ${usage.context_capacity.toLocaleString('en-US')}-token capacity` : '';
  return `Latest recorded context: ${usage.context_percent}% used${capacity} · captured at ${new Date(usage.captured_at).toISOString()}.`;
}

export async function prepareCompaction(root, statePath, f, input) {
  // Version 2 eligibility was settled at the boundary, from the mode the user refined in.
  if (!planningPause(f) && f.autonomy === 'autopilot') { f.compaction_checkpoint = 'skipped'; return null; }
  const notes = input.notes ?? '';
  if (typeof notes !== 'string' || notes.length > 4000) fail('Compaction notes must be at most 4,000 characters; reference longer decisions in saved artifacts.');
  const context = await contextSummary(statePath);
  const output = await resolveArtifactOutput({ root, directory: path.relative(root, path.dirname(statePath)), name: `${f.ticket}-compaction.json` });
  if (planningPause(f)) {
    const recovery = { version: 2, runId: f.start_time, ticket: f.ticket, state: statePath,
      next: 'plan', mode: f.mode, spec: f.spec, spec_hash: f.spec_hash, workspace_snapshot: f.workspace_snapshot,
      autonomy: f.autonomy, queued_autonomy: f.queued_autonomy, ticket_publication: f.ticket_publication, notes,
      instruction: 'Read the authoritative state first. Validate repository and accepted spec revisions, reload standing rules, applicable project guidance and the Planning guide. Preserve approvals, permissions, refinement decisions and autonomy; never accept drift automatically. No plan, tests or implementation exist at this checkpoint.' };
    await atomicWrite(output.file, JSON.stringify(recovery, null, 2) + '\n');
    f.compaction_recovery = output.relative;
    f.compaction_checkpoint = 'awaiting-continuation';
    return question(`${input.id}:continue`, `${context} Refinement is complete and saved. Run the displayed /compact command, then say continue to start planning.`,
      [{ id: 'continue', label: 'Continue' }], output.relative);
  }
  const recovery = { version: 1, runId: f.start_time, ticket: f.ticket, state: statePath,
    next: 'write-tests', plan_version: f.plan_version, spec: f.spec, spec_hash: f.spec_hash,
    plan: f.plan, plan_hash: f.plan_hash, workspace_snapshot: f.workspace_snapshot,
    autonomy: f.autonomy, queued_autonomy: f.queued_autonomy, testing_readiness: f.testing_readiness,
    ticket_publication: f.ticket_publication, notes,
    instruction: 'Read the authoritative state first. Validate repository and accepted artifact revisions, reload standing rules, applicable project guidance and Write Tests integration. Preserve approvals, permissions, readiness decisions and queued autonomy; never accept drift automatically. No tests or implementation have been verified by this checkpoint.' };
  await atomicWrite(output.file, JSON.stringify(recovery, null, 2) + '\n');
  f.compaction_recovery = output.relative;
  f.compaction_checkpoint = 'offered';
  return question(`${input.id}:compact`, `${context} Planning is complete and saved. Compact before implementation?`,
    [{ id: 'compact', label: 'Compact first (Recommended)' }, { id: 'continue', label: 'Continue' }], output.relative);
}

export async function checkCompactionRecovery(root, statePath, f) {
  const saved = JSON.parse(await readFile(await within(root, f.compaction_recovery), 'utf8'));
  if (planningPause(f)) {
    if (saved.version !== 2 || saved.runId !== f.start_time || saved.state !== statePath || saved.ticket !== f.ticket
        || saved.next !== 'plan' || saved.workspace_snapshot !== f.workspace_snapshot) fail('Compaction recovery does not match this run; follow existing resume/revalidation rules.');
    const hash = digest(await readFile(await within(root, f.spec), 'utf8'));
    if (saved.spec !== f.spec || saved.spec_hash !== f.spec_hash || hash !== saved.spec_hash) fail('spec changed since compaction checkpoint; revalidate before continuation.');
    return saved;
  }
  if (saved.version !== 1 || saved.runId !== f.start_time || saved.state !== statePath || saved.ticket !== f.ticket
      || saved.plan_version !== f.plan_version || saved.workspace_snapshot !== f.workspace_snapshot) fail('Compaction recovery does not match this run; follow existing resume/revalidation rules.');
  for (const name of ['spec', 'plan']) {
    const content = await readFile(await within(root, f[name]), 'utf8');
    const hash = name === 'plan' ? planHash(content) : digest(content);
    if (saved[name] !== f[name] || saved[`${name}_hash`] !== f[`${name}_hash`] || hash !== saved[`${name}_hash`]) fail(`${name} changed since compaction checkpoint; revalidate before continuation.`);
  }
  if (saved.testing_readiness !== f.testing_readiness) fail('Readiness changed since compaction checkpoint.');
  return saved;
}

export function resolveCompaction(f, answer, id) {
  if (planningPause(f)) {
    if (f.phase !== 'plan' || f.compaction_checkpoint !== 'awaiting-continuation' || answer !== 'continue') fail('No compaction continuation is pending.');
    f.compaction_checkpoint = 'continued'; // User continuation, not proof of compaction.
    return null;
  }
  if (f.phase !== 'write-tests' || f.compaction_version !== '1') fail('Compaction continuation is not active.');
  if (f.compaction_checkpoint === 'offered') {
    if (answer === 'continue') { f.compaction_checkpoint = 'declined'; return null; }
    if (answer !== 'compact') fail('Choose compact or continue.');
    f.compaction_checkpoint = 'awaiting-continuation';
    return question(`${id}:continue`, 'Progress is saved. Run the displayed /compact command, then say continue to resume at Write Tests.',
      [{ id: 'continue', label: 'Continue' }], f.compaction_recovery);
  }
  if (f.compaction_checkpoint !== 'awaiting-continuation' || answer !== 'continue') fail('No compaction continuation is pending.');
  f.compaction_checkpoint = 'continued'; // User continuation, not proof of compaction.
  return null;
}

export function compactionAction(f, statePath) {
  if (!compactionRequired(f) || pendingInputs(f).some(record => record.blocking && record.kind !== 'compaction')) return {};
  const recovery = f.compaction_recovery && f.compaction_recovery !== 'none'
    ? path.resolve(path.dirname(statePath), path.basename(f.compaction_recovery)) : null;
  if (planningPause(f)) return { next_action: { type: 'compaction', checkpoint: f.compaction_checkpoint, state: path.resolve(statePath), runId: f.start_time,
    ...(recovery ? { recovery } : {}),
    ...(recovery && f.compaction_checkpoint === 'awaiting-continuation' ? { compact_command: `/compact Preserve the current Implement run: state ${JSON.stringify(statePath)}; recovery ${JSON.stringify(recovery)}. Next phase: Planning. Preserve decisions, permissions and accepted artifact references; reload their authoritative files on continuation.`,
      resume_invocation: `/make-it-work:implement ${f.ticket}` } : {}),
    instruction: f.compaction_checkpoint === 'due'
      ? 'Refinement is finished. Now, before any planning work, apply compaction-checkpoint with concise notes for decisions not already saved. Do not read the planning guides, start readiness or dispatch workers yet.'
      : 'Display compact_command as a copyable line, with the recovery link and the resume invocation. Say the user can run it and then say continue, or just say continue to go on without compacting. End the turn and wait; do not ask a question, and do not infer that compaction occurred.' } };
  return { next_action: { type: 'compaction', checkpoint: f.compaction_checkpoint, state: path.resolve(statePath), runId: f.start_time,
    ...(recovery ? { recovery } : {}),
    ...(recovery && f.compaction_checkpoint === 'awaiting-continuation' ? { compact_command: `/compact Preserve the current Implement run: state ${JSON.stringify(statePath)}; recovery ${JSON.stringify(recovery)}. Next phase: Write Tests. Preserve decisions, permissions and accepted artifact references; reload their authoritative files on continuation.`,
      resume_invocation: `/make-it-work:implement ${f.ticket}` } : {}),
    instruction: f.compaction_checkpoint === 'pending'
      ? 'Finish applicable accepted-plan publication, then apply compaction-checkpoint with concise notes for decisions not already saved. Do not authorize or dispatch Write Tests yet.'
      : f.compaction_checkpoint === 'offered' ? 'Call AskUserQuestion with the full saved pending question and both choices (single-select), then resolve-input with the actual answer. Do not display the manual compaction command before Compact first is selected. Only after an actual question-tool failure, explain the failure and show the full saved question and both choices in chat; keep that request pending.'
        : 'Display compact_command and the resume invocation. Wait for the user to say continue; do not infer that compaction occurred.' } };
}

// Uses native launch/inventory evidence reconciled by the existing hook runtime.
export function compactionHold(input, fields, { agents = [], tasks = [] } = {}) {
  if (!compactionRequired(fields)) return null;
  if (planningPause(fields)) {
    if (input.tool_name === 'Agent') return 'Complete the saved compaction checkpoint before dispatching planning work.';
    if (input.tool_name === 'Bash' && /--planning-activity\b/.test(input.tool_input?.command ?? '')) return 'Complete the saved compaction checkpoint before planning: apply compaction-checkpoint, show its command and wait for the user to continue.';
  } else
  if (input.tool_name === 'Agent') return 'Complete the saved compaction checkpoint before dispatching test preparation.';
  if (input.tool_name === 'Bash' && /\bcompaction-checkpoint\b/.test(input.tool_input?.command ?? '') && (agents.length || tasks.length)) return 'Wait for all prior workers and background tasks before saving the compaction checkpoint. Refresh the native agent/task inventory to reconcile stale launch evidence.';
  return null;
}
