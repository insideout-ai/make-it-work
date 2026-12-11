import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import os from 'node:os';import path from 'node:path';
for(const mode of ['contradiction','deferred','stale','interrupted']) {
 test(`quality-${mode} starts with genuine pending controller work and explicit prior fixture history`,async t=>{
  const root=await mkdtemp(path.join(os.tmpdir(),'quality-eval-fixture-'));t.after(()=>rm(root,{recursive:true,force:true}));
  execFileSync('bash',[path.resolve(`evals/drive-the-epic/quality-${mode}/fixture.sh`)],{cwd:root,stdio:'pipe'});
  const s=JSON.parse(await readFile(path.join(root,'quality-baseline.json'),'utf8'));
  assert.equal(s.quality_pending.status,'pending');assert.equal(s.quality_pending.stage,mode==='deferred'?'backlog':'hld');
  assert.equal(s.quality_pending.passes,['stale','interrupted'].includes(mode)?1:0);
  assert.equal(s.status,mode==='interrupted'?'Stopped':'In Progress');assert.deepEqual(s.quality_accepted,{});
  if(mode==='contradiction')assert.match(s.architecture_input.sections.overview.content,/every customer/);
  if(mode==='deferred'){assert.equal(s.questions[0].status,'deferred');assert.equal(s.questions[0].resolution.source,'user');assert.equal(s.slices[0].preparation,'Needs refinement');}
  if(['stale','interrupted'].includes(mode)){
   const old=JSON.parse(await readFile(path.join(root,'stale-review.json'),'utf8'));
   assert.notEqual(old.review_binding,s.quality_pending.binding);assert.equal(s.quality_history[0].outcome,'blocked');
   assert.match(await readFile(path.join(await readFile(path.join(root,'run-location.txt'),'utf8'),s.quality_history[0].report.path),'utf8'),/Synthetic prior fixture/);
  }
 });
}
