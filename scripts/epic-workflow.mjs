#!/usr/bin/env node
import { applyBatch, batchOf, batchOptions, sharedBatchOptions } from './lib/epic-batch-state.mjs';
import { designArtifacts, designBinding, recordDesignPublication, linkDesigns, syncDesignFolder } from './epic-design.mjs';
import { groupedEpic, epicOutputDirectory, epicOutputDirectories, epicRelative, epicDocumentReference } from './lib/epic-layout.mjs';
import { beginQuality, applyQualityResult, qualityAction } from './epic-quality.mjs';
import { saveEpicTiming, timingBinding } from './epic-timing.mjs';
import { epicStageBinding, stageBindingResult, STAGE_WRITES } from './epic-stage-binding.mjs';
import { validateEpicEvidence } from './epic-evidence-state.mjs';
import { epicCompletionAction, handoffBinding, launchOptions } from './epic-handoff.mjs';
import { captureUsage, readUsage } from './usage.mjs';
import { ensureArtifactIgnored } from './lib/artifact-git.mjs';
import { artifactJoin, artifactResolve } from './lib/artifact-path.mjs';
import { mkdir, readFile } from './lib/artifact-io.mjs';
import { lstat, realpath, unlink } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { args, artifactDirectory, atomicWrite, cli, digest, fail, jsonInput, requireText, slug, withLock, within, writeSet } from './lib/artifacts.mjs';
import { validateArchitecture, validateRepositories, writeArchitecture, architectureBlockers, architectureUrl, linkArchitecture } from './epic-architecture.mjs';
import { DETAIL_SECTIONS, validateDetails, writeDetails, detailsBlockers } from './epic-details.mjs';
import { renderEpic, writeEpic } from './epic.mjs';
import { sliceGraph, writeSlices } from './slices.mjs';
import { renderEpicDashboard } from './epic-dashboard.mjs';
import { generateArtifactPreviews } from './lib/artifact-preview.mjs';
import { qualifyAuditLinks } from './lib/audit-presentation.mjs';
import { followupPhase, mergeQuestions, requireQuestionCoverage, requireProductDecisions, epicOpenItems, unresolvedQuestions, openQuestions, offerFollowup } from './epic-refinement.mjs';
import { normalizeEntry } from './decision-log.mjs';
import { epicStartup } from './epic-startup.mjs';
import { applyImplementation, invalidateImplementations } from './lib/epic-implementation-state.mjs';
import { refinementBoundary, recordRefinementPublication, refinementPublicationBusy } from './lib/epic-preparation.mjs';

const prose = (value, name) => { if (typeof value !== 'string' || !value.trim() || value.includes('\0')) fail(`${name} must be nonempty text.`); return value; };
const phases = ['intake', 'shape', 'product-refinement', 'epic-review', 'architecture-choice', 'architecture-repos', 'architecture', 'architecture-review', 'architecture-publication', 'lld-choice', 'lld', 'lld-review', 'lld-publication', 'slice', 'spike-review', 'spike-resolution', 'followup-review', 'product-followup', 'architecture-followup', 'complete'];
const list = (value, name) => {
  if (!Array.isArray(value) || value.some((item) => typeof item !== 'string' || !item.trim())) fail(`${name} must be a text array.`);
  return value;
};
function sources(value) {
  if (!Array.isArray(value)) fail('sources must be an array.');
  const ids = new Set();
  return value.map((source) => {
    requireText(source.id, 'Source ID'); requireText(source.reference, 'Source reference');
    if (ids.has(source.id)) fail('Duplicate source ID.'); ids.add(source.id);
    if (typeof source.available !== 'boolean' || typeof source.content !== 'string') fail('Source needs available and content.');
    if (!source.available && source.content) fail('Unavailable sources cannot have invented content.');
    return { ...source, hash: digest(source.content) };
  });
}
function decision(state, event, text, source = 'user') {
  if (!['user', 'automatic', 'policy'].includes(source)) fail('Invalid decision provenance.');
  if (source === 'user') requireText(event.reference, 'User decision reference');
  const stageRecord = event.auto_resolution === undefined ? {} : (() => {
    if (source !== 'automatic' || !['shape-the-epic', 'slice-the-epic', 'architect-the-epic', 'design-the-details', 'close-the-gaps'].includes(event.stage)) fail('Stage auto resolutions require an automatic decision and known stage.');
    return { stage: event.stage, auto_resolution: normalizeEntry(event.auto_resolution, event.stage) };
  })();
  state.decisions.push({ ...stageRecord, id: event.id, at: new Date().toISOString(), phase: state.phase,
    scope: event.scope ?? 'epic', source, text, ...(event.informational === true ? { informational: true } : {}), reference: event.reference ?? null });
}
function pending(state, question, returnPhase, kind = 'question') {
  prose(question, 'Pending question');
  state.status = 'Paused'; state.pending = { id: `${state.revision}:${state.history.length + 1}`, kind, question, return_phase: returnPhase };
}
function validateInterviewQuestion(state, question) {
  if (state.refinement_version === 1 && ['product-refinement', 'product-followup', 'architecture-followup'].includes(state.phase) && !question.question_id) fail('Refinement questions require a registered question_id.');
  if (question.question_id) {
    const q = state.questions?.find(q => q.id === question.question_id);
    if (!q || q.status !== 'open' || (state.phase !== 'architecture' && q.category !== (['architecture-followup', 'lld'].includes(state.phase) ? 'architecture' : 'product'))) fail('Question must be open and belong to the current round.');
  }
}
function interviewBatch(state, event) {
  if (!['shape', 'product-refinement', 'architecture', 'lld', 'product-followup', 'architecture-followup', 'spike-resolution'].includes(state.phase) || event.scope === 'post-preparation' || event.site === 'supporting-documents') fail('Question batches are for interviews after their prerequisite checkpoints.');
  if (['question', 'question_id', 'options', 'multi_select'].some(key => event[key] !== undefined)) fail('Use questions alone for a question batch.');
  if (!Array.isArray(event.questions) || event.questions.length < 1 || event.questions.length > 4) fail('A question batch requires 1–4 questions.');
  const ids = new Set(), registryIds = new Set();
  return event.questions.map(q => {
    if (!q || typeof q !== 'object') fail('Invalid batch question.');
    requireText(q.id, 'Batch question ID');
    if (ids.has(q.id)) fail('Duplicate batch question ID.');
    ids.add(q.id); prose(q.question, 'Batch question');
    validateInterviewQuestion(state, q);
    if (q.question_id) {
      if (registryIds.has(q.question_id)) fail('Duplicate refinement question in batch.');
      registryIds.add(q.question_id);
    }
    if (!Array.isArray(q.options) || q.options.length < 2) fail('Batch questions require meaningful options; ask open-text questions separately.');
    for (const option of q.options) {
      prose(typeof option === 'string' ? option : option?.label, 'Question option');
      if (typeof option === 'object' && option.description !== undefined) prose(option.description, 'Question option description');
    }
    if (q.multi_select !== undefined && typeof q.multi_select !== 'boolean') fail('multi_select must be boolean.');
    return { id: q.id, question: q.question, options: q.options,
      ...(q.multi_select !== undefined ? { multi_select: q.multi_select } : {}),
      ...(q.question_id ? { question_id: q.question_id } : {}) };
  });
}
function answerInterviewBatch(state, event) {
  if (event.answer !== undefined || !event.answers || typeof event.answers !== 'object' || Array.isArray(event.answers) || !Object.keys(event.answers).length) fail('Supply nonempty answers keyed by batch question ID.');
  if (event.source !== undefined && event.source !== 'user') fail('Interview batch answers require actual user provenance.');
  const text = [];
  for (const [id, answer] of Object.entries(event.answers)) {
    const q = state.pending.questions.find(q => q.id === id);
    if (!q) fail('Answer does not match a batch question ID.');
    if (Array.isArray(answer)) {
      if (!q.multi_select || !answer.length) fail('Only multi-select answers may use nonempty arrays.');
      answer.forEach(value => prose(value, 'Answer'));
    } else prose(answer, 'Answer');
    text.push(`${id}: ${q.question}\nAnswer: ${Array.isArray(answer) ? answer.join(', ') : answer}`);
  }
  decision(state, event, text.join('\n\n'));
  state.pending.answers = Object.fromEntries([...Object.entries(state.pending.answers), ...Object.entries(event.answers)]);
  return state.pending.questions.every(q => Object.hasOwn(state.pending.answers, q.id));
}
const architectureFingerprint = state => digest(JSON.stringify(state.epic_input ?? state.sources));
function finishEpicReview(state) {
  if (state.preparation_scope === 'refinement') {
    pending(state, 'Refinement complete — downstream preparation pending. Use drive-the-epic --resume to continue.', 'epic-review', 'refinement-boundary');
    return;
  }
  routeArchitecture(state);
}
function routeArchitecture(state) {
  if (!state.architecture_mode || state.architecture_mode === 'skip') { state.phase = followupPhase(state) ?? (state.spike_resolution?.status === 'active' ? 'spike-resolution' : 'slice'); return; }
  state.phase = state.followup?.status === 'active' && state.repositories_confirmed_hash && state.repositories_confirmed_hash === state.repository_hash ? 'architecture' : 'architecture-repos';
  if (state.architecture_mode === 'ask') {
    state.phase = 'architecture-choice';
    pending(state, 'Design the Epic architecture before slicing, or continue directly to slicing?', 'architecture-repos', 'architecture-choice');
  }
}
const detailsFingerprint = state => digest(JSON.stringify([architectureFingerprint(state), state.architecture?.hash, state.repository_hash]));
function detailsIsAccepted(state) {
  return state.lld && !state.lld_stale && state.lld_accepted_hash === state.lld.hash && state.lld_upstream_hash === detailsFingerprint(state);
}
function finishDetails(state) {
  state.phase = followupPhase(state) ?? (state.spike_resolution?.status === 'active' ? 'spike-resolution' : 'slice');
  state.status = 'In Progress';
}
function finishArchitecture(state) {
  if (state.workflow === 'architecture') { state.phase = 'complete'; state.status = 'Complete'; return; }
  if (!state.lld_mode || state.lld_mode === 'skip' || detailsIsAccepted(state)) { finishDetails(state); return; }
  state.phase = 'lld'; state.status = 'In Progress';
  if (state.lld_mode === 'ask') {
    state.phase = 'lld-choice';
    pending(state, 'Develop the shared design details before slicing, or skip this stage?', 'lld', 'lld-choice');
  }
}
function validateDetailsSlices(state, input) {
  if (state.lld_mode !== 'include' || state.architecture_mode === 'skip') return;
  if (!detailsIsAccepted(state)) fail('Accept the current detailed design before slicing.');
  for (const slice of input.slices) {
    list(slice.lld_sections, 'Slice detailed-design sections');
    if (!slice.lld_sections.length || new Set(slice.lld_sections).size !== slice.lld_sections.length || slice.lld_sections.some(id => !DETAIL_SECTIONS.includes(id))) fail('Slices must identify known detailed-design sections.');
  }
}
function sliceDetailsBlockers(state, input, slice, seen = new Set()) {
  if (state.lld_mode !== 'include' || state.architecture_mode === 'skip' || seen.has(slice.id)) return [];
  seen.add(slice.id);
  return [...detailsBlockers(state.lld_input, slice.architecture_phases, slice.lld_sections),
    ...(slice.hard ?? []).flatMap(id => sliceDetailsBlockers(state, input, input.slices.find(s => s.id === id), seen).map(text => `Prerequisite ${id}: ${text}`))];
}
function architectureIsAccepted(state) {
  return state.architecture && !state.architecture_stale && state.architecture_accepted_hash === state.architecture.hash && state.architecture_epic_hash === architectureFingerprint(state);
}
function validateArchitectureQuestions(state, input) {
  requireQuestionCoverage(state, (input.open_items ?? []).map(item => item.question));
  if (state.autonomy === 'autopilot') return;
  for (const q of unresolvedQuestions(state).filter(q => q.category === 'product')) {
    if (q.status !== 'deferred' || q.resolution?.source !== 'user') {
      fail(`Answer or explicitly defer product question ${q.id} before architecture review; non-blocking is not user deferral.`);
    }
  }
}
function validateArchitectureSlices(state, input) {
  if (!state.architecture || state.architecture_mode === 'skip') return;
  if (!architectureIsAccepted(state)) fail('Accept the current architecture before slicing.');
  const known = new Set(state.architecture_input.phases.map(p => p.id));
  for (const slice of input.slices) {
    list(slice.architecture_phases, 'Slice architecture phases');
    if (!slice.architecture_phases.length || new Set(slice.architecture_phases).size !== slice.architecture_phases.length || slice.architecture_phases.some(id => !known.has(id))) fail('Slices must reference known architecture phases.');
  }
  for (const id of known) if (!input.slices.some(slice => slice.architecture_phases.includes(id))) fail(`Uncovered architecture phase ${id}; refine slices or revise the design before handoff.`);
}
function invalidateSlices(state, ids) {
  const affected = new Set(ids);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of state.slices) if (!affected.has(s.id) && (s.hard ?? []).some(id => affected.has(id))) {
      affected.add(s.id); grew = true;
    }
  }
  state.affected = [...affected];
  invalidateImplementations(state, state.affected);
  for (const slice of state.slices) if (affected.has(slice.id)) slice.preparation = 'Needs revision';
}
function validateSliceExtras(input) {
  sliceGraph(input);
  for (const slice of input.slices) {
    list(slice.open_items ?? [], 'Slice open items');
    if (!['candidate', 'sequential', 'unassessed'].includes(slice.parallel?.suitability)) fail(`${slice.id} needs parallel suitability.`);
    requireText(slice.parallel.reason, 'Parallel suitability reason');
  }
  for (const group of input.parallel_groups ?? []) {
    list(group, 'Parallel group');
    if (group.length < 2 || new Set(group).size !== group.length) fail('Parallel groups need distinct members.');
    const byId = new Map(input.slices.map((slice) => [slice.id, slice]));
    function ancestors(id, found = new Set()) {
      for (const dep of byId.get(id).hard ?? []) if (!found.has(dep)) { found.add(dep); ancestors(dep, found); }
      return found;
    }
    for (const id of group) {
      if (!byId.has(id) || byId.get(id).parallel.suitability !== 'candidate') fail('Parallel groups may contain only assessed candidates.');
      if (group.some((other) => ancestors(id).has(other))) fail('Parallel group contains a hard prerequisite.');
    }
  }
}
function finishArchitectureReview(state,event) {
      if (state.autonomy === 'autopilot') {
        state.architecture_accepted_hash = state.architecture?.hash;
        decision(state, event, 'Continue with proposed architecture under autopilot; no human design approval.', 'automatic');
        state.phase = 'architecture-publication';
      } else {
        state.phase = 'architecture-review';
        pending(state, 'Review the complete architecture, including explicit product deferrals and remaining technical items. Accept it, request revisions, or pause.', 'architecture-publication', 'architecture-review');
      }
}
function finishLldReview(state,event) {
      if (state.autonomy === 'autopilot') {
        state.lld_accepted_hash = state.lld?.hash;
        decision(state, event, 'Continue with proposed design details under autopilot; no human approval.', 'automatic');
      } else {
        state.phase = 'lld-review';
        pending(state, 'Review the complete detailed design. Accept with recorded open items, request revisions, or pause.', 'lld', 'lld-review');
      }
}
function finishSlicesReview(state) {
      state.phase = 'complete'; state.status = 'Complete'; state.pending = null;
      const spikes = state.slices.filter(s => s.kind === 'spike').map(s => s.id);
      if (state.refinement_version === 1) {
        if (state.followup?.status === 'reslicing') state.followup.status = 'complete';
        if (openQuestions(state).length && state.autonomy === 'interactive') offerFollowup(state, pending);
      }
      else if (state.spike_resolution?.status === 'reslicing') state.spike_resolution.status = 'complete';
      else if (spikes.length && state.autonomy === 'interactive' && state.workflow !== 'architecture') {
        state.spike_resolution = { status: 'offered', spike_ids: spikes, revision: state.revision };
        state.phase = 'spike-review';
        pending(state, 'Resolve the spike uncertainties through Q&A before re-slicing, or keep this backlog?', 'spike-resolution', 'spike-review');
      }
}
export function evolve(previous, event) {
  const state = structuredClone(previous);
  requireText(event.id, 'Event ID');
  const prior = state.events.find((item) => item.id === event.id);
  const hash = digest(JSON.stringify(event));
  if (prior) {
    if (prior.hash !== hash) fail('Event ID reused with different content.');
    return state;
  }
  // Observations cannot reopen preparation, grant consent or affect stage bindings.
  if (event.type === 'implementation-batch') {
    applyBatch(state, event);
    state.updated_at = new Date().toISOString();
    if (['start', 'resume', 'pause', 'cancel'].includes(event.operation)) decision(state,
      { ...event, reference: event.data.reference, scope: 'post-preparation' },
      `Slice Autopilot batch ${event.operation}: ${event.data.reference}`, 'user');
    state.events.push({ id: event.id, hash });
    state.history.push({ id: event.id, event: event.type, operation: event.operation, at: event.at, phase: state.phase, status: state.status, detail: event.data?.reason ?? event.data?.reference ?? event.operation });
    return state;
  }
  if (event.type === 'implementation') {
    applyImplementation(state, event);
    state.events.push({ id: event.id, hash });
    return state;
  }
  if (state.stage_binding_version === 1 && STAGE_WRITES.has(event.type) && event.stage_binding !== epicStageBinding(previous)) fail('Stale or missing stage_binding. Inspect the current run, reconcile changed upstream inputs and regenerate affected work before saving.');
  const active = () => { if (state.status !== 'In Progress') fail('Resolve the pending input or resume before continuing.'); };
  switch (event.type) {
    case 'intake':
      active(); if (state.phase !== 'intake') fail('Not in intake.');
      if (!state.sources.some((source) => source.available && source.content.trim())) {
        if (state.autonomy === 'autopilot') { state.status = 'Stopped'; state.stop_reason = 'No usable source requirement. Supply accessible content and resume.'; }
        else pending(state, 'Please supply the inaccessible ticket content or a usable requirement.', 'intake');
      } else state.phase = state.workflow === 'architecture' ? 'architecture-repos' : 'shape';
      break;
    case 'question': {
      const afterPreparation = event.scope === 'post-preparation';
      if (afterPreparation) {
        if (state.workflow !== 'epic' || state.phase !== 'complete' || state.status !== 'Complete' || state.pending) fail('Post-preparation questions require completed preparation and no pending input.');
      } else active();
      if (state.autonomy === 'autopilot') {
        if (!afterPreparation) fail('Autopilot cannot wait for a question; use stage defaults or stop.');
        prose(event.reference, 'Autopilot post-preparation questions require an explicit user request reference');
      }
      if (state.phase === 'architecture' && !state.architecture_supporting_complete && event.site !== 'supporting-documents') fail('The first architecture interview question must request supporting documents.');
      if (event.questions !== undefined) {
        const questions = interviewBatch(state, event);
        pending(state, questions.map(q => `${q.id}: ${q.question}`).join('\n\n'), state.phase);
        state.pending.questions = questions; state.pending.answers = {};
        break;
      }
      validateInterviewQuestion(state, event);
      pending(state, event.question, state.phase);
      if (afterPreparation) {
        state.status = 'Complete'; state.pending.return_status = 'Complete';
        if (event.reference) state.pending.request_reference = event.reference;
      }
      if (event.question_id) state.pending.question_id = event.question_id;
      if (event.site) state.pending.site = event.site;
      if (event.options !== undefined) {
        if (!Array.isArray(event.options) || !event.options.length) fail('Question options must be a nonempty array.');
        for (const option of event.options) prose(typeof option === 'string' ? option : option.label, 'Question option');
        state.pending.options = event.options;
      }
      if (event.site === 'implementation-batch-choice') {
        if (!afterPreparation || batchOf(state)?.status !== 'Prepared') fail('Prepare a batch preview before saving its question.');
        const labels = state.pending.options?.map(o => typeof o === 'string' ? o : o.label);
        if (!isDeepStrictEqual(labels, batchOf(state).shared ? sharedBatchOptions : batchOptions) || event.multi_select === true) fail('Use the exact batch choice options.');
        state.implementation_handoff = { binding: handoffBinding(state), status: 'waiting', pending_id: state.pending.id };
      }
      if (event.site === 'implementation-launch' && state.implementation_handoff_version === 1) {
        if (!afterPreparation || !state.implementation_orchestration?.attempts.some(a => a.status === 'Prepared' && !a.needs_reconciliation && (a.handoff_binding ?? null) === handoffBinding(state))) fail('Prepare a current implementation launch before saving its question.');
        const labels = state.pending.options?.map(o => typeof o === 'string' ? o : o.label);
        if (!isDeepStrictEqual(labels, launchOptions) || event.multi_select === true) fail('Use Launch session / Choose another slice / Not now.');
        state.implementation_handoff = { binding: handoffBinding(state), status: 'waiting', pending_id: state.pending.id };
      }
      if (event.multi_select !== undefined) { if (typeof event.multi_select !== 'boolean') fail('multi_select must be boolean.'); state.pending.multi_select = event.multi_select; }
      break;
    }
    case 'answer': {
      const afterPreparation = state.status === 'Complete' && state.phase === 'complete' && state.pending?.return_status === 'Complete';
      if ((!afterPreparation && state.status !== 'Paused') || state.pending?.id !== event.pending_id) fail('Answer does not match pending input.');
      if (state.pending.kind !== 'question') fail('Use the matching acceptance, selection, or revision event for this checkpoint.');
      if (state.pending.questions) {
        if (!answerInterviewBatch(state, event)) break;
        state.phase = state.pending.return_phase; state.status = 'In Progress'; state.pending = null; break;
      }
      if (event.answers !== undefined) fail('Use answer for a single pending question.');
      if (state.pending.site === 'supporting-documents') state.architecture_supporting_complete = true;
      prose(event.answer, 'Answer'); decision(state, event, event.answer);
      if (['implementation-launch', 'implementation-batch-choice'].includes(state.pending.site) && state.implementation_handoff?.binding === handoffBinding(state)) state.implementation_handoff.status = 'offered';
      state.phase = state.pending.return_phase; state.status = afterPreparation ? 'Complete' : 'In Progress'; state.pending = null; break;
    }
    case 'activity':
      active();
      if (state.activity_version !== 1) fail('Activity checkpoints are not enabled for this run.');
      prose(event.text, 'Activity description');
      state.activity = { text: event.text, at: new Date().toISOString() };
      break;
    case 'decision':
      active(); prose(event.text, 'Decision text'); decision(state, event, event.text, event.source); break;
    case 'epic':
    case 'epic-candidate':
    case 'epic-refined': {
      active();
      const refined = event.type === 'epic-refined';
      const candidate = event.type === 'epic-candidate';
      if (candidate && state.refinement_version !== 1) fail('Epic candidates require the refinement workflow.');
      if (refined || candidate ? state.phase !== 'product-refinement' : state.phase !== 'shape') fail(refined || candidate ? 'Epic refinement requires product-refinement.' : 'Epic can only be saved during shaping.');
      const input = event.input ?? (refined ? state.epic_input : null);
      renderEpic(input);
      if (state.refinement_version === 1) {
        mergeQuestions(state, event.questions);
        if (refined) requireProductDecisions(state, 'epic review');
        if (refined) requireQuestionCoverage(state, epicOpenItems(input));
      }
      state.epic_input = input;
      state.open_items = state.refinement_version === 1 ? epicOpenItems(input)
        : [...new Set([...(input.open_items ?? []), ...input.categories.flatMap(c => c.open_items ?? [])])];
      if (input.categories.some(c => c.applicable !== false && (!c.ready || c.unconfirmed)) && !state.open_items.length) state.open_items.push('Epic contains unresolved or unconfirmed requirements; inspect its readiness checklist.');
      state.epic = event.artifact ?? state.epic; state.epic_accepted_hash = null; state.epic_stale = false;
      if (candidate) break;
      if (state.refinement_version === 1 && !refined) { state.phase = 'product-refinement'; break; }
      state.phase = 'epic-review';
      if (state.autonomy === 'autopilot') {
        decision(state, event, 'Continue preparation under autopilot; epic was not approved by a user.', 'automatic'); finishEpicReview(state);
      } else pending(state, state.preparation_scope === 'refinement'
        ? 'Review the complete saved epic. Accept it to finish refinement, request revisions, or pause.'
        : 'Review the complete saved epic. Accept it for slicing, request revisions, or pause.', 'slice', 'epic-review');
      break;
    }
    case 'refinement-questions':
      active();
      if (state.phase !== 'architecture' && (state.refinement_version !== 1 || !['product-refinement', 'product-followup', 'architecture-followup', 'slice', 'lld'].includes(state.phase))) fail('Questions require an active refinement stage.');
      mergeQuestions(state, event.questions); break;
    case 'refinement-result': {
      active();
      const q = state.questions?.find(q => q.id === event.question_id);
      if (!q || !['product-refinement', 'product-followup', 'architecture-followup', 'architecture', 'lld'].includes(state.phase)) fail('No matching active refinement question.');
      const category = ['architecture-followup', 'architecture', 'lld'].includes(state.phase) ? 'architecture' : 'product';
      if (state.phase !== 'architecture' && q.category !== category) fail('Resolve product questions before the architecture round.');
      if (!['resolved', 'deferred', 'research'].includes(event.disposition)) fail('Invalid question disposition.');
      if (event.disposition === 'resolved' && event.source === 'automatic') fail('Automatic proposals cannot resolve material requirements.');
      prose(event.text, 'Question outcome'); prose(event.reference, 'Question answer/evidence');
      decision(state, event, `${q.id}: ${event.text}`, event.source ?? 'user');
      q.status = event.disposition; q.resolution = { text: event.text, reference: event.reference, source: event.source ?? 'user' };
      break;
    }
    case 'followup-choice': {
      if (state.phase !== 'followup-review' || state.status !== 'Paused' || event.pending_id !== state.pending?.id || typeof event.review !== 'boolean') fail('No matching follow-up choice.');
      decision(state, event, event.review ? 'Review product questions, then architecture questions.' : 'Keep the backlog with its unresolved questions.');
      state.pending = null;
      if (event.overview) {
        state.overview = event.overview;
        for (const slice of state.slices) slice.artifact = event.artifacts[slice.id];
      }
      state.followup.status = event.review ? 'active' : 'declined';
      state.followup.round = 'product';
      if (!event.review) {
        for (const q of openQuestions(state)) { q.status = 'deferred'; q.resolution = { text: 'Explicitly deferred with the backlog.', reference: event.reference, source: 'user' }; }
      }
      state.phase = event.review ? 'product-followup' : 'complete';
      state.status = event.review ? 'In Progress' : 'Complete'; break;
    }
    case 'followup-return-product':
      active();
      if (state.phase !== 'architecture-followup' || state.followup?.status !== 'active' || !openQuestions(state, 'product').length) fail('Returning to product requires a new open product question in the technical round.');
      prose(event.text, 'Product follow-up reason'); decision(state, event, event.text, 'policy');
      state.followup.round = 'product'; state.phase = 'product-followup'; break;
    case 'followup-product-complete':
    case 'followup-architecture-complete': {
      active();
      const product = event.type === 'followup-product-complete';
      if (state.phase !== (product ? 'product-followup' : 'architecture-followup') || state.followup?.status !== 'active') fail('No active matching follow-up round.');
      if (openQuestions(state, product ? 'product' : undefined).length) fail('Resolve or explicitly defer the remaining questions.');
      if (product) requireProductDecisions(state, 'architecture follow-up');
      if (state.epic_stale || (state.autonomy === 'interactive' && state.epic_accepted_hash !== state.epic.hash)) fail('Review the changed epic before continuing.');
      if (!product && state.architecture && state.architecture_mode !== 'skip' && !architectureIsAccepted(state)) fail('Review changed architecture before re-slicing.');
      if (!product && state.lld_mode === 'include' && !detailsIsAccepted(state)) fail('Review changed detailed design before re-slicing.');
      prose(event.text, 'Follow-up outcome'); prose(event.reference, 'Follow-up evidence');
      decision(state, event, event.text, 'policy');
      if (product) { state.followup.round = 'architecture'; state.phase = 'architecture-followup'; }
      else {
        state.followup.status = 'reslicing'; state.phase = 'slice';
        const ids = state.questions.filter(q => state.followup.question_ids.includes(q.id)).flatMap(q => q.slice_ids?.length ? q.slice_ids : state.slices.map(s => s.id));
        // Upstream revisions already invalidate their complete dependent set.
        invalidateSlices(state, [...new Set([...(state.affected ?? []), ...ids])]);
      }
      break;
    }
    case 'accept':
      if (state.status !== 'Paused' || state.pending?.kind !== 'epic-review' || event.pending_id !== state.pending.id) fail('No matching epic review.');
      decision(state, event, state.preparation_scope === 'refinement' ? 'Accepted the saved refined epic.' : 'Accepted the saved epic for slicing.'); state.epic_accepted_hash = state.epic.hash; state.status = 'In Progress'; state.pending = null; finishEpicReview(state); break;
    case 'architecture-choice': {
      if (state.phase !== 'architecture-choice' || state.status !== 'Paused' || event.pending_id !== state.pending?.id) fail('No matching architecture selection.');
      if (typeof event.include !== 'boolean') fail('Architecture selection requires include true or false.');
      decision(state, event, event.include ? 'Include Epic architecture.' : 'Skip optional Epic architecture.');
      state.architecture_mode = event.include ? 'include' : 'skip'; state.status = 'In Progress'; state.pending = null;
      routeArchitecture(state); break;
    }
    case 'repositories': {
      // A revised proposal can replace a pending shortlist without first confirming it.
      if (state.phase !== 'architecture-repos' || !['In Progress', 'Paused'].includes(state.status) || (state.pending && state.pending.kind !== 'repository-review')) fail('Repository selection requires the discovery stage.');
      validateRepositories(event.repositories); prose(event.report, 'Repository report reference');
      state.repositories = event.repositories; state.repository_report = event.report;
      state.repository_hash = digest(JSON.stringify(event.repositories)); state.repositories_confirmed_hash = null;
      state.pending = null; state.status = 'In Progress';
      if (state.autonomy === 'autopilot') {
        state.repositories_confirmed_hash = state.repository_hash; state.phase = 'architecture';
        decision(state, event, 'Automatically selected the assessed repository set; no human confirmation.', 'automatic');
      } else pending(state, 'Continue with this set of repositories, or adjust the list?', 'architecture', 'repository-review');
      break;
    }
    case 'confirm-repositories':
      if (state.phase !== 'architecture-repos' || state.pending?.kind !== 'repository-review' || state.status !== 'Paused' || event.pending_id !== state.pending.id) fail('No matching repository review.');
      decision(state, event, 'Confirmed the repository set for architecture analysis.');
      state.repositories_confirmed_hash = state.repository_hash; state.pending = null; state.status = 'In Progress'; state.phase = 'architecture'; break;
    case 'supporting-documents':
      active();
      if (state.phase !== 'architecture' || state.autonomy !== 'autopilot') fail('Interactive supporting documents must be requested through the first interview question.');
      prose(event.text, 'Supporting document evidence'); decision(state, event, event.text, 'automatic');
      state.architecture_supporting_complete = true; break;
    case 'architecture': {
      active();
      if (state.phase !== 'architecture' || !state.repository_hash || state.repository_hash !== state.repositories_confirmed_hash) fail('Confirm repositories before architecture design.');
      if (!state.architecture_supporting_complete) fail('Complete supporting-document intake before saving architecture.');
      validateArchitecture(event.input);
      if (!isDeepStrictEqual(event.input.repositories, state.repositories)) fail('Architecture repositories must match the confirmed set.');
      mergeQuestions(state, event.questions);
      validateArchitectureQuestions(state, event.input);
      state.architecture_input = event.input; state.architecture = event.artifact;
      state.architecture_epic_hash = architectureFingerprint(state); state.architecture_stale = false; state.architecture_accepted_hash = null;
      state.architecture_publication = null;
      if (!beginQuality(state, 'hld')) finishArchitectureReview(state, event);
      break;
    }
    case 'accept-architecture':
      if (state.phase !== 'architecture-review' || state.status !== 'Paused' || state.pending?.kind !== 'architecture-review' || event.pending_id !== state.pending.id) fail('No matching architecture review.');
      validateArchitectureQuestions(state, state.architecture_input);
      decision(state, event, 'Accepted the complete architecture with its recorded constraints and open items.');
      state.architecture_accepted_hash = state.architecture.hash; state.pending = null; state.status = 'In Progress'; state.phase = 'architecture-publication'; break;
    case 'architecture-publication': {
      active();
      if (state.autonomy === 'autopilot') fail('Autopilot stays local.');
      if (state.phase !== 'architecture-publication' || !architectureIsAccepted(state)) fail('Accept architecture before publication.');
      if (!['intent', 'published', 'failed', 'uncertain', 'linked', 'link-failed', 'declined'].includes(event.outcome)) fail('Unknown architecture publication outcome.');
      prose(event.text, 'Publication evidence');
      const previousPublication = state.architecture_publication;
      if (!['intent', 'declined'].includes(event.outcome) && !previousPublication?.consent) fail('Record scoped publication consent before external operations.');
      if (event.outcome === 'published') architectureUrl(event.url);
      if (['linked', 'link-failed'].includes(event.outcome) && !previousPublication?.url) fail('Publish a verified page before linking.');
      if (event.outcome === 'intent' && previousPublication && !['intent', 'declined'].includes(previousPublication.outcome)) {
        if (previousPublication.url || !['failed', 'uncertain'].includes(previousPublication.outcome) || event.retry_after_reconciliation !== true) fail('Reconcile the existing publication result before another attempt.');
      }
      prose(event.reference, 'Publication authorization or observation reference');
      decision(state, event, event.text, ['intent', 'declined'].includes(event.outcome) ? 'user' : 'policy');
      state.architecture_publication = { ...previousPublication, outcome: event.outcome, text: event.text,
        ...(event.outcome === 'intent' ? { consent: event.reference } : {}), ...(event.outcome === 'published' ? { url: event.url } : {}) };
      state.publication.push({ at: new Date().toISOString(), text: event.text, reference: event.reference, scope: 'architecture', outcome: event.outcome, url: state.architecture_publication.url ?? null });
      break;
    }
    case 'design-layout-upgrade':
      prose(event.reference, 'Explicit layout upgrade instruction');
      state.design_layout_version = 1; state.design_publication_version = 1;
      decision(state, event, 'Enable the accepted-design folder and publication receipts.');
      break;
    case 'design-publication':
    case 'lld-publication':
      if (state.status === 'Stopped' || state.status === 'Paused' || state.pending || state.quality_pending) fail('Finish design review before publication.');
      if (event.type === 'lld-publication' && event.design !== 'lld') fail('LLD publication requires design lld.');
      recordDesignPublication(state, event);
      decision(state, event, event.text, ['intent', 'declined'].includes(event.outcome) ? 'user' : 'policy');
      break;
    case 'epic-link':
      if (event.design) {
        if (state.autonomy === 'autopilot' || state.pending || state.quality_pending || !['In Progress', 'Complete'].includes(state.status)) fail('Only accepted interactive designs can be linked.');
        const receipt = state.design_publications?.[event.design];
        if (!state.epic || !['hld', 'lld'].includes(event.design) || !designArtifacts(state, event.design).length || receipt?.binding !== designBinding(state, event.design) || (!receipt?.url && !receipt?.attachments?.length)) fail('Link only verified current design publication.');
        prose(event.reference, 'Verified Epic index update reference');
        decision(state, event, 'Saved the current design index in the Epic description.');
        if (event.artifact) { const accepted = state.epic_accepted_hash === state.epic.hash; state.epic = event.artifact; if (accepted) state.epic_accepted_hash = state.epic.hash; }
        break;
      }
      active();
      if (!architectureIsAccepted(state) || state.autonomy === 'autopilot') fail('Only accepted interactive architecture can be linked.');
      if (!state.epic || !state.architecture_publication?.url || event.url !== state.architecture_publication.url) fail('Link only the verified published architecture page to a managed Epic.');
      decision(state, event, 'Saved the published architecture link in the Epic description.');
      state.architecture_url = event.url;
      if (event.artifact) { const wasAccepted = state.epic_accepted_hash === state.epic.hash; state.epic = event.artifact; if (wasAccepted) state.epic_accepted_hash = state.epic.hash; }
      break;
    case 'architecture-ready':
      active(); if (state.phase !== 'architecture-publication' || !architectureIsAccepted(state)) fail('Accept architecture before continuing.');
      finishArchitecture(state); break;
    case 'lld-choice': {
      if (state.phase !== 'lld-choice' || state.status !== 'Paused' || state.pending?.kind !== 'lld-choice' || event.pending_id !== state.pending.id) fail('No matching detailed-design choice.');
      if (typeof event.include !== 'boolean') fail('Detailed-design choice requires include true or false.');
      decision(state, event, event.include ? 'Include shared design details.' : 'Skip optional detailed design.');
      state.lld_mode = event.include ? 'include' : 'skip'; state.pending = null; state.status = 'In Progress';
      if (event.include) state.phase = 'lld'; else finishDetails(state);
      break;
    }
    case 'lld': {
      active();
      if (state.phase !== 'lld' || state.lld_mode !== 'include' || !architectureIsAccepted(state)) fail('Detailed design requires current accepted architecture and the LLD stage.');
      if (typeof event.complete !== 'boolean') fail('Specify complete true for review or false for a draft checkpoint.');
      validateDetails(event.input, { draft: !event.complete });
      if (!isDeepStrictEqual(event.input.repositories, state.repositories.map(r => r.name)) || !isDeepStrictEqual(event.input.phase_ids, state.architecture_input.phases.map(p => p.id))) fail('Detailed design must retain confirmed repositories and architecture phases.');
      state.lld_input = event.input; state.lld = event.artifact; state.lld_documents = event.documents ?? [];
      state.lld_upstream_hash = detailsFingerprint(state); state.lld_stale = false; state.lld_accepted_hash = null;
      state.lld_complete = event.complete;
      if (event.complete && !beginQuality(state, 'lld')) finishLldReview(state, event);
      break;
    }
    case 'accept-lld':
      if (state.phase !== 'lld-review' || state.status !== 'Paused' || state.pending?.kind !== 'lld-review' || event.pending_id !== state.pending.id) fail('No matching detailed-design review.');
      decision(state, event, 'Accepted the complete detailed design with its recorded open items.');
      state.lld_accepted_hash = state.lld.hash; state.pending = null; state.status = 'In Progress'; state.phase = state.design_publication_version === 1 ? 'lld-publication' : 'lld'; break;
    case 'lld-ready':
      active();
      if (!['lld', 'lld-publication'].includes(state.phase) || !state.lld_complete || !detailsIsAccepted(state)) fail('Accept the complete current detailed design before continuing.');
      finishDetails(state); break;
    case 'slices': {
      active(); if (state.phase !== 'slice' || !state.epic || (state.autonomy === 'interactive' && state.epic_accepted_hash !== state.epic.hash)) fail('Slices require an accepted epic or autopilot continuation.');
      if (state.spike_resolution?.status === 'active') fail('Complete spike Q&A before re-slicing.');
      if (state.followup?.status === 'active') fail('Complete follow-up before re-slicing.');
      if (state.refinement_version === 1) {
        mergeQuestions(state, event.input.questions);
        const ids = new Set(event.input.slices.map(s => s.id));
        if (unresolvedQuestions(state).some(q => (q.slice_ids ?? []).some(id => !ids.has(id)))) fail('Open questions must reference current slices.');
        const texts = [...state.open_items, ...(event.input.open_items ?? []), ...event.input.slices.flatMap(s => s.open_items ?? []),
          ...(state.architecture_input?.open_items ?? []).map(q => q.question), ...(state.lld_input?.open_items ?? []).map(q => q.question)];
        requireQuestionCoverage(state, texts);
        for (const spike of event.input.slices.filter(s => s.kind === 'spike')) {
          if (!unresolvedQuestions(state).some(q => (q.slice_ids ?? []).includes(spike.id))) {
            if (state.questions.some(q => q.status === 'resolved' && (q.slice_ids ?? []).includes(spike.id))) fail(`Retire resolved spike ${spike.id}, or record its remaining uncertainty with a new question.`);
            mergeQuestions(state, [{ id: `Q-spike-${spike.id}`, text: `Resolve uncertainty for ${spike.id}: ${spike.title}`, category: 'architecture', design_scope: 'hld', origin_stage: 'slice-the-epic', reference: `${spike.id}: ${spike.title}`, slice_ids: [spike.id] }]);
          }
        }
      }
      validateSliceExtras(event.input);
      validateArchitectureSlices(state, event.input);
      validateDetailsSlices(state, event.input);
      // A slice may be edited, but an existing ID must not silently change identity or disappear.
      if (state.slices.length && state.slices.some((old) => !event.input.slices.some((s) => s.id === old.id))) fail('Retain existing IDs; explicitly record removed slices through retire.');
      state.slices = event.input.slices.map((original) => {
        const blockers = state.architecture && state.architecture_mode !== 'skip' ? architectureBlockers(state.architecture_input, original.architecture_phases) : [];
        const slice = { ...original, open_items: [...new Set([...(original.open_items ?? []), ...(state.refinement_version === 1 ? unresolvedQuestions(state).filter(q => !(q.slice_ids ?? []).length || q.slice_ids.includes(original.id)).map(q => q.text) : []), ...blockers, ...sliceDetailsBlockers(state, event.input, original)])] };
        return { ...slice, artifact: event.artifacts?.[slice.id],
          preparation: (state.refinement_version === 1 && unresolvedQuestions(state).some(q => !(q.slice_ids ?? []).length)) || state.open_items.length || (event.input.open_items ?? []).length || (slice.open_items ?? []).length || (slice.external ?? []).length ? 'Needs refinement' : 'Prepared',
          implementation: state.slices.find(old => old.id === slice.id)?.implementation ?? { status: 'Not started', run: null, dashboard: null, results: [] } };
      });
      let blockedChanged = true;
      while (blockedChanged) {
        blockedChanged = false;
        for (const slice of state.slices) if (slice.preparation === 'Prepared' && (slice.hard ?? []).some((id) => state.slices.find((s) => s.id === id).preparation !== 'Prepared')) {
          slice.preparation = 'Needs refinement'; blockedChanged = true;
        }
      }
      state.slice_open_items = event.input.open_items ?? [];
      state.slices_input = event.input; state.graph = sliceGraph(event.input); state.overview = event.overview;
      state.parallel_groups = event.input.parallel_groups ?? [];
      state.slices_chat_summary = event.chat_summary ?? state.slices_chat_summary;
      if (!beginQuality(state, 'backlog')) finishSlicesReview(state);
      break;
    }
    case 'spike-resolution-choice': {
      if (state.phase !== 'spike-review' || state.status !== 'Paused' || state.pending?.kind !== 'spike-review' || event.pending_id !== state.pending.id) fail('No matching spike-resolution choice.');
      if (typeof event.resolve !== 'boolean') fail('Spike-resolution choice requires resolve true or false.');
      decision(state, event, event.resolve ? 'Resolve spike uncertainties through architecture Q&A.' : 'Keep the backlog with its unresolved spikes.');
      state.spike_resolution.status = event.resolve ? 'active' : 'declined';
      state.pending = null; state.phase = event.resolve ? 'spike-resolution' : 'complete';
      state.status = event.resolve ? 'In Progress' : 'Complete';
      break;
    }
    case 'spike-resolution-complete': {
      active();
      if (state.phase !== 'spike-resolution' || state.spike_resolution?.status !== 'active') fail('No active spike-resolution round.');
      if (state.architecture && state.architecture_mode !== 'skip' && !architectureIsAccepted(state)) fail('Review changed architecture before re-slicing.');
      if (state.lld_mode === 'include' && state.architecture_mode !== 'skip' && !detailsIsAccepted(state)) fail('Review changed detailed design before re-slicing.');
      prose(event.text, 'Spike-resolution outcome');
      prose(event.reference, 'Spike-resolution evidence reference');
      decision(state, event, event.text, 'policy');
      state.spike_resolution.status = 'reslicing'; state.spike_resolution.summary = event.text;
      invalidateSlices(state, state.slices.map(s => s.id));
      state.phase = 'slice';
      break;
    }
    case 'retire':
      active(); if (state.phase !== 'slice') fail('Retire slices during re-slicing.');
      requireText(event.reason, 'Retirement reason');
      if (!state.slices.some((slice) => slice.id === event.slice_id)) fail('Unknown slice ID.');
      invalidateImplementations(state, [event.slice_id]);
      state.retired.push({ id: event.slice_id, reason: event.reason }); state.slices = state.slices.filter((s) => s.id !== event.slice_id);
      decision(state, event, `Retire ${event.slice_id}: ${event.reason}`); break;
    case 'revise': {
      if (refinementBoundary(state) && ['intent', 'uncertain'].includes(state.refinement_publication?.status)) fail('Reconcile the attempted Jira write before revising requirements.');
      if (state.preparation_scope === 'refinement' && event.scope !== 'epic') fail('Resume full preparation before revising downstream stages.');
      if(state.quality_pending?.status==='exhausted'&&(event.source??'user')!=='user') fail('Exhausted quality review requires actual user direction.');
      if(state.quality_review_version===1) {
        state.quality_pending=null;
        const clear=event.scope==='epic'||event.scope==='repositories'?['hld','lld','backlog']:event.scope==='architecture'?['hld','lld','backlog']:event.scope==='lld'?['lld','backlog']:['backlog'];
        for(const key of clear) delete state.quality_accepted?.[key];
      }
      requireText(event.reason, 'Revision reason');
      if (!['epic', 'slices', 'architecture', 'repositories', 'lld'].includes(event.scope) && !Array.isArray(event.scope)) fail('Revision scope must be epic, architecture, repositories, lld, slices, or slice IDs.');
      if (!['epic', 'architecture', 'repositories'].includes(event.scope) && (!state.epic || (state.autonomy === 'interactive' && state.epic_accepted_hash !== state.epic.hash))) fail('Accept the epic before a slice-only revision.');
      if (['architecture', 'repositories'].includes(event.scope) && state.workflow !== 'architecture' && (!state.epic || (state.autonomy === 'interactive' && state.epic_accepted_hash !== state.epic.hash))) fail('Accept the Epic before architecture revision.');
      if (['architecture', 'repositories'].includes(event.scope) && !state.architecture_mode) state.architecture_mode = 'include';
      if (Array.isArray(event.scope) && (!event.scope.length || event.scope.some((id) => !state.slices.some((s) => s.id === id)))) fail('Unknown affected slice.');
      if (event.sources && !['epic', 'architecture', 'repositories'].includes(event.scope)) fail('Source changes require upstream revision.');
      if (event.scope === 'lld' && (state.workflow === 'architecture' || !architectureIsAccepted(state) || state.architecture_mode === 'skip')) fail('LLD revision requires current accepted Epic architecture.');
      if (event.sources) state.sources = sources(event.sources);
      if (event.enable_refinement === true && state.workflow !== 'architecture') { state.refinement_version = 1; state.questions ??= []; state.spike_resolution = null; }
      if (state.followup && !['active', 'reslicing'].includes(state.followup.status)) state.followup = null;
      state.revision += 1; state.status = 'In Progress'; state.pending = null; state.stop_reason = null;
      if (event.scope === 'epic') { state.epic_stale = true; state.epic_accepted_hash = null; }
      state.phase = !state.sources.some((s) => s.available && s.content.trim()) ? 'intake' : event.scope === 'epic' ? 'shape' : 'slice';
      if (['epic', 'architecture', 'repositories'].includes(event.scope) && (state.architecture_mode || state.architecture)) {
        state.architecture_stale = true; state.architecture_accepted_hash = null; state.architecture_url = null;
        if ((event.scope === 'epic' && state.followup?.status !== 'active') || event.scope === 'repositories' || !state.repositories_confirmed_hash) {
          state.repositories_confirmed_hash = null; state.architecture_supporting_complete = false;
          if (event.scope !== 'epic') state.phase = 'architecture-repos';
        } else if (event.scope !== 'epic') state.phase = 'architecture';
        if (event.scope !== 'epic') state.architecture_mode = 'include';
      }
      if (['epic', 'architecture', 'repositories', 'lld'].includes(event.scope)) { state.lld_stale = true; state.lld_accepted_hash = null; }
      if (event.scope === 'lld') { state.lld_mode = 'include'; state.phase = 'lld'; }
      if (state.workflow === 'architecture' && event.scope === 'epic') state.phase = 'architecture-repos';
      if (!state.sources.some(source => source.available && source.content.trim())) state.phase = 'intake';

      if (!['active', 'reslicing'].includes(state.spike_resolution?.status)) state.spike_resolution = null;
      if (state.spike_resolution?.status === 'active' && state.phase === 'slice') state.phase = 'spike-resolution';
      if (state.followup?.status === 'active' && state.phase === 'slice') state.phase = followupPhase(state);
      invalidateSlices(state, Array.isArray(event.scope) ? event.scope : state.slices.map(s => s.id));
      decision(state, event, `Revisit ${JSON.stringify(event.scope)}: ${event.reason}`, event.source ?? 'user'); break;
    }
    case 'stop':
      requireText(event.reason, 'Stop reason'); state.suspended_pending = state.pending; state.status = 'Stopped'; state.stop_reason = event.reason; state.pending = null; break;
    case 'resume':
      if (refinementBoundary(state)) {
        if (refinementPublicationBusy(state) || state.refinement_publication?.status === 'uncertain') fail('Settle refinement publication before extending preparation.');
        if (event.source !== undefined && event.source !== 'user') fail('Continuing after refinement requires an explicit user request.');
        decision(state, { ...event, scope: 'preparation' }, 'Extended preparation scope from refinement to full.', 'user');
        state.preparation_scope = 'full'; state.pending = null; state.status = 'In Progress';
        routeArchitecture(state); break;
      }
      if (state.status !== 'Stopped') fail('Only stopped runs need resume; paused runs need their pending answer.');
      state.pending = state.suspended_pending ?? null; state.suspended_pending = null; state.status = state.pending?.return_status === 'Complete' ? 'Complete' : state.pending ? 'Paused' : 'In Progress'; state.stop_reason = null; break;
    case 'quality-result': {
      active();
      const completed = applyQualityResult(state,event);
      decision(state,event,`Artifact quality review: ${event.outcome} (${event.inspector}).`,'policy');
      if(completed==='hld') finishArchitectureReview(state,event);
      if(completed==='lld') finishLldReview(state,event);
      if(completed==='backlog') finishSlicesReview(state);
      break;
    }
    case 'implementation-intent': {
      if (batchOf(state) && !['Complete', 'Cancelled'].includes(batchOf(state).status)) fail('Use batch pause/cancel for an active implementation.');
      if (event.source !== 'user' || !['skip', 'shared-autopilot'].includes(event.choice)) fail('Implementation intent requires an explicit user choice.');
      requireText(event.reference, 'Implementation choice reference');
      state.implementation_intent = { choice: event.choice, reference: event.reference };
      decision(state, { ...event, informational: true, scope: 'implementation-execution' }, `Implementation choice: ${event.choice}`, 'user');
      break;
    }
    case 'implementation-handoff-blocked': {
      const binding = handoffBinding(state);
      if (!binding || state.pending) fail('Handoff blockers require completed interactive preparation and no pending question.');
      prose(event.text, 'Concrete launch-offer blocker'); prose(event.reference, 'Blocker evidence');
      state.implementation_handoff = { binding, status: 'blocked', text: event.text, reference: event.reference };
      decision(state, { ...event, scope: 'post-preparation' }, event.text, 'policy');
      break;
    }
    case 'evidence': {
      const checked = validateEpicEvidence(state, event.outcome);
      state.evidence_history ??= [];
      const index = state.evidence_history.findIndex(item => item.stateHash === checked.stateHash);
      if (index < 0) state.evidence_history.push(checked); else state.evidence_history[index] = checked;
      prose(event.text, 'Evidence activity');
      decision(state, event, event.text, 'policy');
      break;
    }
    case 'refinement-publication':
      recordRefinementPublication(state, event);
      decision(state, { ...event, informational: true, scope: 'refinement-publication' }, event.text, ['answer', 'intent', 'declined'].includes(event.outcome) ? 'user' : 'policy');
      break;
    case 'publication':
      if (state.status !== 'Complete') fail('Save the local deliverables before publication.');
      if (state.pending) fail('Resolve the pending input before publication.');
      if (state.autonomy === 'autopilot') fail('Autopilot stays local.');
      requireText(event.text, 'Publication outcome'); decision(state, event, event.text, event.source ?? 'user');
      state.publication.push({ at: new Date().toISOString(), text: event.text, reference: event.reference }); break;
    default: fail(`Unknown event: ${event.type}`);
  }
  if (!phases.includes(state.phase)) fail('Invalid phase.');
  if (state.activity_version === 1 && (state.phase !== previous.phase || state.status !== 'In Progress' || state.revision !== previous.revision)) state.activity = null;
  state.events.push({ id: event.id, hash });
  state.updated_at = new Date().toISOString();
  state.history.push({ id: event.id, at: state.updated_at, event: event.type, phase: state.phase, status: state.status, detail: event.reason ?? event.text ?? event.answer ?? event.question ?? (event.type === 'question' && event.questions ? state.pending.question : event.type === 'answer' && event.answers ? state.decisions.at(-1).text : ''),
    ...(event.type === 'question' ? { options: event.options ?? [], multi_select: event.multi_select ?? false, pending_id: state.pending.id,
      ...(event.scope === 'post-preparation' ? { scope: event.scope, reference: event.reference ?? null } : {}) } : {}),
    ...(event.type === 'question' && event.questions ? { questions: structuredClone(state.pending.questions) } : {}),
    ...(event.type === 'answer' ? { pending_id: event.pending_id, ...(event.answers ? { answers: structuredClone(event.answers), reference: event.reference } : {}) } : {}) });
  return state;
}
async function directory(root, run) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(run)) fail('Unsafe run name.');
  const base = await realpath(root), parent = artifactJoin(base, 'make-it-work');
  await ensureArtifactIgnored(parent);
  await mkdir(parent, { recursive: true });
  for (const dir of [parent, artifactJoin(parent, run)]) {
    const stat = await lstat(dir); if (!stat.isDirectory() || stat.isSymbolicLink()) fail('Run folders must be real directories.');
  }
  return artifactJoin(parent, run);
}
async function checkpoint(dir, state) {
  let previous; try { previous = JSON.parse(await readFile(artifactJoin(dir, 'state.json'), 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!previous || previous.phase !== state.phase || (previous.history.length !== state.history.length && state.history.at(-1)?.event === 'resume') || (previous.status !== state.status && ['Complete', 'Stopped'].includes(state.status))) await captureUsage(dir);
  let legacyDecisions = false;
  try { legacyDecisions = (await lstat(artifactJoin(dir, 'decisions.jsonl'))).isFile(); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const file of ['state.json', 'dashboard.html', 'decisions.jsonl']) {
    try { if ((await lstat(artifactJoin(dir, file))).isSymbolicLink()) fail('Checkpoint target must not be a symlink.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  // State is authoritative. refresh repairs derived views after an interrupted render.
  await atomicWrite(artifactJoin(dir, 'state.json'), JSON.stringify(state, null, 2) + '\n');
  await syncDesignFolder(dir, state);
  await atomicWrite(artifactJoin(dir, 'state.json'), JSON.stringify(state, null, 2) + '\n');
  // Existing runs retain their export; new runs keep the same decisions in state only.
  if (legacyDecisions) await atomicWrite(artifactJoin(dir, 'decisions.jsonl'), state.decisions.map((entry) => JSON.stringify(entry)).join('\n') + (state.decisions.length ? '\n' : ''));
  const dashboardPath = artifactJoin(dir, 'dashboard.html');
  const dashboard = await generateArtifactPreviews(await qualifyAuditLinks(renderEpicDashboard(state, { usageSnapshot: await readUsage(dir) }), dashboardPath), { dashboardPath, ...(groupedEpic(state) ? { previewDirectory: 'previews' } : {}) });
  await atomicWrite(dashboardPath, dashboard);
}
export async function initEpicRun({ root, input }) {
  requireText(input.title, 'Title'); requireText(input.goal, 'Goal');
  if (!['interactive', 'autopilot'].includes(input.autonomy ?? 'interactive')) fail('Invalid autonomy.');
  if (input.preparation_scope !== undefined && !['refinement', 'full'].includes(input.preparation_scope)) fail('preparation_scope must be refinement or full.');
  if (input.workflow === 'architecture' && input.preparation_scope !== undefined) fail('preparation_scope is only supported for Epic workflows.');
  if (input.architecture !== undefined && !['include', 'skip'].includes(input.architecture)) fail('architecture must be include or skip.');
  if (input.lld !== undefined && !['include', 'skip'].includes(input.lld)) fail('lld must be include or skip.');
  if (input.lld === 'include' && (input.architecture === 'skip' || input.workflow === 'architecture')) fail('LLD inclusion requires an Epic workflow with architecture.');
  if (input.workflow !== undefined && !['epic', 'architecture'].includes(input.workflow)) fail('workflow must be epic or architecture.');
  if (input.workflow === 'architecture' && input.architecture === 'skip') fail('Standalone architecture cannot skip architecture.');
  const sourceList = sources(input.sources ?? []);
  const manifest = JSON.parse(await readFile(new URL('../.claude-plugin/plugin.json', import.meta.url), 'utf8'));
  if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/.test(manifest.version)) fail('Invalid plugin version.');
  const base = await realpath(root), parent = artifactJoin(base, 'make-it-work');
  await ensureArtifactIgnored(parent);
  await mkdir(parent, { recursive: true });
  if ((await lstat(parent)).isSymbolicLink()) fail('make-it-work must not be a symlink.');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15).replace('T', '-');
  const prefix = `drive-${slug(input.title).slice(0, 65)}-${stamp}`;
  let run, dir;
  for (let suffix = 1; ; suffix++) {
    run = suffix === 1 ? prefix : `${prefix}-${suffix}`; dir = artifactJoin(parent, run);
    try { await mkdir(dir); break; } catch (error) { if (error.code !== 'EEXIST') throw error; }
  }
  await atomicWrite(artifactJoin(dir, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1 }));
  const state = { version: 1, artifact_naming_version: 1, design_layout_version: 1, design_publication_version: 1, ...(input.workflow === 'architecture' ? {} : { artifact_layout_version: 1 }), plugin_version: manifest.version, run, title: input.title, goal: input.goal, autonomy: input.autonomy ?? 'interactive',
    ...(input.workflow === 'architecture' ? {} : { refinement_publication_version: 1, preparation_scope: input.preparation_scope ?? 'full' }),
    phase: 'intake', status: 'In Progress', revision: 1, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    ...(input.workflow === 'architecture' ? {} : { implementation_handoff_version: 1, implementation_execution_version: 1, implementation_handoff: null, refinement_version: 1, questions: [], followup: null, evidence_version: 1, evidence_history: [], activity_version: 1, activity: null, stage_binding_version: 1, timing_version: 1, quality_review_version: 1, quality_pending: null, quality_history: [], quality_accepted: {} }),
    workflow: input.workflow ?? 'epic', architecture_mode: input.workflow === 'architecture' ? 'include' : input.architecture ?? (input.lld === 'include' ? 'include' : ((input.autonomy ?? 'interactive') === 'autopilot' ? 'include' : 'ask')),
    lld_mode: input.workflow === 'architecture' || input.architecture === 'skip' ? 'skip' : input.lld ?? ((input.autonomy ?? 'interactive') === 'autopilot' ? 'include' : 'ask'),
    lld: null, lld_input: null, lld_documents: [], lld_stale: false, lld_accepted_hash: null,
    architecture: null, architecture_input: null, architecture_stale: false, architecture_accepted_hash: null, repositories: [],
    sources: sourceList, epic: null, overview: null, slices: [], retired: [], affected: [], graph: null, parallel_groups: [],
    open_items: [], decisions: [], history: [], events: [], pending: null, stop_reason: null, publication: [] };
  await checkpoint(dir, state); return { run, directory: dir, state, ...epicOutputDirectories(state) };
}
async function artifact(dir, filename) {
  const file = await within(dir, filename); const body = await readFile(file, 'utf8');
  return { path: epicRelative(dir, file), hash: digest(body) };
}
export async function inspectEpicRun({ root, run }) {
  const dir = await directory(root, run);
  const statePath = await within(dir, 'state.json');
  const state = JSON.parse(await readFile(statePath, 'utf8'));
  groupedEpic(state);
  if (state.version !== 1 || state.run !== run) fail('Unsupported or mismatched run state.');
  const problems = [];
  for (const item of [state.epic_stale ? null : state.epic, state.architecture_stale ? null : state.architecture, ...(state.lld_stale ? [] : [state.lld, ...(state.lld_documents ?? [])]), state.slices.some(s => s.preparation === 'Needs revision') ? null : state.overview, ...state.slices.filter((s) => s.preparation !== 'Needs revision').map((s) => s.artifact), ...Object.values(state.quality_accepted??{}).map(r=>r.report)].filter(Boolean)) {
    try { if ((await artifact(dir, item.path)).hash !== item.hash) problems.push(`Changed artifact: ${item.path}`); }
    catch (error) { problems.push(`Unavailable artifact ${item.path}: ${error.message}`); }
  }
  return { directory: dir, state, problems, ...epicCompletionAction(state, root), ...epicOutputDirectories(state), design_bindings: Object.fromEntries(['hld', 'lld'].map(k => [k, designBinding(state, k)])), ...stageBindingResult(state), ...qualityAction(state) };
}
export async function updateEpicRun({ root, run, event, signal }) {
  const dir = await directory(root, run);
  return withLock(artifactJoin(dir, 'state.json'), async () => {
    const { state, problems } = await inspectEpicRun({ root, run });
    const stoppingBatch = event.type === 'implementation-batch' && (['cancel', 'pause'].includes(event.operation) || (event.operation === 'progress' && event.data?.status === 'Paused'));
    if (problems.length && !stoppingBatch && !['revise', 'stop'].includes(event.type)) fail(`${problems.join('; ')}. Reconcile through revise before continuing.`);
    const prior = state.events.find((item) => item.id === event.id);
    if (prior) { evolve(state, event); await checkpoint(dir, state); return { directory: dir, state, ...epicCompletionAction(state, root), ...epicOutputDirectories(state), design_bindings: Object.fromEntries(['hld', 'lld'].map(k => [k, designBinding(state, k)])), ...stageBindingResult(state), ...qualityAction(state) }; }
    // Validate all semantics and the transition before creating deliverables.
    const proposed = evolve(state, event);
    const resolved = structuredClone(event);
    let summary = null;
    const contentDir = state.design_layout_version === 1 && ['architecture', 'lld'].includes(event.type) ? await artifactDirectory(dir, 'artifacts/design-history') : ['epic', 'epic-candidate', 'epic-refined', 'architecture', 'lld', 'epic-link'].includes(event.type) ? await epicOutputDirectory(dir, state, 'artifacts') : dir;
    if(event.type==='quality-result') {
      const file=await within(dir,event.reference);
      if(state.quality_history?.some(r=>r.report?.path===epicRelative(dir,file))) fail('Use a new immutable review record for each pass.');
      resolved.review_report=await artifact(dir,epicRelative(dir,file));
      if(event.outcome==='clean'&&state.quality_pending?.stage==='backlog') summary=state.slices_chat_summary;
    }
    if (event.type === 'epic' || event.type === 'epic-candidate' || (event.type === 'epic-refined' && event.input)) {
      const input = { ...event.input, source: state.sources.map((s) => s.reference).join(', ') };
      const output = await writeEpic(contentDir, input, null, { compact: true });
      resolved.artifact = await artifact(dir, epicRelative(dir, output.files[0]));
      resolved.input = event.input;
    }
    if (event.type === 'architecture') {
      const input = groupedEpic(state) ? { ...event.input, epic_reference: epicDocumentReference(event.input.epic_reference, epicRelative(dir, contentDir)) } : event.input;
      const output = await writeArchitecture(contentDir, input, { questions: proposed.questions });
      resolved.artifact = await artifact(dir, epicRelative(dir, output.files[0]));
    }
    if (event.type === 'lld') {
      const input = { ...event.input, hld_reference: epicDocumentReference(`[Architecture](<${state.architecture.path}>)`, epicRelative(dir, contentDir)) };
      const output = await writeDetails(contentDir, input, { draft: !event.complete });
      resolved.input = input;
      resolved.artifact = await artifact(dir, epicRelative(dir, output.files[0]));
      resolved.documents = await Promise.all(output.files.slice(1).map(file => artifact(dir, epicRelative(dir, file))));
    }
    if (event.type === 'epic-link') {
      const old = await readFile(await within(dir, state.epic.path), 'utf8');
      const body = event.design ? linkDesigns(old, state) : linkArchitecture(old, event.url);
      if (body === old) resolved.artifact = state.epic;
      else {
        const output = await writeSet(contentDir, 'requirement', prefix => ({ [`${prefix}.md`]: body }), { versioned: true });
        resolved.artifact = await artifact(dir, epicRelative(dir, output.files[0]));
      }
    }
    if (event.type === 'slices' || (event.type === 'followup-choice' && !event.review)) {
      const sliceInput = event.type === 'slices' ? event.input : state.slices_input;
      if (state.retired.some((s) => sliceInput.slices.some((next) => next.id === s.id))) fail('Retired slice IDs must not be reused.');
      if (Array.isArray(state.affected) && state.affected.length && state.slices_input) {
        for (const old of state.slices_input.slices.filter((s) => !state.affected.includes(s.id) && !state.retired.some((r) => r.id === s.id))) {
          const next = sliceInput.slices.find((s) => s.id === old.id);
          if (!isDeepStrictEqual(next, old)) fail(`Unchanged slice ${old.id} was modified outside the revision scope.`);
        }
      }
      const input = { ...sliceInput, ...(state.refinement_version === 1 ? { questions: proposed.questions } : {}), source: [state.epic.path, ...(state.architecture && state.architecture_mode !== 'skip' ? [state.architecture.path] : []), ...(state.lld_mode === 'include' && state.architecture_mode !== 'skip' && state.lld ? [state.lld.path] : []), ...state.sources.map((s) => s.reference)].join(' | '),
        ...(state.architecture && state.architecture_mode !== 'skip' ? { architecture: { reference: `[Architecture](<${state.architecture.path}>)`, phase_ids: state.architecture_input.phases.map(p => p.id), phases: state.architecture_input.phases } } : {}),
        ...(state.lld_mode === 'include' && state.architecture_mode !== 'skip' && state.lld ? { details: { reference: `[Detailed design](<${state.lld.path}>)`, section_ids: DETAIL_SECTIONS } } : {}),
        slices: sliceInput.slices.map(s => ({ ...s,
          preparation: proposed.slices.find(slice => slice.id === s.id).preparation,
          open_items: proposed.slices.find(slice => slice.id === s.id).open_items,
        })),
        assumptions: sliceInput.assumptions ?? [],
        open_items: [...new Set([...state.open_items, ...(sliceInput.open_items ?? []),
          ...proposed.slices.flatMap((s) => (s.open_items ?? []).map((text) => `${s.id}: ${text}`))])] };
      const output = await writeSlices(dir, input, { compact: true, grouped: groupedEpic(state) });
      resolved.overview = await artifact(dir, output.overview);
      resolved.artifacts = {};
      for (const slice of sliceInput.slices) {
        resolved.artifacts[slice.id] = await artifact(dir, output.slice_files[slice.id]);
      }
      summary = output.chat_summary; resolved.chat_summary = summary;
    }
    const next = evolve(state, resolved);
    // Idempotency binds the caller's event, not the controller's generated artifact paths.
    next.events.at(-1).hash = digest(JSON.stringify(event));
    if (next.status === 'Complete' && state.status !== 'Complete' && next.timing_version === 1) {
      try { await saveEpicTiming(dir, next); } catch { next.timing = { binding: timingBinding(next), status: 'unavailable', reason: 'Timing report could not be saved.' }; }
    }
    await checkpoint(dir, next);
    return { directory: dir, state: next, ...epicCompletionAction(next, root), ...epicOutputDirectories(next), design_bindings: Object.fromEntries(['hld', 'lld'].map(k => [k, designBinding(next, k)])), ...stageBindingResult(next), ...qualityAction(next), ...(summary ? { chat_summary: summary } : {}) };
  }, { waitMs: 10_000, signal });
}
// Only this controller-owned scratch filename is consumed. Source documents and
// legacy/custom input files are never removed implicitly.
export async function applyEpicEventFile({ root, run, input }) {
  const dir = await directory(root, run);
  const scratch = artifactJoin(dir, '.event.json');
  const file = artifactResolve(input);
  const owned = file === scratch;
  if (owned) await within(dir, '.event.json');
  const raw = await readFile(file, 'utf8');
  const result = await updateEpicRun({ root, run, event: JSON.parse(raw) });
  if (owned) {
    try {
      const info = await lstat(scratch);
      if (info.isFile() && !info.isSymbolicLink() && await readFile(scratch, 'utf8') === raw) await unlink(scratch);
    } catch (error) {
      if (error.code !== 'ENOENT') return { ...result, input_cleanup_warning: `Checkpoint saved; could not remove .event.json: ${error.message}` };
    }
  }
  return result;
}

cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--root', '--run', '--input', '--output']);
  if (o.output !== undefined && (o.command !== 'init' || o.output !== 'startup')) fail('--output startup is only supported for init.');
  const root = o.root ?? process.cwd();
  if (o.command === 'init') {
    const initialized = await initEpicRun({ root, input: await jsonInput(o.input) });
    const startup = epicStartup(initialized);
    return o.output === 'startup' && startup.startup_version ? startup : { ...initialized, ...startup };
  }
  if (o.command === 'show') return inspectEpicRun({ root, run: o.run });
  if (o.command === 'event') return applyEpicEventFile({ root, run: o.run, input: o.input });
  if (o.command === 'refresh') {
    const dir = await directory(root, o.run);
    return withLock(artifactJoin(dir, 'state.json'), async () => {
      const result = await inspectEpicRun({ root, run: o.run });
      if (result.problems.length) fail(result.problems.join('; '));
      await checkpoint(dir, result.state); return result;
    }, { waitMs: 10_000 });
  }
  fail('Usage: epic-workflow.mjs init|event|show|refresh --root PROJECT [--run RUN] [--input JSON] [--output startup (init only)]');
});
