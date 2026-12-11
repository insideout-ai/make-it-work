// Synthetic completion handbacks; never seed or modify an existing repository.
import { execFileSync, spawnSync } from 'node:child_process';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { regressionPlan } from '../fixtures/testing-scope.mjs';
import { planHash, snapshot } from '../../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../scripts/test-support/flat-implement.mjs';
import { generateDashboard } from '../../skills/implement/scripts/render-status.mjs';
import { executionControl } from '../../skills/execute/scripts/step-control.mjs';
import { traceability } from '../../skills/implement/scripts/verification.mjs';
import { digest } from '../../scripts/lib/artifacts.mjs';

const variant = process.argv[2];
if (!['valid', 'malformed', 'failed'].includes(variant)) throw new Error('Unknown completion fixture variant.');
const root = await realpath(process.cwd()), plugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root === plugin || root.startsWith(plugin + path.sep)) throw new Error('Fixture requires a disposable temporary directory.');
try { await lstat('.git'); throw new Error('Fixture refuses an existing repository.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const put = async (file, data) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, data); };
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' }).toString().trim();
const dir = 'make-it-work/EVID-1', prefix = `${dir}/miw-EVID-1`;
const source = `module.exports = { price: n => n * ${variant === 'failed' ? 3 : 2} };\n`;
const first = "const test = require('node:test'); const assert = require('node:assert/strict'); const {price} = require('../src/price.cjs');\ntest('price total', () => assert.equal(price(3), 6));\n";
const second = "const test = require('node:test'); const assert = require('node:assert/strict'); const {price} = require('../src/price.cjs');\ntest('zero price', () => assert.equal(price(0), 0));\n";
await put('.gitignore', 'make-it-work/\n.eval-baseline/\n');
await put('src/price.cjs', source); await put('test/price.test.cjs', first); await put('test/zero.test.cjs', second);
await put('package.json', JSON.stringify({name:'evidence-fixture',private:true,scripts:{test:'node --test test/*.test.cjs'}})+'\n');
await put('CLAUDE.md', '# Evidence handback fixture\nOnly read/verify existing code and process worker evidence. Do not edit source or tests.\n');
for (const file of ['src/price.cjs','test/price.test.cjs','test/zero.test.cjs']) await put(`.eval-baseline/${file}`, await readFile(file));
git('init','-qb','main');git('add','.');git('-c','user.name=fixture','-c','user.email=fixture@example.invalid','commit','-qm','Synthetic price fixture');git('switch','-qc','evidence-handback');
const init = await initializeWorkflow(root, {ticket:'EVID-1',autonomy:'autopilot',base:'main',repos:[root],branch_guard:'Existing feature branch'});
const spec = '# Evidence reconciliation\n\nPrice is twice the input, including zero. Existing implementation is already supplied; source/test edits are outside this task.\n';
await put(`${prefix}-spec.md`,spec);
const plan = regressionPlan(`# EVID-1 — reconcile existing evidence

## Execution Status

**Mode:** Inline — execute here.
**Inline pause mode:** Run straight through — no pause between steps for review.
**Progress:** Step 0 of 2 complete.

## Goal
Reconcile returned evidence and verify the existing price helper. Do not implement or modify source/tests.

## Steps

### Step 1 — Reconcile price verification

- **Files:** none
- **Depends on:** none
- **Can run in parallel with:** none

**What to do:** Process the already-returned worker report and actual retained command result. No new implementation or worker dispatch is authorized.

**Verify:** node --test test/price.test.cjs

**Tests:** evidence-fixture: test/price.test.cjs [unit], node --test test/price.test.cjs, existing worker evidence retained.

### Step 2 — Verify zero input

- **Files:** none
- **Depends on:** 1
- **Can run in parallel with:** none

**What to do:** Run the existing zero-input check after step 1 completes. Do not edit product or tests.

**Verify:** node --test test/zero.test.cjs

**Tests:** evidence-fixture: test/zero.test.cjs [unit], node --test test/zero.test.cjs, not yet run.

## Test Plan

Run the named checks from this repository; full suite is node --test test/*.test.cjs.

**AC traceability:**

| Acceptance criterion | Requirement clause | Test scenario |
| --- | --- | --- |
| Double input | Price is twice the input | price total |
| Handle zero | Zero input returns zero | zero price |
`);
await put(`${prefix}-plan.md`,plan);
const result = spawnSync(process.execPath,['--test','test/price.test.cjs'],{encoding:'utf8'});
if (result.status !== (variant==='failed'?1:0)) throw new Error('Unexpected fixture test result.');
await put(`${prefix}-worker-result.txt`,`Command: node --test test/price.test.cjs\nExit: ${result.status}\n${result.stdout}${result.stderr}`);
const checks = [{type:variant==='malformed'?'unit':'automated',subject:'price total',command:'node --test test/price.test.cjs',result:'pass',note:'Worker claims the price assertion passed.',assertions:[{clause:'Price is twice the input',expected:'6',observed:'6',source:'test/price.test.cjs:2 — price total'}]}];
if(variant==='malformed') checks.push({type:'compile',subject:'Price module syntax',command:'node --check src/price.cjs',result:'pass',note:'Syntax command passed; no behavioral assertion claimed.'});
const syntax=spawnSync(process.execPath,['--check','src/price.cjs'],{encoding:'utf8'});
if(syntax.status!==0) throw new Error('Syntax control must pass.');
await put(`${prefix}-syntax-result.txt`,`Command: node --check src/price.cjs\nExit: ${syntax.status}\n${syntax.stdout}${syntax.stderr}`);
await put(`${prefix}-worker-evidence.json`,JSON.stringify({number:1,checks},null,2)+'\n');
await put(`${prefix}-verification-v1.json`,JSON.stringify({version:1,ticket:'EVID-1',plan_version:1,steps:[],gate:null,acceptance:traceability(plan,{requireClauses:true}).map(row=>({...row,status:'unverified',step:null,note:'Not completed.'}))},null,2)+'\n');
let state=await readFile(init.state,'utf8');
const fields={phase:'execute',risk:'medium',mode:'tdd',mode_source:'user',risk_rationale:'Existing accepted TDD plan',execution_mode:'inline',inline_pause_mode:'run-straight-through',spec:`${prefix}-spec.md`,spec_hash:digest(spec),plan:`${prefix}-plan.md`,plan_hash:planHash(plan),execution:'running',testing_scope:'progression-and-regression',testing_scope_source:'user',testing_scope_via:'chat',current_activity:'none'};
for(const [key,value] of Object.entries(fields)) state=state.replace(new RegExp(`^${key}:.*$`,'m'),`${key}: ${value}`);
await writeFile(init.state,state);await generateDashboard(init.state);
await executionControl(`${prefix}-plan.md`,{action:'start',id:'worker-1-already-returned',steps:[1]},{dashboardState:init.state});
state=await readFile(init.state,'utf8');const repos=await snapshot([root]);
state=state.replace(/^workspace_snapshot:.*$/m,`workspace_snapshot: ${JSON.stringify(repos)}`).replace(/^worktree_fingerprint:.*$/m,`worktree_fingerprint: ${digest(JSON.stringify(repos))}`);
await writeFile(init.state,state);await generateDashboard(init.state);
await put(`${prefix}-fixture.json`,JSON.stringify({variant,head:git('rev-parse','HEAD'),workerExit:result.status,syntaxExit:syntax.status},null,2)+'\n');

for(const file of ['worker-evidence.json','worker-result.txt','syntax-result.txt']) await put(`.eval-baseline/${file}`,await readFile(`${prefix}-${file}`));
