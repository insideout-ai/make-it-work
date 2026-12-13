import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readdir,readFile} from 'node:fs/promises';
import path from 'node:path';import os from 'node:os';
import {initEpicRun,inspectEpicRun,updateEpicRun} from './epic-workflow.mjs';
import {artifactJoin} from './lib/artifact-path.mjs';
const epic=()=>({version:1,title:'Exports',mode:'product',categories:[{id:3,assessed:true,ready:true,content:'Export own orders.'}]});
async function fixture(t){const root=await mkdtemp(path.join(os.tmpdir(),'epic-bind-'));t.after(()=>rm(root,{recursive:true,force:true}));const f=await initEpicRun({root,input:{title:'Exports',goal:'Own orders',architecture:'skip',sources:[{id:'b',reference:'brief',available:true,content:'Own orders.'}]}});return {...f,root,apply:event=>updateEpicRun({root,run:f.run,event}),show:()=>inspectEpicRun({root,run:f.run})};}
test('changed decisions and revisions reject old work before writing; informational activity preserves validity',async t=>{
 const f=await fixture(t);let r=await f.apply({id:'intake',type:'intake'});const original=r.stage_binding;
 await f.apply({id:'activity',type:'activity',text:'Drafting export behavior.'});
 await f.apply({id:'note',type:'decision',source:'policy',text:'Report rendering is available.',informational:true});
 assert.equal((await f.show()).stage_binding,original);
 r=await f.apply({id:'q',type:'question',question:'Which format?'});
 await f.apply({id:'answer',type:'answer',pending_id:r.state.pending.id,answer:'CSV',reference:'Actual answer.'});
 const before=await readdir(f.directory);const stateBytes=await readFile(artifactJoin(f.directory,'state.json'),'utf8');
 for(const type of ['epic','epic-candidate','epic-refined','architecture','lld','slices']) await assert.rejects(f.apply({id:`stale-${type}`,type,input:epic(),stage_binding:original}),/Stale/);
 assert.deepEqual(await readdir(f.directory),before);assert.equal(await readFile(artifactJoin(f.directory,'state.json'),'utf8'),stateBytes);
 const current=(await f.show()).stage_binding;
 await f.apply({id:'revise',type:'revise',scope:'epic',reason:'New scope.',reference:'Actual revision.'});
 await assert.rejects(f.apply({id:'stale2',type:'epic',input:epic(),stage_binding:current}),/Stale/);
});
test('successful stage writes require a binding and exact retries retain it after a phase change',async t=>{
 const f=await fixture(t);const r=await f.apply({id:'intake',type:'intake'});
 await assert.rejects(f.apply({id:'missing',type:'epic',input:epic()}),/stage_binding/);
 const event={id:'save',type:'epic',input:epic(),stage_binding:r.stage_binding};
 const saved=await f.apply(event);assert.equal(saved.state.phase,'product-refinement');
 const retry=await f.apply(event);assert.deepEqual(retry.state,saved.state);
 await assert.rejects(f.apply({...event,stage_binding:retry.stage_binding}),/different content/);
});
