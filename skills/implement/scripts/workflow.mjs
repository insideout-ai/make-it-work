#!/usr/bin/env node
import { captureTestMapBaseline, testMapContext, checkTestMapWrites } from './test-map-policy.mjs';
import { assessedMode, plannedRun } from '../../../scripts/lib/planned.mjs';
import { artifactDirectory } from '../../../scripts/lib/artifacts.mjs';
import { epicLaunchMetadata } from './epic-reporting.mjs';
import { IMPLEMENT_DIRECTORIES, implementOutputDirectories, implementReportDirectory } from '../../../scripts/lib/implement-layout.mjs';
import { planTestingScope, assertStateTestingScope, validateScopeDecision } from '../../../scripts/lib/testing-scope.mjs';
import { prepareCompaction, resolveCompaction, checkCompactionRecovery, compactionRequired, compactionAction, decidePlanningPause } from './compaction.mjs';
import { closeActivityTiming } from './activity-timing.mjs';
import { captureUsage } from '../../../scripts/usage.mjs';
import { ensureArtifactIgnored } from '../../../scripts/lib/artifact-git.mjs';
import { updateLog } from '../../../scripts/decision-log.mjs';
import { artifactJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { mkdir, readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat, readdir, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { args, atomicWrite, cli, digest, fail, jsonInput, requireText, withLock, within } from '../../../scripts/lib/artifacts.mjs';
import { parseState, generateDashboard, parsePlanStatus } from './render-status.mjs';
import { decideNext, validateArtifacts } from './handoff.mjs';
import { approve as approveFinalPackage, checkFinalPackage } from './final-package.mjs';
import { contextInventory } from '../../../scripts/context-inventory.mjs';
import { checkTestingReadiness } from './testing-readiness.mjs';
import { checkPreparation, validatePreparation } from '../../write-the-tests/scripts/preparation.mjs';
import { testingPolicy } from './testing-policy.mjs';
import { collectTestingSummary } from './testing-summary.mjs';
import { createPendingInput, pendingAnswer, pendingInputs } from './pending-input.mjs';
import { resolveDecision } from '../../../scripts/autonomy-policy.mjs';
import { coverageSummary } from '../../../scripts/lib/test-coverage.mjs';
import { planHash, parseSteps } from '../../../scripts/lib/plan.mjs';
import { approvedScope, readScope } from './workspace-scope.mjs';
import { checkSessionRepositories } from '../../../scripts/lib/session-workspace.mjs';
import { assertNoPendingRename } from './branch-rename-guard.mjs';
import { validateRenameHistory } from './branch-rename.mjs';
import { inspectLightweightFix } from './lightweight-fix.mjs';
import { saveInitializationRecord } from './startup-initialization.mjs';
export { planHash } from '../../../scripts/lib/plan.mjs';

import { snapshot } from '../../../scripts/lib/repo-state.mjs';
import { normalizeBaseInput } from '../../../scripts/lib/base-ref.mjs';
import { checkReviewScope } from './review-scope.mjs';
import { implementationBaseline, acceptBranchBaseline, freezeTestRecovery, reviseTestRecovery } from './implementation-guard.mjs';
import { captureReviewRepos, reviewBaselineEvidence } from './review-baseline.mjs';
import { checkRefinementWorkerHandoff } from './refinement-worker.mjs';
import { feedbackAction } from './feedback-handoff.mjs';
import { postImplementAction } from './post-implement.mjs';
import { assessContextMaintenance, checkContextMaintenance } from './context-maintenance.mjs';
import { reviewRequirements } from './review-checks.mjs';
import { assessRepoImpact, checkRepoImpact, checkImpactUpdate, checkCommandReplan, impactEnabled, impactDefinition, impactSummary, validateImpactPolicy, validateImpactGate, planImpact } from './repo-impact.mjs';
import { manualWaiver } from './manual-waiver.mjs';
import { assessmentPolicy, newAssessmentPolicy, captureInitialRisk } from '../../../scripts/lib/change-assessment-policy.mjs';
import { inheritedTestEntries, readTestRecovery, fileImage } from './planning-tests.mjs';
import { updatePlan } from '../../execute/scripts/plan-status.mjs';
export { snapshot } from '../../../scripts/lib/repo-state.mjs';
function setFields(markdown, fields) {
  return markdown.replace(/(^# Workflow state[^\n]*\n\s*```[^\n]*\n)[\s\S]*?(\n```)/m,
    (_match, begin, end) => begin + Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join('\n') + end);
}
function appendItems(markdown, heading, additions) {
  if (!additions?.length) return markdown;
  const regex = new RegExp(`(^## ${heading}\\s*\\n)([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, 'm');
  return markdown.replace(regex, (_match, title, body) => {
    const rows = body.trim() === 'None' ? [] : body.trim().split('\n').filter(Boolean);
    return `${title}\n${[...new Set([...rows, ...additions.map((item) => `- ${requireText(item, heading)}`)])].join('\n')}\n\n`;
  });
}
function explicit(input) {
  if (input.source !== 'user' || !['question', 'chat'].includes(input.via)) fail('This event requires an explicit user decision.');
}
const adaptive = (f) => f.adaptive_version === '1';
const nextAutonomy = (f) => f.queued_autonomy && f.queued_autonomy !== 'none' ? f.queued_autonomy : f.autonomy;
// Adaptive runs leave spec acceptance for the phase their assessed mode selects.
function afterSpec(f) {
  if (!adaptive(f)) return 'plan';
  if (f.mode === 'none') fail('Risk assessment required before leaving spec acceptance.');
  return f.mode === 'lightweight' ? 'lightweight' : 'plan';
}
function startFix(f) {
  if (Number(f.fix_cycle) >= 3) fail('Fix round limit reached.');
  f.fix_cycle = String(Number(f.fix_cycle) + 1);
}
function reviewChangedScope(f, input) {
  f.phase = 'review'; f.review = 'not-started';
  if (Number(f.review_cycle) >= 4) {
    f.status = 'Stopped'; f.pause_reason = 'Review limit reached while aligning final delivery scope.';
    return f.pause_reason;
  }
  if (input.command_facts_changed === true) return 'Captured validation evidence changed after review; prepare and independently review the current facts and delivery scope before packaging. Do not rerun commands just to repair reporting.';
  if (input.verification_sources_changed === true) return 'Recorded verification evidence changed after review; independently review the current evidence before packaging.';
  return 'Delivery scope changed after review; independently review the final delivery diff before packaging.';
}
function escalate(f, input, reason) {
  if (!adaptive(f) || f.mode !== 'lightweight' || f.escalations !== '0') fail('Escalation needs a Lightweight run with no prior escalation.');
  let mode = assessedMode(f, 'medium');
  if (input.mode === 'tdd') { explicit(input); mode = 'tdd'; f.mode_source = 'user'; }
  Object.assign(f, { phase: 'plan', mode, escalations: '1', review_cycle: '0', fix_cycle: '0', review: 'not-started',
    fix_plan_round_steps: 'none', fix_plan_dispatch: 'none' });
  if (plannedRun(f) && f.testing_scope_source === 'autopilot') Object.assign(f, { testing_scope: 'none', testing_scope_source: 'none', testing_scope_via: 'none' });
  if (input.risk !== undefined) {
    if (!['medium', 'high'].includes(input.risk)) fail('An escalated risk must be medium or high.');
    f.risk = input.risk;
  }
  if (input.rationale !== undefined) f.risk_rationale = oneLine(input.rationale, 'Risk rationale');
  const text = requireText(reason, 'Escalation reason');
  return text.startsWith('Escalation:') ? text : `Escalation: ${text}`;
}
function oneLine(value, label) {
  const text = requireText(value, label);
  if (/[\r\n]/.test(text)) fail(`${label} must be one line.`);
  return text;
}

function selectMode(f, input) {
  if (!adaptive(f)) fail('Run modes need adaptive_version: 1.');
  if (pendingInputs(f).some(record => record.blocking && record.kind === 'approval')) fail('Resolve the saved approval choice with resolve-input before changing mode.');
  if (!['low', 'medium', 'high'].includes(input.risk)) fail('Invalid risk.');
  if (!['lightweight', 'planned', 'tdd'].includes(input.mode)) fail('Invalid mode.');
  if (input.mode === 'planned' && f.planned_version !== '1') fail('Start a fresh run for Planned execution.');
  if (input.source === 'user') {
    if (!['question', 'chat', 'flag'].includes(input.via)) fail('This event requires an explicit user decision.');
  } else if (input.source !== 'assessed') fail('Mode source must be assessed or user.');
  if (input.source === 'assessed' && input.mode !== assessedMode(f, input.risk)) fail('An assessed mode must follow its risk level.');
  if (f.mode_source === 'user' && input.source === 'assessed' && f.mode !== 'none') {
    Object.assign(f, { risk: input.risk, risk_rationale: oneLine(input.rationale, 'Risk rationale') });
    return `Implementation mode: ${f.mode} (${f.risk} risk, ${f.mode_source}) — ${f.risk_rationale}`;
  }
  if ((f.mode === 'planned' || input.mode === 'planned') && !['context-check', 'close-the-gaps', 'spec-approval'].includes(f.phase) && f.mode !== input.mode) fail('Changing a started Planned route requires a fresh run.');
  if (f.mode === 'tdd' && input.mode === 'lightweight' && input.source !== 'user') fail('Only the user can downgrade a run to Lightweight.');
  const started = !['context-check', 'close-the-gaps', 'spec-approval'].includes(f.phase);
  if (f.mode === 'tdd' && input.mode === 'lightweight' && started) fail('Cannot switch this started TDD run to Lightweight. Resume its existing verification route, or explicitly start a new Lightweight run reusing the spec and code. No mode or phase was changed.');
  if (f.mode === 'lightweight' && input.mode === 'tdd' && started) fail('Use escalate to move a started Lightweight run to TDD.');
  Object.assign(f, { risk: input.risk, mode: input.mode, mode_source: input.source, risk_rationale: oneLine(input.rationale, 'Risk rationale') });
  if (plannedRun(f) && f.testing_scope_source === 'autopilot') Object.assign(f, { testing_scope: 'none', testing_scope_source: 'none', testing_scope_via: 'none' });
  return `Implementation mode: ${f.mode} (${f.risk} risk, ${f.mode_source}) — ${f.risk_rationale}`;
}

function approvalMode(f, input, mode) {
  explicit(input);
  if (f.phase !== 'spec-approval') fail('Mode choices require specification approval.');
  return selectMode(f, { ...input, risk: f.risk, mode,
    rationale: `${f.risk_rationale}; user selected ${mode} at specification approval` });
}

export function transition(state, input, handoff = null, routeOptions = {}) {
  const before = state.fields;
  const f = { ...before };
  if (['Paused', 'Stopped'].includes(f.status) && !['scope-update', 'await-input', 'input-answered', 'autonomy', 'mode', 'resume', 'accept-workspace', 'stop', 'pause', 'waive-manual-verification', 'request-change-assessment'].includes(input.event)) fail('Resume the saved run before transitioning it.');
  let reason = input.reason || input.event;
  let action;
  if (input.event === 'handoff') {
    if (before.status !== 'In Progress') fail('Resume the run before applying a handoff.');
    if (!handoff) fail('Handoff required.');
    if (input.choice !== undefined) explicit(input);
    action = decideNext(state, handoff, { ...routeOptions, choice: input.choice, ...(input.escalate ? { escalate: input.escalate } : {}) });
    if (action.action === 'triage') return { pending: action };
    if (action.action === 'ask') return { fields: f, reason: action.reason, pending: action };
    reason = action.reason;
    if (handoff.status === 'done') {
      if (handoff.stage === 'gaps' && handoff.outcome === 'SPEC_SAVED') f.spec = handoff.artifacts.spec;
      if (handoff.stage === 'plan') {
        f.plan = handoff.artifacts.plan;
        if (handoff.data.mode === 'amend' && action.operation !== 'replan') {
          const count = handoff.data.steps_added;
          f.fix_plan_round_steps = count ? String(count) : 'none';
          // A single step has no peer. Inline execution has no concurrency primitive.
          // Preserve any explicit multi-step subagent choice for the dispatch procedure.
          if (action.action === 'phase' && (count === 1 || (count > 1 && before.execution_mode === 'inline'))) {
            f.fix_plan_dispatch = 'sequential';
          }
          if (count) { if (Number(f.fix_cycle) >= 3) fail('Fix round limit reached.'); f.fix_cycle = String(Number(f.fix_cycle) + 1); }
        }
      }
      if (handoff.stage === 'tests') {
        f.test_preparation = handoff.artifacts.preparation;
        f.test_preparation_report = handoff.artifacts.report;
      }
      if (handoff.stage === 'execute') {
        f.execution = { PASSED: 'passed', VERIFIED_MANUALLY: 'verified-manually', GUARDRAIL: 'guardrail', RETRY_LIMIT: 'retry-limit', GATE_FAILED: 'gate-failed', GATE_NO_RESULT: 'gate-no-result', EXECUTE_STOPPED: 'stopped' }[handoff.outcome];
        f.gate = handoff.data.gate;
        f.execute_report = handoff.artifacts.report;
      }
      if (handoff.stage === 'implement') f.implementation_report = handoff.artifacts.report;
      if (handoff.stage === 'review') f.review = { CLEAN: 'clean', FIX_REQUIRED: 'fix-required', REPLAN_REQUIRED: 'replan-required', HUMAN_DECISION: 'human-decision' }[handoff.outcome];
      const updated = handoff.data.context_updated ?? [];
      const previous = f.context_updated === 'none' ? [] : f.context_updated.split(', ');
      if (updated.length) f.context_updated = [...new Set([...previous, ...updated])].join(', ');
    }
    if (action.operation === 'manual-walkthrough' && input.manual_evidence_complete !== true) fail('Manual walkthrough must be performed before advancing.');
    if (action.operation === 'replan') {
      if (Number(f.replans_used) >= 2) fail('Replan limit reached.');
      f.replans_used = String(Number(f.replans_used) + 1);
      f.plan_version = String(Number(f.plan_version) + 1);
      Object.assign(f, { review_cycle: '0', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none', execution: 'not-started', review: 'not-started', execution_mode: 'none', inline_pause_mode: 'none' });
      if (input.validated_replan_assessment) {
        f.impact_previous_plan = before.plan;
        f.impact_change_reason = 'Approved testing-command correction.';
        Object.assign(f, { plan: 'none', plan_hash: 'none', testing_readiness: 'none', test_preparation: 'none', test_preparation_report: 'none', gate: 'none' });
      }
    }
    if (action.operation === 'fix') startFix(f);
    if (action.operation === 'escalate') reason = escalate(f, input, action.reason);
    if (action.action === 'phase') f.phase = action.phase;
    if (handoff.stage === 'gaps' && handoff.outcome === 'SPEC_SAVED' && f.spec_revision_pending === 'true' && action.action === 'phase') f.phase = 'spec-approval';
    if (action.action === 'stop') { f.status = 'Stopped'; f.pause_reason = reason; }
    if (action.action === 'pause') { f.status = 'Paused'; f.pause_reason = action.pause_reason; }
  } else if (input.event === 'repo-impact') {
    if (!impactEnabled(f) || f.status !== 'In Progress' || !(['plan', 'fix-plan', 'lightweight', 'review', 'final-sync', 'spec-approval'].includes(f.phase) || f.phase === 'execute' && input.validated_impact_update) || !input.validated_impact) fail('Impact assessment requires active planning/reconciliation and controller validation.');
    if (input.impact_definition_changed && !input.validated_impact_update && f.plan !== 'none') {
      if (Number(f.replans_used) >= 2) fail('Replan limit reached while revising repository impact.');
      f.impact_previous_plan = f.plan; f.impact_change_reason = 'Repository impact or required verification changed.';
      f.replans_used = String(Number(f.replans_used) + 1);
      f.plan_version = String(Number(f.plan_version) + 1);
      Object.assign(f, { phase: 'plan', execution_mode: 'none', inline_pause_mode: 'none', plan: 'none', plan_hash: 'none', testing_readiness: 'none', execution: 'not-started', review: 'not-started', review_cycle: '0', fix_cycle: '0', test_preparation: 'none', test_preparation_report: 'none' });
    }
    if (input.impact_definition_changed && !input.validated_impact_update && f.mode === 'lightweight' && ['review', 'final-sync'].includes(f.phase)) {
      if (Number(f.review_cycle) >= 4) fail('Review limit reached while revising repository impact.');
      if (f.phase === 'review') f.review_cycle = String(Number(f.review_cycle) + 1);
      f.phase = 'review'; f.review = 'not-started';
    }
    reason = input.validated_impact_update
      ? `Repository impact ${input.update}; completed progress retained. Refresh affected evidence before dependent work.`
      : 'Repository impact assessed; context-only repos require no setup or verification.';
  } else if (input.event === 'context-ready') {
    if (f.phase !== 'context-check' || f.status !== 'In Progress') fail('Context check is not active.');
    f.phase = input.reuse_spec ? 'plan' : 'close-the-gaps';
    if (input.reuse_spec) {
      explicit(input);
      f.spec = requireText(input.spec, 'Accepted spec path');
      if (input.plan) f.plan = requireText(input.plan, 'Accepted plan path');
      if (adaptive(f) && input.plan && f.mode !== 'tdd') fail('A reused plan requires mode: tdd.');
      if (adaptive(f) && !input.plan) f.phase = nextAutonomy(f) === 'guided' ? (afterSpec(f), 'spec-approval') : afterSpec(f);
    }
  } else if (input.event === 'spec-review') {
    if (!['lightweight', 'planned'].includes(f.mode)) fail('Switch to TDD and review requires Lightweight or Planned specification approval.');
    reason = approvalMode(f, input, 'tdd');
    Object.assign(f, { phase: 'close-the-gaps', status: 'In Progress', pause_reason: 'none', spec_revision_pending: 'true' });
    reason += '; review the current candidate before a fresh explicit specification approval.';
  } else if (['approve', 'approve-with-lightweight', 'redo', 'skip-approval'].includes(input.event)) {
    if (!['spec-approval', 'plan-approval'].includes(f.phase)) fail('No spec/plan approval is pending.');
    if (input.event === 'skip-approval') { if (f.autonomy === 'guided' || f.spec_revision_pending === 'true') fail('Required spec/plan approval cannot be skipped.'); }
    else explicit(input);
    if (input.event === 'approve-with-lightweight') {
      if (f.mode !== 'tdd') fail('Approve with Lightweight requires TDD specification approval.');
      reason = approvalMode(f, input, 'lightweight');
    }
    if (f.phase === 'spec-approval' && ['approve', 'approve-with-lightweight'].includes(input.event) && f.spec_revision_pending === 'true') f.spec_revision_pending = 'false';
    f.phase = input.event === 'redo' ? (f.phase === 'spec-approval' ? 'close-the-gaps' : 'plan') : (f.phase === 'spec-approval' ? afterSpec(f) : !plannedRun(f) && f.test_writing_version === '1' ? 'write-tests' : 'execute');
  } else if (input.event === 'compaction-checkpoint') {
    if (f.compaction_version === '2') {
      if (f.phase !== 'plan' || f.status !== 'In Progress' || f.compaction_checkpoint !== 'due') fail('Compaction checkpoint requires the start of planning, right after refinement, in a run whose pause is due.');
    } else if (f.compaction_version !== '1' || f.phase !== 'write-tests' || f.mode !== 'tdd' || f.status !== 'In Progress' || f.compaction_checkpoint !== 'pending') fail('Compaction checkpoint requires the first active TDD Write Tests boundary.');
    if (pendingInputs(f).some(record => record.blocking)) fail('Resolve pending input before compaction.');
  } else if (input.event === 'preparation-saved') {
    if (f.phase !== 'write-tests' || f.test_writing_version !== '1' || f.status !== 'In Progress') fail('Preparation evidence requires active Write Tests.');
    f.test_preparation = requireText(input.preparation, 'Preparation artifact');
    f.test_preparation_report = requireText(input.report, 'Preparation report');
    reason = `Test preparation ${input.preparation_status}: ${input.report}${input.coverage_note ? `; Test coverage: ${input.coverage_note}` : ''}`;
  } else if (input.event === 'review-context') {
    if (f.phase !== 'review' || f.status !== 'In Progress') fail('Review context preparation requires active Review.');
    if (!Array.isArray(input.context_updated)) fail('context_updated must be an array of paths.');
    const paths = input.context_updated.map(file => oneLine(file, 'Context path'));
    if (paths.some(file => /, /.test(file))) fail('Context paths cannot contain the field separator ", ".');
    const previous = !f.context_updated || f.context_updated === 'none' ? [] : f.context_updated.split(', ');
    f.context_updated = [...new Set([...previous, ...paths])].join(', ') || 'none';
    if (f.review_context_version === '2') f.test_map_maintenance = JSON.stringify(input.test_map_maintenance);
    if (f.review_checks_version === '1') f.review_requirements = JSON.stringify(input.review_requirements);
    reason = `Context ready for code review — round ${f.review_cycle}.`;
  } else if (input.event === 'sync-complete') {
    if (f.phase !== 'final-sync' || f.review !== 'clean') fail('Final sync requires a clean review.');
    if (input.context_updated !== undefined) {
      if (!Array.isArray(input.context_updated)) fail('context_updated must be an array of paths.');
      const updated = input.context_updated.map((file) => oneLine(file, 'Context path'));
      if (updated.some((file) => /, /.test(file))) fail('Context paths cannot contain the field separator ", ".');
      const previous = !f.context_updated || f.context_updated === 'none' ? [] : f.context_updated.split(', ');
      f.context_updated = [...new Set([...previous, ...updated])].join(', ') || 'none';
    }
    if (f.review_scope_version === '1' && typeof input.delivery_scope_changed !== 'boolean') fail('Final sync requires a delivery-scope coverage check.');
    if (f.review_scope_version === '1' && input.delivery_scope_changed) {
      reason = reviewChangedScope(f, input);
    } else {
      f.phase = f.final_package_version === '1' ? 'final-approval' : 'complete';
      if (f.phase === 'complete') f.status = 'Complete';
    }
  } else if (input.event === 'refresh-review') {
    if (f.review_scope_version !== '1' || !['final-sync', 'final-approval'].includes(f.phase) || f.status !== 'In Progress') fail('Refresh review requires an active finalization phase with delivery-scope checks.');
    if (input.delivery_scope_changed !== true) fail('Delivery scope is already reviewed; no review refresh is needed.');
    reason = reviewChangedScope(f, input);
  } else if (input.event === 'complete') {
    if (f.phase !== 'final-approval' || f.review !== 'clean') fail('Completion requires final approval and clean review.');
    f.phase = 'complete'; f.status = 'Complete';
  } else if (input.event === 'request-change-assessment') {
    if (f.status === 'Complete') fail('Completed packages are historical; request a separate assessment.');
    if (input.source !== 'user' || !['chat', 'question', 'flag'].includes(input.via)) fail('Full assessment requires an explicit user request.');
    const policy = assessmentPolicy(f);
    if (!policy) fail('This saved run retains its existing assessment policy.');
    f.change_assessment_policy = JSON.stringify({ ...policy, full_requested: true });
    reason = `Decision: Full post-change assessment requested; source: user; via: ${input.via}`;
  } else if (input.event === 'execution-mode') {
    if (f.phase !== 'execute' || f.status !== 'In Progress') fail('Execution mode requires active Execute.');
    if (!['inline', 'subagent-driven'].includes(input.mode)) fail('Invalid execution mode.');
    if (input.source === 'policy') {
      if (f.autonomy === 'guided' || input.via !== 'policy' || input.mode !== 'subagent-driven') fail('Only the recommended autonomous execution mode may be selected by policy.');
    } else explicit(input);
    const pauseMode = input.mode === 'inline' ? input.pause_mode : 'none';
    if (input.mode === 'inline' && !['stop-after-each-step', 'run-straight-through'].includes(pauseMode)) fail('Inline execution requires a pause mode.');
    if (f.execution_mode && f.execution_mode !== 'none' && (f.execution_mode !== input.mode || f.inline_pause_mode !== pauseMode)) fail('Execution mode is already chosen for this plan version.');
    f.execution_mode = input.mode; f.inline_pause_mode = pauseMode;
    reason = `Decision: Execution mode ${input.mode}; pause mode: ${pauseMode}; source: ${input.source}; via: ${input.via}`;
  } else if (input.event === 'waive-manual-verification') {
    explicit(input);
    if (f.phase !== 'execute' || f.status === 'Complete' || pendingInputs(f).some(record => record.blocking)) fail('Manual waiver requires Execute without a pending blocking input.');
    if (!input.validated_waiver) fail('Validate the plan and manual scenarios through the controller before recording a waiver.');
    if (['gate-failed', 'guardrail', 'retry-limit'].includes(f.execution)) fail('Manual waiver cannot waive a failed gate or correctness stop.');
    f.manual_verification_waiver = JSON.stringify(input.validated_waiver);
    f.status = 'In Progress'; f.pause_reason = 'none';
    reason = `Decision: Manual verification waived for ${input.validated_waiver.scenarios.join(', ')}; acceptance remains unverified; source: user; via: ${input.via}; reason: ${input.reason}`;
  } else if (input.event === 'testing-scope') {
    if (f.testing_scope_version !== '1') fail('Start a fresh run with this plugin version.');
    if (f.mode !== 'tdd' || !['context-check', 'close-the-gaps', 'spec-approval', 'plan', 'fix-plan'].includes(f.phase)) fail('Resolve testing scope when entering TDD; later changes require returning to planning.');
    validateScopeDecision(input);
    if (f.testing_scope !== 'none' && input.source !== 'user') fail('Preserve the saved testing scope; automatic defaults cannot replace it.');
    if (input.source !== 'user' && (f.autonomy !== 'autopilot' || input.source !== 'autopilot')) fail('Interactive testing scope requires an explicit answer.');
    Object.assign(f, { testing_scope: input.mode, testing_scope_source: input.source, testing_scope_via: input.via });
    if (before.testing_scope !== input.mode && before.testing_scope !== 'none') Object.assign(f, { plan_hash: 'none', test_preparation: 'none', test_preparation_report: 'none' });
    reason = `Decision: Testing scope — ${input.mode}; source: ${input.source}; via: ${input.via}; scope: ${f.ticket} run; reason: ${oneLine(input.reason, 'Testing scope reason')}`;
  } else if (input.event === 'mode') {
    reason = selectMode(f, input);
  } else if (input.event === 'escalate') {
    if (f.status !== 'In Progress') fail('Resume the run before escalating.');
    if (input.source === 'user') explicit(input);
    reason = escalate(f, input, input.reason);
  } else if (input.event === 'lightweight-fix') {
    if (!adaptive(f) || f.mode !== 'lightweight' || f.phase !== 'final-approval') fail('A Lightweight change request starts only from final approval.');
    explicit(input);
    requireText(input.reason, 'Requested changes');
    startFix(f);
    f.phase = 'lightweight';
  } else if (input.event === 'autonomy') {
    explicit(input);
    if (!['guided', 'autonomous', 'autopilot'].includes(input.mode)) fail('Invalid autonomy.');
    if (f.status === 'Complete') fail('A completed run has no remaining phase for an autonomy change.');
    const previous = f.queued_autonomy ?? 'none';
    f.queued_autonomy = input.mode === f.autonomy ? 'none' : input.mode;
    reason = f.queued_autonomy === 'none'
      ? `Decision: Autonomy ${previous === 'none' ? 'reaffirmed' : 'queue cancelled'}; current mode remains ${f.autonomy}`
      : `Decision: Autonomy queued ${f.queued_autonomy} after ${f.phase}; current mode remains ${f.autonomy}${previous !== 'none' && previous !== f.queued_autonomy ? `; replaces queued ${previous}` : ''}`;
    reason += `; source: user; via: ${input.via}`;
  } else if (input.event === 'resume') {
    if (f.status === 'Complete') fail('A completed run cannot be resumed.');
    if (pendingInputs(f).some((record) => record.blocking)) {
      if (f.status === 'Stopped' && input.blocker_resolved === true) {
        f.status = 'Paused';
        return { fields: f, reason: 'Saved stop resolved; the input still requires its explicit answer.' };
      }
      return { fields: f, unchanged: true, reason: 'The saved input is still pending.' };
    }
    if (f.phase === 'close-the-gaps' && f.spec_revision_pending === 'true' && ['Paused', 'Stopped'].includes(f.status)) explicit(input);
    if (['Paused', 'Stopped'].includes(f.status) && input.blocker_resolved !== true) fail('Resolve the saved blocker before resuming.');
    f.status = 'In Progress'; f.pause_reason = 'none';
  } else if (input.event === 'spec-conflict') {
    if (!['plan', 'plan-approval', 'write-tests', 'fix-plan', 'execute', 'lightweight', 'review', 'final-sync', 'final-approval'].includes(f.phase) || f.status !== 'In Progress') fail('Spec conflicts require active dependent work.');
    if (pendingInputs(f).some((record) => record.blocking)) fail('Resolve the pending input before returning to refinement.');
    reason = `Spec conflict: ${oneLine(input.reason, 'Spec conflict evidence and decision')}`;
    const previousPlan = f.plan && f.plan !== 'none' ? f.plan : 'none';
    Object.assign(f, { phase: 'close-the-gaps', status: 'Paused', pause_reason: reason, spec_revision_pending: 'true',
      spec_previous_plan: previousPlan, plan: 'none', plan_hash: 'none', testing_readiness: 'none',
      plan_version: String(Number(f.plan_version) + (previousPlan === 'none' ? 0 : 1)),
      review: 'not-started', review_cycle: '0', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none',
      execution: 'not-started', execute_report: 'none', gate: 'none', execution_mode: 'none', inline_pause_mode: 'none' });
  } else if (input.event === 'scope-update') {
    explicit(input);
    if (f.workspace_version !== '1' || f.status === 'Complete') fail('Scope changes require an active workspace run.');
    requireText(input.reason, 'Scope change reason');
    if (pendingInputs(f).some((record) => record.blocking)) fail('Resolve the pending input before changing scope.');
    f.scope_previous_plan = f.plan !== 'none' ? f.plan : f.scope_previous_plan ?? 'none';
    f.scope_change_reason = input.reason;
    Object.assign(f, { status: 'In Progress', pause_reason: 'none', phase: 'context-check', plan: 'none', plan_hash: 'none', testing_readiness: 'none',
      plan_version: String(Number(f.plan_version) + 1), review: 'not-started', review_cycle: '0', fix_cycle: '0',
      fix_plan_round_steps: 'none', fix_plan_dispatch: 'none', execution: 'not-started', execute_report: 'none', gate: 'none', context_updated: 'none' });
    if (adaptive(f)) Object.assign(f, { mode: f.mode_source === 'user' ? f.mode : assessedMode(f, 'medium'), mode_source: f.mode_source === 'user' ? 'user' : 'assessed', risk: 'medium', risk_rationale: 'Repository scope changed; reassess the retained spec before planning.' });
    reason = `Repository scope changed; revalidate context and retained spec, then replan. ${input.reason}`;
  } else if (input.event === 'accept-workspace') {
    explicit(input);
    requireText(input.reason, 'Accepted workspace reason');
    if (f.status === 'Complete') fail('A completed package cannot accept a changed workspace.');
  } else if (input.event === 'await-input') {
    if (f.status === 'Complete') fail('Completed-run delivery waits belong to the delivery journal.');
    if (f.status === 'Stopped') fail('Resolve the saved stop before requesting input.');
    requireText(input.pending?.id, 'Pending input id');
    if (input.pending.kind === 'compaction') fail('Compaction questions are controller-owned.');
  } else if (input.event === 'input-answered') {
    // The caller already validated the saved request and response before clearing it.
  } else if (input.event === 'stop' || input.event === 'pause') {
    if (f.status === 'Complete') fail('A completed run stays complete.');
    requireText(input.reason, 'Stop reason');
    f.status = input.event === 'stop' ? 'Stopped' : 'Paused'; f.pause_reason = input.reason;
    if (input.event === 'stop') {
      const records = pendingInputs(before);
      const cancelled = records.filter((record) => record.blocking);
      if (cancelled.length) {
        f.pending_inputs = JSON.stringify(records.filter((record) => !record.blocking));
        if (cancelled.some(record => record.kind === 'compaction')) f.compaction_checkpoint = 'cancelled';
        reason += ` Pending input ${cancelled.map((record) => record.id).join(', ')} cancelled without an answer.`;
      }
    }
  } else fail(`Unsupported workflow event: ${input.event}`);
  if (before.status === 'Complete' && !['autonomy', 'input-answered'].includes(input.event)) fail('A completed run stays complete.');
  // Decide the planning-start pause from the mode the user refined in, before a queued mode applies.
  if (f.phase !== before.phase) decidePlanningPause(f, before, state.audit);
  let autonomyNote;
  if (f.phase !== before.phase && f.queued_autonomy && f.queued_autonomy !== 'none') {
    if (f.status === 'Complete') {
      autonomyNote = `Queued autonomy ${f.queued_autonomy} not applied: no remaining phase; completed under ${f.autonomy}.`;
    } else {
      autonomyNote = `Autonomy applied at phase boundary: ${f.autonomy} to ${f.queued_autonomy} (queued user request).`;
      f.autonomy = f.queued_autonomy;
    }
    f.queued_autonomy = 'none';
  }
  if (f.phase === 'review' && before.phase !== 'review' && f.status === 'In Progress') {
    if (Number(f.review_cycle) >= 4) fail('Review limit reached.');
    f.review_cycle = String(Number(f.review_cycle) + 1);
  }
  if (f.branch_rename_version === '1' && (before.phase === 'review' || f.phase === 'review')) f.code_review_started = 'true';
  if (f.test_writing_version === '1' && f.phase !== before.phase && ['plan', 'fix-plan', 'write-tests'].includes(f.phase)) Object.assign(f, { test_preparation: 'none', test_preparation_report: 'none' });
  if (f.phase === 'fix-plan' && before.phase !== 'fix-plan') Object.assign(f, { fix_plan_round_steps: 'none', fix_plan_dispatch: 'none' });
  if (f.phase !== before.phase || f.status !== before.status || f.status !== 'In Progress' && input.event !== 'request-change-assessment') {
    f.current_activity = 'none';
    if (Object.hasOwn(f, 'current_activity_updated_at')) f.current_activity_updated_at = 'none';
  }
  if (['context-check', 'close-the-gaps', 'spec-approval'].includes(before.phase) && ['lightweight', 'plan'].includes(f.phase)) captureInitialRisk(f);
  return { fields: f, reason, action, ...(autonomyNote ? { autonomyNote } : {}) };
}
async function refresh(statePath) {
  try { const info = await lstat(statePath.replace(/-state\.md$/, '-status.html')); if (!info.isFile()) fail('Dashboard must be a regular file.'); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  return generateDashboard(statePath);
}
async function loadHandoff(root, state, input) {
  if (input.event !== 'handoff') return null;
  const file = await within(root, input.handoff);
  const handoff = await validateArtifacts(JSON.parse(await readFile(file, 'utf8')), root, { fields: state.fields, requireCoverage: state.fields.test_coverage_version === '1', requireClauses: state.fields.acceptance_evidence_version === '1' });
  const directory = artifactJoin(root, 'make-it-work', state.fields.ticket, `${state.fields.ticket}-handoffs`);
  const number = path.basename(file).match(new RegExp(`^(?:miw-)?${handoff.stage}-([1-9]\\d*)\\.json$`));
  if (!number || path.dirname(file) !== directory) fail('Invalid handoff location.');
  const numbers = (await readdir(directory)).map((name) => name.match(new RegExp(`^(?:miw-)?${handoff.stage}-([1-9]\\d*)\\.json$`))).filter(Boolean).map((match) => Number(match[1]));
  if (Number(number[1]) !== Math.max(...numbers)) fail('Handoff is stale.');
  return handoff;
}
const APPROVAL_CHOICES = [{ id: 'approve', label: 'Approve' }, { id: 'redo', label: 'Request changes' }, { id: 'stop', label: 'Stop' }];
function approvalChoices(fields) {
  if (fields.phase !== 'spec-approval' || !adaptive(fields)) return APPROVAL_CHOICES;
  const alternative = ['lightweight', 'planned'].includes(fields.mode)
    ? { id: 'switch-to-tdd', label: 'Switch to TDD and review', description: 'Review the current specification in TDD mode, then request approval of the reviewed specification.' }
    : fields.mode === 'tdd'
      ? { id: 'approve-with-lightweight', label: 'Approve with Lightweight', description: 'Approve this specification and continue in Lightweight mode.' } : null;
  return alternative ? [APPROVAL_CHOICES[0], alternative, ...APPROVAL_CHOICES.slice(1)] : APPROVAL_CHOICES;
}
async function bindingFor(root, ticket, relative, kind, strict) {
  if (typeof relative !== 'string' || !relative.startsWith(`make-it-work/${ticket}/`) || path.posix.normalize(relative) !== relative) fail('Pending input artifacts must belong to the ticket run.');
  const file = await within(root, relative);
  const runRoot = await realpath(artifactJoin(root, 'make-it-work', ticket));
  if (!(await realpath(file)).startsWith(`${runRoot}${path.sep}`)) fail('Pending input artifact escapes the ticket run.');
  return { kind, path: relative, sha256: digest(await readFile(file)), strict };
}
async function checkBinding(root, statePath, record) {
  const binding = record.binding;
  if (!binding?.strict) return;
  const hash = binding.kind === 'package' ? (await checkFinalPackage(root, statePath)).sha256 : digest(await readFile(await within(root, binding.path)));
  if (hash !== binding.sha256) fail('Pending approval/input is stale; present a new request for the changed artifact.');
  if (binding.kind === 'handoff') await loadHandoff(root, parseState(await readFile(statePath, 'utf8'), statePath), { event: 'handoff', handoff: binding.path });
}
function remainingFields(fields, id) {
  const record = pendingInputs(fields).find((entry) => entry.id === id);
  if (!record) fail('This input is no longer pending; inspect the current request.');
  const next = { ...fields, pending_inputs: JSON.stringify(pendingInputs(fields).filter((entry) => entry.id !== id)) };
  if (record.blocking && fields.status === 'Paused') {
    Object.assign(next, { status: 'In Progress', pause_reason: 'none', current_activity: 'none' });
    if (Object.hasOwn(next, 'current_activity_updated_at')) next.current_activity_updated_at = 'none';
  }
  return { fields: next, record };
}
async function resolveInput(root, statePath, state, input) {
  const { fields, record } = remainingFields(state.fields, input.pending_id);
  let response;
  if (input.source === 'user') { explicit(input); response = pendingAnswer(record, input.answer); }
  else if (input.source === 'pm' && input.via === 'slack' && record.kind === 'slack' && record.waiting_for === 'pm') {
    requireText(input.reply_reference, 'Actual PM reply reference'); response = pendingAnswer(record, input.answer);
  } else if (['autopilot', 'policy'].includes(input.source) && input.via === 'policy' && record.policy) {
    const result = resolveDecision({ ...record.policy, mode: state.fields.autonomy });
    if (result.action !== 'chosen' || result.source !== input.source) fail('The current policy cannot answer this pending request.');
    response = pendingAnswer(record, result.choice_id);
  } else fail('Resolving input requires an explicit answer or the saved documented policy.');
  const nonPositiveApproval = record.kind === 'approval' && ['approval', 'final-approval'].includes(record.continuation?.event) && ['redo', 'stop'].includes(response.value);
  if (!nonPositiveApproval) await checkBinding(root, statePath, record);
  let nextInput = { ...input, event: 'input-answered' };
  let finalApproval = null;
  const continuation = record.continuation;
  if (record.blocking && state.fields.status === 'Stopped') fail('Resolve the saved correctness/limit stop before applying an answer.');
  if (continuation?.event === 'handoff') {
    nextInput = { ...input, ...continuation };
    if (input.source === 'user') nextInput.choice = response.value;
  } else if (continuation?.event === 'approval' || continuation?.event === 'final-approval') {
    if (input.source !== 'user') fail('Artifact approval requires an explicit user answer.');
    if (response.value === 'stop') {
      nextInput.event = 'stop'; nextInput.reason = 'Developer stopped at artifact approval.';
    }
    else if (continuation.event === 'approval') nextInput.event = {
      approve: 'approve', redo: 'redo', 'switch-to-tdd': 'spec-review', 'approve-with-lightweight': 'approve-with-lightweight',
    }[response.value];
    else if (response.value === 'approve') {
      finalApproval = record.binding.sha256; nextInput.event = 'complete';
    }
  } else if (continuation?.event === 'testing-scope') {
    nextInput = { ...input, event: 'testing-scope', mode: response.value, reason: input.reason || `Testing scope selected: ${response.label}` };
  } else if (record.kind === 'step' && response.value === 'stop') {
    nextInput.event = 'stop'; nextInput.reason = 'Developer stopped after inline step verification.';
  }
  return { state: { ...state, fields }, input: nextInput, record, response, finalApproval, nonPositiveApproval };
}

function contextAction(fields) {
  return { next_action: { type: 'stage', phase: fields.phase,
    instruction: `Continue ${fields.phase} now using its documented stage skill. Context check does not authorize application edits. Do not implement directly or end the turn while work remains active.` } };
}

function specReviewAction(fields, input) {
  if (fields.status !== 'In Progress' || fields.phase !== 'close-the-gaps' || fields.mode !== 'tdd' || fields.spec_revision_pending !== 'true' ||
      !(input.event === 'spec-review' || input.event === 'resolve-input' && input.answer === 'switch-to-tdd')) return {};
  return { next_action: { type: 'stage', phase: 'close-the-gaps', operation: 'spec-quality-review',
    instruction: 'Review the saved specification candidate using the integrated spec review. Retain prior review records and attempt limits; resolve any product questions through saved pending inputs. Await a successful activity checkpoint before dispatching a reviewer. After CLEAN, return a fresh refinement handoff for explicit specification approval, even if the candidate is unchanged. Do not publish or start planning before that approval.' } };
}

function reviewScopeAction(fields, event) {
  return ['sync-complete', 'refresh-review'].includes(event) && fields.phase === 'review' && fields.status === 'In Progress'
    ? { next_action: { type: 'stage', phase: 'review', instruction: 'Prepare the current full delivery scope with review-scope.mjs, then dispatch independent review. Do not build a final package until that scope is reviewed.' } } : {};
}

export async function applyWorkflow({ root, statePath, input, render = refresh }) {
  root = await realpath(root);
  await ensureArtifactIgnored(artifactJoin(root, 'make-it-work'));
  statePath = await within(root, statePath);
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(input.id ?? '')) fail('A stable event id is required.');
  if (['input-answered', 'spec-review', 'approve-with-lightweight'].includes(input.event)) fail('Input answers and approval mode choices must use resolve-input.');
  return withLock(statePath, async () => {
    await assertNoPendingRename(statePath);
    const original = await readFile(statePath, 'utf8');
    const state = parseState(original, statePath);
    const eventHash = digest(JSON.stringify(input));
    const marker = `[workflow-event: ${input.id}; sha256: ${eventHash}]`;
    const prior = state.audit.find((row) => row.outcome.includes(`[workflow-event: ${input.id};`));
    if (prior) {
      if (!prior.outcome.includes(marker)) fail('Event id already records a different event.');
      return { replayed: true, ...testMapContext(state.fields), ...(input.event === 'context-ready' ? contextAction(state.fields) : reviewScopeAction(state.fields, input.event)), ...specReviewAction(state.fields, input), ...feedbackAction(statePath, state.fields), ...postImplementAction(statePath, state.fields), ...compactionAction(state.fields, statePath), ...implementOutputDirectories(state.fields), fields: state.fields, pending: pendingInputs(state.fields), dashboard: await render(statePath) };
    }
    if (input.expected_hash !== digest(original)) fail('Workflow state changed; inspect and recompute the event.');
    let workingState = state, effective = input, resolution = null, replaced = null;
    if (input.validated_replan_assessment !== undefined) fail('Replan assessment validation is controller-owned.');
    if (input.event === 'resolve-input') {
      resolution = await resolveInput(root, statePath, state, input);
      workingState = resolution.state; effective = resolution.input;
    } else if (input.event === 'refresh-input') {
      const removed = remainingFields(state.fields, input.pending_id);
      if (input.pending?.id === input.pending_id) fail('A refreshed question needs a new pending ID.');
      let stale = false;
      if (removed.record.binding?.strict) {
        try { await checkBinding(root, statePath, removed.record); }
        catch { stale = true; }
      }
      if (!stale) explicit(input);
      replaced = removed.record;
      workingState = { ...state, fields: removed.fields };
      effective = { ...input, event: 'await-input' };
    } else if (['skip-approval', 'complete'].includes(input.event) && state.fields.autonomy !== 'guided') {
      const waiting = pendingInputs(state.fields).find((record) => record.blocking && record.kind === 'approval');
      if (waiting && (input.event === 'skip-approval' && state.fields.spec_revision_pending !== 'true' && waiting.continuation?.event === 'approval' || input.event === 'complete' && waiting.continuation?.event === 'final-approval')) {
        workingState = { ...state, fields: remainingFields(state.fields, waiting.id).fields };
      }
    }
    const lifecycle = ['await-input', 'resolve-input', 'refresh-input'].includes(input.event);
    if (input.branch_baseline !== undefined && input.event !== 'accept-workspace') fail('branch_baseline is allowed only on explicit accept-workspace.');
    const inheritedRoots = lifecycle || ['stop', 'pause'].includes(input.event);
    const reposInput = input.repos ?? (inheritedRoots && state.fields.workspace_snapshot ? JSON.parse(state.fields.workspace_snapshot).map((repo) => repo.root) : null);
    if (input.event === 'resume' && !input.repos) fail('Resume requires repository fingerprint checks.');
    if (state.fields.workspace_snapshot && !reposInput && input.event !== 'autonomy') fail(`Event "${input.event}" requires explicit repos (absolute checkpoint repository roots), even for a single-repository run. Saved roots may be inherited only by pause, stop and input-lifecycle events (await-input, resolve-input, refresh-input); autonomy may omit repos without inheriting them.`);
    let workspaceContract = state.fields.workspace_version === '1' ? JSON.parse(state.fields.workspace_contract) : null;
    if (input.event === 'scope-update') workspaceContract = await approvedScope(root, state.fields.ticket, reposInput ?? []);
    if (workspaceContract && !['scope-update', 'stop', 'pause', 'autonomy'].includes(input.event)) {
      const scope = await readScope(root, state.fields.ticket);
      if (scope.hash !== workspaceContract.approval_hash || scope.status !== 'applied' || scope.approval?.hash !== scope.hash) fail('Repository selection is pending; approve, apply and register the scope update first.');
      if (workspaceContract.branch_renames?.length) await validateRenameHistory({ root, statePath, f: state.fields }, workspaceContract, scope);
    }
    if (workspaceContract && reposInput) {
      if (!['stop', 'pause', 'autonomy'].includes(input.event)) await checkSessionRepositories(workspaceContract);
      const actual = (await Promise.all(reposInput.map((repo) => realpath(repo)))).sort();
      if (JSON.stringify(actual) !== JSON.stringify(workspaceContract.repos.map((repo) => repo.root).sort())) fail('Repository scope changed without explicit selection approval.');
      const current = await snapshot(actual);
      if (!['stop', 'pause', 'autonomy'].includes(input.event) && current.some((repo) => repo.branch !== workspaceContract.repos.find((entry) => entry.root === repo.root).branch)) fail('Branch differs from the approved repository selection. Use the saved branch; before first code review, eligible managed runs can use branch-rename.mjs instead of a manual Git rename.');
    }
    if (input.validated_impact !== undefined || input.impact_definition_changed !== undefined || input.validated_impact_update !== undefined) fail('Impact validation flags are controller-owned.');
    let assessedImpact = null;
    if (effective.event === 'repo-impact') {
      if (effective.update !== undefined && !['refresh-evidence', 'amend-paths'].includes(effective.update)) fail('Unknown impact update mode.');
      assessedImpact = await assessRepoImpact(root, state.fields, effective.assessment);
      if (effective.update) {
        const fields = state.fields;
        if (fields.status !== 'In Progress' || fields.plan === 'none' || (effective.update === 'amend-paths' ? fields.phase !== 'fix-plan' : !['execute', 'fix-plan', 'review'].includes(fields.phase))) fail('Impact update requires an active plan at its supported durable boundary.');
        if (effective.verification !== undefined) fail('Impact updates cannot carry verification results; record current checks separately.');
        await checkImpactUpdate(root, fields, assessedImpact, effective.update);
        const plan = await readFile(await within(root, fields.plan), 'utf8');
        if (JSON.stringify(planImpact(plan)) !== JSON.stringify(impactDefinition(assessedImpact))) fail('Updated impact must match the current plan.');
        if (effective.update === 'amend-paths') {
          const journal = JSON.parse(await readFile(`${await within(root, fields.plan)}.execution.json`, 'utf8'));
          const steps = parseSteps(plan), progress = parsePlanStatus(plan);
          const hashes = journal.step_hashes;
          if (journal.version !== 1 || journal.stopped || journal.active_steps?.length || !Array.isArray(hashes) || !hashes.length || progress.complete !== hashes.length || steps.length <= hashes.length || !hashes.every((hash, i) => hash === digest(JSON.stringify(steps[i])))) fail('Path amendment requires unchanged completed steps and appended fix steps.');
          if (!plannedRun(fields)) validateImpactPolicy(assessedImpact, testingPolicy(plan, { required: true }), { testingScope: planTestingScope(plan) });
        } else {
          if (planHash(plan) !== fields.plan_hash) fail('Plan changed before evidence refresh; reconcile its amendment first.');
          if (fields.phase === 'execute') {
            const journal = JSON.parse(await readFile(`${await within(root, fields.plan)}.execution.json`, 'utf8'));
            if (journal.plan_hash !== fields.plan_hash || journal.stopped || journal.active_steps?.length) fail('Refresh evidence only after the current execution step has a durable completion.');
          }
        }
        effective = { ...effective, validated_impact_update: true };
      }
      if (effective.verification !== undefined) {
        validateImpactGate(assessedImpact, effective.verification, { passing: true });
        assessedImpact.verification = effective.verification;
      }
      effective = { ...effective, validated_impact: true, impact_definition_changed: state.fields.repo_impact_definition_hash !== 'none' && state.fields.repo_impact_definition_hash !== digest(JSON.stringify(impactDefinition(assessedImpact))) };
    }
    if (impactEnabled(state.fields) && ['review-context', 'sync-complete', 'preparation-saved', 'complete'].includes(effective.event)) await checkRepoImpact(root, state.fields);
    const planningPause = state.fields.compaction_version === '2';
    if (compactionRequired(state.fields) && planningPause && (effective.event === 'repo-impact' || effective.event === 'handoff' && state.fields.phase === 'plan')) fail('Complete the compaction checkpoint before planning.');
    if (compactionRequired(state.fields) && !planningPause && (effective.event === 'preparation-saved' || effective.event === 'handoff' && state.fields.phase === 'write-tests')) fail('Complete the compaction checkpoint before test preparation.');
    if (resolution?.record.kind === 'compaction') {
      await checkCompactionRecovery(root, statePath, state.fields);
      if (!planningPause) await checkTestingReadiness(root, state, { plan: await readFile(await within(root, state.fields.plan), 'utf8') });
    }
    if (effective.event === 'compaction-checkpoint' && planningPause) {
      transition(workingState, effective); // Validate eligibility before reading the accepted spec.
      if (digest(await readFile(await within(root, state.fields.spec), 'utf8')) !== state.fields.spec_hash) fail('spec changed since checkpoint.');
    } else if (effective.event === 'compaction-checkpoint') {
      transition(workingState, effective); // Validate eligibility before reading route-specific artifacts.
      if (state.audit.some(row => ['execute', 'lightweight'].includes(row.to)) && state.fields.escalations !== '1') fail('Compaction checkpoint is only offered before initial preparation.');
      await checkTestingReadiness(root, state, { plan: await readFile(await within(root, state.fields.plan), 'utf8') });
      for (const name of ['spec', 'plan']) {
        const content = await readFile(await within(root, state.fields[name]), 'utf8');
        if ((name === 'plan' ? planHash(content) : digest(content)) !== state.fields[`${name}_hash`]) fail(`${name} changed since checkpoint.`);
      }
    }
    const handoff = await loadHandoff(root, workingState, effective);
    if (effective.replan_assessment !== undefined) {
      if (effective.event !== 'handoff' || workingState.fields.phase !== 'execute' || workingState.fields.mode !== 'tdd' || handoff?.status !== 'done' || handoff.stage !== 'execute' || handoff.outcome !== 'GUARDRAIL' || effective.choice !== 'replan') fail('A replan assessment requires an Execute TDD guardrail and an explicit replan choice.');
      if (effective.verification !== undefined || effective.update !== undefined || effective.assessment !== undefined) fail('Combined replanning accepts only replan_assessment, without verification or a separate impact update.');
      explicit(effective);
      if (pendingInputs(workingState.fields).some(record => record.blocking)) fail('Resolve the pending input before applying a command replan.');
      if (Number(workingState.fields.replans_used) >= 2) fail('Replan limit reached.');
      const saved = await checkCommandReplan(root, workingState.fields, effective.replan_assessment);
      const plan = await readFile(await within(root, workingState.fields.plan), 'utf8');
      if (planHash(plan) !== workingState.fields.plan_hash || JSON.stringify(planImpact(plan)) !== JSON.stringify(impactDefinition(saved))) fail('Command replanning requires the unchanged approved plan and impact definition.');
      assessedImpact = await assessRepoImpact(root, workingState.fields, effective.replan_assessment);
      effective = { ...effective, validated_replan_assessment: true };
    }
    // A correctness-stop report is not certification of successful dependent work.
    // Let the existing stop/replan route record it even when impact is stale.
    const executionStop = handoff?.stage === 'execute' && ['GUARDRAIL', 'RETRY_LIMIT', 'EXECUTE_STOPPED'].includes(handoff.outcome) && effective.choice !== 'edit-and-resume';
    if (handoff?.status === 'done' && handoff.stage !== 'gaps' && !executionStop && impactEnabled(state.fields)) await checkRepoImpact(root, state.fields, { requireChecks: handoff.stage === 'implement', plan: (['plan', 'tests'].includes(handoff.stage) || handoff.stage === 'execute' && ['PASSED', 'VERIFIED_MANUALLY'].includes(handoff.outcome)) && (handoff.artifacts.plan ?? state.fields.plan) !== 'none' ? await readFile(await within(root, handoff.artifacts.plan ?? state.fields.plan), 'utf8') : null });
    if (handoff?.stage === 'gaps') await checkRefinementWorkerHandoff(root, statePath, effective.handoff);
    if (input.validated_waiver !== undefined) fail('validated_waiver is controller-owned.');
    if (effective.event === 'waive-manual-verification') {
      const plan = await readFile(await within(root, state.fields.plan), 'utf8');
      if (planHash(plan) !== state.fields.plan_hash) fail('Plan changed since checkpoint.');
      const journal = JSON.parse(await readFile(`${await within(root, state.fields.plan)}.execution.json`, 'utf8'));
      if (journal.stopped && journal.stopped !== 'execution-failed') fail('Manual waiver cannot resolve a correctness stop.');
      effective = { ...effective, validated_waiver: manualWaiver(plan, effective, Number(state.fields.plan_version)) };
    }
    if (['sync-complete', 'review-context'].includes(effective.event) && effective.context_updated !== undefined) {
      if (!Array.isArray(effective.context_updated)) fail('context_updated must be an array of paths.');
      const approvedRoots = await Promise.all((reposInput ?? [root]).map((repo) => realpath(repo)));
      for (const file of effective.context_updated) {
        oneLine(file, 'Context path');
        const resolved = await realpath(artifactResolve(root, file));
        if (!approvedRoots.some((repo) => resolved.startsWith(`${repo}${path.sep}`)) || !(await lstat(resolved)).isFile()) fail('Context path must be a file in an approved repository.');
      }
    }
    if (state.fields.review_context_version === '2') {
      if (effective.event === 'review-context' || effective.event === 'sync-complete' && effective.test_map_maintenance !== undefined) {
        effective = { ...effective, test_map_maintenance: await assessContextMaintenance(root, reposInput ?? [root], effective.test_map_maintenance, { fields: state.fields }) };
        if (effective.event === 'sync-complete') workingState = { ...workingState, fields: { ...workingState.fields, test_map_maintenance: JSON.stringify(effective.test_map_maintenance) } };
      } else if (effective.event === 'sync-complete') await checkContextMaintenance(root, state.fields);
    }
    if (state.fields.review_checks_version === '1' && effective.event === 'review-context') {
      effective = { ...effective, review_requirements: await reviewRequirements(reposInput ?? [root], effective.review_requirements, effective.test_map_maintenance, { impact: await checkRepoImpact(root, state.fields), contract: workspaceContract, fields: state.fields }) };
    }
    if (state.fields.review_scope_version === '1') {
      if (handoff?.stage === 'review' && handoff.status === 'done' && handoff.outcome === 'CLEAN') await checkReviewScope(root, statePath);
      if (['sync-complete', 'refresh-review'].includes(effective.event)) {
        const scope = await checkReviewScope(root, statePath, { requireCurrent: false });
        effective = { ...effective, delivery_scope_changed: !scope.covered, command_facts_changed: scope.command_facts_changed === true, verification_sources_changed: scope.verification_sources_changed === true };
      }
    }
    if (handoff?.stage === 'implement' && handoff.status === 'done' && state.fields.mode === 'lightweight' && Number(state.fields.fix_cycle) > 0) {
      await inspectLightweightFix(root, statePath, handoff.artifacts.report);
    }
    if (!plannedRun(state.fields) && state.fields.testing_scope_version === '1' && handoff?.status === 'done' && (['plan', 'tests'].includes(handoff.stage) || handoff.stage === 'execute' && ['PASSED', 'VERIFIED_MANUALLY'].includes(handoff.outcome))) {
      const file = handoff.stage === 'plan' ? handoff.artifacts.plan : state.fields.plan;
      assertStateTestingScope(state.fields, planTestingScope(await readFile(await within(root, file), 'utf8'), { required: true }));
    }
    if (!plannedRun(state.fields) && handoff?.stage === 'plan' && handoff.status === 'done' && Object.hasOwn(state.fields, 'testing_readiness')) {
      const policy = testingPolicy(await readFile(await within(root, handoff.artifacts.plan), 'utf8'), { required: true });
      await checkTestingReadiness(root, state, { plan: await readFile(await within(root, handoff.artifacts.plan), 'utf8') });
      if (impactEnabled(state.fields)) validateImpactPolicy(await checkRepoImpact(root, state.fields), policy, { testingScope: planTestingScope(await readFile(await within(root, handoff.artifacts.plan), 'utf8')) });
      else if (workspaceContract && (workspaceContract.repos.filter((repo) => repo.role === 'product').some((repo) => !policy.some((row) => row.Repo === repo.id))
          || policy.some((row) => !workspaceContract.repos.some((repo) => repo.id === row.Repo)))) fail('Verification policy must cover approved product repos and cannot add unapproved repos.');
    }
    if (effective.event === 'preparation-saved') {
      const file = await within(root, effective.preparation);
      const planPath = await within(root, state.fields.plan);
      if (path.dirname(file) !== implementReportDirectory(planPath)) fail('Preparation must be in the run report directory.');
      const plan = await readFile(planPath, 'utf8');
      const data = validatePreparation(JSON.parse(await readFile(file, 'utf8')), plan);
      const coverage = coverageSummary(plan);
      const coverageNote = !coverage ? '' : coverage.unavailable ? 'unavailable' : `${coverage.progression} progression / ${coverage.regression} regression scenarios planned`;
      const { latestPreparation } = await import('../../write-the-tests/scripts/preparation.mjs');
      if (file !== await latestPreparation(planPath)) fail('Preparation artifact is stale.');
      const report = await within(implementReportDirectory(planPath), data.report);
      effective = { ...effective, report: path.relative(root, report), preparation_status: data.status, coverage_note: coverageNote };
    }
    let previousReview = effective.previous_review ? JSON.parse(await readFile(await within(root, effective.previous_review), 'utf8')) : null;
    if (handoff?.stage === 'review' && handoff.review_cycle > 1) {
      const directory = artifactJoin(root, 'make-it-work', state.fields.ticket, `${state.fields.ticket}-handoffs`);
      const candidates = [];
      for (const name of (await readdir(directory)).filter((name) => /^(?:miw-)?review-[1-9]\d*\.json$/.test(name))) {
        const candidate = JSON.parse(await readFile(await within(root, artifactJoin(directory, name)), 'utf8'));
        if (candidate.plan_version === handoff.plan_version && candidate.review_cycle === handoff.review_cycle - 1 && candidate.status === 'done') candidates.push({ name, candidate });
      }
      candidates.sort((a, b) => Number(b.name.match(/-(\d+)\.json$/)[1]) - Number(a.name.match(/-(\d+)\.json$/)[1]));
      if (!candidates.length) fail('Previous review handoff is missing for this plan version.');
      previousReview = candidates[0].candidate;
    }
    const contextLimitations = [];
    if (input.event === 'context-ready') {
      for (const repo of workspaceContract?.repos ?? [{ root, id: path.basename(root) }]) {
        const context = await contextInventory(repo.root);
        if (!context.complete) contextLimitations.push(`Context discovery required in ${repo.id}; missing go-deep context: ${context.missing_context.join(', ')}. Use available guidance and ticket-scoped investigation; unresolved essential facts remain blockers.`);
      }
    }
    const next = transition(workingState, effective, handoff, { relatedFailures: effective.related_failures ?? null, previousReview, commandReplan: effective.validated_replan_assessment === true });
    if (next.pending && !next.fields) return next; // Internal regression triage is work, not a question to the user.
    if (next.unchanged) return { ...compactionAction(state.fields, statePath), ...implementOutputDirectories(state.fields), fields: state.fields, pending: pendingInputs(state.fields), dashboard: await render(statePath) };
    const f = next.fields;
    const saveRecovery = async recovery => {
      const bytes = JSON.stringify(recovery, null, 2) + '\n';
      const file = path.join(path.dirname(statePath), `${f.ticket}-test-recovery-v${f.plan_version}-${digest(bytes).slice(0, 16)}.json`);
      await atomicWrite(file, bytes);
      f.test_recovery = JSON.stringify({ path: path.relative(root, file), sha256: digest(bytes) });
    };
    if (f.phase === 'plan' && state.audit.some(row => ['execute', 'lightweight'].includes(row.to))) f.test_recovery = 'none';
    if (effective.event === 'spec-conflict' && f.test_recovery && f.test_recovery !== 'none' && !state.audit.some(row => ['execute', 'lightweight'].includes(row.to))) {
      await saveRecovery(await reviseTestRecovery(root, statePath, workingState, f, input.id));
    }
    if (handoff?.code === 'PREPARATION_PLAN_CONFLICT' && next.action?.operation === 'replan') {
      const recovery = await freezeTestRecovery(root, statePath, workingState, input.id);
      await saveRecovery(recovery);
      f.plan = 'none'; f.plan_hash = 'none'; f.testing_readiness = 'none';
    }
    if (f.test_recovery && f.test_recovery !== 'none' && f.phase === 'write-tests' && state.fields.phase !== 'write-tests') {
      const recovery = await readTestRecovery(statePath, f);
      inheritedTestEntries(recovery, parseSteps(await readFile(await within(root, f.plan), 'utf8')));
    }
    if (assessedImpact) {
      assessedImpact.binding.plan_version = f.plan_version;
      const bytes = JSON.stringify(assessedImpact, null, 2) + '\n';
      const file = artifactJoin(root, 'make-it-work', f.ticket, `${f.ticket}-impact-v${f.plan_version}-${digest(bytes).slice(0, 16)}.json`);
      await atomicWrite(file, bytes);
      f.repo_impact = path.relative(root, file); f.repo_impact_hash = digest(bytes);
      f.repo_impact_definition_hash = digest(JSON.stringify(impactDefinition(assessedImpact)));
      f.repo_impact_summary = JSON.stringify(impactSummary(assessedImpact));
    }
    if (f.review_reconciliation_version === '1' && handoff?.stage === 'implement' && handoff.status === 'done') {
      try {
        const prior = JSON.parse(f.scope_implementation_paths ?? 'null');
        const paths = prior?.spec_hash === f.spec_hash && prior.plan_version === f.plan_version ? prior.paths : [];
        f.scope_implementation_paths = JSON.stringify({ spec_hash: f.spec_hash, plan_version: f.plan_version,
          report: handoff.artifacts.report, report_sha256: digest(await readFile(await within(root, handoff.artifacts.report))),
          paths: [...new Set([...paths, ...handoff.data.changed_paths])] });
      } catch (error) { f.scope_analysis_warning = JSON.stringify(`Implementation scope hints unavailable: ${error.message}`); }
    }
    if (['context-ready', 'sync-complete', 'repo-impact'].includes(effective.event) && f.testing_summary !== undefined) {
      f.testing_summary = JSON.stringify(await collectTestingSummary(root, f, { final: effective.event === 'sync-complete' }));
    }
    if (input.branch_baseline !== undefined) {
      if (!['context-check', 'close-the-gaps', 'spec-approval', 'plan', 'plan-approval'].includes(state.fields.phase) || state.audit.some(row => ['execute', 'lightweight'].includes(row.to))) fail('Branch baseline acceptance is only available before implementation.');
      const accepted = await acceptBranchBaseline(state.fields, input.branch_baseline, reposInput, input.id);
      f.implementation_baseline = JSON.stringify(accepted);
      f.branch = accepted.repos[0].branch;
      next.reason += `; Branch baseline accepted: ${accepted.repos.map(repo => `${repo.branch}@${repo.head}`).join(', ')}`;
    }
    if (handoff?.stage === 'tests' && handoff.status === 'done') {
      const evidence = JSON.parse(await readFile(await within(root, handoff.artifacts.preparation), 'utf8'));
      next.reason = `Test preparation ${evidence.status}; ${handoff.artifacts.report}. Implementation remains unverified.`;
    }
    if (!plannedRun(f) && f.test_writing_version === '1' && f.phase === 'execute' && state.fields.phase !== 'execute') {
      const preparation = await checkPreparation(await within(root, f.plan), { file: f.test_preparation === 'none' ? undefined : await within(root, f.test_preparation), required: true });
      f.test_preparation = path.relative(root, preparation.file);
      f.test_preparation_report = path.relative(root, preparation.reportPath);
    }
    if (!plannedRun(f) && f.testing_readiness_version === '1' && ['write-tests', 'execute'].includes(f.phase) && state.fields.phase !== f.phase) await checkTestingReadiness(root, { ...state, fields: f }, { plan: await readFile(await within(root, f.plan), 'utf8') });
    if (input.event === 'scope-update') {
      const reviewBaseline = reviewBaselineEvidence(state.fields).baseline;
      if (reviewBaseline) {
        const added = workspaceContract.repos.filter(repo => !reviewBaseline.repos.some(prior => prior.root === repo.root));
        try {
          f.review_baseline = JSON.stringify({ ...reviewBaseline, repos: [...reviewBaseline.repos, ...await captureReviewRepos(added.map(repo => repo.root))].sort((a, b) => a.root.localeCompare(b.root)) });
        } catch (error) { f.review_baseline_warning = JSON.stringify(`Additional review provenance could not be captured: ${error.message}`); }
      }
      if (f.test_map_policy_version === '1') f.test_map_baseline = JSON.stringify(await captureTestMapBaseline(workspaceContract.repos.map(repo => repo.root), JSON.parse(f.test_map_baseline)));
      f.workspace_contract = JSON.stringify(workspaceContract);
      f.branch = workspaceContract.repos[0].branch;
      f.base = workspaceContract.repos[0].base;
    }
    const preserveBaseline = input.event === 'autonomy'
      || resolution && (!resolution.record.blocking || resolution.nonPositiveApproval)
      || effective.event === 'await-input' && effective.pending?.blocking === false
      || lifecycle && state.fields.controller_version !== '1'
      || ['stop', 'pause'].includes(input.event) && pendingInputs(state.fields).some((record) => record.blocking);
    if (reposInput && !preserveBaseline) {
      const repos = await snapshot(reposInput);
      if (['resume', 'waive-manual-verification', 'compaction-checkpoint'].includes(input.event) || resolution?.record.blocking || workingState !== state && !resolution) {
        if (state.fields.workspace_snapshot && state.fields.workspace_snapshot !== JSON.stringify(repos)) fail('Workspace changed since checkpoint.');
        if (!state.fields.workspace_snapshot) fail('Legacy resume requires the existing fingerprint comparison; no snapshot backfill.');
      }
      f.workspace_snapshot = JSON.stringify(repos);
      f.head = repos[0].head;
      f.worktree_fingerprint = digest(JSON.stringify(repos));
    }
    for (const name of ['spec', 'plan']) if (!preserveBaseline && f[name] !== 'none') {
      const content = await readFile(await within(root, f[name]), 'utf8');
      const hash = name === 'plan' ? planHash(content) : digest(content);
      if (['resume', 'waive-manual-verification'].includes(input.event) && f[`${name}_hash`] !== hash) fail(`${name} changed since checkpoint.`);
      f[`${name}_hash`] = hash;
    }
    if (f.jira_complexity_version === '1' && f.initial_complexity_spec_hash === 'none' && f.spec_hash !== 'none' &&
        ['context-check', 'close-the-gaps', 'spec-approval'].includes(state.fields.phase) && ['lightweight', 'plan'].includes(f.phase)) {
      f.initial_complexity_spec_hash = f.spec_hash;
    }
    if (state.fields.spec_revision_pending === 'true' && f.spec_revision_pending === 'false' && f.test_recovery && f.test_recovery !== 'none' && !state.audit.some(row => ['execute', 'lightweight'].includes(row.to))) {
      const recovery = await readTestRecovery(statePath, state.fields);
      if (recovery?.version === 2 && recovery.revision_pending) {
        for (const saved of recovery.files) {
          if (JSON.stringify((await fileImage(saved.repo, saved.file)).image) !== JSON.stringify(saved.image)) fail('Retained test bytes changed before spec approval.');
        }
        await saveRecovery({ ...recovery.revision, spec_hash: f.spec_hash, approval_event_id: input.id });
      }
    }
    let request = effective.event === 'await-input' ? { ...effective.pending } : null;
    if (effective.event === 'compaction-checkpoint') request = await prepareCompaction(root, statePath, f, input);
    if (resolution?.record.kind === 'compaction') request = resolveCompaction(f, resolution.response.value, input.id);
    if (request?.kind === 'step' && !request.questions) request.choices ??= [{ id: 'continue', label: 'Continue' }, { id: 'stop', label: 'Stop' }];
    if (effective.event === 'await-input' && request.continuation && !['resume-stage', 'testing-scope'].includes(request.continuation.event)) fail('Approval and handoff continuations are controller-owned.');
    if (request?.binding) {
      const supplied = request.binding;
      const actual = supplied.kind === 'package' ? { kind: 'package', sha256: (await checkFinalPackage(root, statePath)).sha256, strict: true }
        : await bindingFor(root, f.ticket, supplied.path, supplied.kind, supplied.strict);
      if (supplied.sha256 && actual.sha256 !== supplied.sha256) fail('Shown artifact hash does not match the pending request.');
      request.binding = actual;
    }
    if (next.pending?.action === 'ask') {
      request = { id: `${input.id}:input`, kind: next.pending.kind ?? 'question', question: next.pending.questions?.join('\n') ?? next.pending.reason,
        choices: (next.pending.choices ?? []).map((id) => ({ id, label: id.replaceAll('-', ' ') })),
        continuation: handoff.status === 'needs_input' ? { event: 'resume-stage' } : { event: 'handoff', handoff: effective.handoff, ...(effective.related_failures === undefined ? {} : { related_failures: effective.related_failures }) },
        binding: await bindingFor(root, f.ticket, effective.handoff, 'handoff', true) };
    } else if (handoff?.outcome === 'QUESTIONS_SENT') {
      request = { id: `${input.id}:pm`, kind: 'slack', waiting_for: 'pm', question: 'Waiting for the Product Manager to answer the saved refinement questions.', choices: [], binding: await bindingFor(root, f.ticket, handoff.artifacts.questions, 'artifact', false) };
    } else if ((f.autonomy === 'guided' || f.spec_revision_pending === 'true' && f.phase === 'spec-approval') && ['spec-approval', 'plan-approval'].includes(f.phase) && f.phase !== state.fields.phase) {
      const artifact = f.phase === 'spec-approval' ? 'spec' : 'plan';
      request = { id: `${input.id}:approval`, kind: 'approval', question: `Approve the ${artifact === 'spec' ? 'refined specification' : 'implementation plan'}?`, choices: approvalChoices(f),
        continuation: { event: 'approval' }, binding: await bindingFor(root, f.ticket, f[artifact], 'artifact', false) };
    }
    if (request && request.kind === 'approval' && f.phase === 'final-approval') {
      const pkg = await checkFinalPackage(root, statePath);
      if (request.binding && request.binding.sha256 !== pkg.sha256) fail('Final approval must reference the current exact package.');
      request.binding = { kind: 'package', sha256: pkg.sha256, strict: true };
      request.continuation = { event: state.fields.controller_version === '1' ? 'final-approval' : 'resume-stage' };
    }
    if (request?.kind === 'approval' && ['spec-approval', 'plan-approval', 'final-approval'].includes(f.phase)) {
      const choices = approvalChoices(f);
      request.choices ??= choices;
      const offered = value => Array.isArray(value) ? value.map(choice => [choice?.id, choice?.label, choice?.description ?? null]) : null;
      if (JSON.stringify(offered(request.choices)) !== JSON.stringify(offered(choices))) fail('Artifact approval choices must match the controller choices for the current phase and mode.');
      if (f.phase !== 'final-approval') {
        request.continuation = { event: state.fields.controller_version === '1' ? 'approval' : 'resume-stage' };
        request.binding ??= await bindingFor(root, f.ticket, f[f.phase === 'spec-approval' ? 'spec' : 'plan'], 'artifact', false);
      }
    }
    if (request) {
      const records = pendingInputs(f);
      if (records.some((record) => record.id === request.id || record.blocking && request.blocking !== false)) fail('An unresolved pending input cannot be replaced; inspect or resolve it first.');
      if (state.audit.some((row) => row.outcome.includes(`[pending-input: ${request.id}]`) || row.outcome.startsWith(`Input ${request.id} resolved:`))) fail('Pending input IDs cannot be reused for a later request.');
      const requiredSpecApproval = f.spec_revision_pending === 'true' && f.phase === 'spec-approval' && request.kind === 'approval';
      // The planning-start pause was earned by a present user before a queued Autopilot took effect.
      const planningPauseWait = request.kind === 'compaction' && f.compaction_version === '2';
      const preparationPermissionWait = next.pending?.kind === 'permission' && handoff?.code === 'PREPARATION_PERMISSION_DENIED';
      if (f.autonomy === 'autopilot' && !preparationPermissionWait && request.blocking !== false && request.kind !== 'slack' && !requiredSpecApproval && !planningPauseWait) fail('Autopilot cannot open an interactive wait; apply its documented default or hard stop.');
      const record = createPendingInput(request, f.phase, new Date().toISOString());
      f.pending_inputs = JSON.stringify([...records, record]);
      if (record.blocking) {
        Object.assign(f, { status: 'Paused', pause_reason: record.question.replaceAll('\n', ' '), current_activity: 'none' });
        if (Object.hasOwn(f, 'current_activity_updated_at')) f.current_activity_updated_at = 'none';
      }
    }
    if (resolution?.finalApproval) await approveFinalPackage(root, statePath, resolution.finalApproval);
    if (effective.event === 'complete') await checkTestMapWrites(f);
    if (effective.event === 'complete') await checkFinalPackage(root, statePath, state.fields.autonomy === 'guided');
    let updated = setFields(original, f);
    if (contextLimitations.length) updated = appendItems(updated, 'Context discoveries', contextLimitations);
    if (handoff?.status === 'done') {
      const discoveries = [...(handoff.data.discoveries ?? []), ...(handoff.data.context_gaps ?? [])];
      updated = appendItems(updated, 'Context discoveries', discoveries);
    }
    if (effective.event === 'execution-mode') {
      const planPath = await within(root, f.plan);
      await updatePlan(planPath, 'set-mode', { mode: f.execution_mode });
      if (f.execution_mode === 'inline') await updatePlan(planPath, 'set-pause', { pause: f.inline_pause_mode === 'stop-after-each-step' ? 'after-each-step' : 'straight-through' });
    }
    const time = new Date().toISOString();
    const reason = resolution ? `Input ${resolution.record.id} resolved: ${resolution.response.label}; source: ${input.source}; via: ${input.via}`
      : request ? `${replaced ? `Input ${replaced.id} superseded. ` : ''}Awaiting ${request.waiting_for === 'pm' ? 'Product Manager' : 'user'} input: ${request.question} [pending-input: ${request.id}]`
      : next.reason;
    const transparent = ['autonomy', 'request-change-assessment'].includes(input.event) ? ` [decision-id: ${input.id}; resume: transparent]` : '';
    const outcome = `${reason}${next.autonomyNote ? ` ${next.autonomyNote}` : ''}`;
    const row = `| ${state.audit.length + 1} | ${time} | ${state.fields.phase} | ${f.phase} | ${String(outcome).replaceAll('|', '&#124;').replaceAll('\n', ' ')} ${marker}${transparent} |\n`;
    updated = updated.trimEnd() + '\n' + row;
    const timingState = { ...state, audit: [...state.audit, { number: state.audit.length + 1 }] };
    updated = await closeActivityTiming(statePath, timingState, updated, f.phase, f.status, time, { resumed: effective.event === 'resume' });
    parseState(updated, statePath);
    await atomicWrite(statePath, updated);
    if (f.phase !== state.fields.phase || effective.event === 'resume' || ['complete', 'stop'].includes(effective.event)) await captureUsage(path.dirname(statePath));
    // Keep the event on render failure. Replaying its id refreshes without recounting.
    return { ...implementOutputDirectories(f), ...testMapContext(f), fields: f, pending: pendingInputs(f), ...(effective.event === 'context-ready' ? contextAction(f) : reviewScopeAction(f, effective.event)), ...specReviewAction(f, effective), ...feedbackAction(statePath, f), ...postImplementAction(statePath, f), ...compactionAction(f, statePath), ...(resolution ? { resolved: resolution.record.id, response: resolution.response.value, continuation: resolution.record.continuation?.event ?? 'resume-stage' } : {}), dashboard: await render(statePath), event: input.id };
  });
}
export async function workflowDefaults() {
  const fields = JSON.parse(await readFile(fileURLToPath(new URL('../assets/workflow-defaults.json', import.meta.url)), 'utf8'));
  if (!fields || Array.isArray(fields) || typeof fields !== 'object' || !Object.keys(fields).length ||
      Object.entries(fields).some(([key, value]) => !/^[a-z_]+$/.test(key) || typeof value !== 'string' || /[\r\n]/.test(value))) fail('Invalid workflow defaults.');
  return fields;
}
export async function initializeWorkflow(root, input, revalidation = null) {
  root = await realpath(root);
  const assessment = newAssessmentPolicy(input.assess_change);
  await ensureArtifactIgnored(artifactJoin(root, 'make-it-work'));
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(input.ticket ?? '')) fail('Unsafe ticket.');
  if (!['guided', 'autonomous', 'autopilot'].includes(input.autonomy)) fail('Choose autonomy first.');
  // Opt-in startup boundary only. No parent lookup for ordinary Implement runs.
  const executionInput = input.epic_execution !== undefined || process.env.MIW_EPIC_EXECUTION
    ? await import('../../../scripts/epic-execution.mjs') : null;
  const execution = executionInput ? await executionInput.validateExecution(root, input, executionInput.executionInput(input)) : null;
  const repos = await snapshot(input.repos);
  const workspace = repos.length > 1 || repos[0].root !== root ? await approvedScope(root, input.ticket, input.repos) : null;
  // Single-repository runs save the base they are given. Record a tracking ref
  // as its branch name: delivery targets that branch, and the guard compares it.
  if (!workspace && typeof input.base === 'string' && input.base) input = { ...input, base: normalizeBaseInput(repos[0].root, input.base).base };
  if (!workspace && repos.some((repo) => repo.branch === input.base)) {
    if (input.proceed_on_base !== true) fail('Branch guard requires a feature branch.');
    explicit(input);
  }
  if (input.refinement_worker !== undefined && typeof input.refinement_worker !== 'boolean') fail('refinement_worker must be boolean.');
  if (input.refinement_worker && (input.autonomy !== 'autopilot' || workspace || input.offline_pending || ![undefined, 'here'].includes(input.refinement_destination))) fail('Refinement worker requires a new local single-repository Autopilot run.');
  const fields = await workflowDefaults();
  fields.change_assessment_policy = assessment;
  fields.jira_complexity_version = '1';
  fields.initial_complexity_spec_hash = 'none';
  if (execution) Object.assign(fields, { epic_execution: JSON.stringify(execution), testing_scope: execution.testing.mode,
    testing_scope_source: execution.testing.source, testing_scope_via: execution.testing.via });
  const epicLaunch = input.epic_launch ? epicLaunchMetadata(input.epic_launch)
    : epicLaunchMetadata(process.env.MIW_EPIC_LAUNCH, input.ticket);
  if (execution) fields.epic_launch = epicLaunchMetadata(execution);
  else if (epicLaunch) fields.epic_launch = epicLaunch;
  fields.artifact_naming_version = '1';
  fields.artifact_layout_version = '1';
  fields.activity_timing_version = '1';
  fields.post_implement_version = '1';
  const manifest = JSON.parse(await readFile(fileURLToPath(new URL('../../../.claude-plugin/plugin.json', import.meta.url)), 'utf8'));
  requireText(manifest.version, 'Plugin version');
  const time = revalidation?.runId ?? new Date().toISOString();
  if (revalidation) Object.assign(fields, { revalidation_version: '1', revalidation_id: revalidation.id,
    previous_run: revalidation.previousState });
  const baseline = await implementationBaseline(repos.map(repo => repo.root));
  if (input.retained_verification !== undefined) {
    explicit(input);
    if (!Array.isArray(input.retained_verification) || !input.retained_verification.length) fail('retained_verification must contain explicit decisions.');
    fields.retained_verification = JSON.stringify({ source: input.source, via: input.via, decisions: input.retained_verification.map(item => {
      if (!item || !Array.isArray(item.unverified) || !item.unverified.length) fail('Retained verification decisions must list unverified criteria.');
      return { decision: oneLine(item.decision, 'Retained decision'), reference: oneLine(item.reference, 'Decision reference'), unverified: item.unverified.map(value => oneLine(value, 'Unverified criterion')) };
    }) });
  }
  Object.assign(fields, { ticket: input.ticket, controller_version: '1', autonomy: input.autonomy, queued_autonomy: 'none',
    refinement_destination: input.refinement_destination ?? 'here', start_time: time, plugin_version: manifest.version,
    branch: repos[0].branch, base: workspace ? workspace.repos.find((repo) => repo.root === repos[0].root).base : requireText(input.base, 'Base branch'), head: repos[0].head,
    worktree_fingerprint: digest(JSON.stringify(repos)), workspace_snapshot: JSON.stringify(repos) });
  if (workspace?.checkout === 'worktree') Object.assign(fields, { branch_rename_version: '1', code_review_started: 'false' });
  if (input.refinement_worker) fields.refinement_worker_version = '1';
  fields.implementation_baseline = JSON.stringify({ version: 1, runId: time, origin_hash: digest(JSON.stringify(baseline)), repos: baseline });
  fields.test_map_baseline = JSON.stringify(await captureTestMapBaseline(repos.map(repo => repo.root)));
  fields.review_baseline_version = '1';
  fields.review_reconciliation_version = '1';
  try {
    fields.review_baseline = JSON.stringify({ version: 1, ticket: input.ticket, runId: time, repos: await captureReviewRepos(repos.map(repo => repo.root), time) });
  } catch (error) { fields.review_baseline_warning = JSON.stringify(`Starting review provenance could not be captured: ${error.message}`); }
  if (workspace) Object.assign(fields, { workspace_version: '1', workspace_contract: JSON.stringify(workspace), ...(workspace.repos.length > 1 ? { repo_impact_version: '1', repo_impact: 'none', repo_impact_hash: 'none', repo_impact_definition_hash: 'none', repo_impact_summary: '[]' } : {}) });
  if (!['here', 'slack-draft', 'slack-send'].includes(fields.refinement_destination)) fail('Invalid refinement destination.');
  if (input.offline_pending) {
    Object.assign(fields, { phase: 'close-the-gaps', status: 'Paused', pause_reason: 'offline refinement pending' });
    fields.pending_inputs = JSON.stringify([createPendingInput({ id: 'offline-refinement', kind: 'slack', waiting_for: 'pm', question: 'Waiting for answers to the saved refinement questions.' }, fields.phase, time)]);
  }
  const artifactRoot = artifactJoin(root, 'make-it-work');
  await mkdir(artifactRoot, { recursive: true });
  if (!(await lstat(artifactRoot)).isDirectory()) fail('Artifact root must not be a symlink.');
  const directory = path.join(artifactRoot, input.ticket);
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) fail('Run directory must not be a symlink.');
  // Refusing an existing state must not add a layout marker to a legacy run.
  for (const name of new Set([`${input.ticket}-state.md`, `miw-${input.ticket}-state.md`])) {
    try { await lstat(path.join(directory, name)); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    throw Object.assign(new Error('EEXIST: Workflow state already exists; resume its saved run.'), { code: 'EEXIST' });
  }
  const marker = { artifact_naming_version: 1, artifact_layout_version: 1, workflow: 'implement', ...(revalidation ? { revalidation_id: revalidation.id } : {}) };
  try { await writeFile(artifactJoin(directory, 'miw-run.json'), JSON.stringify(marker), { flag: 'wx' }); }
  catch (error) {
    if (error.code !== 'EEXIST' || !revalidation ||
        JSON.stringify(JSON.parse(await readFile(artifactJoin(directory, 'miw-run.json'), 'utf8'))) !== JSON.stringify(marker)) throw error;
  }
  for (const category of Object.keys(IMPLEMENT_DIRECTORIES)) await artifactDirectory(directory, category);
  const statePath = artifactJoin(directory, `${input.ticket}-state.md`);
  const markdown = `# Workflow state — ${input.ticket}\n\n\`\`\`\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | ${time} | start | ${fields.phase} | New ${input.autonomy} run; ${requireText(input.branch_guard, 'Branch guard outcome').replaceAll('|', '&#124;')}${input.refinement_worker ? '; Decision: Refinement worker enabled; source: user; via: flag; scope: local Autopilot refinement' : ''} |\n`;
  parseState(markdown, statePath);
  await writeFile(statePath, markdown, { flag: 'wx' });
  if (input.autonomy === 'autopilot') {
    const log = { root, skill: 'implement', ticket: input.ticket };
    let decisions;
    try {
      decisions = (await readFile(artifactJoin(directory, 'implement-autopilot-log.jsonl'), 'utf8')).trim().split('\n').filter(Boolean).map(line => JSON.parse(line));
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await updateLog({ ...log, command: 'init' });
      decisions = [];
    }
    if (!decisions.some(entry => entry.site === 'branch-guard')) await updateLog({ ...log, command: 'append', input: {
      phase: 'Start', site: 'branch-guard', kind: 'checkpoint', chosen: input.branch_guard,
      rationale: 'Branch guard outcome recorded with the verified initialization snapshot.',
    } });
  }
  const dashboard = await generateDashboard(statePath);
  const target = encodeURI(dashboard).replace(/[?#]/g, (character) => encodeURIComponent(character));
  return { state: statePath, dashboard, ...testMapContext(fields), output_directories: { ...IMPLEMENT_DIRECTORIES },
    startup_message: `[Open implementation dashboard](<${target}>)`,
    implementation_baseline: baseline, fields };
}
export function startupEnvelope(initialized) {
  const offline = initialized.fields.pause_reason === 'offline refinement pending';
  return { startup_message: initialized.startup_message,
    next_action: { type: 'assistant_message', delivery_status: 'not_sent', text: initialized.startup_message,
      instruction: 'Emit this clickable dashboard link now as a standalone assistant response with no tool calls, then finish the response. The Stop hook verifies actual chat and continues Context check automatically; no user acknowledgment is needed. Preserve an offline answer wait when applicable.' },
    continuation: offline ? 'wait_for_offline_answers' : 'continue_context_check_without_user_reply',
    runId: initialized.fields.start_time, state: initialized.state, dashboard: initialized.dashboard, ...implementOutputDirectories(initialized.fields),
    implementation_baseline: initialized.implementation_baseline, ...testMapContext(initialized.fields) };
}

cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--root', '--state', '--input']);
  if (!o.root) fail('Usage: workflow.mjs init|inspect|apply --root ROOT [--state STATE] [--input EVENT.json]');
  if (o.command === 'init') {
    const initialized = await initializeWorkflow(o.root, await jsonInput(o.input));
    const offline = initialized.fields.pause_reason === 'offline refinement pending';
    const continuation = offline ? 'wait_for_offline_answers' : 'continue_context_check_without_user_reply';
    let recovery;
    try { recovery = { startup_receipt: await saveInitializationRecord(initialized, continuation) }; }
    catch { recovery = { startup_receipt_warning: 'The recovery record could not be saved. Preserve the full initialization output.' }; }
    return { startup_message: initialized.startup_message,
      ...recovery,
      next_action: {
        type: 'assistant_message',
        delivery_status: 'not_sent',
        text: initialized.startup_message,
        instruction: 'Your very next output must be an assistant chat text block containing text above. This command has NOT sent that chat message. Emit it now as a standalone assistant response, with no tool calls. Finish that response so the Stop hook can verify its runtime text. For a normal run it automatically continues Context check without a user reply; pending offline refinement keeps its documented answer wait. This is not a pause or approval gate. If only tool calls/results have occurred since init, the message is still unsent. A later claim that it was sent does not deliver it.',
      },
      continuation,
      runId: initialized.fields.start_time,
      state: initialized.state, dashboard: initialized.dashboard, ...implementOutputDirectories(initialized.fields), implementation_baseline: initialized.implementation_baseline, ...testMapContext(initialized.fields) };
  }
  if (!o.state) fail('--state is required.');
  const savedPath = await within(o.root, o.state);
  const saved = parseState(await readFile(savedPath, 'utf8'), savedPath);
  if (saved.fields.testing_scope_version !== '1') fail('Start a fresh run with this plugin version; cross-version resume is unsupported.');
  if (o.command === 'inspect') { const markdown = await readFile(savedPath, 'utf8'); return { ...implementOutputDirectories(saved.fields), ...parseState(markdown, savedPath), ...testMapContext(saved.fields), ...postImplementAction(savedPath, saved.fields), state_hash: digest(markdown) }; }
  if (o.command === 'apply') return applyWorkflow({ root: o.root, statePath: o.state, input: await jsonInput(o.input) });
  fail('Unknown workflow command.');
});
