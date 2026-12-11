import test from 'node:test';import assert from 'node:assert/strict';
import {epicTiming,epicStageTiming,timingBinding,currentEpicTiming,EPIC_STAGE_TIMERS} from './epic-timing.mjs';
import {runInNewContext} from 'node:vm';
const at=s=>new Date(1700000000000+s*1000).toISOString();
const row=(id,atSec,phase,status,event='decision')=>({id,at:at(atSec),phase,status,event});
const fixture=()=>({run:'drive-test',created_at:at(0),revision:2,timing_version:1,refinement_version:1,workflow:'epic',phase:'complete',status:'Complete',history:[
 row('start',10,'shape','In Progress','intake'),row('ask',20,'shape','Paused','question'),row('answer',40,'shape','In Progress','answer'),row('stop',50,'shape','Stopped','stop'),row('resume',80,'shape','In Progress','resume'),row('slice',90,'slice','In Progress','accept'),row('done',100,'complete','Complete','slices'),row('publication',150,'complete','Complete','publication'),row('revision',1000,'slice','In Progress','revise'),row('done2',1010,'complete','Complete','slices')]});
test('known elapsed totals combine repeated phases, retain waits/stops and exclude completed gaps',()=>{
 const value=epicTiming(fixture());assert.equal(value.totalMs,110000);assert.equal(value.waitMs,20000);assert.equal(value.stoppedMs,30000);assert.equal(value.excludedCompletedMs,900000);
 assert.deepEqual(value.rows.map(r=>[r.phase,r.elapsedMs]),[['intake',10000],['shape',80000],['slice',20000]]);
 assert.equal(value.rows.reduce((s,r)=>s+r.elapsedMs,0),value.totalMs);
});
test('later accounting and publication do not change the timing binding or rewrite history',()=>{
 const state=fixture();state.timing={...epicTiming(state),path:'miw-time.json'};const binding=timingBinding(state);
 state.history.push(row('cost',1020,'complete','Complete','evidence'));assert.equal(timingBinding(state),binding);assert.ok(currentEpicTiming(state));
 state.history.push(row('new-revision',1030,'slice','In Progress','revise'));state.status='In Progress';state.phase='slice';assert.equal(currentEpicTiming(state),null);
});
test('invalid clocks, missing history and legacy coverage never produce misleading zero durations',()=>{
 const state=fixture();state.history[1].at='invalid';assert.equal(epicTiming(state).status,'unavailable');
 state.history[1].at=at(1);assert.equal(epicTiming(state).status,'unavailable');
 const truncated=fixture();truncated.history.shift();assert.equal(epicTiming(truncated).status,'unavailable');
 const old=fixture();delete old.timing_version;assert.equal(epicTiming(old),null);
 const incomplete=fixture();incomplete.status='Paused';assert.equal(epicTiming(incomplete),null);
});

test('live stages include recorded waits and stops through the checkpoint without mutating state',()=>{
 const state=fixture();state.history=state.history.slice(0,5);state.status='In Progress';state.phase='shape';state.updated_at=at(85);
 const before=JSON.stringify(state),value=epicStageTiming(state);
 assert.equal(value.status,'measured');assert.equal(value.liveAt,Date.parse(at(85)));
 assert.deepEqual(value.rows.map(r=>[r.phase,r.elapsedMs,r.rounds]),[['intake',10000,1],['shape',75000,1]]);
 assert.equal(value.waitMs,20000);assert.equal(value.stoppedMs,30000);assert.equal(JSON.stringify(state),before);
});

test('live revisions exclude completed idle gaps and count reentry, not activity or grouped subphases, as rounds',()=>{
 const state=fixture();state.history.pop();state.status='In Progress';state.phase='slice';state.updated_at=at(1010);
 const value=epicStageTiming(state);
 assert.equal(value.totalMs,110000);assert.equal(value.excludedCompletedMs,900000);
 assert.equal(value.rows.find(r=>r.phase==='slice').rounds,2);
 state.history.push(row('spikes',1010,'spike-resolution','In Progress'),row('reslice',1020,'slice','In Progress'),row('activity',1025,'slice','In Progress','activity'));
 state.updated_at=at(1030);
 assert.equal(epicStageTiming(state).rows.find(r=>r.phase==='slice').rounds,3);
 state.history=[row('start',10,'architecture-choice','In Progress','intake'),row('repos',20,'architecture-repos','In Progress'),row('design',30,'architecture','In Progress')];
 state.phase='architecture';state.updated_at=at(40);
 assert.equal(epicStageTiming(state).rows.find(r=>r.phase==='architecture').rounds,1);
});

test('fresh intake is measurable; legacy, truncated, invalid and inconsistent live history is withheld',()=>{
 const state={...fixture(),phase:'intake',status:'In Progress',history:[],updated_at:at(5)};
 assert.equal(epicStageTiming(state).rows[0].elapsedMs,5000);
 delete state.timing_version;assert.equal(epicStageTiming(state),null);state.timing_version=1;
 state.workflow='architecture';assert.equal(epicStageTiming(state),null);state.workflow='epic';
 state.history=[row('x',1,'shape','In Progress')];assert.equal(epicStageTiming(state),null);
 state.phase='shape';assert.equal(epicStageTiming(state).status,'unavailable');
 state.history=[row('start',10,'shape','In Progress','intake')];assert.equal(epicStageTiming(state).status,'unavailable');
 state.updated_at='bad';assert.equal(epicStageTiming(state).status,'unavailable');
});

test('completed stage durations freeze before publication and accounting',()=>{
 const state=fixture(),before=epicStageTiming(state);
 state.history.push(row('cost',100000,'complete','Complete','evidence'));state.updated_at=at(100000);
 assert.deepEqual(epicStageTiming(state),before);assert.equal(before.liveAt,undefined);
});

test('browser timer extends only saved current-stage values, survives reload, and handles clock skew',()=>{
 let now=Date.parse(at(110)),tick;
 const cell={textContent:'',getAttribute:name=>({'data-stage-since':String(Date.parse(at(100))),'data-stage-elapsed':'75000'})[name]};
 const run=()=>runInNewContext(EPIC_STAGE_TIMERS.replace(/<\/?script>/g,''),{
  document:{querySelectorAll:()=>[cell]},Date:{now:()=>now},setInterval:callback=>{tick=callback;},
 });
 run();assert.equal(cell.textContent,'1m 25s');now+=1000;tick();assert.equal(cell.textContent,'1m 26s');
 run();assert.equal(cell.textContent,'1m 26s','reload must not add elapsed twice');
 now=0;tick();assert.equal(cell.textContent,'Elapsed unavailable on this device');
 now=Date.parse(at(4000));tick();assert.equal(cell.textContent,'1h 6m');
});

test('completion freezes timing before the evidence ZIP and later capture only reads that report',async t=>{
 const {mkdtemp,rm,readFile}=await import('node:fs/promises');const path=await import('node:path');const os=await import('node:os');
 const {initEpicRun,inspectEpicRun}=await import('./epic-workflow.mjs');const {applyBoundEpicEvent}=await import('./test-support/bound-epic.mjs');const {captureEpicEvidence}=await import('./epic-evidence.mjs');const {readCostArchive}=await import('./lib/cost-archive.mjs');
 const root=await mkdtemp(path.join(os.tmpdir(),'epic-time-'));t.after(()=>rm(root,{recursive:true,force:true}));
 const f=await initEpicRun({root,input:{title:'Exports',goal:'Own orders',autonomy:'autopilot',architecture:'skip',sources:[{id:'b',reference:'brief',available:true,content:'Own orders.'}]}});let id=0;
 const apply=event=>applyBoundEpicEvent({root,run:f.run,event:{id:`time-${++id}`,...event}});
 await apply({type:'intake'});await apply({type:'epic',input:{version:1,title:'Exports',mode:'product',categories:[{id:3,assessed:true,ready:true,content:'Own order export.'}]}});await apply({type:'epic-refined'});
 const done=await apply({type:'slices',input:{version:1,title:'Exports',slices:[{id:'S-1',title:'Export',summary:'Own orders',content:'Given orders\nWhen exporting\nThen only own orders appear.',hard:[],parallel:{suitability:'sequential',reason:'One surface.'}}]}});
 const report=done.state.timing;assert.equal(report.status,'measured');const before=await readFile(path.join(f.directory,report.path),'utf8');
 const captured=await captureEpicEvidence({root,run:f.run,enabled:false});const archive=readCostArchive(await readFile(path.join(f.directory,captured.archive.path)));
 assert.ok(archive.manifest.entries.some(e=>e.source===report.path&&e.status==='captured'));
 assert.equal(await readFile(path.join(f.directory,report.path),'utf8'),before);
 assert.equal(currentEpicTiming((await inspectEpicRun({root,run:f.run})).state).binding,report.binding);
});
