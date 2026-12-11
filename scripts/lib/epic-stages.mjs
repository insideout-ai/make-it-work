export const EPIC_STAGES = [
  ['intake', 'Intake', '', ['intake']],
  ['shape', 'Shape', 'shape-the-epic', ['shape']],
  ['refine', 'Refine', 'close-the-gaps', ['product-refinement', 'epic-review']],
  ['architecture', 'Architecture', 'architect-the-epic', ['architecture-choice', 'architecture-repos', 'architecture', 'architecture-review', 'architecture-publication']],
  ['lld', 'Detailed design', 'design-the-details', ['lld-choice', 'lld', 'lld-review', 'lld-publication']],
  ['slice', 'Slice', 'slice-the-epic', ['slice']],
  ['spikes', 'Resolve spikes', 'architect-the-epic', ['spike-review', 'spike-resolution']],
  ['followup', 'Review questions', '', ['followup-review', 'product-followup', 'architecture-followup']],
  ['complete', 'Prepared', '', ['complete']],
];
export const refinementEnabled = state => state.refinement_version === 1 || state.phase === 'product-refinement';
export const stageForPhase = (state, phase) => EPIC_STAGES.find(([id, , , phases]) => !refinementEnabled(state) && phase === 'epic-review'
  ? id === 'shape' : phases.includes(phase));

export function epicCostIntervals(state) {
  const intervals = [];
  for (const row of state.history ?? []) {
    const at = Date.parse(row.at);
    const stage = stageForPhase(state, row.phase);
    if (!Number.isFinite(at) || !stage) return [];
    const phase = row.phase === 'complete' ? 'finalizing' : stage[0];
    if (intervals.at(-1)?.phase !== phase) intervals.push({ at, phase, label: phase === 'finalizing' ? 'Finalizing' : stage[1] });
  }
  return intervals;
}
