import { groupedEpic } from './lib/epic-layout.mjs';
import { digest, fail } from './lib/artifacts.mjs';
import { epicStageBinding } from './epic-stage-binding.mjs';
export function qualityBinding(state, stage) {
 const artifacts=stage==='hld'?[state.architecture]:stage==='lld'?[state.lld,...(state.lld_documents??[])]:[state.overview,...state.slices.map(s=>s.artifact)];
 return digest(JSON.stringify([epicStageBinding(state),stage,artifacts]));
}
export function beginQuality(state,stage) {
 if(state.quality_review_version!==1)return false;
 const previous=state.quality_pending;
 if(previous?.status==='exhausted')fail('Quality review is exhausted. Explicit user-directed revision is required.');
 state.quality_pending={stage,binding:qualityBinding(state,stage),passes:previous?.stage===stage?previous.passes:0,status:'pending'};
 state.activity=null;delete state.quality_accepted?.[stage];return true;
}
export function applyQualityResult(state,event) {
 const q=state.quality_pending;
 if(!q||q.status==='exhausted'||q.binding!==event.review_binding||q.binding!==qualityBinding(state,q.stage))fail('Stale or missing quality review binding. Reconcile inputs and review the current saved candidate.');
 if(!['clean','blocked'].includes(event.outcome)||!['fresh-neutral','author-self-review','coordinator-fallback'].includes(event.inspector))fail('Quality result requires an outcome and actual inspector method.');
 if(typeof event.reference!=='string'||!event.reference.endsWith('.md'))fail('Save and reference the actual Markdown review record.');
 if(event.inspector!=='fresh-neutral'&&!(typeof event.limitation==='string'&&event.limitation.trim()))fail('Fallback reviews must disclose why a fresh neutral reviewer was unavailable.');
 if(q.passes>=2)fail('Quality review allowance is exhausted.');
 q.passes++;
 const entry={stage:q.stage,binding:q.binding,pass:q.passes,outcome:event.outcome,inspector:event.inspector,reference:event.reference,report:event.review_report,limitation:event.limitation??null};
 state.quality_history??=[];state.quality_history.push(entry);state.activity=null;
 if(event.outcome==='clean') {
  state.quality_accepted??={};state.quality_accepted[q.stage]=entry;const stage=q.stage;state.quality_pending=null;return stage;
 }
 q.status=q.passes===2?'exhausted':'needs-correction';
 if(q.status==='exhausted'){state.status='Stopped';state.stop_reason='Two quality-review passes found unresolved blockers. An explicit user-directed revision is required.';}
 return null;
}
export function qualityAction(state) {
 const q=state.quality_pending;
 if(!q||state.status!=='In Progress'||state.pending)return {};
 return {next_action:{kind:q.status==='pending'?'quality-review':'quality-correction',stage:q.stage,review_binding:q.binding,completed_passes:q.passes,...(groupedEpic(state)?{report_directory:'reports'}:{}),
  instruction:'Read skills/drive-the-epic/references/quality-review.md. Review the actual saved candidate with a fresh neutral reviewer; persist the real record before quality-result. Do not infer a CLEAN result, reset pass counts or bypass existing user acceptance. Correct blockers within source requirements; route decisions through existing refinement.'}};
}
