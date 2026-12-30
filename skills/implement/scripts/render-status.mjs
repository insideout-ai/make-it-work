#!/usr/bin/env node
import { plannedRun } from '../../../scripts/lib/planned.mjs';
import { formatStageDuration, WORKFLOW_STAGE_TIMERS } from '../../../scripts/lib/workflow-timing.mjs';
import { implementArtifactJoin, implementLayoutVersion, implementRunFor } from '../../../scripts/lib/implement-layout.mjs';
import { autonomyLabel } from '../../../scripts/lib/autonomy-labels.mjs';
import { feedbackArchiveName } from '../../../scripts/lib/feedback-archive-name.mjs';
import { readUsage } from '../../../scripts/usage.mjs';
import { readImplementationCost } from './implementation-cost-core.mjs';
import { readPostImplement } from './post-implement.mjs';
import { readPhaseBreakdown } from '../../../scripts/lib/cost-phases.mjs';
import { artifactReference } from '../../../scripts/lib/artifact-path.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { assessmentPhase, checkpointAssessment } from './assessment-audit.mjs';
import { assessmentPolicy, skipsFinalAssessment } from '../../../scripts/lib/change-assessment-policy.mjs';
import { assertNoPendingRename } from './branch-rename-guard.mjs';

import { randomUUID } from 'node:crypto';
import { auditMessage, auditLink, qualifyAuditLinks } from '../../../scripts/lib/audit-presentation.mjs';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertRunState, runArtifact, runArtifactName } from './artifact-layout.mjs';
import { readDelivery } from './delivery-progress.mjs';
import { baseLabel } from './delivery-observations.mjs';
import { readPublicationPermission } from './ticket-publication.mjs';
import { parseDecisionCell } from './workflow-decisions.mjs';
import { parseNoteCell } from './audit-notes.mjs';
import { pendingInputs } from './pending-input.mjs';
import { renderWorkspacePanel } from './workspace-view.mjs';
import { readScope } from './workspace-scope.mjs';
import { WORKFLOW_STYLES, WORKFLOW_TIMESTAMPS, WORKFLOW_SCROLL_HINTS, renderWorkflowHeader } from '../../../scripts/lib/workflow-dashboard.mjs';
import { generateArtifactPreviews } from '../../../scripts/lib/artifact-preview.mjs';
import { coverageSummary } from '../../../scripts/lib/test-coverage.mjs';
import { parseSteps, nextBatch, planHash } from '../../../scripts/lib/plan.mjs';
import { validateScopeDecision, regressionOmission } from '../../../scripts/lib/testing-scope.mjs';
import { parseTestingSummary } from './testing-summary.mjs';
import { finalScenarioResults, outcomeSentence, recordedWaiting } from './completion-summary.mjs';
import { summarizeAcceptance, acceptanceMarkdown } from './acceptance-summary.mjs';
import { atomicWrite } from '../../../scripts/lib/artifacts.mjs';
import { reportEpicProgress } from './epic-reporting.mjs';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_PATH = artifactResolve(SCRIPT_DIR, '../assets/status-template.html');
const LOGO_PATH = artifactResolve(SCRIPT_DIR, '../assets/insideout-ai-logo-base64.txt');

const REQUIRED_FIELDS = [
  'ticket', 'status', 'phase', 'autonomy', 'start_time', 'execution_mode',
  'inline_pause_mode', 'spec', 'spec_hash', 'plan', 'plan_version', 'plan_hash',
  'execution', 'review', 'review_cycle', 'fix_cycle', 'fix_plan_round_steps',
  'fix_plan_dispatch', 'replans_used', 'gate', 'pause_reason', 'branch', 'base',
  'head', 'worktree_fingerprint', 'execute_report', 'context_updated',
  'current_activity', 'real_rows_from',
];

// Hours without a checkpoint before an In Progress dashboard says it may have stopped.
const STALE_AFTER_HOURS = 3;
const STATUS_VALUES = new Set(['In Progress', 'Paused', 'Stopped', 'Complete']);
const PHASE_VALUES = new Set([
  'context-check', 'close-the-gaps', 'spec-approval', 'plan', 'plan-approval',
  'write-tests', 'execute', 'review', 'fix-plan', 'final-sync', 'final-approval', 'complete',
  'lightweight',
]);
const RISK_VALUES = new Set(['none', 'low', 'medium', 'high']);
const MODE_VALUES = new Set(['none', 'lightweight', 'planned', 'tdd']);
const MODE_SOURCE_VALUES = new Set(['none', 'assessed', 'user']);
const AUTONOMY_VALUES = new Set(['guided', 'autonomous', 'autopilot', 'pending']);
const EXECUTION_MODE_VALUES = new Set(['none', 'subagent-driven', 'inline']);
const INLINE_PAUSE_MODE_VALUES = new Set(['none', 'stop-after-each-step', 'run-straight-through']);
const EXECUTION_VALUES = new Set([
  'not-started', 'running', 'passed', 'verified-manually', 'guardrail', 'retry-limit', 'gate-failed',
  'gate-no-result', 'stopped',
]);
const REVIEW_VALUES = new Set(['not-started', 'clean', 'fix-required', 'replan-required', 'human-decision']);
const FIX_DISPATCH_VALUES = new Set(['none', 'sequential', 'parallel']);
const GATE_VALUES = new Set(['none', 'full-suite', 'scoped', 'scoped+full', 'progression-only', 'harness']);
const CANONICAL_PHASES = new Set([
  'context-check', 'close-the-gaps', 'plan', 'write-tests', 'execute', 'review', 'fix-plan',
  'final-sync', 'final-approval', 'complete',
]);
const BASELINE_PHASES = [
  'context-check', 'close-the-gaps', 'plan', 'execute', 'review', 'final-sync',
  'complete',
];

const PHASE_INFO = {
  'context-check': {
    label: 'Context Check',
    skill: '',
    tooltip: 'verifies the project already has the context (skills, rules) this pipeline needs before starting.',
  },
  // Shown only by projectVisualFlow; it is a step of the dashboard, not a workflow phase.
  'visual-flow': {
    label: 'Visual flow',
    skill: 'visual-code-flow',
    tooltip: 'draws how the process works today, before the refinement questions start.',
  },
  'close-the-gaps': {
    label: 'Refinement',
    skill: 'close-the-gaps',
    tooltip: 'refines the request into a reviewed, gap-checked spec via Q&A, ending in a spec-approval checkpoint.',
  },
  plan: {
    label: 'Plan',
    skill: 'plan-the-work',
    tooltip: 'turns the approved spec into a concrete, testable implementation plan, ending in a plan-approval checkpoint.',
  },
  'write-tests': {
    label: 'Write Tests',
    skill: 'write-the-tests',
    tooltip: 'prepares approved coverage in a fresh worker, checking regression baselines and expected progression failures before implementation.',
  },
  execute: {
    label: 'Execute',
    skill: 'execute',
    tooltip: 'implements the plan step by step and verifies its prepared tests and acceptance evidence.',
  },
  review: {
    label: 'Review',
    skill: 'review-the-code',
    tooltip: 'an independent pass reviews the implemented change for correctness and quality.',
  },
  'fix-plan': {
    label: 'Fix',
    skill: 'plan-the-work',
    tooltip: 'turns review or gate findings into new plan steps to implement.',
  },
  'final-sync': {
    label: 'Final Sync',
    skill: '',
    tooltip: 'updates the project\'s skills/docs to reflect what was actually built.',
  },
  'final-approval': {
    label: 'Final Approval',
    skill: '',
    tooltip: 'shows the completed diff, validation evidence, and delivery drafts for final review.',
  },
  complete: {
    label: 'Complete',
    skill: '',
    tooltip: 'the run has finished successfully.',
  },
  lightweight: {
    label: 'Implement (Lightweight)',
    skill: '',
    tooltip: 'a fresh subagent implements the approved spec directly, without a plan, test-first (TDD) steps or a regression gate.',
  },
};
const LIGHTWEIGHT_FIX_INFO = {
  label: 'Fix (Lightweight)',
  skill: '',
  tooltip: 'a fresh subagent fixes the review findings directly, without a plan.',
};
const SKIPPED_TOOLTIP = 'Skipped (Lightweight) — this low-risk run implements from the spec without a plan, TDD or regression gate.';
const MODE_LABELS = { lightweight: 'Lightweight', planned: 'Planned', tdd: 'TDD' };

const AUTONOMY_TOOLTIP =
  'Step-by-step: pauses for your approval after the spec, after the plan, and at every human decision along the way. Interactive: asks every initial refinement question and, for TDD only, the testing-scope question, then continues as Autopilot — later stages take their recommended option and record it. Autopilot: resolves every documented safe default without prompting, creates a feature branch from the base branch, and stops with a recorded reason when required facts are missing or contradictory. Workspace repository and branch selections always require explicit user confirmation before branch changes, in every mode.';
const PENDING_AUTONOMY_TOOLTIP =
  'not yet chosen — Context Check and/or Choose Autonomy are still running.';

function fail(message) {
  throw new Error(message);
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function section(markdown, heading) {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = markdown.match(new RegExp(`^## ${escaped}[ \\t]*\\r?\\n([\\s\\S]*?)(?=^## |(?![\\s\\S]))`, 'm'));
  if (!match) fail(`Missing required section: ## ${heading}`);
  return match[1].trim();
}

function parseInteger(fields, name, { min = 0 } = {}) {
  if (!/^\d+$/.test(fields[name] ?? '')) fail(`Field "${name}" must be an integer.`);
  const value = Number(fields[name]);
  if (!Number.isSafeInteger(value) || value < min) {
    fail(`Field "${name}" must be an integer >= ${min}.`);
  }
  return value;
}

function parseList(value, heading) {
  if (value === 'None') return [];
  const lines = value.split('\n').filter((line) => line.trim() !== '');
  const items = lines.map((line) => {
    const match = line.match(/^\s*[-*]\s+(.+?)\s*$/);
    if (!match) fail(`Section "${heading}" must contain "None" or a Markdown bullet list.`);
    return match[1];
  });
  if (items.length === 0) fail(`Section "${heading}" cannot be empty.`);
  return items;
}

function splitTableRow(line) {
  let body = line.trim();
  if (!body.startsWith('|') || !body.endsWith('|')) fail(`Malformed audit row: ${line}`);
  body = body.slice(1, -1);
  const cells = [];
  let cell = '';
  let escaped = false;
  for (const char of body) {
    if (escaped) {
      cell += char === '|' ? '|' : `\\${char}`;
      escaped = false;
    } else if (char === '\\') {
      escaped = true;
    } else if (char === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  if (escaped) cell += '\\';
  cells.push(cell.trim());
  return cells;
}

function parseIsoTimestamp(value, label) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)) {
    fail(`${label} has an invalid ISO 8601 UTC timestamp: ${value}`);
  }
  const epoch = Date.parse(value);
  if (!Number.isFinite(epoch)) fail(`${label} has an invalid timestamp: ${value}`);
  const normalized = value.includes('.') ? value : value.replace('Z', '.000Z');
  if (new Date(epoch).toISOString() !== normalized) {
    fail(`${label} has an invalid calendar timestamp: ${value}`);
  }
  return epoch;
}

function parseAudit(value) {
  const lines = value.split('\n').map((line) => line.trim()).filter(Boolean);
  if (lines.length < 2) fail('Audit log must contain its header and separator rows.');
  const header = splitTableRow(lines[0]);
  if (header.join('|') !== '#|Time|From|To|Outcome / reason') {
    fail('Audit log header must be: # | Time | From | To | Outcome / reason');
  }
  const separator = splitTableRow(lines[1]);
  if (separator.length !== 5 || separator.some((cell) => !/^:?-{3,}:?$/.test(cell))) {
    fail('Audit log separator row is malformed.');
  }
  return lines.slice(2).map((line, index) => {
    const cells = splitTableRow(line);
    if (cells.length !== 5) fail(`Audit row ${index + 1} must contain exactly five columns.`);
    const number = Number(cells[0]);
    if (!Number.isSafeInteger(number) || number !== index + 1) {
      fail(`Audit row numbers must be consecutive from 1; found "${cells[0]}".`);
    }
    if (!cells[2] || !cells[3] || !cells[4]) fail(`Audit row ${number} has an empty From, To, or Outcome cell.`);
    return {
      number,
      time: cells[1],
      epoch: parseIsoTimestamp(cells[1], `Audit row ${number}`),
      from: cells[2],
      to: cells[3],
      outcome: cells[4],
      ...parseDecisionCell(cells[4]),
      ...parseNoteCell(cells[4]),
    };
  });
}

const ADAPTIVE_FIELDS = ['risk', 'mode', 'mode_source', 'risk_rationale', 'escalations', 'implementation_report'];

// Adaptive workflow fields are opt-in: present only on runs created with adaptive_version: 1.
function validateAdaptiveFields(fields) {
  if (fields.adaptive_version === undefined) {
    if (fields.phase === 'lightweight') fail('Phase lightweight requires adaptive_version: 1.');
    return;
  }
  if (fields.adaptive_version !== '1') fail(`Unsupported adaptive_version: ${fields.adaptive_version}`);
  for (const name of ADAPTIVE_FIELDS) {
    if (!Object.hasOwn(fields, name) || fields[name] === '') fail(`Missing required state field: ${name}`);
  }
  if (!RISK_VALUES.has(fields.risk)) fail(`Unsupported risk: ${fields.risk}`);
  if (fields.mode === 'planned' && fields.planned_version !== '1') fail('Planned requires a fresh Planned-enabled run.');
  if (fields.mode === 'planned' && fields.phase === 'write-tests') fail('Planned skips Write Tests.');
  if (!MODE_VALUES.has(fields.mode)) fail(`Unsupported mode: ${fields.mode}`);
  if (!MODE_SOURCE_VALUES.has(fields.mode_source)) fail(`Unsupported mode_source: ${fields.mode_source}`);
  if ((fields.mode === 'none') !== (fields.mode_source === 'none')) fail('Fields "mode" and "mode_source" must both be none or both be set.');
  const escalations = parseInteger(fields, 'escalations');
  if (escalations > 1) fail('Field "escalations" exceeds its limit of 1.');
  if (fields.phase === 'lightweight' && fields.mode !== 'lightweight') fail('Phase lightweight requires mode: lightweight.');
  if (fields.implementation_report !== 'none') runArtifactName(fields.implementation_report, fields.ticket, 'implementation_report');
}

export function parseState(markdown, statePath = '') {
  const block = markdown.match(/^# Workflow state[^\r\n]*\r?\n\s*```[^\r\n]*\r?\n([\s\S]*?)\r?\n```/m);
  if (!block) fail('Could not find the workflow state field block.');
  const fields = {};
  for (const line of block[1].split('\n')) {
    if (!line.trim()) continue;
    const match = line.match(/^([a-z][a-z0-9_]*):\s*(.*?)\s*$/);
    if (!match) fail(`Malformed state field line: ${line}`);
    if (Object.hasOwn(fields, match[1])) fail(`Duplicate state field: ${match[1]}`);
    fields[match[1]] = match[2];
  }
  for (const name of REQUIRED_FIELDS) {
    if (!Object.hasOwn(fields, name) || fields[name] === '') fail(`Missing required state field: ${name}`);
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(fields.ticket)) {
    fail('Field "ticket" contains characters that are unsafe for an artifact filename.');
  }
  if (statePath) {
    const expected = `${fields.ticket}-state.md`;
    if (path.basename(artifactResolve(statePath)) !== (fields.artifact_naming_version === '1' && !expected.startsWith('miw-') ? `miw-${expected}` : expected)) {
      fail(`State filename must match its ticket field: expected ${expected}.`);
    }
  }
  for (const field of ['artifact_naming_version', 'artifact_layout_version', 'activity_timing_version', 'repo_impact_version']) if (fields[field] !== undefined && fields[field] !== '1') fail(`Unsupported ${field}.`);
  if (statePath) {
    const run = implementRunFor(statePath);
    if ((run?.version ?? 0) !== implementLayoutVersion(fields)) fail('Implement state and marker artifact layouts disagree.');
  }
  if (!STATUS_VALUES.has(fields.status)) fail(`Unsupported status: ${fields.status}`);
  if (fields.branch_rename_version !== undefined && (fields.branch_rename_version !== '1' || !['true', 'false'].includes(fields.code_review_started))) fail('Invalid branch rename capability or review-start marker.');
  if (fields.handoff_version !== undefined && fields.handoff_version !== '1') fail(`Unsupported handoff_version: ${fields.handoff_version}`);
  if (fields.review_scope_version !== undefined && fields.review_scope_version !== '1') fail('Unsupported review_scope_version.');
  if (fields.final_package_version !== undefined && fields.final_package_version !== '1') fail(`Unsupported final_package_version: ${fields.final_package_version}`);
  if (fields.acceptance_evidence_version !== undefined && (fields.acceptance_evidence_version !== '1' || fields.verification_version !== '1')) fail('Clause evidence requires acceptance_evidence_version: 1 and verification_version: 1.');
  if (fields.compaction_version !== undefined && !['1', '2'].includes(fields.compaction_version)) fail('Unsupported compaction_version.');
  if (fields.compaction_version !== undefined) {
    const checkpoints = fields.compaction_version === '2' ? ['pending', 'due', 'awaiting-continuation', 'continued', 'skipped', 'cancelled']
      : ['pending', 'offered', 'awaiting-continuation', 'declined', 'continued', 'skipped', 'cancelled'];
    if (!checkpoints.includes(fields.compaction_checkpoint)) fail('Invalid compaction checkpoint.');
    if (typeof fields.compaction_recovery !== 'string' || !fields.compaction_recovery.trim()
        || ['offered', 'awaiting-continuation'].includes(fields.compaction_checkpoint) && fields.compaction_recovery === 'none') fail('Compaction checkpoint needs its recovery artifact.');
  }
  if (fields.testing_scope_version !== undefined) {
    if (fields.testing_scope_version !== '1') fail('Unsupported testing_scope_version.');
    if (fields.testing_scope !== 'none') validateScopeDecision({ mode: fields.testing_scope, source: fields.testing_scope_source, via: fields.testing_scope_via, reason: 'Saved decision' });
    else if (fields.testing_scope_source !== 'none' || fields.testing_scope_via !== 'none') fail('Unset testing scope cannot have a decision source.');
  }
  if (fields.test_coverage_version !== undefined && fields.test_coverage_version !== '1') fail('Unsupported test_coverage_version.');
  if (fields.test_writing_version !== undefined && fields.test_writing_version !== '1') fail('Unsupported test_writing_version.');
  if (fields.phase === 'write-tests' && fields.test_writing_version !== '1') fail('Write Tests requires test_writing_version: 1.');
  if (fields.test_writing_version === '1') {
    for (const name of ['test_preparation', 'test_preparation_report']) {
      if (!fields[name]) fail(`Missing ${name}.`);
      if (fields[name] !== 'none') runArtifactName(fields[name], fields.ticket, name);
    }
  }
  if (fields.testing_readiness_version !== undefined && fields.testing_readiness_version !== '1') fail('Unsupported testing_readiness_version.');
  if (fields.verification_version !== undefined && fields.verification_version !== '1') fail(`Unsupported verification_version: ${fields.verification_version}`);
  for (const name of ['review_checks_version', 'feedback_evidence_version', 'test_map_policy_version']) if (fields[name] !== undefined && fields[name] !== '1') fail(`Unsupported ${name}: ${fields[name]}`);
  if (fields.plugin_version !== undefined && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(fields.plugin_version)) {
    fail('Unsupported plugin_version.');
  }
  if (fields.phase === 'final-approval' && fields.final_package_version !== '1') fail('Final approval requires final_package_version: 1.');
  if (!PHASE_VALUES.has(fields.phase)) fail(`Unsupported phase: ${fields.phase}`);
  if (!AUTONOMY_VALUES.has(fields.autonomy)) fail(`Unsupported autonomy: ${fields.autonomy}`);
  if (fields.queued_autonomy !== undefined && fields.queued_autonomy !== 'none' && !['guided', 'autonomous', 'autopilot'].includes(fields.queued_autonomy)) fail(`Unsupported queued autonomy: ${fields.queued_autonomy}`);
  if (fields.status === 'Complete' && fields.queued_autonomy && fields.queued_autonomy !== 'none') fail('A completed run cannot retain queued autonomy.');
  if (!EXECUTION_MODE_VALUES.has(fields.execution_mode)) fail(`Unsupported execution_mode: ${fields.execution_mode}`);
  if (!INLINE_PAUSE_MODE_VALUES.has(fields.inline_pause_mode)) fail(`Unsupported inline_pause_mode: ${fields.inline_pause_mode}`);
  if (!EXECUTION_VALUES.has(fields.execution)) fail(`Unsupported execution: ${fields.execution}`);
  if (!REVIEW_VALUES.has(fields.review)) fail(`Unsupported review: ${fields.review}`);
  if (!FIX_DISPATCH_VALUES.has(fields.fix_plan_dispatch)) fail(`Unsupported fix_plan_dispatch: ${fields.fix_plan_dispatch}`);
  if (!GATE_VALUES.has(fields.gate)) fail(`Unsupported gate: ${fields.gate}`);
  validateAdaptiveFields(fields);
  assessmentPolicy(fields);
  if (fields.current_activity_updated_at !== undefined && fields.current_activity_updated_at !== 'none') {
    parseIsoTimestamp(fields.current_activity_updated_at, 'Field "current_activity_updated_at"');
  }

  parseTestingSummary(fields.testing_summary);
  const audit = parseAudit(section(markdown, 'Audit log'));
  const reviewCycle = parseInteger(fields, 'review_cycle');
  const fixCycle = parseInteger(fields, 'fix_cycle');
  const replansUsed = parseInteger(fields, 'replans_used');
  if (reviewCycle > 4) fail('Field "review_cycle" exceeds its limit of 4.');
  if (fixCycle > 3) fail('Field "fix_cycle" exceeds its limit of 3.');
  if (replansUsed > 2) fail('Field "replans_used" exceeds its limit of 2.');
  parseInteger(fields, 'plan_version', { min: 1 });
  const realRowsFrom = parseInteger(fields, 'real_rows_from', { min: 1 });
  if (realRowsFrom > audit.length + 1) {
    fail('Field "real_rows_from" cannot be more than one row beyond the audit log.');
  }
  if (audit.length === 0 && !(
    fields.status === 'Paused' &&
    fields.phase === 'close-the-gaps' &&
    fields.pause_reason === 'offline refinement pending'
  )) {
    fail('Only a pending offline-refinement state may have an empty audit log.');
  }
  for (let index = Math.max(realRowsFrom, 2) - 1; index < audit.length; index += 1) {
    if (audit[index].epoch < audit[index - 1].epoch) {
      fail(`Real audit timestamps must not move backwards (row ${audit[index].number}).`);
    }
  }

  let fixPlanRoundSteps = null;
  if (fields.fix_plan_round_steps !== 'none') {
    fixPlanRoundSteps = parseInteger(fields, 'fix_plan_round_steps', { min: 1 });
  }

  return {
    fields,
    pendingInputs: pendingInputs(fields),
    audit,
    knownRegressions: parseList(section(markdown, 'Known regressions'), 'Known regressions'),
    decidedFindings: parseList(section(markdown, 'Decided findings'), 'Decided findings'),
    reviewCycle,
    fixCycle,
    fixPlanRoundSteps,
    replansUsed,
    realRowsFrom,
  };
}

export function parsePlanStatus(markdown) {
  const executionStatus = section(markdown, 'Execution Status');
  const modeMatch = executionStatus.match(/^\*\*Mode:\*\*\s*([^\n.—]+?)(?:\s+—|\.|$)/m);
  const progressMatch = executionStatus.match(/^\*\*Progress:\*\*\s*Step\s+(\d+)\s+of\s+(\d+)\s+complete\.?\s*$/m);
  if (!modeMatch) fail('Plan Execution Status is missing a parseable Mode line.');
  if (!progressMatch) fail('Plan Execution Status is missing a numeric "Step N of M complete" line.');
  const complete = Number(progressMatch[1]);
  const total = Number(progressMatch[2]);
  if (complete > total) fail('Plan progress cannot have more completed steps than total steps.');
  return { mode: modeMatch[1].trim(), complete, total };
}

function newSlot(phase, activationRow = null) {
  return { phase, activationRow };
}

function isAdaptive(state) {
  return state.fields.adaptive_version === '1';
}

function slotInfo(slot, state = null) {
  if (slot.finalizing) return {
    label: slot.completed ? 'Complete' : 'Finalizing', skill: '',
    tooltip: state && skipsFinalAssessment(state.fields)
      ? 'confirms the reviewed context, prepares the final package and captures session evidence. Additional change assessment runs only when explicitly requested.'
      : state?.fields.change_assessment_version === '1'
      ? 'updates project documentation, assesses code complexity and production risk, prepares final review, and collects session feedback. Its elapsed time includes the assessment.'
      : 'updates project documentation and prepares the completed work for final review.',
  };
  return slot.lightweightFix ? LIGHTWEIGHT_FIX_INFO : PHASE_INFO[slot.phase];
}

export function buildTimeline(state) {
  const adaptive = isAdaptive(state);
  const lightweightTimeline = adaptive && (state.fields.mode === 'lightweight' || state.fields.escalations === '1');
  let phases = state.fields.final_package_version === '1'
    ? [...BASELINE_PHASES.slice(0, -1), 'final-approval', 'complete']
    : BASELINE_PHASES;
  if (!plannedRun(state.fields) && state.fields.test_writing_version === '1') phases = phases.flatMap(phase => phase === 'execute' ? ['write-tests', phase] : [phase]);
  if (lightweightTimeline) phases = phases.flatMap((phase) => phase === 'review' ? ['lightweight', phase] : [phase]);
  const slots = phases.map((phase) => ({
    ...newSlot(phase),
    ...(lightweightTimeline && ['plan', 'write-tests', 'execute'].includes(phase) ? { skipped: true } : {}),
  }));
  const activatedPhases = new Set();
  let activeSlot = null;

  for (const row of state.audit) {
    if (row.note && row.from === row.to) continue;
    if (row.to === 'spec-approval' || row.to === 'plan-approval') continue;

    if (!CANONICAL_PHASES.has(row.to) && !(adaptive && row.to === 'lightweight')) continue;
    if (state.fields.test_writing_version !== '1' && activeSlot?.phase === 'fix-plan' && row.to === 'execute') continue;
    if (activeSlot?.phase === row.to) continue;

    // Adaptive runs never activate a skipped or already-passed baseline slot; such rows insert after the active slot.
    const escalation = adaptive && row.to === 'plan' && row.outcome.startsWith('Escalation:');
    const activeIndex = activeSlot ? slots.indexOf(activeSlot) : -1;
    let nextSlot;
    if (row.to !== 'fix-plan' && !escalation && !activatedPhases.has(row.to)) {
      nextSlot = slots.find((slot, index) => slot.phase === row.to && slot.activationRow === null &&
        (!adaptive || (!slot.skipped && index > activeIndex)));
      if (!nextSlot && !adaptive) fail(`Timeline could not find the baseline slot for ${row.to}.`);
    }
    if (nextSlot) {
      nextSlot.activationRow = row;
    } else {
      nextSlot = newSlot(row.to, row);
      const insertionIndex = activeSlot ? activeIndex + 1 : slots.length;
      slots.splice(insertionIndex, 0, nextSlot);
    }
    if (escalation) nextSlot.escalation = displayOutcome(row.outcome).slice('Escalation:'.length).trim();
    if (adaptive && row.to === 'lightweight' && ['review', 'final-approval'].includes(row.from)) nextSlot.lightweightFix = true;
    activatedPhases.add(row.to);
    activeSlot = nextSlot;
  }

  if (!plannedRun(state.fields) && state.fields.test_writing_version === '1') {
    for (const slot of slots.filter(item => item.phase === 'write-tests')) slot.preparationExempt = state.audit.find(row => row.number > (slot.activationRow?.number ?? Infinity) && row.from === 'write-tests' && row.to !== 'write-tests')?.outcome.includes('not-applicable') ?? false;
  }
  return { slots, activeSlot };
}

// Project adjacent final phases without changing the workflow's canonical timeline.
export function groupFinalization(timeline) {
  const slots = [];
  let activeSlot = null;
  for (const slot of timeline.slots) {
    if (!['final-sync', 'final-approval', 'complete'].includes(slot.phase)) {
      slots.push(slot);
      if (slot === timeline.activeSlot) activeSlot = slot;
      continue;
    }
    let group = slots.at(-1);
    if (!group?.finalizing) {
      group = { ...slot, finalizing: true, completed: false };
      slots.push(group);
    }
    if (slot.activationRow) {
      group.activationRow ??= slot.activationRow;
      group.phase = slot.phase;
      if (slot.phase === 'complete') {
        group.completed = true;
        group.completionRow = slot.activationRow;
      }
    }
    if (slot === timeline.activeSlot) activeSlot = group;
  }
  return { slots, activeSlot };
}

export const VISUAL_FLOW_REVIEW = 'visual-flow-review';
/**
 * Show a visual-flow run's first drawing as its own step before Refinement. The workflow phase is
 * close-the-gaps for both, so this is a projection for display: costs stay with Refinement.
 * The step ends when the drawing's review is answered, when its outcome is recorded as a decision
 * (Autopilot, or a drawing that failed), or at the first refinement question.
 */
export function projectVisualFlow(timeline, state) {
  if (state.fields.visual_flow_version !== '1') return timeline;
  const index = timeline.slots.findIndex((slot) => slot.phase === 'close-the-gaps');
  if (index < 0) return timeline;
  const refinement = timeline.slots[index];
  const start = refinement.activationRow;
  let end = null;
  for (const row of start ? state.audit : []) {
    if (row.number <= start.number) continue;
    if (row.to !== 'close-the-gaps') break;
    if (row.outcome.startsWith(`Input ${VISUAL_FLOW_REVIEW} resolved:`) || row.outcome.startsWith('Decision: Visual flow ') ||
        (row.outcome.startsWith('Awaiting user input:') && !row.outcome.includes(`[pending-input: ${VISUAL_FLOW_REVIEW}]`))) { end = row; break; }
  }
  const drawing = Boolean(start) && !end && refinement === timeline.activeSlot && state.fields.phase === 'close-the-gaps';
  const step = newSlot('visual-flow', end || drawing ? start : null);
  const next = drawing ? { ...refinement, activationRow: null } : end ? { ...refinement, activationRow: end } : refinement;
  const slots = [...timeline.slots.slice(0, index), step, next, ...timeline.slots.slice(index + 1)];
  return { slots, activeSlot: drawing ? step : timeline.activeSlot === refinement ? next : timeline.activeSlot };
}

function costPhaseForSlot(slot) {
  return slot.finalizing ? 'finalizing' : slot.lightweightFix ? 'lightweight-fix' : slot.phase;
}

// Use the same projection as the visible timeline, including hidden approval
// boundaries and legacy fix execution. Only real timestamps grant attribution.
export function costPhaseIntervals(state) {
  const { slots } = groupFinalization(buildTimeline(state));
  const activations = new Map(slots.filter(slot => slot.activationRow).map(slot => [slot.activationRow.number, slot]));
  const intervals = [];
  let active = null;
  for (const row of state.audit) {
    active = activations.get(row.number) ?? active;
    if (!active || row.number < state.realRowsFrom || !Number.isFinite(row.epoch)) continue;
    const phase = costPhaseForSlot(active);
    if (intervals.at(-1)?.phase !== phase) intervals.push({ at: row.epoch, phase,
      label: active.finalizing ? 'Finalizing' : slotInfo(active, state).label });
  }
  return intervals;
}

export function formatDuration(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) fail('Cannot format a negative or invalid duration.');
  let seconds = Math.floor(milliseconds / 1000);
  const days = Math.floor(seconds / 86400);
  seconds %= 86400;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  seconds %= 60;
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (hours) parts.push(`${hours}h`);
  if (minutes) parts.push(`${minutes}m`);
  if (seconds || parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(' ');
}

function validateArtifactPath(value, field, ticket) {
  if (value === 'none') return null;
  return runArtifactName(value, ticket, `Field "${field}"`);
}

function artifactLink(value, field, ticket, label) {
  const relative = validateArtifactPath(value, field, ticket);
  if (!relative) return '<span class="none">Not yet created</span>';
  return `<a href="${escapeHtml(relative)}" title="${escapeHtml(value)}">${escapeHtml(label)}</a>`;
}

function artifactTileContent(label, link) {
  return link.startsWith('<a ')
    ? `<div class="label">${link}</div>`
    : `<div class="label">${escapeHtml(label)}</div>${link}`;
}

function renderListSection(title, items) {
  if (items.length === 0) return '';
  return `<h2>${escapeHtml(title)}</h2>\n<ul>\n${items.map((item) => `  <li>${escapeHtml(item)}</li>`).join('\n')}\n</ul>`;
}

function slotState(slot, activeSlot, status) {
  if (!slot.activationRow) return slot.skipped ? 'skipped' : 'not-reached';
  if (slot !== activeSlot) return 'passed';
  if (status === 'Complete') return 'passed';
  if (status === 'In Progress') return 'current spinning';
  if (status === 'Paused') return 'current';
  return 'failed';
}

const DELIVERY_LABELS = {
  'not-started': 'Optional', offered: 'Awaiting choice', 'awaiting-approval': 'Awaiting approval',
  running: 'Running', partial: 'Partially delivered', failed: 'Failed', delivered: 'Delivered',
  declined: 'Not requested', unknown: 'Status unavailable',
};
const DELIVERY_PENDING = new Set(['not-started', 'offered', 'awaiting-approval', 'running']);

function renderTimeline(state, timeline, planStatus, invalidTimestampFrom, delivery, feedback = null, now = null, cost = null) {
  const { slots, activeSlot } = timeline;
  const collectingFeedback = state.fields.status === 'Complete' && feedback?.status === 'collecting';
  const activated = slots.filter((slot) => slot.activationRow);
  const phaseCosts = new Map((readPhaseBreakdown(cost)?.rows ?? []).map(row => [row.phase, row]));
  const costSlots = new Map();
  for (const slot of activated.filter(slot => !slot.skipped)) {
    const phase = costPhaseForSlot(slot);
    const previous = costSlots.get(phase);
    costSlots.set(phase, { last: slot, count: (previous?.count ?? 0) + 1 });
  }

  const steps = slots.map((slot, index) => {
    const finalizingFeedback = collectingFeedback && slot.finalizing && slot.completed;
    const info = { ...slotInfo(slot, state), ...(finalizingFeedback ? { label: 'Finalizing' } : {}) };
    const dotState = finalizingFeedback ? 'current spinning' : slotState(slot, activeSlot, state.fields.status);
    const isActive = slot === activeSlot;
    const passed = dotState === 'passed';
    const symbol = passed ? '✓' : dotState === 'failed' ? '✗' : '';
    const lineClass = passed || dotState.startsWith('current') ? ' line-green' : '';
    const label = escapeHtml(info.label) + (info.skill && info.skill !== 'execute' ? `<span class="phase-skill">(${escapeHtml(info.skill)})</span>` : '');
    const currentLabel = isActive && state.fields.status === 'In Progress' ? ' current-label' : '';
    const pieces = ['<div class="phase-step">'];
    if (index > 0) pieces.push(`  <div class="line${lineClass}"></div>`);
    const tooltip = dotState === 'skipped' ? SKIPPED_TOOLTIP
      : slot.escalation !== undefined ? `Escalated: ${slot.escalation} — ${info.tooltip}` : info.tooltip;
    pieces.push(`  <div class="phase-dot ${dotState}" title="${escapeHtml(`${slot.phase}: ${tooltip}`)}">${symbol}</div>`);
    pieces.push(`  <div class="phase-label${currentLabel}">${label}</div>`);

    let modeText = null;
    let modeDetails = null;
    if (isActive && slot.phase === 'visual-flow' && state.pendingInputs?.some((input) => input.id === VISUAL_FLOW_REVIEW)) modeText = 'Ready for you to look at';
    if (isActive && slot.phase === 'write-tests') modeText = 'Preparing coverage · implementation has not advanced';
    if (slot.phase === 'write-tests' && slot.preparationExempt) modeText = 'Not applicable — manual verification';
    if (isActive && slot.phase === 'plan' && state.fields.phase === 'plan-approval') modeText = 'Awaiting plan approval';
    if (isActive && slot.phase === 'execute') {
      if (!planStatus) fail('An active Execute phase requires a readable plan Execution Status.');
      modeText = `Step ${planStatus.complete} of ${planStatus.total} complete`;
      modeDetails = `${planStatus.mode} · ${modeText}`;
      if (state.fields.status === 'In Progress' && planStatus.activeSteps?.length) {
        const ids = planStatus.activeSteps.map((step) => step.number);
        modeText = `${ids.length === 1 ? 'Step' : 'Steps'} ${ids.join(', ')} of ${planStatus.total}`;
        modeDetails = `${planStatus.mode} · Running ${ids.length === 1 ? 'step' : 'steps'} ${ids.join(', ')} of ${planStatus.total} · ${planStatus.complete} of ${planStatus.total} verified complete`;
      }
    } else if (isActive && slot.phase === 'fix-plan' && state.fixPlanRoundSteps !== null) {
      if (!planStatus) fail('An active Fix phase with sized steps requires a readable plan Execution Status.');
      const localComplete = planStatus.complete - (planStatus.total - state.fixPlanRoundSteps);
      if (localComplete < 0 || localComplete > state.fixPlanRoundSteps) {
        fail('Current fix-round progress is inconsistent with the plan and fix_plan_round_steps.');
      }
      modeText = `${planStatus.mode} · Step ${localComplete} of ${state.fixPlanRoundSteps} complete`;
    }
    if (isActive && slot.finalizing && !slot.completed) {
      const awaiting = state.pendingInputs?.some((input) => input.kind === 'approval' && input.phase === 'final-approval');
      modeText = slot.phase === 'final-sync' ? 'Updating project docs'
        : awaiting ? 'Awaiting final approval'
          : state.fields.change_assessment_version === '1' && state.fields.current_activity === 'Assessing code complexity and production risk'
            ? 'Assessing code complexity and production risk' : 'Preparing final review';
    }
    if (slot.finalizing && slot.completed && feedback) {
      modeText = feedback.captureOnly ? (feedback.status === 'collecting' ? 'Capturing session evidence' : feedback.status === 'saved' ? 'Session evidence captured' : 'Session capture unavailable') : feedback.status === 'collecting' ? 'Collecting session feedback'
        : feedback.status === 'saved' ? 'Session feedback saved' : 'Session feedback unavailable';
    }
    if (slot.finalizing && slot.completed && cost?.status === 'calculating') modeText = 'Calculating cost…';
    if (dotState === 'skipped') modeText = 'Skipped';
    else if (slot.escalation !== undefined && !modeText) modeText = 'Escalated to TDD';
    if (modeText) pieces.push(`  <div class="phase-mode"${modeDetails ? ` title="${escapeHtml(modeDetails)}"` : ''}>${escapeHtml(modeText)}</div>`);

    if ((passed || finalizingFeedback) && (slot.phase !== 'complete' || slot.finalizing)) {
      const activatedIndex = activated.indexOf(slot);
      const next = slot.completionRow ? { activationRow: slot.completionRow } : activated[activatedIndex + 1];
      if (next) {
        const duration = slot.activationRow.number < state.realRowsFrom || next.activationRow.number < state.realRowsFrom ||
          next.activationRow.number >= invalidTimestampFrom
          ? '—'
          : formatStageDuration((slot.finalizing && slot.completed ? feedbackEndpoint(feedback, now, next.activationRow.epoch) : next.activationRow.epoch) - slot.activationRow.epoch);
        const elapsed = slot.finalizing && slot.completed && feedback?.status === 'collecting' && now === null && duration !== '—'
          ? ` data-stage-elapsed="${next.activationRow.epoch - slot.activationRow.epoch}" data-stage-since="${next.activationRow.epoch}"` : '';
        pieces.push(`  <div class="phase-duration"${elapsed}>${duration}</div>`);
      }
    }

    const phase = costPhaseForSlot(slot);
    const phaseCost = phaseCosts.get(phase);
    const costSlot = costSlots.get(phase);
    if (phaseCost && costSlot?.last === slot) {
      const rounds = costSlot.count > 1;
      pieces.push(`  <div class="phase-cost" aria-label="${escapeHtml(`${info.label}: estimated cost, partial coverage${rounds ? ', all rounds' : ''}`)}">~$${phaseCost.usd.toFixed(4)}${rounds ? '<span class="phase-cost-rounds">all rounds</span>' : ''}</div>`);
    }

    if (isActive && !(slot.finalizing && slot.completed && state.fields.status === 'Complete')) {
      const slug = state.fields.status.toLowerCase().replaceAll(' ', '-');
      pieces.push(`  <div class="phase-status status-${slug}">${escapeHtml(state.fields.status)}</div>`);
    }
    // Saved audit timestamps keep generated bytes stable. The browser advances
    // only this unfinished visit, including recorded waits and stops.
    if (isActive && !passed && !finalizingFeedback && !slot.completed && !slot.skipped && slot.phase !== 'complete') {
      const start = slot.activationRow;
      const last = state.audit.at(-1);
      const end = now ?? last?.epoch;
      const reliable = start && last && start.number >= state.realRowsFrom && last.number < invalidTimestampFrom &&
        Number.isFinite(start.epoch) && Number.isFinite(last.epoch) && Number.isFinite(end) &&
        last.epoch >= start.epoch && end >= last.epoch;
      const elapsed = reliable && now === null
        ? ` data-stage-elapsed="${end - start.epoch}" data-stage-since="${end}"` : '';
      pieces.push(`  <div class="phase-duration"${elapsed}>${reliable ? formatStageDuration(end - start.epoch) : '—'}</div>`);
    }

    pieces.push('</div>');
    return pieces.join('\n');
  });
  if (!collectingFeedback && state.fields.status === 'Complete' && state.fields.final_package_version === '1') {
    const status = delivery?.status ?? 'not-started';
    const dot = status === 'delivered' ? 'passed' : ['failed', 'partial', 'unknown'].includes(status) ? 'failed'
      : status === 'running' ? 'current spinning' : status === 'awaiting-approval' ? 'current' : 'optional';
    const symbol = status === 'delivered' ? '✓' : dot === 'failed' ? '✗' : '';
    const duration = delivery?.startedAt && delivery.completedAt
      ? `<div class="phase-duration">${formatDuration(Math.max(0, Date.parse(delivery.completedAt) - Date.parse(delivery.startedAt)))}</div>` : '';
    steps.push(`<div class="phase-step optional-step">\n  <div class="line"></div>\n  <div class="phase-dot ${dot}" title="Optional delivery: ${escapeHtml(DELIVERY_LABELS[status])}. Commits, pushes, and PRs require approval of the exact delivery plan.">${symbol}</div>\n  <div class="phase-label">Deliver</div>\n  <div class="phase-mode">${deliveryLabel(delivery)}</div>\n${duration}</div>`);
  }
  return steps.join('\n');
}

function renderCurrentActivity(state, timeline) {
  if (!timeline.activeSlot || state.fields.status !== 'In Progress') return '';
  const label = escapeHtml(slotInfo(timeline.activeSlot).label);
  const hasActivity = state.fields.current_activity !== 'none';
  const activity = hasActivity ? escapeHtml(state.fields.current_activity)
    : `${label} is in progress. No activity details have been reported yet.`;
  const updatedAt = state.fields.current_activity_updated_at;
  const timestamp = updatedAt && updatedAt !== 'none'
    ? `<time class="ts" datetime="${escapeHtml(updatedAt)}" data-ts="${escapeHtml(updatedAt)}">${escapeHtml(updatedAt)}</time>`
    : 'unavailable';
  // A lost delegate recorded after the latest activity replaces the running state.
  const lost = state.audit.findLast((row) => row.note?.kind === 'interruption' && row.to === state.fields.phase);
  const lastActivity = state.audit.findLast((row) => row.note?.kind === 'activity');
  if (lost && (!lastActivity || lost.number > lastActivity.number)) {
    return `<section class="current-activity interrupted" aria-label="Current activity">
  <strong>${label} interrupted</strong>
  <p class="phase-activity">${escapeHtml(lost.outcome)}</p>
  <p class="activity-updated">Recorded: <time class="ts" datetime="${escapeHtml(lost.time)}" data-ts="${escapeHtml(lost.time)}">${escapeHtml(lost.time)}</time></p>
</section>`;
  }
  // The page is a static snapshot; the browser decides whether it has gone quiet.
  const stale = hasActivity && updatedAt && updatedAt !== 'none'
    ? `\n  <p class="activity-stale" data-stale-since="${escapeHtml(updatedAt)}" data-stale-after-hours="${STALE_AFTER_HOURS}" hidden></p>` : '';
  return `<section class="current-activity" aria-label="Current activity">
  <strong>${label} in progress</strong>
  <p class="phase-activity">${activity}</p>
  ${hasActivity ? `<p class="activity-updated">Last updated: ${timestamp}</p>` : ''}${stale}
</section>`;
}

function feedbackEndpoint(feedback, now, fallback) {
  if (feedback?.status === 'collecting') return Math.max(fallback, now ?? fallback);
  const value = Date.parse(feedback?.finalizedAt);
  return Number.isFinite(value) && value >= fallback ? value : fallback;
}
export function timingDetails(state, invalidTimestampFrom, feedback, now) {
  if (state.audit.length < 2 || state.realRowsFrom > state.audit.length || Number.isFinite(invalidTimestampFrom)) return null;
  const first = state.audit[state.realRowsFrom - 1];
  const last = state.fields.status === 'Complete'
    ? state.audit.findLast((row) => row.to === 'complete' && row.from !== row.to) ?? state.audit.at(-1)
    : state.audit.at(-1);
  if (last.number < first.number) return null;
  const end = state.fields.status === 'Complete' ? feedbackEndpoint(feedback, now, last.epoch) : last.epoch;
  const formatted = formatDuration(end - first.epoch);
  // Stable source bytes preserve feedback evidence; the existing page-load script hydrates live elapsed values.
  const live = state.fields.status === 'Complete' && feedback?.status === 'collecting' && now === null;
  const total = live ? `<span data-elapsed-start="${first.epoch}" data-elapsed-min-end="${last.epoch}">${formatted}</span>` : formatted;
  return { total, elapsedMs: end - first.epoch, first, last, feedbackCollecting: feedback?.status === 'collecting', feedbackEndpoint: state.fields.status === 'Complete' && (feedback?.status === 'collecting' || Number.isFinite(Date.parse(feedback?.finalizedAt))), feedbackExcluded: state.fields.status === 'Complete' && feedback?.status !== 'collecting' && !Number.isFinite(Date.parse(feedback?.finalizedAt)) };
}

const displayOutcome = auditMessage;
function evidenceLink(state, reference, label, integrity) {
  if (state.auditDirectory && reference.startsWith(state.auditDirectory + path.sep)) reference = reference.slice(state.auditDirectory.length + 1);
  return auditLink(reference, label, state.fields.ticket, integrity);
}
const auditPhaseLabel = phase => ({ start: 'Start', 'spec-approval': 'Requirements approval', 'plan-approval': 'Plan approval' }[phase]) ?? PHASE_INFO[phase]?.label ?? phase;

function renderReadinessResult(state, text) {
  const match = text.match(/^Result: Testing readiness completed before planning\. Baselines: (.+?)\.(?:; selection: (.+))?; evidence: (.+); (.+); sha256:([a-f0-9]{64})$/);
  if (!match) return null;
  const [, baselines, selectionText, receiptPath, reportPath] = match;
  let receipt, report;
  try {
    receipt = validateArtifactPath(receiptPath, 'readiness receipt', state.fields.ticket);
    report = validateArtifactPath(reportPath, 'readiness report', state.fields.ticket);
  } catch { return null; }
  const version = receipt?.match(/-readiness-v([1-9]\d*)\.json$/)?.[1];
  const names = (suffix) => [`${state.fields.ticket}-${suffix}`, `miw-${state.fields.ticket}-${suffix}`];
  if (!version || !names(`readiness-v${version}.json`).includes(path.posix.basename(receipt)) ||
      !names(`testing-readiness${version === '1' ? '' : `-v${version}`}.md`).includes(path.posix.basename(report))) return null;
  const rows = baselines.split(', ').map(value => value.match(/^(.+)=(pass|fail|not-run|not-applicable)$/));
  if (rows.some(row => !row)) return null;
  const passed = rows.every(row => row[2] === 'pass');
  const limited = rows.some(row => ['fail', 'not-run'].includes(row[2]));
  const title = passed ? 'Tests before changes passed' : limited ? 'Tests before changes have limitations' : 'Tests before changes';
  const summaries = rows.map(([, repo, baseline]) => {
    const name = repo;
    return baseline === 'pass' ? `Existing tests passed for ${name}.` :
      baseline === 'fail' ? `Existing tests failed for ${name}.` :
      baseline === 'not-run' ? `Existing tests were not run for ${name}.` :
      `Manual verification selected for ${name}; no automated tests were run.`;
  });
  let selection = null;
  if (selectionText) try {
    const data = JSON.parse(selectionText);
    if (Array.isArray(data) && data.length === rows.length && new Set(data.map(row => row?.Repo)).size === rows.length &&
        data.every(row => rows.some(item => item[1] === row?.Repo) && ['Repo', 'Behavior', 'Tests', 'Why these tests', 'Selection evidence', 'Result', 'Limitations'].every(key => typeof row[key] === 'string' && row[key].trim()))) selection = data;
  } catch { /* Historical or malformed explanations never imply coverage. */ }
  // Selection, rationale and exact commands already live in the readiness report.
  // Keep observed outcomes and all recorded limitations visible here.
  const limitations = selection?.filter(row => row.Limitations.toLowerCase() !== 'none')
    .map(row => `${row.Repo}: ${row.Limitations}`) ?? [];
  const observations = selection?.filter(row => /[0-9]|\b(?:skipped|failed|failures|not[- ]run|not checked|unavailable|unknown|missing|blocked|partial|manual)\b/i.test(row.Result))
    .map(row => `${row.Repo}: ${row.Result}`) ?? [];
  const summary = summaries.map(value => escapeHtml(value)).join(' ');
  const results = observations.length ? ` Results: ${escapeHtml(observations.join('; '))}.` : '';
  const qualification = limitations.length ? ` Limitations: ${escapeHtml(limitations.join('; '))}` : '';
  const selectionMissing = selection ? '' : ' Test selection reason was not recorded.';
  const action = limited ? ' Review the failures or missing checks before planning.' : '';
  const link = evidenceLink(state, report, 'View test report', { hash: match[5] });
  return `<span class="readiness-result"><strong>${title}.</strong> ${summary}${results}${qualification}${selectionMissing}${action} ${link}</span>`;
}

function renderAuditOutcome(state, outcome, acceptance = null, assessment = null, row = null) {
  const text = displayOutcome(outcome);
  const gate = text.match(/^Result: Completion gate: (PASS|FAIL|NO RESULT)\. (\d+) run\(s\); (\d+) not run; (\d+) unmapped\.; evidence: regression [A-Za-z0-9][A-Za-z0-9._:-]*; manifest sha256:[a-f0-9]{64}; result sha256:[a-f0-9]{64}$/);
  if (gate) {
    const [, result, runs, skipped, unmapped] = gate;
    const title = result === 'PASS' ? 'Completion tests passed.' : result === 'FAIL' ? 'Completion tests failed.' : 'Completion tests have no overall result.';
    const ran = runs === '0' ? 'No test commands ran' : runs === '1' ? 'One test command ran' : `${runs} test commands ran`;
    const notRun = skipped === '0' ? 'none were skipped' : skipped === '1' ? '1 was skipped' : `${skipped} were skipped`;
    const gap = unmapped === '0' ? '' : ` For ${unmapped === '1' ? 'one requested check' : `${unmapped} requested checks`}, we couldn’t confirm which tests to run.`;
    return escapeHtml(`${title} ${ran}; ${notRun}.${gap}`);
  }
  const verification = text.match(/^Result: Verification ledger validated(?: for ([A-Z_]+)| (\(partial check\)))\. Gate: (.+); acceptance: (\d+)\/(\d+) verified\.; evidence: (.+); sha256:([a-f0-9]{64})$/);
  if (verification) {
    const [, , partial, gateResult, verified, total, reference, hash] = verification;
    const result = ({ pass: 'passed', fail: 'failed', 'not-run': 'not run' })[gateResult.toLowerCase()] ?? gateResult.toLowerCase();
    const summary = `Requirements verification checked${partial ? ' (partial check)' : ''}. ${verified}/${total} acceptance checks have recorded outcomes; completion tests: ${result}.`;
    // Link the source record for historical events; a current derived Markdown
    // report may describe a different verification result at the same path.
    const report = acceptance?.source === reference ? acceptance.report : null;
    return `${escapeHtml(summary)} ${evidenceLink(state, report ?? reference, report ? 'View verification report' : 'View verification record', { hash, ...(report ? { hashFile: reference } : {}) })}`;
  }
  const readiness = renderReadinessResult(state, text);
  if (readiness) return readiness;
  const preparation = text.match(/^Test preparation (ready|blocked|not-applicable)(?:: |; )(.+?)(; Test coverage: (?:\d+ progression \/ \d+ regression scenarios planned|unavailable))?(\. Implementation remains unverified\.)?$/);
  if (preparation) {
    try {
      const report = validateArtifactPath(preparation[2], 'test_preparation_report', state.fields.ticket);
      if (report && /-plan-tests-[1-9]\d*\.md$/.test(report)) {
        const status = { ready: 'Tests prepared', blocked: 'Test preparation blocked', 'not-applicable': 'Test preparation not required' }[preparation[1]];
        const coverage = preparation[3]?.slice(2).replace('Test coverage:', 'Planned coverage:').replace('progression', 'feature');
        return `${status}${coverage ? ' · ' + escapeHtml(coverage) : ''}. Implementation remains unverified. ${evidenceLink(state, report, 'View preparation report')}`;
      }
    } catch { /* Preserve unrecognized historical entries as plain text. */ }
  }
  if (text.startsWith('Result: Change assessment — ')) {
    const split = text.lastIndexOf('; evidence: ');
    const reference = text.slice(split + '; evidence: '.length);
    const files = ['change-assessment', 'complexity'].flatMap(suffix => ['md', 'json'].flatMap(extension => [`${state.fields.ticket}-${suffix}.${extension}`, `miw-${state.fields.ticket}-${suffix}.${extension}`]));
    if (split >= 0 && files.includes(reference)) {
      const label = text.slice(0, split);
      // Historical notes may embed the entire rationale. Keep the row scannable;
      // the linked report retains the detail for this result.
      const ratings = label.match(/^Result: Change assessment — Code complexity: (Low|Medium|High); Production risk: (Low|Medium|High); completeness: (complete|partial)(?:; rationale: [\s\S]*)?$/);
      const summary = ratings
        ? `Code complexity: ${ratings[1]} · Production risk: ${ratings[2]} · ${ratings[3] === 'partial' ? 'Partial assessment' : 'Complete assessment'}`
        : label;
      const unavailable = assessmentReportUnavailable(row, assessment);
      const readable = summary.replace(/^Result: Change assessment — /, 'Change assessment: ').replace('; completeness: ', ' · ').replace('; reason: ', '. ');
      return `${escapeHtml(readable)} · ${unavailable ? '<span class="none">Original report unavailable</span>' : evidenceLink(state, reference, 'View assessment report')}`;
    }
  }
  const breakdown = text.match(/^(Result: (?:Execute|Lightweight) time breakdown \(elapsed estimate\): .*); evidence: ((?:reports\/)?(?:miw-)?time-breakdown-(?:execute|lightweight)-[1-9]\d*\.json)$/);
  if (breakdown) {
    const total = breakdown[1].match(/^Result: (?:Execute|Lightweight) time breakdown \(elapsed estimate\): (.+?) total/)?.[1];
    return total ? `Implementation time: about ${escapeHtml(total)} (elapsed estimate). ${evidenceLink(state, breakdown[2], 'View timing details')}` : escapeHtml(text);
  }
  const packageResult = text.match(/^Result: Final approval package built\.?; evidence: (.+); sha256:\s*[a-f0-9]{64}(?: \[audit-note: result; id: final-package:[a-f0-9]{64}\])?$/i);
  const filename = `${state.fields.ticket}-final-package.md`;
  const expectedPath = runArtifact(state.fields.ticket, filename, state.fields);
  if (packageResult && packageResult[1] === expectedPath) {
    const hash = text.match(/sha256:\s*([a-f0-9]{64})/i)?.[1];
    return `Final package ready. ${evidenceLink(state, expectedPath, 'View package', { hash, hashFile: expectedPath.replace(/\.md$/, '.json') })}`;
  }
  if (text === 'Result: Session feedback saved; evidence: workflow-feedback.md') {
    return `Session feedback saved. ${laterAuditNote(state, row, /^feedback-(?:saved|unavailable):/) ? '<span class="none">Original report unavailable</span>' : evidenceLink(state, 'workflow-feedback.md', 'Read feedback')}`;
  }
  const archiveName = feedbackArchiveName(text);
  if (archiveName) {
    if (laterAuditNote(state, row, /^feedback-archive-/)) return 'Local transcript ZIP saved (raw, potentially sensitive). See latest archive outcome below.';
    return `Local transcript ZIP saved (raw, potentially sensitive). <a href="${escapeHtml(archiveName)}" download>Download ZIP</a>`;
  }
  const linked = renderAdditionalAuditResult(state, text, row);
  if (linked) return linked;
  // Unknown prose is never truncated or reinterpreted. Retain its information,
  // removing only typed display prefixes and documented evidence digests.
  if (!text.startsWith('Result:')) return escapeHtml(text);
  const readable = text.replace(/^Result: /, '')
    .replace(/(?:;\s*)?(?:(?:manifest|result)\s+)?\bSHA-?256\s*[:=]?\s*[a-f0-9]{7,64}\b/gi, '')
    .replace(/;\s*;/g, ';').replace(/;\s*$/, '').replace(/\s{2,}/g, ' ').trim();
  return escapeHtml(readable);
}

function assessmentReportUnavailable(row, assessment) {
  return row?.note?.id.startsWith('change-assessment:') && row.note.id !== assessment?.audit_id;
}

function laterAuditNote(state, row, pattern) {
  return row && state.audit.some(other => other.number > row.number && pattern.test(other.note?.id ?? ''));
}

function renderAdditionalAuditResult(state, text, row) {
  let match = text.match(/^Interrupted: The review agent for cycle (\d+), dispatched .+, ended without a report or handoff; review must run again; evidence: .+$/);
  if (match) return `Review round ${match[1]} ended without a report. Review must run again.`;
  match = text.match(/^Result: Lightweight fix round (\d+) diagnosis: (.+?); evidence: (.+?)(?:; .+)?$/);
  if (match) {
    // Full diagnoses remain in the existing implementation report, by round.
    const first = match[2].match(/^[^:]+: (.+?); cause: /)?.[1];
    const count = (match[2].match(/; cause: /g) ?? []).length;
    const link = evidenceLink(state, match[3], 'View diagnosis');
    return link ? `Fix round ${match[1]}: ${count > 1 ? `${count} issues diagnosed` : escapeHtml(first ?? 'diagnosis recorded')}. ${link}` : null;
  }
  match = text.match(/^Result: Step (\d+), fix attempt (\d+): (.+?); cause: (.+?); next: (.+?); expected: (.+?); evidence: (.+)$/);
  if (match) {
    const reference = match[7].split('; ')[0];
    const link = evidenceLink(state, reference, 'View diagnosis');
    return link ? `Fix attempt ${match[2]} for step ${match[1]}: ${escapeHtml(match[3])}. Next: ${escapeHtml(match[5])}. ${link}` : null;
  }
  match = text.match(/^Result: (Estimated implementation cost: .+|Implementation cost unavailable: .+); evidence: ([^;]+\.json)$/);
  if (match) return `${escapeHtml(match[1].replace('Estimated implementation cost:', 'Estimated cost:'))}. ${laterAuditNote(state, row, /^cost-result:/) ? '<span class="none">Original report unavailable</span>' : evidenceLink(state, match[2], 'View cost details')}`;
  match = text.match(/^Result: Local transcript ZIP unavailable \(([^)]+)\); feedback report remains saved; evidence: workflow-feedback.md$/);
  if (match) {
    const reasons = { ARCHIVE_FAILED: 'the archive could not be created', ENOENT: 'a required file was not found', EACCES: 'a required file could not be accessed', EPERM: 'access to a required file was denied', ENOSPC: 'there was not enough disk space', TRANSCRIPT_NOT_FOUND: 'the session transcript was not found', NO_TRANSCRIPT: 'the session transcript was not found' };
    return `Session archive unavailable: ${escapeHtml(reasons[match[1]] ?? match[1])}. Feedback remains saved. ${evidenceLink(state, 'workflow-feedback.md', 'Read feedback')}`;
  }
  match = text.match(/^Result: Session feedback unavailable(?:: (.+))?; evidence: (.+)$/);
  if (match) return `Session feedback unavailable${match[1] ? ': ' + escapeHtml(match[1]) : ''}.`;
  match = text.match(/^Result: Guardrail stop\. Steps: (.+?)\. Stopped at: .+?\. (.+); evidence: (.+)$/);
  if (match) return `Execution stopped at ${match[1] === 'unavailable' ? 'an unrecorded step' : `step ${escapeHtml(match[1])}`}: ${escapeHtml(match[2])} ${evidenceLink(state, match[3], 'View stop details')}`;
  match = text.match(/^Result: Guardrail resolved with user guidance via (?:question|chat)\. Resolved at: .+?\. (.+); evidence: (.+)$/);
  if (match) return `Execution stop resolved with your guidance: ${escapeHtml(match[1])} ${evidenceLink(state, match[2], 'View resolution details')}`;
  return null;
}

function renderAuditRows(state, invalidTimestampFrom, acceptance = null, assessment = null) {
  return [...state.audit].reverse().map((row) => {
    let duration = '';
    if (row.number === state.realRowsFrom) {
      duration = ' <span class="step-duration" title="First row with a real captured timestamp — no real predecessor to measure from.">(first real timestamp)</span>';
    } else if (row.number >= invalidTimestampFrom) {
      duration = ' <span class="timestamp-warning">(duration unavailable)</span>';
    } else if (row.number > state.realRowsFrom) {
      const previous = state.audit[row.number - 2];
      duration = ` <span class="step-duration">(+${formatDuration(row.epoch - previous.epoch)})</span>`;
    }
    const warning = row.number === invalidTimestampFrom
      ? ' <span class="timestamp-warning">(timestamp later than state checkpoint)</span>' : '';
    const phases = row.from === row.to
      ? `<td colspan="2" title="Phase unchanged">${escapeHtml(auditPhaseLabel(row.to))}</td>`
      : `<td>${escapeHtml(auditPhaseLabel(row.from))}</td><td>${escapeHtml(auditPhaseLabel(row.to))}</td>`;
    return `<tr><td>${row.number}</td><td class="ts" data-ts="${escapeHtml(row.time)}"></td>${phases}<td>${renderAuditOutcome(state, row.outcome, acceptance, assessment, row)}${warning}${duration}</td></tr>`;
  }).join('\n');
}

function renderSessionTiming(state, timing, invalidTimestampFrom) {
  if (Number.isFinite(invalidTimestampFrom)) {
    return `<p class="session-timing">Timing unavailable: audit row ${invalidTimestampFrom} is later than the state file's checkpoint time. Durations from that row onward cannot be trusted.</p>`;
  }
  if (!timing) return '';
  const legacy = state.realRowsFrom > 1
    ? ` This is not the full session duration — everything before row ${state.realRowsFrom} happened before any real timestamp was captured.`
    : '';
  return `<p class="session-timing">Session timing: ${timing.feedbackEndpoint ? `from row ${state.realRowsFrom} through ${timing.costFinalization ? `cost calculation${timing.feedbackCollecting ? ' (in progress)' : ''}` : `feedback ${timing.feedbackCollecting ? 'collection (in progress)' : 'finalization'}`} spans` : `rows ${state.realRowsFrom}→${timing.last.number} above span`} ${timing.total} of elapsed time (includes waits and pauses). Active processing time is not measured.${legacy}${timing.feedbackExcluded ? ' Feedback collection time is excluded because no reliable finalization timestamp is available.' : ''}</p>`;
}

function pendingReviewLink(state, record) {
  const binding = record.binding;
  if (!binding || binding.kind === 'handoff') return '';
  const reference = binding.kind === 'package'
    ? runArtifact(state.fields.ticket, `${state.fields.ticket}-final-package.md`, state.fields)
    : binding.path;
  let filename;
  try { filename = validateArtifactPath(reference, 'pending approval', state.fields.ticket); }
  catch { return ''; }
  if (!filename || !filename.endsWith('.md')) return '';
  const label = binding.kind === 'package' ? 'Review final package'
    : record.phase === 'spec-approval' ? 'Review specification'
      : record.phase === 'plan-approval' ? 'Review plan' : 'Review document';
  return `<a class="pending-reference" href="${escapeHtml(filename)}">${label}</a>`;
}

function renderStatusBanner(state, completion = '') {
  const pending = state.pendingInputs ?? pendingInputs(state.fields);
  if (pending.length) {
    const cards = pending.map((record) => {
      const title = record.blocking
        ? record.waiting_for === 'pm' ? 'Implementation is waiting for the Product Manager' : 'Implementation is waiting for your input'
        : record.waiting_for === 'pm' ? 'Product Manager input requested' : 'Your input is requested';
      const choicesFor = (choices) => choices.length ? `<ul>${choices.map((choice) => `<li>${escapeHtml(choice.label)}${choice.description ? ` — ${escapeHtml(choice.description)}` : ''}</li>`).join('')}</ul>` : '';
      const choices = record.questions ? record.questions.map((prompt) => `<div class="pending-subquestion"><p class="pending-question"><strong>${escapeHtml(prompt.id)}</strong> ${escapeHtml(prompt.question)}</p>${choicesFor(prompt.choices)}</div>`).join('') : choicesFor(record.choices);
      const reference = pendingReviewLink(state, record);
      const queued = record.blocking && state.fields.queued_autonomy && state.fields.queued_autonomy !== 'none'
        ? `<p class="pending-qualifier">${escapeHtml(autonomyLabel(state.fields.queued_autonomy))} starts with the next phase. This question still needs an answer under ${escapeHtml(autonomyLabel(state.fields.autonomy))}.</p>` : '';
      const action = record.kind === 'approval' && reference
        ? reference
        : `<details class="pending-details"><summary>View question</summary><p class="pending-question">${escapeHtml(record.question)}</p>${choices}${queued}${reference}</details>`;
      return `<section class="next-action pending-input" aria-label="Pending input" data-input-id="${escapeHtml(record.id)}"><strong class="pending-title">${title}</strong>${action}</section>`;
    }).join('\n');
    const withoutPending = { ...state, fields: { ...state.fields, pending_inputs: '[]' }, pendingInputs: [] };
    const banner = pending.some((record) => record.blocking) && state.fields.status === 'Paused' ? '' : renderStatusBanner(withoutPending, completion);
    return `${banner}\n${cards}`;
  }
  if (state.fields.status === 'Paused' || state.fields.status === 'Stopped') {
    return `<p class="next-action"><strong>${state.fields.status === 'Stopped' ? 'Stopped' : 'Waiting on you'}:</strong> ${escapeHtml(state.fields.pause_reason)}</p>`;
  }
  return state.fields.status === 'Complete' ? completion : '';
}

function deliveryLabel(delivery) {
  return delivery?.lifecycle === 'merged' ? 'Merged' : DELIVERY_LABELS[delivery?.status] ?? 'Status unavailable';
}

function reviewNotice(delivery) {
  if (delivery?.repos?.some(repo => repo.followups?.at(-1)?.review === 'changed')) return 'Branch changed since review; revalidation pending. Original review evidence is historical.';
  if (delivery?.repos?.some(repo => repo.followups?.at(-1)?.review === 'unknown')) return 'Current review coverage unknown; original review evidence is historical.';
  return null;
}

export function renderDeliveryDetails(delivery, ticket = null) {
  if (!delivery || ['not-started', 'declined'].includes(delivery.status) || (!ticket && delivery.status === 'offered')) return '';
  if (ticket && ['offered', 'awaiting-approval'].includes(delivery.status)) {
    const approval = delivery.status === 'awaiting-approval';
    const readiness = approval ? null : delivery.readiness;
    const items = (list) => `<ul>${list.map((item) => `<li><strong>${escapeHtml([item.repo, item.step].filter(Boolean).join(' — '))}:</strong> ${escapeHtml(item.reason)}</li>`).join('')}</ul>`;
    const warnings = readiness?.warnings.length ? `<details class="pending-details" open><summary>Delivery warnings</summary>${items(readiness.warnings)}</details>` : '';
    // Some repositories may still be deliverable on their own; only a fully blocked offer replaces the question.
    const blocked = readiness && !readiness.ready && readiness.available.length
      ? `<details class="pending-details" open><summary>Blocked repositories</summary>${items(readiness.blockers)}</details>` : '';
    if (readiness && !readiness.ready && !readiness.available.length) {
      return `<section class="next-action pending-input" aria-label="Delivery blockers"><strong class="pending-title">Delivery is not available yet</strong><p class="pending-question">Delivery cannot be prepared until these are fixed outside the workflow. Changes remain local and uncommitted; ask for delivery again once they are resolved.</p>${items(readiness.blockers)}${warnings}</section>`;
    }
    const action = approval
      ? `<a class="pending-reference" href="${encodeURIComponent(ticket)}-delivery-plan.md">Review delivery plan</a>`
      : '<details class="pending-details"><summary>View question</summary><p class="pending-question">Would you like to deliver these changes? Reply in the workflow conversation to prepare a delivery plan or keep the changes local.</p></details>';
    return `<section class="next-action pending-input" aria-label="Pending input"><strong class="pending-title">Delivery is waiting for your ${approval ? 'approval' : 'decision'}</strong>${action}${blocked}${warnings}</section>`;
  }
  const link = (url, label) => url
    ? `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)}</a>` : escapeHtml(label);
  const commit = value => value ? `<span title="${escapeHtml(value)}">${escapeHtml(value.slice(0, 12))}</span>` : 'Unknown';
  const detail = value => value ? `${value.status}${value.reason ? ` — ${value.reason}` : ''}${value.provider_state ? ` (${value.provider_state})` : ''}` : 'Not recorded';
  const snapshotText = snapshot => `Observed: ${snapshot.observed_at ?? 'Not recorded'} · Head: ${snapshot.head ?? 'Unknown'} · PR: ${snapshot.lifecycle?.status ?? 'Not recorded'} · ${baseLabel(snapshot.base)} · CI: ${detail(snapshot.ci)} · Mergeability: ${detail(snapshot.mergeability)}`;
  const rows = delivery.repos.map(repo => {
    const latest = repo.followups?.at(-1);
    const post = latest ?? repo.observations?.post_pr;
    const base = post?.base ?? repo.observations?.before_publication ?? repo.observations?.prepared_base;
    const lifecycle = latest?.lifecycle;
    const prLabel = latest && (!lifecycle || lifecycle.status === 'unknown') ? 'PR status unavailable' : lifecycle?.status === 'merged' ? 'Merged pull request' : lifecycle?.status === 'closed' ? 'Closed pull request'
      : (latest?.readiness ?? repo.prStatus) === 'draft' ? 'Draft pull request' : (latest?.readiness ?? repo.prStatus) === 'ready' ? 'Ready for review' : 'View pull request';
    const history = [...(repo.observations ? [{ ...repo.observations.post_pr, base: repo.observations.post_pr?.base ?? repo.observations.before_publication ?? repo.observations.prepared_base }] : []), ...(repo.followups?.slice(0, -1) ?? [])];
    const merged = lifecycle?.status === 'merged';
    const local = latest?.local;
    return `<tr><td>${escapeHtml(repo.repository ?? repo.name)}${repo.branch ? `<br>Branch: ${escapeHtml(repo.branch)}` : ''}${latest ? `<br>Latest refresh: ${escapeHtml(latest.observed_at)}` : ''}${history.length && latest ? `<details><summary>Earlier observations</summary><ul>${history.map(item => `<li>${escapeHtml(snapshotText(item))}</li>`).join('')}</ul></details>` : ''}</td><td>${repo.commit ? link(repo.commitUrl, repo.commit.slice(0, 12)) : 'Not committed'}<br>Original delivery receipt</td><td>${repo.pushed ? latest ? 'Original commit pushed' : 'Pushed' : 'Not pushed'}${local ? `<br>Local HEAD: ${commit(local.head)}<br>${escapeHtml(local.status === 'available' ? local.dirty ? 'Uncommitted local changes' : 'Local checkout clean' : local.reason)}` : ''}</td><td>${repo.pr ? link(repo.pr, prLabel) : repo.prRecorded ? 'Created (link unavailable)' : 'Not created'}${latest ? `<br>Observed PR head: ${commit(latest.head)}${merged ? `<br>Merge commit: ${commit(lifecycle.merge_commit)}<br>Merged at: ${escapeHtml(lifecycle.merged_at ?? 'Not reported by provider')}` : ''}` : ''}</td><td>${escapeHtml(baseLabel(base))}${base?.observed_at ? `<br>Observed: ${escapeHtml(base.observed_at)}` : ''}${latest && !merged ? `<br>Local branch: ${escapeHtml(baseLabel(latest.local_base))}` : ''}</td><td>${escapeHtml(detail(post?.ci))}</td><td>${escapeHtml(merged ? 'Not applicable — PR merged' : detail(post?.mergeability))}${post?.observed_at ? `<br>Observed: ${escapeHtml(post.observed_at)}` : ''}</td></tr>`;
  }).join('');
  return `<section class="delivery-details" aria-label="Delivery progress"><h3>Delivery — ${escapeHtml(deliveryLabel(delivery))}</h3>
${delivery.activity ? `<p>${escapeHtml(delivery.activity)}</p>` : ''}
${delivery.error ? `<p class="delivery-error"><strong>Delivery error:</strong> ${escapeHtml(delivery.error)}</p>` : ''}
${delivery.followupError ? `<p class="delivery-error">${escapeHtml(delivery.followupError)}</p>` : ''}
${reviewNotice(delivery) ? `<p><strong>${escapeHtml(reviewNotice(delivery))}</strong></p>` : ''}
${delivery.updatedAt ? `<p class="delivery-updated">Last recorded update: <span class="ts" data-ts="${escapeHtml(delivery.updatedAt)}"></span></p>` : ''}
<p>Publication and merge readiness are separate. Observations are saved snapshots, not live monitoring; missing checks do not establish success.</p>
${rows ? `<div class="table-scroll" tabindex="0" aria-label="Repository delivery"><table><tr><th>Repository</th><th>Original commit</th><th>Push / local checkout</th><th>Pull request</th><th>Base freshness</th><th>CI</th><th>Mergeability</th></tr>${rows}</table></div>` : ''}
</section>`;
}

function deliverySummary(delivery) {
  if (delivery?.lifecycle === 'merged') return 'Pull requests merged; original delivery receipts retained in history.';
  if (delivery?.status === 'offered' && delivery.readiness?.ready === false) {
    return delivery.readiness.available.length
      ? 'Delivery decision pending; some repositories are blocked, see the list with the repositories. Changes remain local and uncommitted.'
      : 'Delivery is not available yet; see the blockers listed with the repositories. Changes remain local and uncommitted.';
  }
  return {
    'not-started': 'Not started. Changes remain local and uncommitted.',
    offered: 'Delivery decision pending. Changes remain local and uncommitted.',
    'awaiting-approval': 'Awaiting approval of the exact delivery plan.',
    running: 'Delivery is running; see repository progress.',
    partial: 'Delivery stopped after partial progress; see repository results.',
    failed: 'Delivery failed; see repository results.',
    delivered: 'Changes committed and pushed; pull requests opened or updated.',
    declined: 'Delivery was not requested. Changes remain local and uncommitted.',
    unknown: 'Delivery status is unavailable; inspect delivery records.',
  }[delivery?.status] ?? (delivery ? 'Delivery status is unavailable.' : 'Not recorded; delivery is not confirmed.');
}

function renderDeliveryPlanLink(state, delivery) {
  if (!delivery || ['not-started', 'offered', 'declined'].includes(delivery.status)) return '';
  const ticket = encodeURIComponent(state.fields.ticket);
  return ` <a href="${ticket}-delivery-plan.md">Delivery plan</a>`;
}

function renderCompletionDownloads(state, feedback) {
  const status = feedback?.status ?? 'unavailable';
  const report = status === 'saved'
    ? '<a href="workflow-feedback.md" download>Download feedback file</a>'
    : escapeHtml(status === 'collecting' ? 'Collecting feedback' : `Feedback unavailable${feedback?.reason ? ` — ${feedback.reason}` : ''}`);
  const terminal = state.audit.findLast(row => row.to === 'complete' && row.from !== row.to);
  const archive = state.audit.findLast(row => row.number > (terminal?.number ?? 0) && row.note?.id.startsWith('feedback-archive-'));
  const archiveName = archive?.note?.id.startsWith('feedback-archive-saved:') ? feedbackArchiveName(archive.outcome) : null;
  const zip = archiveName
    ? `<a href="${escapeHtml(archiveName)}" download>Download transcripts ZIP</a> (raw, potentially sensitive)`
    : `Transcripts ZIP ${status === 'collecting' && !archive ? 'pending' : 'unavailable'}`;
  return `<span data-workflow-feedback-status="${escapeHtml(status)}">${feedback?.captureOnly ? zip : report}</span>${feedback?.captureOnly ? '' : ` · ${zip}`}`;
}

export function renderPostImplement(journal) {
  if (!journal || ['pending', 'absent'].includes(journal.status)) return '';
  const elapsed = journal.attempts?.at(-1)?.started_at && journal.finished_at
    ? `; elapsed ${formatDuration(Math.max(0, Date.parse(journal.finished_at) - Date.parse(journal.attempts.at(-1).started_at)))}` : '';
  const freshness = journal.freshness === 'current' || journal.status === 'started' ? '' : `; package ${journal.freshness} — delivery blocked; original review and approval are historical`;
  return `<div><dt>Post-implement</dt><dd>${escapeHtml(`${journal.skill}: ${journal.status}${elapsed}${freshness}${journal.reason ? `; ${journal.reason}` : ''}`)}</dd></div>`;
}

function renderCompletion({ state, timing, invalidTimestampFrom, delivery, feedback, verification, planStatus, acceptance, summaryDetails, cost, postImplement }) {
  const results = finalScenarioResults(planStatus?.coverage, verification);
  const tests = results ? Object.entries(results).map(([purpose, counts]) => {
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
    if (!total) return `${purpose}: 0 recorded`;
    const details = ['failed', 'skipped', 'unknown'].filter(result => counts[result]).map(result => `${counts[result]} ${result}`);
    return `${purpose} ${counts.passed}/${total} passed${details.length ? `, ${details.join(', ')}` : ''}`;
  }).join('; ') + ' (recorded scenarios)' : 'Recorded scenario results unavailable';
  const ac = acceptance?.summary;
  const acceptanceText = ac ? `${ac.verified}/${ac.total} acceptance criteria verified` : 'Acceptance checks: Not recorded';
  const elapsed = Number.isFinite(invalidTimestampFrom) ? 'Elapsed unavailable — invalid audit timestamp'
    : timing ? `Elapsed time (includes waits and pauses): ${timing.total}${timing.feedbackCollecting ? ' (provisional)' : ''}${state.realRowsFrom > 1 ? ' (partial session)' : ''}`
      : 'Elapsed: unknown — no real start timestamp was captured for this run';
  const waiting = summaryDetails.waitingMs == null ? 'recorded waiting unavailable'
    : `recorded waiting ${formatDuration(summaryDetails.waitingMs)} (partial coverage)`;
  const attention = [...new Set([
    ...(reviewNotice(delivery) ? [reviewNotice(delivery)] : []),
    ...(delivery?.followupError ? [delivery.followupError] : []),
    ...(state.knownRegressions.length ? [`${state.knownRegressions.length} known unrelated test failure(s), documented, not fixed`] : []),
    ...(ac?.pending ? [`${ac.pending} acceptance criteria pending`] : []),
    ...(verification?.gate && ['fail', 'no-result'].includes(verification.gate.result) ? [`${plannedRun(state.fields) ? 'Harness verification' : 'Regression gate'}: ${verification.gate.result}`] : []),
    ...(verification?.gate?.result === 'manual-accepted' ? [state.fields.testing_scope === 'progression-only' ? 'Manual progression verification completed' : 'Manual verification completed; automated regression unavailable'] : []),
    ...(state.fields.testing_scope === 'progression-only' ? [regressionOmission] : []),
    ...(state.fields.mode === 'lightweight' && !reviewNotice(delivery) ? ['Lightweight — no regression gate; verified by independent review'] : []),
    ...(parseTestingSummary(state.fields.testing_summary).length ? ['Test strategy missing'] : []),
    ...(delivery?.error ? [delivery.error] : []),
    ...(summaryDetails.limitations ?? []),
  ])];
  const attentionText = attention.slice(0, 2).join('; ');
  const attentionPreview = attentionText.length > 200 ? `${attentionText.slice(0, 197).trimEnd()}…` : attentionText;
  const line = (label, content) => `<div><dt>${label}</dt><dd>${content}</dd></div>`;
  return { attention, html: `<strong>Implementation complete.</strong>${feedback?.status === 'collecting' || cost?.status === 'calculating' ? ' <span>Finalizing session.</span>' : ''}
<dl class="completion-summary">
${line('Changed', escapeHtml(summaryDetails.changed && !/not committed|uncommitted|not pushed|not yet (?:committed|pushed)|changes remain local/i.test(summaryDetails.changed) ? summaryDetails.changed : 'See the implementation report in Artifacts.'))}
${line('Time', `${elapsed}. ${escapeHtml(waiting)}.`)}
${cost ? line('Cost', renderCost(cost)) : ''}
${line('Delivery', escapeHtml(deliverySummary(delivery)) + renderDeliveryPlanLink(state, delivery))}
${renderPostImplement(postImplement)}
${line('Testing', `${escapeHtml(tests)}; ${escapeHtml(acceptanceText)}.${postImplement && postImplement.status !== 'started' && !['pending', 'absent', 'disabled'].includes(postImplement.status) && postImplement.freshness !== 'current' ? ' Historical checks; current edits are unverified.' : ''}`)}
${line('Downloads', renderCompletionDownloads(state, feedback))}
${attention.length ? line('Attention', `${escapeHtml(attentionPreview)}. <a href="#artifacts">View reports</a>`) : ''}
</dl>` };
}

function renderCost(cost) {
  if (cost.status === 'calculating') return '<span role="status">Calculating cost…</span>';
  if (cost.status === 'pending') return 'Cost available after completion';
  const amount = cost.status === 'partial' ? `Estimated ~$${cost.usd.toFixed(2)} (partial)` : 'Unavailable';
  const explanation = cost.status === 'partial' ? ' — based on saved session data; some usage and later steps are excluded.' : '';
  return `${escapeHtml(amount)}${explanation} <a href="implementation-cost.json">Cost details</a>`;
}

function renderRepositoryLocations(state, scope) {
  const panel = renderWorkspacePanel(state, scope);
  if (panel) return panel;
  const snapshots = JSON.parse(state.fields.workspace_snapshot ?? '[]');
  if (!snapshots.length) return '<p class="muted">Repository locations not recorded.</p>';
  return `<div class="table-scroll"><table><tr><th>Repository location</th><th>Working branch</th><th>Base</th><th>Notes</th></tr>${snapshots.map(repo => `<tr><td>${escapeHtml(repo.root)}</td><td>${escapeHtml(repo.branch ?? state.fields.branch)}</td><td>${escapeHtml(repo.base ?? state.fields.base)}</td><td>—</td></tr>`).join('')}</table></div>`;
}

function renderModePill(state) {
  if (!isAdaptive(state)) return '';
  const { mode, mode_source: source, risk, risk_rationale: rationale } = state.fields;
  if (mode === 'none') {
    return '<span class="pill mode-pill" title="The development approach and risk are assessed after Refinement.">Approach: Not yet assessed</span>';
  }
  const explanation = mode === 'tdd'
    ? 'Plans the work, prepares tests, then implements and verifies each step.'
    : mode === 'planned' ? 'Plans and executes the work; the harness chooses testing and verification, followed by independent review.'
    : 'Implements a low-risk change directly from the refined spec, with tests and independent review.';
  const tooltip = `${explanation}${source === 'user' ? ' Selected by you.' : ''}`;
  const approach = `<span class="pill mode-pill mode-${mode}" title="${escapeHtml(tooltip)}">Approach: ${escapeHtml(MODE_LABELS[mode])}</span>`;
  const riskBadge = risk === 'none' ? '' : `<span class="pill risk-pill risk-${risk}" title="${escapeHtml(rationale === 'none' ? 'No risk rationale recorded.' : rationale)}">Initial risk: ${escapeHtml(risk[0].toUpperCase() + risk.slice(1))}</span>`;
  return approach + riskBadge;
}

function renderTddArtifactTile(state, field, label, note = '') {
  if (isAdaptive(state) && state.fields.mode === 'lightweight') return '';
  const link = artifactLink(state.fields[field], field, state.fields.ticket, label);
  return `  <div class="artifact-tile">${artifactTileContent(label, link)}${note ? `<p class="artifact-note">${escapeHtml(note)}</p>` : ''}</div>`;
}

function renderImplementationTile(state) {
  if (!isAdaptive(state) || state.fields.implementation_report === 'none') return '';
  const link = artifactLink(state.fields.implementation_report, 'implementation_report', state.fields.ticket, 'Lightweight report');
  return `\n  <div class="artifact-tile">${artifactTileContent('Lightweight report', link)}</div>`;
}

const VISUAL_FLOW_SLOT = '<!--miw-visual-flow-->';
/**
 * The dashboard reloads itself while a run is active, and the framed page would start over each time.
 * The page reports where it is (flow, fix, step, scroll) as a URL hash; this keeps the last one for the
 * tab and opens the frame there. The frame is sandboxed, so a message is the only thing it can send.
 */
export const VISUAL_FLOW_VIEW = `<script>
(() => {
  const frame = document.querySelector('iframe.visual-flow-frame');
  if (!frame) return;
  const key = 'miw-visual-flow-view:' + location.pathname;
  const clean = (hash) => typeof hash === 'string' && hash.length <= 2000 && /^[A-Za-z0-9=&%,:._~-]*$/.test(hash) ? hash : '';
  let saved = '';
  try { saved = clean(sessionStorage.getItem(key)); } catch { /* storage is off: the frame opens at its start */ }
  frame.src = frame.dataset.src + (saved ? '#' + saved : '');
  addEventListener('message', (event) => {
    if (event.source !== frame.contentWindow || event.data?.type !== 'flow-view') return;
    const hash = clean(event.data.hash);
    if (!hash) return;
    try { sessionStorage.setItem(key, hash); } catch { /* nothing to keep it in */ }
  });
})();
</script>`;
/**
 * While the run waits for the person to look at the drawing, bring it into view: once per tab, so the
 * dashboard's own reloads never pull the page back after the person scrolls away.
 */
export const VISUAL_FLOW_FOCUS = `<script>
(() => {
  const key = 'miw-visual-flow-shown:' + location.pathname;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { return; }
  addEventListener('load', () => document.getElementById('visual-flow')?.scrollIntoView());
})();
</script>`;
/** Where a visual-flow run's page is, relative to the dashboard; null for any other run. */
export function visualFlowPage(fields) {
  if (fields.visual_flow_version !== '1') return null;
  return `${implementLayoutVersion(fields) ? 'artifacts/' : ''}visual-flow/flow.diagram.html`;
}

/**
 * The page drawn by an opt-in visual-flow run, embedded as it is. It is a static file here:
 * its chat needs its own server, and a page drawn inside a run offers no Implement of its own.
 */
function renderVisualFlow(page, focus = false) {
  const body = page
    ? `<p><a href="${escapeHtml(page)}" target="_blank" rel="noopener noreferrer">Open the page alone</a></p>
<iframe class="visual-flow-frame" data-src="${escapeHtml(page)}" title="Visual flow" sandbox="allow-scripts" style="width:100%;height:80vh;border:1px solid #d0d7de;border-radius:6px;background:#fff"></iframe>
${VISUAL_FLOW_VIEW}${focus ? `\n${VISUAL_FLOW_FOCUS}` : ''}`
    : '<p><span class="none">Not drawn yet</span></p>';
  return `<section data-dashboard-section="visual-flow" id="visual-flow" aria-label="Visual flow">

<h2>Visual flow</h2>
${body}
</section>`;
}

function applyTemplate(template, replacements) {
  let output = template;
  for (const [name, value] of Object.entries(replacements)) {
    output = output.replaceAll(`{{${name}}}`, value);
  }
  const unresolved = output.match(/{{[A-Z_]+}}/g);
  if (unresolved) fail(`Dashboard template has unresolved placeholders: ${[...new Set(unresolved)].join(', ')}`);
  return output;
}

function renderTicketReference(publication) {
  const target = publication?.target;
  if (!['allowed', 'off'].includes(publication?.status) || String(target?.tracker ?? '').toLowerCase() !== 'jira') return '';
  let url;
  try { url = new URL(target.url); } catch { return ''; }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return '';
  return `<a class="jira-ticket" href="${escapeHtml(url.href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(target.issue)}</a>`;
}

function renderPublicationBadge(permission) {
  const status = permission?.status ?? 'off';
  const label = { allowed: 'Allowed', off: 'Off', unknown: 'Unknown' }[status];
  let tooltip = 'No ticket writes are authorized for this run.';
  if (status === 'allowed') {
    const names = { description: 'description replacement', attachment: 'attachments', comment: 'comments', complexity: 'Complexity field' };
    tooltip = `Authorized for ${permission.target.issue} at ${permission.target.site}: ${permission.allowed.map((kind) => names[kind]).join(', ')}.`;
    if (permission.artifact_comments) tooltip += ' Artifact comments are allowed when uploads are unavailable.';
    tooltip += ' This shows permission, not whether an update succeeded.';
  } else if (status === 'unknown') {
    tooltip = 'Saved ticket-update permission could not be verified. No authorization is inferred.';
  }
  return `<span class="pill ticket-updates-pill ticket-updates-${status}" title="${escapeHtml(tooltip)}">Ticket updates: ${label}</span>`;
}

function acceptancePresentation(state, verification) {
  if (state.fields.verification_version !== '1' || !['final-approval', 'complete'].includes(state.fields.phase) || (isAdaptive(state) && state.fields.mode === 'lightweight')) return null;
  const summary = summarizeAcceptance(verification?.acceptance);
  return { summary,
    report: summary ? runArtifactName(runArtifact(state.fields.ticket, `${state.fields.ticket}-acceptance-v${state.fields.plan_version}.md`, state.fields), state.fields.ticket) : null,
    source: runArtifact(state.fields.ticket, `${state.fields.ticket}-verification-v${state.fields.plan_version}.json`, state.fields) };
}

function renderAcceptance(acceptance) {
  if (!acceptance) return '';
  const summary = acceptance.summary;
  return `<p class="acceptance-summary" aria-label="Acceptance verification"><strong>Acceptance checks:</strong> ${summary ? `${summary.verified} of ${summary.total} verified${summary.pending ? ` · ${summary.pending} pending` : ''} · <a href="${escapeHtml(acceptance.report)}">View verification report</a>` : 'Not recorded'}</p>`;
}

function renderAutonomyBadge(state) {
  const { autonomy, queued_autonomy: queued } = state.fields;
  const pending = queued && queued !== 'none';
  const title = pending ? 'The queued mode starts at the next phase boundary. The current phase and any open question keep their existing mode.'
    : autonomy === 'pending' ? PENDING_AUTONOMY_TOOLTIP : AUTONOMY_TOOLTIP;
  return `<span class="pill autonomy-pill" title="${escapeHtml(title)}">Control: ${escapeHtml(autonomyLabel(autonomy))}${pending ? ` · ${escapeHtml(autonomyLabel(queued))} queued` : ''}</span>`;
}

function renderFeedbackProgress(feedback) {
  if (feedback?.status !== 'collecting') return '';
  if (feedback.captureOnly) return '<section class="feedback-progress" data-workflow-feedback-status="collecting" role="status" aria-label="Session evidence"><strong>Capturing session evidence</strong><p>Preparing the local transcript ZIP. The implementation result is unchanged. This page will refresh when capture settles.</p></section>';
  return '<section class="feedback-progress" data-workflow-feedback-status="collecting" role="status" aria-label="Session retrospective"><strong>Session retrospective: Collecting feedback</strong><p>Reviewing the session and collecting workflow feedback. The implementation result is unchanged. This page will refresh when the report is saved.</p></section>';
}

function renderAssessmentBadges(state, report) {
  if (!assessmentPhase(state) || !report?.audit_id || !state.audit.some(row => row.note?.kind === 'result' && row.note.id === report.audit_id)) return '';
  if (report.status === 'not-requested') {
    const title = escapeHtml(`${report.rationale}${report.initial_rationale ? ` Initial rationale: ${report.initial_rationale}` : ''}`);
    const risk = report.initial_risk ? `${report.initial_risk} (initial)` : 'Not assessed';
    return `<span class="pill" title="Post-change code complexity was not assessed.">Code complexity: Not assessed</span><span class="pill" title="${title}">Production risk: ${escapeHtml(risk)}</span>`;
  }
  const title = escapeHtml(`Completeness: ${report.completeness}. ${report.reason ?? report.rationale ?? 'Overall ratings unavailable for the assessed scope.'}`);
  const rated = report.completeness !== 'unavailable' && [report.complexity, report.risk].every(rating => ['Low', 'Medium', 'High'].includes(rating));
  const last = report.last_assessment;
  if (report.stale && last && ['complete', 'partial'].includes(last.completeness) && [last.complexity, last.risk].every(rating => ['Low', 'Medium', 'High'].includes(rating))) {
    const staleTitle = escapeHtml(`Last recorded assessment: ${last.timestamp}. Completeness: ${last.completeness}. These ratings describe the earlier snapshot. ${report.reason}`);
    return [['Code complexity', last.complexity], ['Production risk', last.risk]].map(([label, rating]) => `<span class="pill assessment-warning" title="${staleTitle}">${label}: ${rating} (stale)</span>`).join('');
  }
  if (report.stale || !rated) return `<span class="pill assessment-warning" title="${title}">Assessment: ${report.stale ? 'Stale' : 'Unavailable'}</span>`;
  return [['Code complexity', report.complexity], ['Production risk', report.risk]].map(([label, rating]) => `<span class="pill assessment-${rating.toLowerCase()}" title="${title}">${label}: ${rating}</span>`).join('');
}

export function renderStatus({ state, template, logoBase64, planStatus = null, invalidTimestampFrom = Infinity, delivery = null, publication = null, scope = null, verification = null, feedback = null, assessment = null, usageSnapshot = null, cost = null, now = null, artifactDirectory = null, preparation = null, summaryDetails = {}, postImplement = null, visualFlow = null }) {
  const acceptance = acceptancePresentation(state, verification);
  const preparationNote = preparation?.status === 'unavailable' ? 'Preparation evidence unavailable'
    : preparation && preparation.plan_hash !== (preparation.current_plan_hash ?? state.fields.plan_hash)
      ? 'Superseded — refresh preparation for the current plan' : '';
  const timeline = projectVisualFlow(groupFinalization(buildTimeline(state)), state);
  const needsPlan = timeline.activeSlot && ['execute', 'fix-plan'].includes(timeline.activeSlot.phase);
  if (needsPlan && !planStatus) fail('This timeline requires plan progress, but no plan was available.');

  const timingFeedback = cost && cost.status !== 'pending' ? { ...feedback,
    status: cost.status === 'calculating' ? 'collecting' : feedback?.status,
    finalizedAt: [feedback?.finalizedAt, cost.finishedAt].filter(value => Number.isFinite(Date.parse(value))).sort().at(-1),
  } : feedback;
  const timing = timingDetails(state, invalidTimestampFrom, timingFeedback, now);
  if (timing && cost && (cost.status === 'calculating' || Number.isFinite(Date.parse(cost.finishedAt)))) timing.costFinalization = true;
  const completion = state.fields.status === 'Complete' ? renderCompletion({ state, timing, invalidTimestampFrom, delivery, feedback, verification, planStatus, acceptance, summaryDetails, cost, postImplement }) : null;
  const banner = renderStatusBanner(state, completion?.html ?? '');
  const reviewLink = state.fields.review === 'not-started'
    ? '<span class="none">Not yet created</span>'
    : artifactLink(runArtifact(state.fields.ticket, `${state.fields.ticket}-review.md`, state.fields), 'review', state.fields.ticket, 'Review');
  const replacements = {
    WORKFLOW_STYLES,
    WORKFLOW_TIMESTAMPS: WORKFLOW_TIMESTAMPS + WORKFLOW_STAGE_TIMERS,
    WORKFLOW_SCROLL_HINTS,
    WORKFLOW_HEADER: renderWorkflowHeader({
      workflow: 'Implementation Workflow', title: state.fields.ticket, logoBase64, pluginVersion: state.fields.plugin_version, usageSnapshot: usageSnapshot ? { ...usageSnapshot, estimated_cost_usd: null } : null,
      badges: renderAutonomyBadge(state) +
        renderPublicationBadge(publication ?? { status: state.fields.ticket_publication && state.fields.ticket_publication !== 'none' ? 'unknown' : 'off' }) + renderModePill(state) + (state.fields.testing_scope === 'progression-only' ? `<span class="pill" title="${regressionOmission}">Testing: progression only</span>` : state.fields.testing_scope === 'progression-and-regression' ? '<span class="pill">Testing: progression + regression</span>' : ''),
      assessmentBadges: renderAssessmentBadges(state, assessment),
      ticketLinkHtml: renderTicketReference(publication),
    }),
    TICKET: escapeHtml(state.fields.ticket),
    AUTO_REFRESH: postImplement?.status === 'started' || cost?.status === 'calculating' || feedback?.status === 'collecting' || state.fields.status === 'In Progress' || state.pendingInputs?.length > 0 || (state.fields.status === 'Complete' && state.fields.final_package_version === '1' && DELIVERY_PENDING.has(delivery?.status ?? 'not-started'))
      ? '<meta http-equiv="refresh" content="15">' : '',
    LOGO_BASE64: logoBase64,
    AUTONOMY: escapeHtml(autonomyLabel(state.fields.autonomy)),
    AUTONOMY_TOOLTIP: escapeHtml(state.fields.autonomy === 'pending' ? PENDING_AUTONOMY_TOOLTIP : AUTONOMY_TOOLTIP),
    MODE_PILL: renderModePill(state),
    TICKET_UPDATES_BADGE: renderPublicationBadge(publication ?? { status: state.fields.ticket_publication && state.fields.ticket_publication !== 'none' ? 'unknown' : 'off' }),
    PHASE_TIMELINE: renderTimeline(state, timeline, planStatus, invalidTimestampFrom, delivery, timingFeedback, now, cost),
    CURRENT_ACTIVITY: renderCurrentActivity(state, timeline),
    STATUS_CLASS: state.fields.status === 'Complete' ? 'complete' : state.fields.status === 'Paused' ? 'paused' : '',
    STATUS_PANEL: `${renderCurrentActivity(state, timeline)}${banner}${cost && state.fields.status !== 'Complete' ? `<p>Cost: ${renderCost(cost)}</p>` : ''}`,
    STATUS_BANNER: banner,
    FEEDBACK_PROGRESS: renderFeedbackProgress(feedback),
    // Older templates may still contain this placeholder. Details live in artifacts.
    ASSURANCE_SUMMARY: '',
    CHANGE_ASSESSMENT: '', // Compatibility with older templates; no standalone section.
    ACCEPTANCE_SUMMARY: renderAcceptance(acceptance),
    VERIFICATION_TILE: acceptance?.report ? `  <div class="artifact-tile">${artifactTileContent('Acceptance checks', `<a href="${escapeHtml(acceptance.report)}">Acceptance checks</a>`)}</div>` : '',
    DELIVERY_STATUS: renderDeliveryDetails(delivery, state.fields.ticket),
    WORKSPACE_PANEL: renderRepositoryLocations(state, scope),
    SPEC_LINK: artifactTileContent('Spec', artifactLink(state.fields.spec, 'spec', state.fields.ticket, 'Spec')),
    PREPARATION_TILE: !plannedRun(state.fields) && state.fields.test_writing_version === '1' ? renderTddArtifactTile(state, 'test_preparation_report', 'Test Preparation', preparationNote) : '',
    TEST_PREPARATION: '', // Compatibility with older templates; details live in artifacts.
    PLAN_TILE: renderTddArtifactTile(state, 'plan', 'Plan'),
    EXECUTE_TILE: renderTddArtifactTile(state, 'execute_report', 'Execute'),
    IMPLEMENTATION_TILE: renderImplementationTile(state),
    REVIEW_LINK: artifactTileContent('Review', reviewLink),
    FINAL_LINK: artifactTileContent('Final package', state.fields.final_package_version === '1' && ['final-approval', 'complete'].includes(state.fields.phase)
      ? artifactLink(runArtifact(state.fields.ticket, `${state.fields.ticket}-final-package.md`, state.fields), 'final_package', state.fields.ticket, 'Final package')
      : '<span class="none">Not yet created</span>'),
    // Legacy templates must not duplicate completion downloads or sharing controls.
    FEEDBACK_NOTE: '',
    FEEDBACK_ARTIFACTS: '',
    COMPLETION_DETAILS: '', // Compatibility with older templates; evidence lives in reports.
    AUDIT_ROWS: renderAuditRows({ ...state, auditDirectory: artifactDirectory }, invalidTimestampFrom, acceptance, assessment),
    SESSION_TIMING: renderSessionTiming(state, timing, invalidTimestampFrom),
    KNOWN_REGRESSIONS: renderListSection('Unrelated test failures', state.knownRegressions),
    DECIDED_FINDINGS: renderListSection('Review decisions', state.decidedFindings),
    VISUAL_FLOW: state.fields.visual_flow_version === '1' ? VISUAL_FLOW_SLOT : '',
  };
  let html = applyTemplate(template, replacements);
  if (state.fields.artifact_naming_version === '1') html = html.replace(/href="([^"#:]+)"/g, (match, href) => {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return match;
    if (!artifactDirectory) return `href="${artifactReference(href, 1)}"`;
    try {
      const resolved = artifactResolve(artifactDirectory, decodeURIComponent(href));
      return `href="${path.relative(artifactDirectory, resolved).split(path.sep).map(encodeURIComponent).join('/')}"`;
    } catch { return match; }
  });
  // Filled after the link rewrite above: the page keeps the name its own renderer gave it.
  return html.replace(VISUAL_FLOW_SLOT, renderVisualFlow(visualFlow, state.pendingInputs?.some((input) => input.id === VISUAL_FLOW_REVIEW)));
}

function resolvedPlanPath(statePath, planField, ticket) {
  const relative = validateArtifactPath(planField, 'plan', ticket);
  return relative ? artifactResolve(path.dirname(statePath), relative) : null;
}

export async function generateDashboard(statePath) {
  const absoluteStatePath = artifactResolve(statePath);
  // Rendering may checkpoint assessment evidence into state; preserve the exact
  // before/after state needed by an interrupted rename until it is reconciled.
  await assertNoPendingRename(absoluteStatePath);
  const [stateMarkdown, initialStateInfo, template, logo] = await Promise.all([
    readFile(absoluteStatePath, 'utf8'),
    stat(absoluteStatePath),
    readFile(TEMPLATE_PATH, 'utf8'),
    readFile(LOGO_PATH, 'utf8'),
  ]);
  let state = parseState(stateMarkdown, absoluteStatePath);
  if (state.fields.post_package_exception_version === '1') {
    await (await import('./post-package.mjs')).generateExceptionDashboard(absoluteStatePath);
    return { state: absoluteStatePath, dashboard: absoluteStatePath.replace(/-state\.md$/, '-status.html') };
  }
  assertRunState(path.dirname(path.dirname(path.dirname(absoluteStatePath))), absoluteStatePath, state.fields.ticket);
  const assessment = await checkpointAssessment(absoluteStatePath, state);
  let stateInfo = initialStateInfo;
  if (assessment) {
    state = parseState(await readFile(absoluteStatePath, 'utf8'), absoluteStatePath);
    stateInfo = await stat(absoluteStatePath);
  }
  const invalidTimestampFrom = state.audit.find((row) => row.epoch > stateInfo.mtimeMs + 60_000)?.number ?? Infinity;
  const timeline = projectVisualFlow(groupFinalization(buildTimeline(state)), state);
  const needsPlan = timeline.activeSlot && ['execute', 'fix-plan'].includes(timeline.activeSlot.phase);
  let planStatus = null;
  let planMarkdown = null;
  if (needsPlan) {
    const planPath = resolvedPlanPath(absoluteStatePath, state.fields.plan, state.fields.ticket);
    if (!planPath) fail('Timeline requires plan progress, but the state plan field is none.');
    try {
      planMarkdown = await readFile(planPath, 'utf8');
    } catch (error) {
      fail(`Could not read the plan required for timeline progress: ${error.message}`);
    }
    planStatus = parsePlanStatus(planMarkdown);
    planStatus.coverage = coverageSummary(planMarkdown);
    if (state.fields.phase === 'execute') {
      let journal;
      try { journal = JSON.parse(await readFile(`${planPath}.execution.json`, 'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (journal) {
        if (journal.version !== 1) fail('Unsupported execution activity journal.');
        const active = journal.active_steps ?? [];
        if (!Array.isArray(active)) fail('Execution journal active steps must be an array.');
        if (!journal.stopped && active.length && state.fields.status === 'In Progress') {
          if (journal.plan_hash !== planHash(planMarkdown)) fail('Execution activity belongs to a changed plan; inspect step control before continuing.');
          const steps = parseSteps(planMarkdown), eligible = nextBatch(steps, planStatus.complete, active.length > 1);
          if (active.length > eligible.length || active.some((id, i) => id !== eligible[i])) fail('Execution journal active steps conflict with verified Progress.');
          planStatus.activeSteps = active.map((id) => ({ number: id, title: steps[id - 1].title }));
        }
      }
    }
  }
  const logoBase64 = logo.trim();
  if (!logoBase64 || !/^[A-Za-z0-9+/=]+$/.test(logoBase64)) fail('Logo asset is empty or invalid base64.');
  const delivery = state.fields.status === 'Complete' && state.fields.final_package_version === '1'
    ? await readDelivery(path.dirname(path.dirname(path.dirname(absoluteStatePath))), state.fields.ticket) : null;
  const publication = await readPublicationPermission(path.dirname(path.dirname(path.dirname(absoluteStatePath))), state.fields);
  const scope = state.fields.workspace_version === '1' ? await readScope(path.dirname(path.dirname(path.dirname(absoluteStatePath))), state.fields.ticket) : null;
  let verification = null;
  const finalVerification = state.fields.verification_version === '1' && ['final-approval', 'complete'].includes(state.fields.phase) && !(isAdaptive(state) && state.fields.mode === 'lightweight');
  if (scope || finalVerification) {
    const { readVerification, validateVerification } = await import('./verification.mjs');
    // Skipped manual checks require the accepted plan even during Execute/Review.
    // Keep plan read failures distinct from an absent, not-yet-created ledger.
    const planPath = resolvedPlanPath(absoluteStatePath, state.fields.plan, state.fields.ticket);
    const plan = planPath ? await readFile(planPath, 'utf8') : null;
    try {
      const ledger = await readVerification(path.dirname(path.dirname(path.dirname(absoluteStatePath))), runArtifact(state.fields.ticket, `${state.fields.ticket}-verification-v${state.fields.plan_version}.json`, state.fields), { ticket: state.fields.ticket, planVersion: Number(state.fields.plan_version), plan });
      if (finalVerification) {
        if (plan === null) fail('Final verification requires the accepted plan.');
        validateVerification(ledger, { ticket: state.fields.ticket, planVersion: Number(state.fields.plan_version), plan, requireComplete: true, requireClauses: state.fields.acceptance_evidence_version === '1' });
      }
      verification = ledger;
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  const { readFeedbackProgress } = await import('./feedback-progress.mjs');
  const acceptance = acceptancePresentation(state, verification);
  if (acceptance?.report) {
    const report = implementArtifactJoin(path.dirname(absoluteStatePath), acceptance.report);
    const markdown = acceptanceMarkdown(verification, path.posix.relative(path.posix.dirname(acceptance.report), runArtifactName(acceptance.source, state.fields.ticket)));
    let previous = null;
    try { previous = await readFile(report, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    if (previous !== markdown) await atomicWrite(report, markdown);
  }
  const feedback = await readFeedbackProgress(absoluteStatePath, state);
  const cost = await readImplementationCost(absoluteStatePath, state);
  let postImplement;
  try { postImplement = await readPostImplement(absoluteStatePath, state.fields); }
  catch (error) { postImplement = { skill: 'miw-post-implement', status: 'unavailable', freshness: 'unknown', reason: error.message }; }
  const outputPath = absoluteStatePath.replace(/-state\.md$/, '-status.html');
  let preparation = null;
  if (!plannedRun(state.fields) && state.fields.test_writing_version === '1' && state.fields.test_preparation !== 'none') {
    try {
      preparation = JSON.parse(await readFile(artifactResolve(path.dirname(path.dirname(path.dirname(absoluteStatePath))), state.fields.test_preparation), 'utf8'));
      if (!preparation || !Array.isArray(preparation.entries)) throw new Error('Invalid preparation evidence.');
      const currentPlan = resolvedPlanPath(absoluteStatePath, state.fields.plan, state.fields.ticket);
      preparation.current_plan_hash = currentPlan ? planHash(await readFile(currentPlan, 'utf8')) : state.fields.plan_hash;
    }
    catch (error) { preparation = { plan_hash: 'unavailable', status: 'unavailable', entries: [{ scenario: 'Preparation evidence unavailable', result: 'not-run', reason: error.message }] }; }
  }
  if (!planStatus && state.fields.plan && state.fields.plan !== 'none') {
    try {
      planMarkdown = await readFile(resolvedPlanPath(absoluteStatePath, state.fields.plan, state.fields.ticket), 'utf8');
      planStatus = { coverage: coverageSummary(planMarkdown) };
    } catch { planStatus = { coverage: { unavailable: true } }; }
  }
  const summaryDetails = {};
  if (state.fields.status === 'Complete') {
    summaryDetails.changed = planMarkdown ? outcomeSentence(planMarkdown, 'What This Changes') : null;
    if (!summaryDetails.changed && state.fields.implementation_report && state.fields.implementation_report !== 'none') {
      try {
        const name = validateArtifactPath(state.fields.implementation_report, 'implementation report', state.fields.ticket);
        summaryDetails.changed = outcomeSentence(await readFile(implementArtifactJoin(path.dirname(absoluteStatePath), name), 'utf8'), 'Summary');
      } catch { /* Missing optional narrative never establishes a successful outcome. */ }
    }
    if (state.fields.final_package_version === '1') {
      try {
        const pkg = JSON.parse(await readFile(implementArtifactJoin(path.dirname(absoluteStatePath), `${state.fields.ticket}-final-package.json`), 'utf8'));
        if (pkg.version !== 1 || pkg.ticket !== state.fields.ticket) throw new Error('Package mismatch');
        // Read qualifications only; a saved package is not proof of current approval.
        summaryDetails.limitations = [
          ...(pkg.ui_verification?.status === 'pending' ? ['Browser verification pending'] : []),
          ...(pkg.validation_notes?.length ? ['Validation has recorded limitations'] : []),
          ...(pkg.review_scope?.some(repo => repo.status !== 'covered' || repo.limitations?.length) ? ['Delivery review has limited coverage'] : []),
          ...(pkg.validation?.mode === 'none' ? ['No automated regression gate'] : []),
          ...(pkg.validation?.mode !== 'lightweight' && pkg.validation?.result === 'manual-accepted' ? ['Manual verification completed; automated regression unavailable'] : []),
          ...(pkg.validation?.mode !== 'lightweight' && !['pass', 'PASS', 'manual-accepted'].includes(pkg.validation?.result) ? ['Validation incomplete'] : []),
          ...(pkg.open_nits?.length ? [`${pkg.open_nits.length} open review nit(s)`] : []),
        ];
      } catch { summaryDetails.limitations = ['Final package qualifications unavailable']; }
    }
    const intervals = [];
    let incomplete = false;
    for (const row of state.audit) {
      const match = row.note?.id.match(/^time-breakdown:(execute|lightweight):(\d+)$/);
      if (!match) continue;
      try {
        const record = JSON.parse(await readFile(implementArtifactJoin(path.dirname(absoluteStatePath), `time-breakdown-${match[1]}-${match[2]}.json`), 'utf8'));
        if (record.version !== 1 || record.pass !== `${match[1]}:${match[2]}` || !Array.isArray(record.intervals)) throw new Error('Invalid timing evidence');
        if (record.intervals.some(item => !Number.isFinite(Date.parse(item.from)) || !Number.isFinite(Date.parse(item.to)) || Date.parse(item.to) < Date.parse(item.from))) throw new Error('Invalid interval');
        intervals.push(...record.intervals);
      } catch { incomplete = true; }
    }
    const timing = timingDetails(state, invalidTimestampFrom, feedback, null);
    if (!incomplete && timing) summaryDetails.waitingMs = recordedWaiting(intervals, timing.first.epoch, feedbackEndpoint(feedback, null, timing.last.epoch));
  }
  let visualFlow = visualFlowPage(state.fields);
  if (visualFlow) {
    try { if (!(await stat(path.resolve(path.dirname(absoluteStatePath), visualFlow))).isFile()) visualFlow = null; } catch { visualFlow = null; }
  }
  const rendered = renderStatus({ visualFlow, summaryDetails, cost, postImplement, preparation, assessment, state, template, logoBase64, planStatus, invalidTimestampFrom, delivery, publication, scope, verification, feedback, usageSnapshot: await readUsage(path.dirname(absoluteStatePath)), artifactDirectory: path.dirname(absoluteStatePath) });
  const html = await generateArtifactPreviews(await qualifyAuditLinks(rendered, outputPath), { dashboardPath: outputPath, sourceRoot: path.resolve(path.dirname(absoluteStatePath), '../..'), ...(implementLayoutVersion(state.fields) ? { previewDirectory: 'previews' } : {}) });
  const temporaryPath = `${outputPath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporaryPath, html, { encoding: 'utf8', flag: 'wx' });
    await rename(temporaryPath, outputPath);
  } catch (error) {
    await unlink(temporaryPath).catch(() => {});
    throw error;
  }
  if (state.fields.epic_launch) await reportEpicProgress(absoluteStatePath, state.fields);
  return outputPath;
}

function parseArgs(argv) {
  if (argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h')) return { help: true };
  if (argv.length !== 2 || argv[0] !== '--state' || !argv[1]) {
    fail('Usage: node render-status.mjs --state make-it-work/<TICKET>/<TICKET>-state.md');
  }
  return { statePath: argv[1] };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    process.stdout.write('Usage: node render-status.mjs --state make-it-work/<TICKET>/<TICKET>-state.md\n');
    return;
  }
  const outputPath = await generateDashboard(args.statePath);
  process.stdout.write(`${outputPath}\n`);
}

if (process.argv[1] && artifactResolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`render-status: ${error.message}\n`);
    process.exitCode = 1;
  });
}
