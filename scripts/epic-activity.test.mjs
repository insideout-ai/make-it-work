import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, mkdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { initEpicRun, updateEpicRun, inspectEpicRun, evolve } from './epic-workflow.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { epicEvidenceBinding } from './epic-evidence-state.mjs';
async function fixture(t) {
 const root=await mkdtemp(path.join(os.tmpdir(),'epic-activity-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const f=await initEpicRun({root,input:{title:'Exports',goal:'Own orders',architecture:'skip',sources:[{id:'brief',reference:'brief',available:true,content:'Export own orders.'}]}});
 return {...f,root,apply:event=>updateEpicRun({root,run:f.run,event}),show:()=>inspectEpicRun({root,run:f.run})};
}
test('activity is durable, informational and idempotent without advancing on reads or decisions',async t=>{
 const f=await fixture(t);const before=(await f.show()).state;
 const event={id:'work',type:'activity',text:'Inspecting existing export contracts.'};
 const r=await f.apply(event);assert.equal(r.state.activity.text,event.text);assert.equal(r.state.phase,before.phase);
 assert.deepEqual(r.state.epic,before.epic);assert.equal(epicEvidenceBinding(r.state),null);
 const retry=await f.apply(event);assert.deepEqual(retry.state,r.state);
 const decision=await f.apply({id:'note',type:'decision',text:'Supplied context available.',source:'policy'});
 assert.deepEqual(decision.state.activity,r.state.activity);
 const html=await readFile(artifactJoin(f.directory,'dashboard.html'),'utf8');assert.match(html,/Inspecting existing export contracts/);assert.match(html,/Last updated/);
});
test('phase changes, waits, stops and same-phase revisions clear activity without erasing audit history',async t=>{
 const f=await fixture(t);await f.apply({id:'work',type:'activity',text:'Reading the supplied brief.'});
 let r=await f.apply({id:'intake',type:'intake'});assert.equal(r.state.activity,null);
 await f.apply({id:'work2',type:'activity',text:'Resolving the export outcome.'});
 r=await f.apply({id:'question',type:'question',question:'Which actor exports?'});assert.equal(r.state.activity,null);
 await assert.rejects(f.apply({id:'bad',type:'activity',text:'Pretending to work.'}),/pending input/);
 r=await f.apply({id:'answer',type:'answer',pending_id:r.state.pending.id,answer:'Customer',reference:'Actual answer.'});
 await f.apply({id:'work3',type:'activity',text:'Drafting the requirements.'});
 r=await f.apply({id:'revise',type:'revise',scope:'epic',reason:'Clarify wording.',reference:'Actual revision.'});assert.equal(r.state.activity,null);
 assert.equal(r.state.history.filter(h=>h.event==='activity').length,3);
 await f.apply({id:'work4',type:'activity',text:'Checking the final context.'});
 r=await f.apply({id:'stop',type:'stop',reason:'User stopped.'});assert.equal(r.state.activity,null);
});
test('failed dashboard writes recover through the same event without duplicate activity',async t=>{
 const f=await fixture(t);const file=artifactJoin(f.directory,'dashboard.html');await rm(file);await mkdir(file);
 const event={id:'work',type:'activity',text:'Inspecting contract evidence.'};await assert.rejects(f.apply(event),/regular file/);
 const saved=(await f.show()).state;await rm(file,{recursive:true});const r=await f.apply(event);
 assert.deepEqual(r.state.activity,saved.activity);assert.equal(r.state.history.filter(h=>h.event==='activity').length,1);
});
test('legacy runs do not gain activity fields or accept activity events',async t=>{
 const f=await fixture(t);const old=structuredClone(f.state);delete old.activity_version;delete old.activity;
 assert.throws(()=>evolve(old,{id:'bad',type:'activity',text:'New activity.'}),/not enabled/);
 assert.equal(evolve(old,{id:'intake',type:'intake'}).activity,undefined);
});
