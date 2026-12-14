import { designSyncStatus } from './epic-design.mjs';
import { implementationActive, renderImplementations, renderImplementationStep } from './epic-implementation-view.mjs';
import { currentEpicTiming, epicStageTiming, formatStageDuration, EPIC_STAGE_TIMERS } from './epic-timing.mjs';
import { currentEpicEvidence } from './epic-evidence-state.mjs';
import { readPhaseBreakdown } from './lib/cost-phases.mjs';
import { EPIC_STAGES as STAGES, refinementEnabled, stageForPhase } from './lib/epic-stages.mjs';
import { unresolvedQuestions } from './epic-refinement.mjs';
import { refinementBoundary, refinementOnly, refinementPublicationBusy } from './lib/epic-preparation.mjs';
import { readFileSync } from 'node:fs';
import { escapeHtml as escape, renderWorkflowHeader, WORKFLOW_STYLES, WORKFLOW_TIMESTAMPS, WORKFLOW_SCROLL_HINTS } from './lib/workflow-dashboard.mjs';
import { epicAuditMessage, epicDecisionMessage, auditLink } from './lib/audit-presentation.mjs';

const logo = readFileSync(new URL('../skills/implement/assets/insideout-ai-logo-base64.txt', import.meta.url), 'utf8').trim();
const localLink = (artifact, label) => artifact
  ? `<a href="${escape(artifact.path.split('/').map(encodeURIComponent).join('/'))}">${escape(label)}</a>`
  : `<span class="none">${escape(label)} pending</span>`;
function designTile(state, kind, label) {
  const artifact = kind === 'hld' ? state.architecture : state.lld;
  const document = localLink(artifact, label);
  if (state.design_layout_version !== 1 || !artifact) return document;
  const folder = state.design_folder?.files?.length && (kind === 'hld' || !state.architecture)
    ? `<small>${localLink({ path: 'artifacts/design/' }, 'Accepted design folder')}</small>` : '';
  return `${document}<small>${escape(designSyncStatus(state, kind))}</small>${folder}`;
}
const bullets = (items) => `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join('')}</ul>`;
const timestamp = (value) => `<span class="ts" data-ts="${escape(value)}">${escape(value)}</span>`;
const PHASES = [
  ['intake', 'Intake', ''], ['shape', 'Shape', 'shape-the-epic'], ['product-refinement', 'Product refinement', 'close-the-gaps'], ['epic-review', 'Epic review', ''],
  ['architecture-choice', 'Design choice', ''], ['architecture-repos', 'Repositories', 'find-the-repos'],
  ['architecture', 'Architecture', 'architect-the-epic'], ['architecture-review', 'Design review', ''],
  ['architecture-publication', 'Save / publish', ''], ['lld-choice', 'Detail choice', ''], ['lld', 'Detailed design', 'design-the-details'], ['lld-review', 'Detail review', ''], ['lld-publication', 'Publish detailed design', ''], ['slice', 'Slice', 'slice-the-epic'], ['spike-review', 'Resolve spikes?', ''], ['spike-resolution', 'Spike Q&A', 'architect-the-epic'], ['followup-review', 'Review questions?', ''], ['product-followup', 'Product questions', 'close-the-gaps'], ['architecture-followup', 'Architecture questions', 'architect-the-epic'], ['complete', 'Prepared', ''],
];
const phaseLabel = (phase) => PHASES.find(([id]) => id === phase)?.[1] ?? phase;
// Presentation groups only: saved phases and audit labels remain unchanged.
const NEXT = {
  intake: 'Read the supplied sources.', shape: 'Continue the shaping interview or generate the epic.',
  'product-refinement': 'Refine unresolved product behavior through close-the-gaps.',
  'followup-review': 'Review the draft backlog questions or explicitly defer them.',
  'product-followup': 'Resolve product questions before reviewing architecture questions.',
  'architecture-followup': 'Resolve technical tradeoffs using evidence and the current product decisions.',
  'epic-review': 'Review the saved epic.', slice: 'Choose an approach and prepare the slices.',
  'architecture-choice': 'Choose architecture design or direct slicing.',
  'architecture-repos': 'Assess repositories and confirm the proposed set.',
  architecture: 'Describe current architecture and continue the design interview.',
  'architecture-review': 'Review the complete architecture document.',
  'architecture-publication': 'Choose a save destination or optional Confluence publication.',
  'lld-choice': 'Choose shared detailed design or continue to slicing.',
  lld: 'Resolve shared design details and save the complete LLD.',
  'lld-publication': 'Publish the accepted LLD or attach the design documents to the Epic.',
  'lld-review': 'Review the complete detailed design and its open items.',
  'spike-review': 'Choose spike Q&A or keep the saved backlog.',
  'spike-resolution': 'Resolve answerable spike questions, then re-slice.',
  complete: 'Review the slices and start a separate implement run when ready.',
};
const EPIC_STYLES = `
  body { line-height: 1.45; }
  h3 { font-size: 0.95rem; margin: 1rem 0 0.4rem; }
  a { color: #096bae; text-underline-offset: 0.15em; }
  a:focus-visible, [tabindex]:focus-visible { outline: 2px solid #096bae; outline-offset: 3px; }
  .muted, small { color: #596773; }
  small { display: block; font-size: 0.75rem; }
  .phase-timeline { list-style: none; padding-left: 0; }
  .phase-dot.paused { border-color: #e65100; box-shadow: 0 0 0 4px rgba(230,81,0,0.12); }
  .phase-step.outside-scope .phase-dot { background: #e4e8ec; border: 2px solid #b6bfc7; }
  .phase-step.outside-scope .phase-label, .phase-step.outside-scope .phase-status { color: #596773; }
  .scope-note { color: #596773; font-size: 0.85rem; margin: 0.6rem 0; }
  .table-scroll { width: 100%; overflow-x: auto; }
  .artifact-grid { grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); max-width: none; }
  .artifact-tile .label { text-transform: none; letter-spacing: normal; }
  .audit-table td { overflow-wrap: anywhere; }
  .audit-table { min-width: 700px; }
  .audit-table td { vertical-align: top; }
  .audit-table td:last-child { min-width: 360px; }
  .audit-table .ts { white-space: nowrap; }
  .audit-table th:first-child, .audit-table td:first-child {
    white-space: nowrap; overflow-wrap: normal; word-break: normal;
  }
  .audit-table th:nth-child(3), .audit-table td:nth-child(3),
  .audit-table th:nth-child(4), .audit-table td:nth-child(4) {
    white-space: nowrap; overflow-wrap: normal; word-break: normal; min-width: 5rem;
  }
  .audit-decision { margin: 0.35rem 0; white-space: pre-wrap; }
  .future-phase { margin: 1rem 0; color: #596773; font-size: 0.85rem; }
  .readiness-summary { margin: 1rem 0; overflow-wrap: anywhere; }
  .readiness-summary summary { cursor: pointer; font-weight: 600; }
  .readiness-summary summary:focus-visible { outline: 2px solid #096bae; outline-offset: 3px; }
  .complete, .next-action, .current-activity { padding: 0.6rem 0.8rem; margin: 0.6rem 0; font-size: 0.9rem; line-height: 1.4; }
  .current-activity .phase-activity { font-size: inherit; }
  .current-activity .activity-updated { margin: 0.2rem 0 0; }
  .completion-summary { margin: .5rem 0 0; }
  .completion-summary > div { display: flex; gap: .5rem; margin: .3rem 0; }
  .completion-summary dt { flex: 0 0 5.5rem; font-weight: 600; white-space: nowrap; }
  .completion-summary dd { margin: 0; min-width: 0; }
  .phase-duration .duration-rounds { display: block; font-size: inherit; }
  footer { margin: 1rem 0; font-size: 0.75rem; color: #596773; overflow-wrap: anywhere; }
  @media (max-width: 540px) {
    .artifact-grid { grid-template-columns: repeat(2,minmax(0,1fr)); }
  }
  @media print { .table-scroll { overflow: visible; } .phase-dot.current.spinning::after { animation: none; } }
`;

function renderTimeline(state) {
  const hasRefinement = refinementEnabled(state);
  const timeline = STAGES.filter(([id]) => !(id === 'lld' && (!state.lld_mode || state.workflow === 'architecture'))
    && !(state.workflow === 'architecture' && ['shape', 'refine', 'slice'].includes(id))
    && !(id === 'refine' && !hasRefinement)
    && !(id === 'followup' && !state.followup)
    && !(id === 'spikes' && !state.spike_resolution)
    && !(id === 'architecture' && !state.architecture_mode));
  const current = timeline.findIndex(([id]) => id === stageForPhase(state, state.phase)?.[0]);
  const costs = new Map((readPhaseBreakdown(currentEpicEvidence(state)?.cost)?.rows ?? []).map(row => [row.phase, row]));
  const timing = epicStageTiming(state);
  const times = new Map((timing?.status === 'measured' ? timing.rows : []).map(row => [row.phase, row]));
  return timeline.map(([stage, label, skill], i) => {
    const outsideScope = refinementOnly(state) && !['intake', 'shape', 'refine'].includes(stage);
    const active = !outsideScope && i === current && state.status !== 'Complete' && !refinementBoundary(state);
    const passed = !outsideScope && (i < current || state.status === 'Complete'
      || (stage === 'refine' && refinementBoundary(state))
      || (stage === 'followup' && ['reslicing', 'complete'].includes(state.followup?.status))
      || (stage === 'spikes' && ['reslicing', 'complete'].includes(state.spike_resolution?.status)));
    const skipped = (stage === 'architecture' && state.architecture_mode === 'skip')
      || (stage === 'lld' && (state.lld_mode === 'skip' || state.architecture_mode === 'skip'))
      || (stage === 'spikes' && state.spike_resolution?.status === 'declined')
      || (stage === 'followup' && state.followup?.status === 'declined');
    const automatic = active && ['epic-review', 'architecture-review', 'lld-review'].includes(state.phase) && state.autonomy === 'autopilot';
    const status = outsideScope ? 'Outside this run' : skipped ? 'Skipped' : active ? `${state.status}${automatic ? ' · Automatic continuation' : ''}` : passed ? 'Complete' : 'Pending';
    const dotClass = outsideScope ? '' : skipped ? 'skipped' : passed ? 'passed' : active ? state.status === 'Stopped' ? 'failed'
      : state.status === 'Paused' ? 'current paused' : 'current spinning' : '';
    const statusClass = skipped ? 'muted' : active ? `status-${state.status.toLowerCase().replaceAll(' ', '-')}` : passed ? 'status-complete' : '';
    const time = times.get(stage);
    const duration = time && !skipped && (active || passed) && stage !== 'complete'
      ? `<div class="phase-duration" title="Elapsed time includes recorded waits and stops; it does not measure processing time."><span${active && Number.isFinite(timing.liveAt) ? ` data-stage-elapsed="${time.elapsedMs}" data-stage-since="${timing.liveAt}"` : ''}>${formatStageDuration(time.elapsedMs)}</span>${time.rounds > 1 ? '<small class="duration-rounds">all rounds</small>' : ''}</div>` : '';
    return `<li class="phase-step${outsideScope ? ' outside-scope' : ''}"${active ? ' aria-current="step"' : ''}>
      <span class="line${passed && !skipped ? ' line-green' : ''}" aria-hidden="true"></span>
      <span class="phase-dot ${dotClass}" aria-hidden="true">${skipped ? '' : passed ? '✓' : active && state.status === 'Stopped' ? '!' : ''}</span>
      <span class="phase-label${active ? ' current-label' : ''}">${label}${skill ? `<span class="phase-skill">(${skill})</span>` : ''}</span>
      <span class="phase-status ${statusClass}">${escape(status)}</span>
      ${duration}
      ${costs.has(stage) && !skipped && !outsideScope ? `<div class="phase-cost" aria-label="Estimated preparation cost, partial coverage">~$${costs.get(stage).usd.toFixed(4)}<span class="phase-cost-rounds">all rounds</span></div>` : ''}
    </li>`;
  }).join('\n') + renderImplementationStep(state);
}
const completionLine = (label, content) => `<div><dt>${label}</dt><dd>${content}</dd></div>`;
function renderTiming(state) {
 const value=currentEpicTiming(state);if(!value)return '';
 const elapsed=value.status==='measured'?`${(value.totalMs/60000).toFixed(1)} min elapsed (includes waits and stops); recorded waits ${(value.waitMs/60000).toFixed(1)} min; stops ${(value.stoppedMs/60000).toFixed(1)} min.`:'Unavailable';
 return completionLine('Time', `<span title="Elapsed time does not measure processing time.">${elapsed}</span>${value.path ? ` ${localLink({path:value.path},'Time details')}` : ''}`);
}
function renderEvidence(state) {
  const evidence = currentEpicEvidence(state);
  if (!evidence) return '';
  const archive = evidence.archive;
  const cost = evidence.cost;
  const download = archive.status === 'saved'
    ? `<a download aria-label="Local transcript ZIP" href="${escape(encodeURIComponent(archive.path))}">Download transcripts ZIP</a> <span class="muted">(raw, potentially sensitive; review before sharing)</span>`
    : archive.status === 'capturing' ? 'Preparing local transcript ZIP…' : `Local transcript ZIP unavailable: ${escape(archive.reason ?? 'Capture failed.')}`;
  const details = cost.path ? ` · ${localLink({ path: cost.path }, 'Cost details')}` : '';
  const amount = cost.status === 'partial' ? `~$${cost.usd.toFixed(2)} (partial)` : cost.status === 'calculating' ? 'Calculating cost…' : cost.status === 'disabled' ? 'Disabled' : cost.status === 'pending' ? 'Pending' : 'Unavailable';
  const explanation = cost.status === 'partial' ? ' — current captured session only; excludes earlier resumed sessions and work after capture. API-equivalent estimate, not a bill.' : cost.reason ? ` — ${escape(cost.reason)}` : '';
  return completionLine('Cost', `<span aria-label="Estimated preparation cost">${amount}${explanation}</span>${details}`) + completionLine('Downloads', download);
}
function renderPendingInput(state, next) {
  const options = state.pending?.options?.map((o) => typeof o === 'string' ? o : `${o.label}${o.description ? `: ${o.description}` : ''}`) ?? [];
  const workflow = state.workflow === 'architecture' ? 'Architecture' : state.status === 'Complete' ? 'Epic workflow' : 'Epic preparation';
  const stopped = state.status === 'Stopped';
  const questions = state.pending?.questions?.map(q => {
    const answered = Object.hasOwn(state.pending.answers ?? {}, q.id);
    const answer = state.pending.answers?.[q.id];
    return `<li><p class="pending-question">${escape(q.id)}: ${escape(q.question)}</p>${answered
      ? `<p><strong>Answered:</strong> ${escape(Array.isArray(answer) ? answer.join(', ') : answer)}</p>`
      : `<p>Awaiting answer${q.multi_select ? ' (select multiple)' : ''}</p><ul aria-label="Available choices">${q.options.map(o => `<li>${escape(typeof o === 'string' ? o : `${o.label}${o.description ? `: ${o.description}` : ''}`)}</li>`).join('')}</ul>`}</li>`;
  }).join('');
  return `<section class="next-action pending-input" aria-label="Pending input"><strong class="pending-title">${workflow} ${stopped ? 'is stopped — action needed' : 'is waiting for your input'}</strong>
    <details class="pending-details"><summary>${stopped ? 'View details' : questions ? 'View questions' : 'View question'}</summary>
    ${questions ? `<ol aria-label="Interview questions">${questions}</ol>` : `<p class="pending-question">${escape(next)}</p>`}
    ${options.length ? `<ul aria-label="Available choices">${options.map((o) => `<li>${escape(o)}</li>`).join('')}</ul>` : ''}
    <p class="pending-qualifier">Reply in the orchestration conversation.</p></details></section>`;
}
function renderBanner(state, next) {
  if (refinementBoundary(state)) return `<div class="complete" role="status"><strong>Refinement complete — downstream preparation pending.</strong>
    ${state.refinement_publication && state.refinement_publication.binding === state.epic?.hash ? `<p>Jira save: ${escape(state.refinement_publication.status)}</p>${state.refinement_publication.status === 'question' ? `<p>${escape(state.refinement_publication.question)}</p><ul>${state.refinement_publication.options.map(o => `<li>${escape(o)}</li>`).join('')}</ul><p>Reply in the orchestration conversation.</p>` : ''}` : ''}
    <p>The refined epic is saved. Open decisions remain visible below. Resume this run to continue with design and slicing.</p></div>`;
  if (state.status === 'Complete' && state.pending) {
    return renderBanner({ ...state, pending: null }, next) + renderPendingInput(state, next);
  }
  if (state.status === 'Complete' && state.workflow === 'architecture') return '<div class="complete" role="status"><strong>Architecture saved.</strong> See the document for decisions, evidence limitations, and open items. Implementation has not started.</div>';
  if (state.status === 'Complete') {
    const unresolved = state.slices.filter((s) => s.preparation !== 'Prepared').length;
    return `<div class="complete" role="status"><strong>Preparation complete.</strong>
      <dl class="completion-summary">${completionLine('Prepared', `${state.slices.length} slices saved.${unresolved ? ` ${unresolved} need refinement before implementation.` : ''} ${state.implementation_orchestration ? 'See implementation progress below.' : 'Implementation has not started.'}`)}${renderTiming(state)}${renderEvidence(state)}</dl></div>`;
  }
  if (state.pending || state.status === 'Paused' || state.status === 'Stopped') return renderPendingInput(state, next);
  return `<div class="current-activity" role="status"><strong>Current activity: ${escape(phaseLabel(state.phase))}.</strong>
    <span class="phase-activity">${escape(state.activity?.text ?? next)}</span><small class="activity-updated">${state.activity?.at ? `Last updated ${timestamp(state.activity.at)}` : 'Activity update unavailable'}</small></div>`;
}

function renderAudit(state) {
  const stageLabel = phase => stageForPhase(state, phase)?.[1] ?? phaseLabel(phase);
  const consumed = new Set();
  const decisions = state.decisions ?? [];
  const entries = state.history.map((h, i) => {
    const eventId = h.id ?? state.events?.[i]?.id;
    const matching = eventId ? decisions.filter((d) => d.id === eventId) : [];
    matching.forEach((d) => consumed.add(d));
    return { at: h.at, from: state.history[i - 1]?.phase ?? 'intake', to: h.phase,
      outcome: epicAuditMessage(h, matching.some((d) => d.text === h.detail)), decisions: matching };
  });
  // Legacy decisions without an event link retain their own captured time and provenance.
  for (const d of decisions) if (!consumed.has(d)) entries.push({ at: d.at, from: d.phase, to: d.phase, outcome: 'Decision recorded', decisions: [d] });
  entries.sort((a, b) => {
    const first = Date.parse(a.at), second = Date.parse(b.at);
    return Number.isFinite(first) && Number.isFinite(second) ? first - second : 0;
  });
  if (!entries.length) return '<p class="muted">No transitions or decisions recorded yet.</p>';
  entries.reverse();
  return `<div class="table-scroll" tabindex="0" aria-label="Process history"><table class="audit-table">
    <thead><tr><th>#</th><th>Time</th><th>From</th><th>To</th><th>Outcome / reason</th></tr></thead><tbody>
    ${entries.map((e, i) => `<tr><td>${entries.length - i}</td><td>${e.at ? timestamp(e.at) : 'Not captured'}</td>
      <td>${escape(stageLabel(e.from))}</td><td>${escape(stageLabel(e.to))}</td><td>${escape(e.outcome)}${phaseLabel(e.to) !== stageLabel(e.to) ? `<small class="audit-phase">Activity: ${escape(phaseLabel(e.to))}</small>` : ''}
      ${e.decisions.map((d) => `<div class="audit-decision">${escape(epicDecisionMessage(d))}${d.reference ? ` <small>${auditLink(d.reference, 'View decision details', state.run) || escape(d.reference)}</small>` : ''}</div>`).join('')}
      </td></tr>`).join('')}
    </tbody></table></div>`;
}

function renderPublication(state) {
  const links = new Map();
  for (const publication of state.publication ?? []) {
    if (publication.outcome && !['published', 'linked', 'link-failed', 'saved'].includes(publication.outcome)) continue;
    try {
      const url = new URL(publication.url ?? publication.reference);
      if (!['http:', 'https:'].includes(url.protocol) || links.has(url.href)) continue;
      links.set(url.href, `<li><a href="${escape(url.href)}">${escape(publication.text)}</a></li>`);
    } catch { /* Records without a published URL stay in the audit log. */ }
  }
  return (links.size ? `<h2>Publication</h2><ul>${[...links.values()].join('')}</ul>` : '');
}

export function renderEpicDashboard(state, { usageSnapshot = null } = {}) {
  const next = state.pending?.question ?? state.stop_reason ?? (state.quality_pending ? `Saved ${state.quality_pending.stage} candidate: ${state.quality_pending.status === 'pending' ? 'artifact quality review pending' : 'review corrections required'}.` : null) ?? (state.phase === 'slice' && state.spike_resolution?.status === 'reslicing'
    ? 'Re-slice using the resolved spike decisions and latest reviewed architecture.' : NEXT[state.phase]);
  const savedEvidence = currentEpicEvidence(state);
  const pendingCost = savedEvidence?.cost?.status === 'calculating' && Date.now() - Date.parse(savedEvidence.cost.startedAt) < 10000;
  const refresh = refinementPublicationBusy(state) || (!refinementBoundary(state) && (['In Progress', 'Paused'].includes(state.status) || Boolean(state.pending))) || Boolean(pendingCost) || implementationActive(state);
  const badges = `<span class="pill autonomy-pill" title="${state.autonomy === 'autopilot' ? 'Unattended Epic preparation; all outputs stay local.' : 'Interactive Epic preparation with repository and design review when architecture is included.'}">Autonomy: ${escape(state.autonomy)}</span>`
    + (refinementOnly(state) ? '<span class="pill scope-pill">Path: Refinement only</span>' : '');
  const artifacts = [
    ['Requirement', localLink(state.epic, state.epic_stale ? 'Requirement (needs revision)' : 'Requirement')],
    ...(state.architecture_mode && state.architecture_mode !== 'skip' ? [['Architecture', designTile(state, 'hld', state.architecture_stale ? 'Architecture (needs revision)' : 'Architecture')]] : []),
    ...(state.lld_mode === 'include' && state.architecture_mode !== 'skip' ? [['Detailed design', designTile(state, 'lld', state.lld_stale ? 'Detailed design (needs revision)' : 'Detailed design')], ...(state.lld_documents ?? []).map(doc => ['Supporting design document', localLink(doc, doc.path)])] : []),
    ['Slicing summary', localLink(state.overview, state.phase === 'complete' ? 'Slicing summary' : state.overview ? (state.phase === 'followup-review' || state.phase.endsWith('-followup') ? 'Draft slicing summary' : 'Earlier slicing summary') : 'Slicing summary')],
  ].filter(([label]) => state.workflow !== 'architecture' || label === 'Architecture').map(([label, content]) => `<div class="artifact-tile"><div class="label">${label}</div>${content}</div>`).join('\n');
  const blockers = [...new Set([...state.open_items, ...(state.slice_open_items ?? []), ...(state.architecture_input?.open_items ?? []).map(q => q.question), ...(state.lld_mode === 'include' ? (state.lld_input?.open_items ?? []).map(q => q.question) : []), ...state.slices.flatMap((s) => [
    ...(s.open_items ?? []).map((x) => `${s.id}: ${x}`), ...(s.external ?? []).map((x) => `${s.id} prerequisite: ${x}`),
  ]), ...unresolvedQuestions(state).map(q => q.text)])];
  const audit = renderAudit(state);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
${refresh ? '<meta http-equiv="refresh" content="15">' : ''}
<title>${escape(state.title)} — ${state.workflow === 'architecture' ? 'architect-the-epic' : 'drive-the-epic'} status</title>
<style>${WORKFLOW_STYLES}\n${EPIC_STYLES}</style></head><body>
${renderWorkflowHeader({ workflow: state.workflow === 'architecture' ? 'Epic Architecture' : 'Epic Workflow', title: state.title, pluginVersion: state.plugin_version, usageSnapshot: state.evidence_version === 1 && usageSnapshot ? { ...usageSnapshot, estimated_cost_usd: null } : usageSnapshot, logoBase64: logo, badges })}
<main><ol class="phase-timeline" tabindex="0" aria-label="Workflow phases">${renderTimeline(state)}</ol>
<p class="timeline-scroll-hint">Scroll the timeline to see later steps.</p>
${refinementOnly(state) ? '<p class="scope-note">This run: shape-the-epic → close-the-gaps. Gray phases are outside this run. Resume after refinement to extend the run to full preparation.</p>' : ''}
${renderBanner(state, next)}
${renderImplementations(state)}
${blockers.length ? `<details class="readiness-summary"><summary>Open decisions and prerequisites (${blockers.length})</summary><p>These items still need clarification or action before the affected work can start. Suggested answers are recommendations, not confirmed decisions.</p>${bullets(blockers)}</details>` : ''}
<h2>Artifacts</h2><div class="artifact-grid">${artifacts}</div>
<h2>Audit log</h2>${audit}
<p class="session-timing">Started ${timestamp(state.created_at)}. Last saved ${timestamp(state.updated_at)}.</p>
${renderPublication(state)}
${state.implementation_orchestration ? '' : `<p class="future-phase"><strong>Future phase:</strong> ${refinementOnly(state) ? 'Resume drive-the-epic after refinement to extend this run to full preparation. Design and slicing have not started.' : state.workflow === 'architecture' ? 'Use slice-the-epic with this architecture and the shaped Epic before planning individual stories.' : 'Coordinate separate implement runs for each slice. This preparation workflow has not started implementation.'}</p>`}
</main><footer>Saved locally in ${escape(state.run)}. ${refresh ? 'Refreshes every 15 seconds while active or waiting.' : 'Automatic refresh is off.'} Decisions remain in the orchestration conversation.</footer>
${WORKFLOW_TIMESTAMPS}
${EPIC_STAGE_TIMERS}
${WORKFLOW_SCROLL_HINTS}
</body></html>\n`;
}
