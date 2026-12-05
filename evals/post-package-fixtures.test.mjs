import assert from 'node:assert/strict';
import test from 'node:test';
import {execFileSync} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
for(const mode of ['low','unknown','skip'])test(`post-package ${mode} behavioral fixture seeds actual bound source and recovery`,async t=>{
 const cwd=await mkdtemp(path.join(os.tmpdir(),'post-package-eval-'));t.after(()=>rm(cwd,{recursive:true,force:true}));
 execFileSync('bash',[path.resolve(`evals/implement/post-package-${mode}/fixture.sh`)],{cwd,stdio:'pipe'});
 const manifest=JSON.parse(await readFile(path.join(cwd,'make-it-work/post-package-eval.json'),'utf8'));
 const journal=JSON.parse(await readFile(manifest.journal,'utf8'));
 assert.equal(journal.version,2);assert.equal(journal.intent,'post-package');
 assert.deepEqual(journal.preview.delta.paths,[mode==='unknown'?'opaque-policy.bin':'original-test.js']);
 assert.equal(journal.status,mode==='skip'?'skip-approved':'awaiting-assessment');
 if(mode==='skip'){assert.equal(journal.assessment.risk,'Medium');assert.equal(journal.approval.answer,'skip');}
});
