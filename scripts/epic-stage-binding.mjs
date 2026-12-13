import { digest } from './lib/artifacts.mjs';
export const STAGE_WRITES = new Set(['epic', 'epic-candidate', 'epic-refined', 'architecture', 'lld', 'slices']);
export function epicStageBinding(state) {
 if (state.stage_binding_version !== 1) return null;
 const informational = new Set(state.history.filter(h => ['activity','evidence','timing','quality-result'].includes(h.event)).map(h=>h.id));
 return digest(JSON.stringify({ run:state.run, created:state.created_at, revision:state.revision, phase:state.phase,
  sources:state.sources.map(s=>[s.id,s.hash]), epic:state.epic_input??null, architecture:state.architecture_input??null,
  lld:state.lld_input??null, slices:state.slices_input??null, repositories:state.repository_hash??null,
  questions:state.questions??[], retired:state.retired,
  decisions:state.decisions.filter(d=>!d.informational&&!informational.has(d.id)),
 }));
}
export const stageBindingResult = state => state.stage_binding_version === 1 ? {stage_binding:epicStageBinding(state)} : {};
