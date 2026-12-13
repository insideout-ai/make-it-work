import path from 'node:path';

export const refinementOnly = state => state.workflow === 'epic' && state.preparation_scope === 'refinement';

export const refinementBoundary = state => refinementOnly(state) && state.phase === 'epic-review'
  && state.status === 'Paused' && state.pending?.kind === 'refinement-boundary';

export function refinementAction(state, root) {
  if (!refinementBoundary(state)) return {};
  return { next_action: { kind: 'refinement-complete',
    resume_command: `/make-it-work:drive-the-epic --resume "${path.join(root, 'make-it-work', state.run)}"`,
    instruction: 'Refinement complete — downstream preparation pending. Link the saved requirement and dashboard, disclose unresolved items and show the resume command. End this run here; do not start design, slicing, publication or implementation offers. Resume explicitly extends the scope to full preparation.' } };
}
