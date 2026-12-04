import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile, readdir, symlink, chmod } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { artifactJoin, artifactOutputJoin } from '../../scripts/lib/artifact-path.mjs';
import { writeReview } from '../../scripts/review-report.mjs';
import { prepareReviewScope } from '../../skills/implement/scripts/review-scope.mjs';
import { approve, checkFinalPackage } from '../../skills/implement/scripts/final-package.mjs';
import { parseState, generateDashboard } from '../../skills/implement/scripts/render-status.mjs';
import { startRevalidation, readRevalidation } from '../../skills/implement/scripts/revalidate.mjs';
import { preparePostPackage, assessPostPackage, answerPostPackage, buildException, checkException, inspectPostPackage, EXCEPTION_DISCLOSURE } from '../../skills/implement/scripts/post-package.mjs';
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:'pipe'}).trim();
const run=(script,...args)=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(new URL(`../../skills/implement/scripts/${script}.mjs`, import.meta.url)),...args],{encoding:'utf8',stdio:'pipe'}));
export async function fixture(t,autonomy='autonomous') {
 const temp=await realpath(process.cwd());
 const repo=path.join(temp,'project space','source'),bare=path.join(temp,'remote.git');await mkdir(repo,{recursive:true});git(temp,'init','--bare',bare);
 git(repo,'init','-b','main');git(repo,'config','user.name','Test');git(repo,'config','user.email','test@example.invalid');
 await mkdir(path.join(repo,'src'));await writeFile(path.join(repo,'src/code.js'),'export const value=1;\n');await writeFile(path.join(repo,'.gitignore'),'make-it-work/\n');
 await mkdir(path.join(repo,'.claude/rules'),{recursive:true});await mkdir(path.join(repo,'.claude/skills/domain-demo'),{recursive:true});
 await writeFile(path.join(repo,'CLAUDE.md'),'# Skill Loading Gate\n');await writeFile(path.join(repo,'.claude/rules/architecture.md'),'# Architecture\n');await writeFile(path.join(repo,'.claude/rules/product.md'),'# Product\n');await writeFile(path.join(repo,'.claude/skills/domain-demo/SKILL.md'),'---\nname: domain-demo\n---\n');
 git(repo,'add','.');git(repo,'commit','-qm','Baseline');git(repo,'remote','add','origin',bare);git(repo,'push','origin','main');git(repo,'switch','-c','DEMO');
 await writeFile(path.join(repo,'src/code.js'),'export const value=2;\n');await writeFile(path.join(repo,'original-test.js'),'// originally reviewed untracked test\n');
 const dir=path.join(repo,'make-it-work/DEMO');await mkdir(dir,{recursive:true});
 const state=path.join(dir,'DEMO-state.md');
 const fields={ticket:'DEMO',handoff_version:'1',controller_version:'1',final_package_version:'1',review_scope_version:'1',status:'In Progress',phase:'review',autonomy,
 start_time:'2026-01-01T10:00:00Z',execution_mode:'inline',inline_pause_mode:'run-straight-through',spec:'make-it-work/DEMO/DEMO-spec.md',spec_hash:'spec',plan:'make-it-work/DEMO/DEMO-plan.md',plan_version:'1',plan_hash:'plan',execution:'passed',review:'not-started',review_cycle:'1',fix_cycle:'0',fix_plan_round_steps:'none',fix_plan_dispatch:'none',replans_used:'0',gate:'full-suite',pause_reason:'none',branch:'DEMO',base:'main',head:git(repo,'rev-parse','HEAD'),worktree_fingerprint:'fingerprint',execute_report:'make-it-work/DEMO/DEMO-execute.md',context_updated:'none',current_activity:'none',real_rows_from:'1',workspace_snapshot:JSON.stringify([{root:repo,branch:'DEMO'}])};
 const markdown=()=>`# Workflow state — DEMO\n\n\`\`\`\n${Object.entries(fields).map(([k,v])=>`${k}: ${v}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | execute | review | Ready |\n`;
 await writeFile(state,markdown());for(const name of ['spec','plan','execute'])await writeFile(path.join(dir,`DEMO-${name}.md`),`# ${name}\n`);
 const target=await prepareReviewScope(repo,state);
 await writeReview(repo,{version:1,ticket:'DEMO',branch:'DEMO',commit:fields.head,working_tree:true,coverage:'Full current delivery scope inspected.',findings:[],repo_roots:{source:repo},
 review_scope:[{repo:'source',base:'main',scope:'branch',paths:['src/code.js','original-test.js']}],validation_notes:['Original reviewer did not rerun tests.'],ui_verification:{status:'not-applicable',note:'No UI change.'},review_target:target.review_target,review_target_sha256:target.sha256,implement:{handoff_version:1,plan_version:1,review_cycle:1,review_scope_version:1}});
 fields.phase='final-approval';fields.review='clean';await writeFile(state,markdown());
 const draft=path.join(dir,'DEMO-final-draft.json');await writeFile(draft,JSON.stringify({commit_message:'DEMO: Add coverage',pr_title:'DEMO: Add coverage',pr_description:'Original implementation.'}));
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

const f=await fixture({after(){}},'autopilot');
const mode=process.argv[2];
if(mode==='unknown')await writeFile(path.join(f.repo,'opaque-policy.bin'),Buffer.from([0,255,1,0,128]));
else await f.edit();
let p=await f.prepare();
if(mode==='skip') {p=await assessPostPackage(p.journal,f.assessment(p,'Medium'));await f.answer(p);}
await mkdir('make-it-work',{recursive:true});
await writeFile('make-it-work/post-package-eval.json',JSON.stringify({repo:f.repo,previous_state:f.state,root:f.root,journal:p.journal,preview_hash:p.preview_hash,assessment_hash:p.assessment_hash},null,2));
