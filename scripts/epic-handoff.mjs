import { fileURLToPath } from 'node:url';
import { epicEvidenceBinding, epicEvidenceAction } from './epic-evidence-state.mjs';
import { refinementAction, refinementBoundary } from './lib/epic-preparation.mjs';

export const launchOptions = ['Launch session', 'Choose another slice', 'Not now'];
export function handoffBinding(state) {
  if (state.implementation_intent?.choice === 'skip') return null;
  if (state.implementation_handoff_version !== 1 || (state.autonomy !== 'interactive' && state.implementation_execution_version !== 1)) return null;
  return epicEvidenceBinding(state)?.stateHash ?? null;
}
export function handoffOutstanding(state) {
  const binding = handoffBinding(state);
  return Boolean(binding && !(state.implementation_handoff?.binding === binding &&
    ['offered', 'blocked'].includes(state.implementation_handoff.status)));
}
const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
export function epicCompletionAction(state, root) {
  if (refinementBoundary(state)) return refinementAction(state, root);
  const evidence = epicEvidenceAction(state, root);
  return evidence.next_action ? evidence : implementationOfferAction(state, root);
}
export function implementationOfferAction(state, root) {
  if (!handoffOutstanding(state) || state.pending) return {};
  const script = fileURLToPath(new URL('./epic-implementation.mjs', import.meta.url));
  return { next_action: { kind: 'offer-implementation',
    commands: { reconcile: `node ${quote(script)} reconcile --root ${quote(root)} --run ${quote(state.run)}` },
    instruction: `Preparation is Complete. Read drive-the-epic/references/implementation.md. Reconcile existing sessions, resolve repository/base scope read-only, check eligible slices, and prepare the batch preview with batch-prepare${state.implementation_execution_version === 1 ? ' using execution: shared-checkout' : ''}, or reuse a saved Prepared preview from batch-status after interruption. Save the choice with scope: post-preparation and site: implementation-batch-choice, then present ${state.implementation_execution_version === 1 ? 'Run all slices in Autopilot' : 'Run eligible slices in Autopilot'} / Launch one slice / Not now through the structured question tool. Show exact checkout setup, testing scope and local commit authorization before approval. Save missing scope questions before asking. Do not replace the preview with a generic offer or manual implement command. If preparation of the offer is blocked, record implementation-handoff-blocked with concrete text and reference; report the blocker without reopening preparation.` } };
}
