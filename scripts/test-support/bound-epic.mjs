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
 return updateEpicRun({...options,event});
}
