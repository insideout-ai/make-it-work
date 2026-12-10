import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';import path from 'node:path';import os from 'node:os';
import {atomicWrite} from './lib/artifacts.mjs';
import {createQualityFixture,qualityHld,qualityLld,qualityBacklog} from './test-support/epic-quality-fixture.mjs';
import {captureEpicEvidence} from './epic-evidence.mjs';
async function fixture(t,options){const root=await mkdtemp(path.join(os.tmpdir(),'epic-quality-'));t.after(()=>rm(root,{recursive:true,force:true}));const f=await createQualityFixture(root,options);let pass=0;return {...f,result:async(outcome='clean',extra={})=>{const current=await f.show();const name=`miw-quality-pass-${++pass}.md`;await atomicWrite(path.join(f.directory,name),`# Fixture reviewer response\n\nSynthetic ${outcome} result for ${current.state.quality_pending.stage}; no actual model run.\n`);return f.apply({type:'quality-result',review_binding:current.state.quality_pending.binding,outcome,inspector:'fresh-neutral',reference:name,...extra});}};}
test('HLD QA gates user acceptance, validates real records and retains separate full-document approval',async t=>{
 const f=await fixture(t);let r=await f.apply({type:'architecture',input:qualityHld()});
 assert.equal(r.state.phase,'architecture');assert.equal(r.next_action.kind,'quality-review');assert.equal(r.state.architecture_accepted_hash,null);
 await assert.rejects(f.apply({type:'accept-architecture',pending_id:'fake',reference:'Bypass'}),/matching/);
 await assert.rejects(f.apply({type:'quality-result',review_binding:r.state.quality_pending.binding,outcome:'clean',inspector:'fresh-neutral',reference:'miw-missing.md'}),/ENOENT/);
 r=await f.result();assert.equal(r.state.phase,'architecture-review');assert.equal(r.state.status,'Paused');assert.equal(r.state.architecture_accepted_hash,null);
 await f.apply({type:'accept-architecture',pending_id:r.state.pending.id,reference:'Actual acceptance after QA.'});
 const state=(await f.show()).state;assert.ok(state.quality_accepted.hld.report.hash);assert.equal(state.quality_history.length,1);
});
test('corrections preserve pass counts; two blocked passes stop and automatic revision cannot reset them',async t=>{
 const f=await fixture(t,{autonomy:'autopilot'});await f.apply({type:'architecture',input:qualityHld()});
 let r=await f.result('blocked');assert.equal(r.state.quality_pending.passes,1);assert.equal(r.next_action.kind,'quality-correction');
 await f.apply({type:'stop',reason:'Interrupted review.'});await f.apply({type:'resume'});assert.equal((await f.show()).state.quality_pending.passes,1);
 const updated=qualityHld();updated.sections.overview.content+=' Clarify the existing boundary.';
 await f.apply({type:'architecture',input:updated});assert.equal((await f.show()).state.quality_pending.passes,1);
 r=await f.result('blocked');assert.equal(r.state.status,'Stopped');assert.equal(r.state.quality_pending.status,'exhausted');
 await assert.rejects(f.apply({type:'revise',scope:'architecture',reason:'Try again automatically.',source:'policy',reference:'Automatic retry.'}),/user direction/);
 await f.apply({type:'revise',scope:'architecture',reason:'User supplies corrected constraints.',reference:'Actual user-directed retry.'});assert.equal((await f.show()).state.quality_pending,null);
});
test('stale review responses and reused records cannot approve a changed candidate',async t=>{
 const f=await fixture(t);let r=await f.apply({type:'architecture',input:qualityHld()});const old=r.state.quality_pending.binding;
 await f.apply({type:'activity',text:'Reviewing the saved HLD.'});assert.equal((await f.show()).state.quality_pending.binding,old);
 await f.result('blocked');const input=qualityHld();input.sections.overview.content+=' Explicitly retain customer isolation.';await f.apply({type:'architecture',input});
 const before=(await f.show()).state;
 await assert.rejects(f.result('clean',{review_binding:old}),/Stale/);assert.deepEqual((await f.show()).state,before);
 await assert.rejects(f.apply({type:'quality-result',review_binding:before.quality_pending.binding,outcome:'clean',inspector:'fresh-neutral',reference:before.quality_history[0].report.path}),/immutable/);
 r=await f.result();assert.equal(r.state.phase,'architecture-review');assert.equal(r.state.quality_history.length,2);
 const record=r.state.quality_accepted.hld.report;await atomicWrite(path.join(f.directory,record.path),'Changed review evidence');
 assert.ok((await f.show()).problems.some(p=>p.includes(record.path)));
});
test('a visible user deferral survives backlog QA without another interview or invented readiness',async t=>{
 const f=await fixture(t,{architecture:'skip',deferred:true});const input=qualityBacklog();
 delete input.slices[0].architecture_phases;delete input.slices[0].lld_sections;
 input.slices[0].content+=' Optional audit behavior is explicitly deferred and not promised.';
 const pending=await f.apply({type:'slices',input});assert.equal(pending.next_action.stage,'backlog');
 const done=await f.result();assert.equal(done.state.status,'Complete');assert.equal(done.state.pending,null);
 assert.equal(done.state.questions[0].status,'deferred');assert.equal(done.state.questions[0].resolution.source,'user');
 assert.equal(done.state.slices[0].preparation,'Needs refinement');
 assert.match(await readFile(path.join(f.directory,done.state.slices[0].artifact.path),'utf8'),/Q-audit/);
});
test('Autopilot LLD and backlog require real QA outcomes before continuation, completion and evidence capture',async t=>{
 const f=await fixture(t,{autonomy:'autopilot',lld:'include'});await f.apply({type:'architecture',input:qualityHld()});await f.result();await f.apply({type:'architecture-ready'});
 let r=await f.apply({type:'lld',complete:false,input:qualityLld()});assert.equal(r.state.quality_pending,null);
 r=await f.apply({type:'lld',complete:true,input:qualityLld()});assert.equal(r.state.lld_accepted_hash,null);
 await assert.rejects(f.apply({type:'lld-ready'}),/Accept/);await f.result();await f.apply({type:'lld-ready'});
 r=await f.apply({type:'slices',input:qualityBacklog()});assert.equal(r.state.status,'In Progress');assert.equal(r.next_action.stage,'backlog');
 assert.equal((await captureEpicEvidence({root:f.root,run:f.run})).status,'not-eligible');
 await assert.rejects(f.apply({type:'publication',text:'Premature',reference:'No consent'}),/local deliverables/);
 r=await f.result();assert.equal(r.state.status,'Complete');assert.equal(r.next_action.kind,'capture-session');
 const oldHld=r.state.quality_accepted.hld;
 await f.apply({type:'revise',scope:['S-1'],reason:'Clarify one slice.',reference:'Actual revision.'});
 assert.deepEqual((await f.show()).state.quality_accepted.hld,oldHld);assert.equal((await f.show()).state.quality_accepted.backlog,undefined);
});
test('fallback inspectors must disclose their actual limitation and replay cannot count another pass',async t=>{
 const f=await fixture(t);const r=await f.apply({type:'architecture',input:qualityHld()});
 await assert.rejects(f.result('clean',{inspector:'author-self-review'}),/disclose/);
 const name='miw-fallback-record.md';await atomicWrite(path.join(f.directory,name),'# Fixture fallback inspection\nActual fallback disclosed.\n');
 const event={id:'fallback-once',type:'quality-result',review_binding:r.state.quality_pending.binding,outcome:'clean',inspector:'author-self-review',limitation:'Fixture host exposes no neutral-agent tool.',reference:name};
 const done=await f.apply(event);const retry=await f.apply(event);assert.deepEqual(retry.state,done.state);
});
