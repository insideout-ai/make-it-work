import path from 'node:path';
import { artifactDirectory, atomicWrite } from '../lib/artifacts.mjs';
// Disposable fixtures emulate clients carrying the returned stage binding.
// Adversarial binding tests call the controller directly.
import { inspectEpicRun, updateEpicRun } from '../epic-workflow.mjs';
import { STAGE_WRITES } from '../epic-stage-binding.mjs';
const bindings=new Map();
export async function applyBoundEpicEvent(options) {
 const event={...options.event};
 if(STAGE_WRITES.has(event.type)&&event.stage_binding===undefined) {
  const key=`${options.root}/${options.run}:${event.id}`;
  if(!bindings.has(key)) bindings.set(key,(await inspectEpicRun(options)).stage_binding);
  const binding=bindings.get(key);if(binding) event.stage_binding=binding;
 }
 const result=await updateEpicRun({...options,event});
 // Fixture-only supplied reviewer response. No model review is claimed.
 if(result.next_action?.kind==='quality-review'&&options.fixtureQuality!==false) {
  const reportDirectory=result.next_action.report_directory;
  if(reportDirectory)await artifactDirectory(result.directory,reportDirectory);
  const file=`${reportDirectory?reportDirectory+'/':''}miw-fixture-quality-${result.next_action.review_binding}.md`;
  await atomicWrite(path.join(result.directory,file),'# Disposable fixture reviewer response\n\nSimulated CLEAN response for controller routing tests; no model inspection was run.\n');
  const reviewed=await updateEpicRun({...options,event:{type:'quality-result',id:`${event.id}-fixture-review`,review_binding:result.next_action.review_binding,outcome:'clean',inspector:'fresh-neutral',reference:file}});
  return {...reviewed,...(result.chat_summary?{chat_summary:result.chat_summary}:{})};
 }
 return result;
}
