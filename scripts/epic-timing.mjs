import { epicOutputDirectory, epicRelative } from './lib/epic-layout.mjs';
import { digest, atomicWrite } from './lib/artifacts.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { stageForPhase } from './lib/epic-stages.mjs';
function completedHistory(state) {
 if(state.timing_version!==1||state.workflow!=='epic'||state.status!=='Complete'||state.phase!=='complete') return null;
 const end=state.history.findLastIndex((h,i)=>h.status==='Complete'&&(i===0||state.history[i-1].status!=='Complete'));
 return end<0?null:state.history.slice(0,end+1);
}
export function timingBinding(state) {
 const history=completedHistory(state);return history?digest(JSON.stringify([state.run,state.created_at,state.revision,history.map(h=>[h.id,h.at,h.phase,h.status,h.event])])):null;
}
export function epicTiming(state) {
 const history=completedHistory(state);if(!history)return null;
 const base={version:1,workflow:'drive-the-epic',binding:timingBinding(state),revision:state.revision,
  limitations:['Elapsed time includes recorded waits and stops; it is not measured processing time.','Unrecorded waits and missing earlier history cannot be reconstructed. Completed-to-revision idle gaps are excluded.']};
 if(history[0]?.event!=='intake'&&history[0]?.phase!=='intake')return {...base,status:'unavailable',reason:'Earlier preparation history is missing.'};
 let cursor=Date.parse(state.created_at),phase='intake',status='In Progress',active=true,excludedCompletedMs=0;
 const rows=new Map();
 for(const row of history) {
  const at=Date.parse(row.at);
  if(!Number.isFinite(cursor)||!Number.isFinite(at)||at<cursor||!['In Progress','Paused','Stopped','Complete'].includes(row.status))return {...base,status:'unavailable',reason:'Missing or out-of-order saved timestamps; no durations were invented.'};
  const duration=at-cursor;
  if(active) {
   const stage=stageForPhase(state,phase);
   if(!stage)return {...base,status:'unavailable',reason:'Unknown stage in saved timing history.'};
   const key=stage[0],entry=rows.get(key)??{phase:key,label:stage[1],elapsedMs:0,waitMs:0,stoppedMs:0};
   entry.elapsedMs+=duration;if(status==='Paused')entry.waitMs+=duration;if(status==='Stopped')entry.stoppedMs+=duration;
   rows.set(key,entry);
  } else excludedCompletedMs+=duration;
  if(row.event==='revise')active=true;
  if(row.status==='Complete')active=false;
  cursor=at;phase=row.phase;status=row.status;
 }
 const values=[...rows.values()].filter(r=>r.elapsedMs>0);
 return {...base,status:'measured',totalMs:values.reduce((sum,r)=>sum+r.elapsedMs,0),waitMs:values.reduce((sum,r)=>sum+r.waitMs,0),stoppedMs:values.reduce((sum,r)=>sum+r.stoppedMs,0),excludedCompletedMs,rows:values};
}
export function currentEpicTiming(state) {
 return state.timing?.binding===timingBinding(state)?state.timing:null;
}
export async function saveEpicTiming(directory,state) {
 const report=epicTiming(state);if(!report)return;
 const file=artifactJoin(await epicOutputDirectory(directory,state,'reports'),`epic-time-r${state.revision}-${report.binding.slice(0,16)}.json`);
 await atomicWrite(file,JSON.stringify(report,null,2)+'\n');state.timing={...report,path:epicRelative(directory,file)};
}
