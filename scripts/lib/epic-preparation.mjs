import path from 'node:path';

export const refinementOnly = state => state.workflow === 'epic' && state.preparation_scope === 'refinement';

export const refinementBoundary = state => refinementOnly(state) && state.phase === 'epic-review'
  && state.status === 'Paused' && state.pending?.kind === 'refinement-boundary';

export const refinementPublicationOutstanding = state => refinementBoundary(state)
  && state.autonomy === 'interactive' && state.refinement_publication_version === 1
  && (state.refinement_publication?.binding !== state.epic?.hash || state.refinement_publication?.status === 'ready');
export const refinementPublicationBusy = state => refinementBoundary(state)
  && state.refinement_publication?.binding === state.epic?.hash
  && ['question', 'ready', 'authorized', 'intent'].includes(state.refinement_publication?.status);

// Publication owns a separate wait; the preparation boundary is never replaced.
export function recordRefinementPublication(state, event) {
  if (!refinementBoundary(state) || state.autonomy !== 'interactive' || !state.epic?.hash
      || state.epic_accepted_hash !== state.epic.hash) throw new Error('Accept Interactive refinement before publication.');
  if (event.binding !== state.epic.hash) throw new Error('Stale refinement publication binding.');
  if (event.source === 'automatic' || (['answer', 'intent', 'declined'].includes(event.outcome) && event.source && event.source !== 'user')) throw new Error('Publication consent requires actual user provenance.');
  if (!event.reference?.trim() || !event.text?.trim()) throw new Error('Publication requires text and reference.');
  const prior = state.refinement_publication?.binding === event.binding ? state.refinement_publication : null;
  const outcome = event.outcome;
  if (outcome === 'question') {
    if (prior && ['question', 'authorized', 'intent', 'uncertain'].includes(prior.status)) throw new Error('Resolve or reconcile the existing publication first.');
    if (!event.question?.trim() || !Array.isArray(event.options) || !event.options.length
        || event.options.some(o => typeof o !== 'string' || !o.trim())) throw new Error('Supply the exact publication question and options.');
    state.refinement_publication = { binding: event.binding, status: 'question', pending_id: event.id,
      question: event.question, options: event.options };
  } else if (outcome === 'answer') {
    if (prior?.status !== 'question' || prior.pending_id !== event.pending_id || !prior.options.includes(event.answer)) throw new Error('Answer does not match publication question.');
    state.refinement_publication = { binding: event.binding, status: event.answer === 'Keep local' ? 'declined' : event.answer === 'Save to Jira' ? 'authorized' : 'ready' };
  } else if (outcome === 'intent') {
    if (prior?.status === 'question' || prior?.status === 'intent' || prior?.status === 'saved') throw new Error('Resolve pending publication or reconcile its result.');
    if (['failed', 'uncertain'].includes(prior?.status) && !event.reconciliation_reference?.trim()) throw new Error('Reconcile before retrying publication.');
    if (!['create', 'update'].includes(event.operation) || !event.target?.trim() || !event.consent_reference?.trim()) throw new Error('Supply concrete target, operation and scoped consent.');
    if (event.operation === 'update' && (!event.preview_remote_hash?.trim() || event.preview_remote_hash !== event.current_remote_hash)) throw new Error('Remote description changed or was not checked; refresh the preview and consent before updating.');
    state.refinement_publication = { binding: event.binding, status: 'intent', operation: event.operation,
      target: event.target, consent_reference: event.consent_reference };
  } else if (['saved', 'failed', 'uncertain'].includes(outcome)) {
    if (prior?.status !== 'intent' && prior?.status !== 'uncertain') throw new Error('Record publication intent first.');
    if (outcome === 'saved' && (!event.url?.startsWith('https://') || event.verified !== true)) throw new Error('Saved publication requires a verified Jira URL and description read-back.');
    state.refinement_publication = { ...prior, status: outcome, ...(event.url ? { url: event.url } : {}) };
  } else if (['declined', 'unavailable'].includes(outcome)) {
    if (['intent', 'uncertain'].includes(prior?.status)) throw new Error('Reconcile the attempted write before closing publication.');
    state.refinement_publication = { binding: event.binding, status: outcome };
  } else throw new Error('Unknown refinement publication outcome.');
  state.publication.push({ ...event, at: new Date().toISOString(), scope: 'refinement' });
}

export function refinementAction(state, root) {
  if (!refinementBoundary(state)) return {};
  return { next_action: { kind: refinementPublicationOutstanding(state) ? 'offer-refinement-publication' : refinementPublicationBusy(state) ? 'refinement-publication-pending' : 'refinement-complete',
    resume_command: `/make-it-work:drive-the-epic --resume "${path.join(root, 'make-it-work', state.run)}"`,
    instruction: refinementPublicationBusy(state) && !refinementPublicationOutstanding(state) ? 'Refinement complete; publication remains pending. Present the saved publication question and wait for its real answer, or finish the authorized write and verify its result. Keep the refinement boundary intact.' : refinementPublicationOutstanding(state) ? 'Refinement complete. Read drive-the-epic/references/publication.md and offer Save to Jira / Keep local, or record unavailable with evidence. Keep the refinement boundary intact. Do not start downstream preparation.' : 'Refinement complete. Link the saved requirement and dashboard, disclose unresolved items and any Jira handoff result, and end the run. Do not offer design, slicing or implementation, or ask whether to continue. Explain downstream continuation and provide resume_command only when the user asks.' } };
}
