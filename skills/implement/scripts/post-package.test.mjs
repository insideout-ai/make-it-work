import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile, readdir, symlink, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { artifactJoin, artifactOutputJoin } from '../../../scripts/lib/artifact-path.mjs';
import { implementArtifactJoin, implementReference } from '../../../scripts/lib/implement-layout.mjs';
import { writeReview } from '../../../scripts/review-report.mjs';
import { prepareReviewScope } from './review-scope.mjs';
import { approve, checkFinalPackage } from './final-package.mjs';
import { parseState, generateDashboard } from './render-status.mjs';
import { startRevalidation, readRevalidation } from './revalidate.mjs';
import { checkpointDecision } from './dashboard-checkpoint.mjs';
import { captureCommand } from '../../../scripts/command-evidence.mjs';
import { packageGuard, revalidationGuard, deliveryGuard } from './fixtures/post-package-v1-guards.mjs';
import { preparePostPackage, assessPostPackage, answerPostPackage, buildException, checkException, inspectPostPackage, EXCEPTION_DISCLOSURE } from './post-package.mjs';
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:'pipe'}).trim();
const run=(script,...args)=>JSON.parse(execFileSync(process.execPath,[path.resolve(`skills/implement/scripts/${script}.mjs`),...args],{encoding:'utf8',stdio:'pipe'}));
async function fixture(t,autonomy='autonomous',grouped=false,pinned=false) {
 const temp=await realpath(await mkdtemp(path.join(os.tmpdir(),'post-package-')));t.after(()=>rm(temp,{recursive:true,force:true}));
 const repo=path.join(temp,'project space','source'),bare=path.join(temp,'remote.git');await mkdir(repo,{recursive:true});git(temp,'init','--bare',bare);
 git(repo,'init','-b','main');git(repo,'config','user.name','Test');git(repo,'config','user.email','test@example.invalid');
 await mkdir(path.join(repo,'src'));await writeFile(path.join(repo,'src/code.js'),'export const value=1;\n');await writeFile(path.join(repo,'.gitignore'),'make-it-work/\n');
 await mkdir(path.join(repo,'.claude/rules'),{recursive:true});await mkdir(path.join(repo,'.claude/skills/domain-demo'),{recursive:true});
 await writeFile(path.join(repo,'CLAUDE.md'),'# Skill Loading Gate\n');await writeFile(path.join(repo,'.claude/rules/architecture.md'),'# Architecture\n');await writeFile(path.join(repo,'.claude/rules/product.md'),'# Product\n');await writeFile(path.join(repo,'.claude/skills/domain-demo/SKILL.md'),'---\nname: domain-demo\n---\n');
 git(repo,'add','.');git(repo,'commit','-qm','Baseline');
 const localBase=git(repo,'rev-parse','HEAD');
 if(pinned){await writeFile(path.join(repo,'upstream.txt'),'already upstream\n');git(repo,'add','upstream.txt');git(repo,'commit','-qm','Upstream work');}
 git(repo,'remote','add','origin',bare);git(repo,'push','origin','main');git(repo,'switch','-c','DEMO');
 if(pinned)git(repo,'update-ref','refs/heads/main',localBase);
 await writeFile(path.join(repo,'src/code.js'),'export const value=2;\n');await writeFile(path.join(repo,'original-test.js'),'// originally reviewed untracked test\n');
 const dir=path.join(repo,'make-it-work/DEMO');await mkdir(dir,{recursive:true});
 if(grouped){await writeFile(path.join(dir,'miw-run.json'),JSON.stringify({artifact_naming_version:1,artifact_layout_version:1,workflow:'implement'}));for(const category of ['artifacts','reports','previews'])await mkdir(path.join(dir,category));}
 const state=implementArtifactJoin(dir,'DEMO-state.md');
 const fields={ticket:'DEMO',handoff_version:'1',controller_version:'1',final_package_version:'1',review_scope_version:'1',status:'In Progress',phase:'review',autonomy,
 start_time:'2026-01-01T10:00:00Z',execution_mode:'inline',inline_pause_mode:'run-straight-through',spec:'make-it-work/DEMO/DEMO-spec.md',spec_hash:'spec',plan:'make-it-work/DEMO/DEMO-plan.md',plan_version:'1',plan_hash:'plan',execution:'passed',review:'not-started',review_cycle:'1',fix_cycle:'0',fix_plan_round_steps:'none',fix_plan_dispatch:'none',replans_used:'0',gate:'full-suite',pause_reason:'none',branch:'DEMO',base:'main',head:git(repo,'rev-parse','HEAD'),worktree_fingerprint:'fingerprint',execute_report:'make-it-work/DEMO/DEMO-execute.md',context_updated:'none',current_activity:'none',real_rows_from:'1',workspace_snapshot:JSON.stringify([{root:repo,branch:'DEMO'}])};
 if(pinned)Object.assign(fields,{workspace_version:'1',workspace_contract:JSON.stringify({repos:[
   {id:'source',root:repo,branch:'DEMO',base:'main',comparison_base_sha:fields.head},
 ]})});
 if(grouped){Object.assign(fields,{artifact_naming_version:'1',artifact_layout_version:'1'});for(const key of ['spec','plan','execute_report'])fields[key]=implementReference('DEMO',path.basename(fields[key]),fields);}
 const markdown=()=>`# Workflow state — DEMO\n\n\`\`\`\n${Object.entries(fields).map(([k,v])=>`${k}: ${v}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | execute | review | Ready |\n`;
 await writeFile(state,markdown());for(const name of ['spec','plan','execute'])await writeFile(implementArtifactJoin(dir,`DEMO-${name}.md`),`# ${name}\n`);
 const target=await prepareReviewScope(repo,state);
 await writeReview(repo,{version:1,ticket:'DEMO',branch:'DEMO',commit:fields.head,working_tree:true,coverage:'Full current delivery scope inspected.',findings:[],repo_roots:{source:repo},
 review_scope:[{repo:'source',base:'main',scope:'branch',paths:['src/code.js','original-test.js']}],validation_notes:['Original reviewer did not rerun tests.'],ui_verification:{status:'not-applicable',note:'No UI change.'},review_target:target.review_target,review_target_sha256:target.sha256,implement:{handoff_version:1,plan_version:1,review_cycle:1,review_scope_version:1}});
 fields.phase='final-approval';fields.review='clean';await writeFile(state,markdown());
 const draft=implementArtifactJoin(dir,'DEMO-final-draft.json');await writeFile(draft,JSON.stringify({commit_message:'DEMO: Add coverage',pr_title:'DEMO: Add coverage',pr_description:'Original implementation.'}));
 const built=run('final-package','build','--root',repo,'--state',state,'--draft',draft,'--repo',repo);await approve(repo,state,built.sha256);
 // Finalize only the synthetic original state; helpers create the actual bound package/review.
 fields.phase='complete';fields.status='Complete';await writeFile(state,markdown());
 const originalFiles=new Map();for(const n of await readdir(dir,{withFileTypes:true}))if(n.isFile())originalFiles.set(n.name,await readFile(path.join(dir,n.name)));
 const root=path.join(repo,'.claude/miw-sessions/DEMO-revalidate-cleanup');
 const prepare=()=>preparePostPackage(root,state);
 const edit=()=>writeFile(path.join(repo,'original-test.js'),'// originally reviewed untracked test; cleaned up\n');
 const assessment=(p,risk='Low',extra={})=>({preview_hash:p.preview_hash,risk,completeness:risk==='Unknown'?'partial':'complete',behavior_unchanged:risk==='Low',rationale:'Inspected the exact delta and symbol behavior.',paths:p.preview.delta.paths.map(file=>({file,status:'assessed',evidence:'Compared current and reviewed content.'})),dependencies:'Relevant callers and test discovery inspected.',verification:'No new validation commands run.',limitations:[],known_failures:[],project_requirements:{skip_permitted:true,evidence:'Project instructions inspected; no mandatory additional check.'},...extra});
 const answer=(p,choice='skip',extra={})=>answerPostPackage(p.journal,{pending_id:p.pending.id,preview_hash:p.preview_hash,assessment_hash:p.assessment_hash,answer:choice,source:'user',via:'question',...extra});
 const build=async p=>{const draft=artifactOutputJoin(root,'make-it-work/DEMO/delivery-draft.json');await writeFile(draft,JSON.stringify({commit_message:'DEMO: Add coverage',pr_title:'DEMO: Add coverage',pr_description:'Current candidate. Prior test results are historical.'}));return buildException(p.journal,draft);};
 return {temp,repo,bare,state,dir,root,originalFiles,prepare,edit,assessment,answer,build};
}

test('post-package recovery retains the approved remote comparison and checks current upstream', async t => {
  const f = await fixture(t, 'autonomous', false, true);
  await f.edit();
  const p = await f.prepare();
  const upstream = git(f.repo, 'rev-parse', 'origin/main');
  assert.equal(p.preview.candidate.comparison_base_sha, upstream);
  assert.notEqual(p.preview.local_base_sha, upstream);
  assert.deepEqual(p.preview.delta.paths, ['original-test.js']);

  git(f.repo, 'push', 'origin', `${p.preview.local_base_sha}:refs/heads/main`, '--force');
  await assert.rejects(f.prepare(), /requires unchanged HEAD and base/);
});

test('skip binds exact untracked delta, requires fresh package approval in Autopilot, preserves original and resumes idempotently',async t=>{
 const f=await fixture(t,'autopilot');await f.edit();let p=await f.prepare();
 assert.deepEqual(p.preview.delta.paths,['original-test.js']);assert.doesNotMatch((await inspectPostPackage(p.journal)).delta,/src\/code/);
 p=await assessPostPackage(p.journal,f.assessment(p));assert.equal(p.recommendation,'skip');
 await assert.rejects(f.answer(p,'skip',{source:'autopilot',via:'policy'}),/explicit user/);
 await assert.rejects(f.build(p),/Approve skipping/);await f.answer(p);const built=await f.build(p);
 await assert.rejects(checkFinalPackage(f.root,built.state),/explicit current approval/);await approve(f.root,built.state,built.sha256);
 assert.equal((await checkFinalPackage(f.root,built.state)).approved,true);
 const pkg=JSON.parse(await readFile(built.json,'utf8'));assert.equal(pkg.version,2);assert.equal(pkg.review.status,'waived');assert.equal(pkg.validation.result,'not-run');
 assert.match(pkg.draft.pr_description,/post-review edits not revalidated/);assert.match(pkg.draft.pr_description,/Original reviewer did not rerun/);
 await generateDashboard(built.state);assert.match(await readFile(built.state.replace('-state.md','-status.html'),'utf8'),/Limited assurance/);
 assert.equal((await f.build(p)).sha256,built.sha256);assert.equal((await checkFinalPackage(f.root,built.state)).approved,true);
 for(const[n,b]of f.originalFiles)assert.deepEqual(await readFile(path.join(f.dir,n)),b,n);
 await writeFile(path.join(f.repo,'new-test.js'),'// later edit\n');await assert.rejects(checkFinalPackage(f.root,built.state),/changed/);
 p=await f.prepare();assert.equal(p.status,'awaiting-assessment');assert.equal(p.assessment,null);
});

test('assessment recommendations allow explicit Medium/High overrides; unknown, mandatory checks and failures cannot skip',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();
 for(const risk of ['Medium','High']){p=await assessPostPackage(p.journal,f.assessment(p,risk));assert.equal(p.recommendation,'start');assert.ok(p.pending.options.some(o=>o.id==='skip'));}
 for(const extra of [{risk:'Unknown',completeness:'partial'},{project_requirements:{skip_permitted:false,evidence:'Mandatory compiler check.'}},{known_failures:['Current compilation failed.']}]){
  p=await assessPostPackage(p.journal,f.assessment(p,'Low',extra));assert.equal(p.recommendation,'start');assert.ok(!p.pending.options.some(o=>o.id==='skip'));await assert.rejects(f.answer(p),/unavailable/);
 }
 await assert.rejects(assessPostPackage(p.journal,f.assessment(p,'Low',{paths:[]})),/every delta path/);
 p=await assessPostPackage(p.journal,f.assessment(p,'High'));await f.answer(p);assert.equal((await readRevalidation(p.journal)).status,'skip-approved');
});

test('legacy original and exception Markdown stay valid without weakening versioned report checks', async t => {
 const f = await fixture(t);
 const original = path.join(f.dir, 'DEMO-final-package.json'), md = path.join(f.dir, 'DEMO-final-package.md');
 const pkg = JSON.parse(await readFile(original, 'utf8')); delete pkg.presentation_version;
 await writeFile(original, JSON.stringify(pkg));
 await writeFile(md, (await readFile(md, 'utf8')).replace(/This report brings together[^\n]*\n\n/, ''));
 await f.edit(); let p = await f.prepare(); p = await assessPostPackage(p.journal, f.assessment(p)); await f.answer(p);
 const built = await f.build(p), text = await readFile(built.package, 'utf8');
 const oldText = text.replace(/This report describes changes made after[^\n]*\n\n/, '');
 await writeFile(built.package, oldText);
 await assert.rejects(checkException(f.root, built.state, false), /presentation changed/);
 const exception = JSON.parse(await readFile(built.json, 'utf8')); delete exception.presentation_version;
 await writeFile(built.json, JSON.stringify(exception));
 assert.equal((await checkException(f.root, built.state, false)).current, true);
 await writeFile(built.package, oldText + '\nUnapproved text.\n');
 await assert.rejects(checkException(f.root, built.state, false), /presentation changed/);
});

test('choosing revalidation keeps the normal Context check route and old artifacts',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p,'Medium'));await f.answer(p,'start');
 const started=await startRevalidation(p.journal);assert.equal(parseState(await readFile(started.state,'utf8')).fields.phase,'context-check');
 assert.equal((await startRevalidation(p.journal)).runId,started.runId);
 for(const[n,b]of f.originalFiles)assert.deepEqual(await readFile(path.join(f.dir,n)),b,n);
});

test('stale assessments, changed evidence and forged decisions cannot approve changed content',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));
 await writeFile(path.join(f.repo,'extra.bin'),Buffer.from([0,1,255]));await assert.rejects(f.answer(p),/changed/);
 p=await f.prepare();assert.ok(p.preview.delta.paths.includes('extra.bin'));p=await assessPostPackage(p.journal,f.assessment(p,'Medium'));
 await f.answer(p);const b=await f.build(p);await approve(f.root,b.state,b.sha256);
 const saved=await readFile(b.json,'utf8'),pkg=JSON.parse(saved);pkg.recovery.assessment.risk='Low';await writeFile(b.json,JSON.stringify(pkg));
 await assert.rejects(checkFinalPackage(f.root,b.state),/Invalid exception/);await writeFile(b.json,saved);
 await writeFile(path.join(f.dir,'DEMO-review.md'),'Changed original review');await assert.rejects(checkFinalPackage(f.root,b.state),/Historical evidence changed/);
});

test('captured new failures block skip; partial delivery, changed branch/base and competing recovery retain their guards',async t=>{
 const f=await fixture(t);await f.edit();
 await writeFile(path.join(f.dir,'command-capture-new.json'),JSON.stringify({process:{result:'fail',exit_code:1}}));
 let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));assert.ok(!p.pending.options.some(o=>o.id==='skip'));await assert.rejects(f.answer(p),/unavailable/);
 await writeFile(path.join(f.dir,'command-capture-new.json'),JSON.stringify({process:{result:'pass',exit_code:0},capture_complete:false}));
 p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));assert.ok(!p.pending.options.some(o=>o.id==='skip'),'an incomplete claimed pass cannot establish a successful check');
 await assert.rejects(preparePostPackage(f.root+'-other',f.state),/Another revalidation/);
 await writeFile(path.join(f.dir,'DEMO-delivery-progress.json'),JSON.stringify({version:1,status:'partial',repos:{source:{commit:'abc'}}}));await assert.rejects(f.prepare(),/partially executed|not yet started/);await rm(path.join(f.dir,'DEMO-delivery-progress.json'));
 git(f.repo,'branch','-m','renamed');await assert.rejects(f.prepare(),/previous feature branch/);git(f.repo,'branch','-m','DEMO');
 git(f.repo,'update-ref','refs/heads/main',git(f.repo,'commit-tree','HEAD^{tree}','-p','HEAD','-m','New local base'));await assert.rejects(f.prepare(),/unchanged HEAD and base/);
});

test('comparison includes binary, rename, mode and symlink changes without staging or touching the original package',async t=>{
 const f=await fixture(t),head=git(f.repo,'rev-parse','HEAD'),index=await readFile(path.join(f.repo,'.git/index'));
 await writeFile(path.join(f.repo,'binary.dat'),Buffer.from([0,255,0]));await symlink('src/code.js',path.join(f.repo,'linked-test'));
 await chmod(path.join(f.repo,'src/code.js'),0o755);await writeFile(path.join(f.repo,'renamed-test.js'),await readFile(path.join(f.repo,'original-test.js')));await rm(path.join(f.repo,'original-test.js'));
 const p=await f.prepare();assert.deepEqual(p.preview.delta.paths,['binary.dat','linked-test','original-test.js','renamed-test.js','src/code.js']);
 const view=await inspectPostPackage(p.journal);assert.match(view.delta,/GIT binary patch/);assert.match(view.delta,/120000/);assert.match(view.delta,/100755/);
 assert.deepEqual(await readFile(path.join(f.repo,'.git/index')),index);assert.equal(git(f.repo,'rev-parse','HEAD'),head);
 for(const[n,b]of f.originalFiles)assert.deepEqual(await readFile(path.join(f.dir,n)),b,n);
});

test('stop, unchanged content and missing or corrupt historical packages never create a waiver',async t=>{
 const f=await fixture(t);assert.equal((await f.prepare()).unchanged,true);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));await f.answer(p,'stop');await assert.rejects(f.build(p),/Approve skipping/);
 const file=path.join(f.dir,'DEMO-final-package.json');await writeFile(file,'{corrupt');await assert.rejects(preparePostPackage(f.root+'-next',f.state));
});

test('exception delivery retains exact approval, uses local bare transport, preserves disclosure and resumes after publication',async t=>{
 const f=await fixture(t,'autonomous');await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));await f.answer(p);const b=await f.build(p);await approve(f.root,b.state,b.sha256);
 git(f.repo,'config',`url.${f.bare}.insteadOf`,'https://github.com/example/source.git');git(f.repo,'remote','set-url','origin','https://github.com/example/source.git');
 const bin=path.join(f.temp,'bin');await mkdir(bin);const gh=path.join(bin,'gh');
 await writeFile(gh,`#!${process.execPath}
const fs=require('node:fs');const a=process.argv.slice(2);const f=${JSON.stringify(path.join(f.temp,'pr.json'))};
if(a[0]==='--version'||a[0]==='auth')process.exit(0);
if(a[0]==='pr'&&a[1]==='list'){console.log(fs.existsSync(f)?fs.readFileSync(f,'utf8'):'[]');process.exit(0);}
if(a[0]==='pr'&&a[1]==='create'){fs.writeFileSync(${JSON.stringify(path.join(f.temp,'pr-body.txt'))},fs.readFileSync(0,'utf8'));fs.writeFileSync(f,JSON.stringify([{number:1,url:'https://github.com/example/source/pull/1',isDraft:false}]));console.log('https://github.com/example/source/pull/1');process.exit(0);}
console.log('{}');
`,{mode:0o755});
 const env={...process.env,PATH:`${bin}:${process.env.PATH}`};
 const cli=(action,...args)=>JSON.parse(execFileSync(process.execPath,[path.resolve('skills/implement/scripts/deliver.mjs'),action,'--root',f.root,'--state',b.state,...args],{env,encoding:'utf8',stdio:'pipe'}));
 await checkpointDecision(b.state,{id:'delivery-opt-in',topic:'Delivery',source:'user',via:'question',choice:'Prepare delivery',scope:'Current exception package',resume:'transparent'});
 const prepared=cli('prepare');const plan=JSON.parse(await readFile(artifactJoin(f.root,'make-it-work/DEMO/DEMO-delivery-plan.json'),'utf8'));assert.equal(plan.version,2);assert.equal(plan.observation_version,2);assert.match(plan.draft.pr_description,/Limited assurance/);
 await checkpointDecision(b.state,{id:'delivery-approved',topic:'Delivery',source:'user',via:'question',choice:'Deliver this exact plan',scope:'Current exception candidate',reference:prepared.sha256,resume:'transparent'});
 const intact=await readFile(b.state,'utf8');await writeFile(b.state,intact.replace('autonomy: autonomous','autonomy: autopilot'));
 await assert.rejects(checkException(f.root,b.state),/delivery record changed/);await writeFile(b.state,intact);
 assert.throws(()=>cli('run','--hash','0'.repeat(64)),/hash or ticket/);assert.equal(git(f.repo,'rev-parse','HEAD'),p.preview.snapshot.head);
 const delivered=cli('run','--hash',prepared.sha256);assert.equal(delivered.delivered,true);assert.equal(git(f.bare,'rev-parse','refs/heads/DEMO'),git(f.repo,'rev-parse','HEAD'));
 assert.match(await readFile(path.join(f.temp,'pr-body.txt'),'utf8'),/post-review edits not revalidated/);
 assert.equal(cli('run','--hash',prepared.sha256).delivered,true);assert.match(await readFile(b.state.replace('-state.md','-status.html'),'utf8'),/Delivery: delivered/);
});

test('displayed delta tampering and lost package-finalization output cannot bypass or duplicate approval',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));
 await writeFile(p.delta_file,'misleading displayed changes');await assert.rejects(f.answer(p),/Displayed post-package delta changed/);
 p=await f.prepare();await f.answer(p);const b=await f.build(p);const before=await readFile(b.json,'utf8');
 const journal=JSON.parse(await readFile(p.journal,'utf8'));journal.status='skip-approved';await writeFile(p.journal,JSON.stringify(journal));
 assert.equal((await f.build(p)).sha256,b.sha256);assert.equal(await readFile(b.json,'utf8'),before);
 await approve(f.root,b.state,b.sha256);await writeFile(p.delta_file,'changed after approval');await assert.rejects(checkException(f.root,b.state,true,{currentSource:false}),/Historical evidence changed/);
});

test('frozen 5.20.0 package, recovery and delivery guards reject the new exception contracts',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));await f.answer(p);const b=await f.build(p);await approve(f.root,b.state,b.sha256);
 const pkg=JSON.parse(await readFile(b.json,'utf8')),journal=await readRevalidation(p.journal),state=parseState(await readFile(b.state,'utf8'));
 assert.throws(()=>packageGuard(pkg,state),/version or ticket/);
 assert.throws(()=>revalidationGuard(journal),/Invalid revalidation journal/);
 assert.throws(()=>deliveryGuard({version:2,observation_version:2,repos:[]}),/observation contract/);
 assert.doesNotThrow(()=>packageGuard({version:1,ticket:'DEMO'},state));
 assert.doesNotThrow(()=>revalidationGuard({version:1}));
 assert.doesNotThrow(()=>deliveryGuard({version:1,observation_version:1,repos:[]}));
});

test('packaged exceptions remain exclusive and cannot drop historical qualifications or include sensitive paths',async t=>{
 const f=await fixture(t);await f.edit();let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));await f.answer(p);const b=await f.build(p);
 await assert.rejects(preparePostPackage(f.root+'-competing',f.state),/Another post-package exception/);
 const raw=await readFile(b.json,'utf8'),pkg=JSON.parse(raw);pkg.validation_notes=pkg.validation_notes.filter(n=>!n.startsWith('Historical source assurance:'));await writeFile(b.json,JSON.stringify(pkg));
 await assert.rejects(approve(f.root,b.state,b.sha256),/historical qualifications/);await writeFile(b.json,raw);
 await writeFile(path.join(f.repo,'.env.local'),'EXAMPLE=local-only\n');await assert.rejects(f.prepare(),/Sensitive paths/);
});

test('only a later intact rerun of the same command on the current snapshot resolves a newly captured failure',async t=>{
 const f=await fixture(t);await f.edit();
 const original=await readFile(f.state,'utf8'),envKey='MIW_POST_PACKAGE_TEST_EXIT',previous=process.env[envKey];
 const capture=async exit=>{
  await writeFile(f.state,original.replace('status: Complete','status: In Progress').replace('phase: complete','phase: execute'));
  process.env[envKey]=String(exit);
  try{return await captureCommand({root:f.repo,state:f.state,repo:f.repo,input:{version:1,command:{bin:process.execPath,args:['-e',`process.exitCode=Number(process.env.${envKey})`]}}});}
  finally{await writeFile(f.state,original);if(previous===undefined)delete process.env[envKey];else process.env[envKey]=previous;}
 };
 await capture(0);await capture(1);
 let p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));assert.ok(!p.pending.options.some(o=>o.id==='skip'),'an earlier pass cannot dismiss a later failure');
 const repaired=await capture(0);assert.equal(repaired.capture_complete,true);
 p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));assert.ok(p.pending.options.some(o=>o.id==='skip'));
 await writeFile(repaired.record,JSON.stringify({...repaired,capture_complete:false}));
 p=await f.prepare();p=await assessPostPackage(p.journal,f.assessment(p));assert.ok(!p.pending.options.some(o=>o.id==='skip'),'an incomplete rerun cannot establish repair');
});


test('grouped source packages retain bound reports through post-package recovery', async t => {
  const f = await fixture(t, 'autonomous', true);
  const packageFile = implementArtifactJoin(f.dir, 'DEMO-final-package.json');
  const before = await readFile(packageFile);
  const pkg = JSON.parse(before);
  assert.ok(pkg.repos[0].diff_file.startsWith('reports/'));
  await f.edit();
  let prepared = await f.prepare();
  assert.deepEqual(prepared.preview.delta.paths, ['original-test.js']);
  prepared = await assessPostPackage(prepared.journal, f.assessment(prepared));
  await f.answer(prepared);
  const built = await f.build(prepared);
  await approve(f.root, built.state, built.sha256);
  assert.equal((await checkFinalPackage(f.root, built.state)).approved, true);
  assert.deepEqual(await readFile(packageFile), before);
});
