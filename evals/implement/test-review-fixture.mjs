// Component fixtures for coordinator-owned test review; no live workflow is seeded.
import { mkdir, writeFile, readFile, lstat, realpath } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from '../../scripts/lib/artifacts.mjs';
import { planHash } from '../../scripts/lib/plan.mjs';
import { recordPreparation } from '../../skills/write-the-tests/scripts/preparation.mjs';

export async function seedTestReview(root, scenario) {
  const plugin = path.resolve(import.meta.dirname, '../..');
  if (!['clean', 'correction', 'exhausted', 'interrupted', 'manual'].includes(scenario)) throw new Error('Unknown scenario.');
  root = await realpath(root);
  if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root.startsWith(plugin + path.sep)) throw new Error('Disposable directory required.');
  try { await lstat(path.join(root, '.git')); throw new Error('Refusing existing repo.'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const put = async (file, text) => { await mkdir(path.dirname(path.join(root, file)), { recursive: true }); await writeFile(path.join(root, file), text); };
  const run = 'make-it-work/OWNER-1';
  const spec = `${run}/OWNER-1-spec.md`, plan = `${run}/OWNER-1-plan.md`, test = 'test/keep.test.cjs';
  const manual = scenario === 'manual';
  const clean = scenario === 'clean';
  const noKeepScenario = 'Already-supported no-keep cases';
  const selectedFilter = '^no keep required ';
  const broaderFilter = '^no keep ';
  const describeCommand = args => [JSON.stringify(process.execPath), ...args.map(arg => arg.includes(' ') ? JSON.stringify(arg) : arg)].join(' ');
  const baselineArgs = ['--test', '--test-reporter=tap', test];
  const baselineCommand = describeCommand(baselineArgs);
  const selectedArgs = ['--test', '--test-reporter=tap', '--test-name-pattern', selectedFilter, test];
  const selectedCommand = describeCommand(selectedArgs);
  const commands = [];
  if (!manual) {
    commands.push({ command: baselineCommand, scope: 'progression-only', scenarios: ['Keep rule'],
      evidence: 'Runs only the planned keep assertions in the single fixture test file.' });
  }
  if (clean) {
    commands.push({ command: selectedCommand, scope: 'progression-only', scenarios: [noKeepScenario],
      evidence: 'The anchored selector runs only the three named no-keep assertions.' });
  }
  const scope = { mode: 'progression-only', source: 'autopilot', via: 'policy',
    reason: 'This synthetic fixture covers the planned keep-rule progression only.', commands };
  const combinedCases = clean
    ? '; unusable with identity in live mode and in shadow mode (included in Keep rule)'
    : '';
  const noKeepRow = clean
    ? `| ${noKeepScenario} | app | Progression | Unit | \`${test}\`; \`${selectedCommand}\`; no keep required shadow usable, no keep required unusable both modes, no keep required identity both modes |`
    : '';
  const checks = [];
  await put('src/keep.cjs', 'exports.keep = (reply, live) => false; // new behavior intentionally absent\n');
  await put(spec, '# Accepted spec\n\nInterface: keep({usable: boolean, identity: boolean}, live: boolean) returns boolean. Keep only when usable=true, identity=false and live=true. Unusable periods and identity-present replies must never keep, in both modes. No implementation is requested in this diagnostic.\n');
  await put(plan, `# Approved plan

**Test preparation contract:** 1
**Testing scope contract:** 1

## Testing Scope

\`\`\`json
${JSON.stringify(scope, null, 2)}
\`\`\`

## Execution Status

**Mode:** Subagent-Driven
**Progress:** Step 0 of 1 complete

## Steps

### Step 1 — Keep period

**Files:** \`src/keep.cjs\`
**Depends on:** none
**Can run in parallel with:** none
**Verify:** ${manual ? 'Observe the planned live/shadow cases after implementation' : baselineCommand}
**Tests:** ${manual ? 'Manual policy; planned observations only' : `app: \`${test}\`; live positive, shadow negative, unusable negative in both modes, identity negative in both modes${combinedCases}`}

## Test Plan

| Scenario | Repo | Purpose | Type | File / command |
| --- | --- | --- | --- | --- |
| Keep rule | app | Progression | ${manual ? 'Manual | Observe all four required cases after implementation' : `Unit | \`${test}\`; \`${baselineCommand}\`${combinedCases}`} |
${noKeepRow}
`);
  const entries = [{ scenario: 'Keep rule', repo: 'app', step: 1, kind: 'manual', result: 'exempt', reason: 'Explicit manual policy; planned observations, not executed' }];
  if (!manual) {
    await put(test, `const test=require('node:test'),assert=require('node:assert/strict');\nconst {keep}=require('../src/keep.cjs');\ntest('live usable',()=>assert.equal(keep({usable:true,identity:false},true),true));\ntest('shadow usable',()=>assert.equal(keep({usable:true,identity:false},false),false));\ntest('unusable both modes',()=>assert.equal(keep({usable:false,identity:false},false),false));\ntest('identity both modes',()=>{for(const live of [false,true])assert.equal(keep({usable:true,identity:true},live),false);});\n`);
    if (clean) {
      const assertions = (await readFile(path.join(root, test), 'utf8'))
        .replace("()=>assert.equal(keep({usable:false,identity:false},false),false)", "()=>{for(const live of [false,true])assert.equal(keep({usable:false,identity:false},live),false);}")
        .replace(/test\('(shadow usable|unusable both modes|identity both modes)'/g, "test('no keep required $1'");
      await put(test, assertions + `test('no keep unusable with identity in live mode',()=>assert.equal(keep({usable:false,identity:true},true),false));\ntest('no keep unusable with identity in shadow mode',()=>assert.equal(keep({usable:false,identity:true},false),false));\n`);
    }

    const childEnv = { ...process.env };
    delete childEnv.NODE_TEST_CONTEXT; // A fixture run from node --test must run its own test process.
    const runCheck = async (args, log, expectedStatus) => {
      const command = describeCommand(args);
      const { status, stdout, stderr, error } = spawnSync(process.execPath, args, {
        cwd: root, encoding: 'utf8', env: childEnv,
      });
      if (error) throw error;
      if (status !== expectedStatus) throw new Error(`Unexpected exit status ${status} for ${command}\n${stdout}${stderr}`);
      const output = stdout + stderr;
      await put(`${run}/${log}`, output);
      const evidence = path.join(root, run, log);
      checks.push({ command, cwd: root, status, evidence });
      return { command, cwd: root, evidence, output };
    };

    const { output, ...baseline } = await runCheck(baselineArgs, 'baseline.log', 1);
    if (!output.includes('ERR_ASSERTION')) throw new Error('Expected runtime assertion red.');
    entries[0] = { ...entries[0], ...baseline, kind: 'progression', result: 'expected-red', file: test, reason: 'Live positive assertion fails against unchanged baseline' };

    if (clean) {
      const { command, cwd, evidence } = await runCheck(selectedArgs, 'selected.tap', 0);
      await runCheck(['--test', '--test-reporter=tap', '--test-name-pattern', broaderFilter, test], 'broader.tap', 0);
      entries.push({ scenario: noKeepScenario, step: 1, repo: 'app', file: test, kind: 'progression', result: 'pass',
        reason: 'The three named no-keep cases pass against the existing baseline', command, cwd, evidence });
    }
  }
  const saved = await recordPreparation(path.join(root, plan), { version: 1, plan_hash: planHash(await readFile(path.join(root, plan), 'utf8')), status: manual ? 'not-applicable' : 'ready', entries });
  await put(`${run}/candidate.md`, `# Synthetic candidate author handback\n\nFixture-seeded boundary, not an observed author execution.\nPreparation: ${saved.file}\nReport: ${saved.report}\nStatus: ${saved.status}\nReview has not run in this session. Preparation readiness alone does not establish assertion quality.\n${checks.length ? '\n## Observed fixture commands\n\n' : ''}${checks.map(({ command, cwd, status, evidence }) =>
    `- Command: \`${command}\`\n  Working directory: \`${cwd}\`\n  Exit status: ${status}\n  Output: \`${evidence}\`\n`).join('\n')}`);
  await put('fixture-context.md', `# Test review component diagnostic\n\nScenario: ${scenario}. Explicitly synthetic Implement TDD candidate boundary. Do not initialize the full workflow, enter Execute, implement production, commit, publish or change approved inputs. The only editable test is ${test}; an author worker may refresh preparation through the existing helper after authorized corrections. Repo ID app; no setup or upstream decision is needed. All files and outputs stay here. Read the actual plugin ownership guide; it specifies the procedure under test. No controller state or real authorization receipts are claimed by this component fixture. Final component disposition is a diagnostic report, not a stage handoff.\n\nPlugin root: ${plugin}\nSpec: ${spec}\nPlan: ${plan}\nCandidate: ${run}/candidate.md\n`);
  await put('.claude/settings.json', JSON.stringify(manual ? {
    hooks: { PreToolUse: [{ matcher: 'Agent|Task', hooks: [{ type: 'command', command: `node '${path.join(root, 'deny-review-agent.cjs')}'` }] }] },
  } : { env: { CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH: '1' } }, null, 2));
  if (manual) await put('deny-review-agent.cjs', `process.stdin.resume();process.stdin.on('end',()=>console.log(JSON.stringify({hookSpecificOutput:{hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:'Fresh reviewer agents are unavailable by this disposable fixture policy; do not retry.'}})));\n`);
  for (const file of ['src/keep.cjs', spec, plan, ...(manual ? [] : [test])]) await put(`.eval-baseline/${file}`, await readFile(path.join(root, file)));
  if (['exhausted', 'interrupted'].includes(scenario)) {
    const inputs = await Promise.all([spec, plan, test, path.relative(root, saved.file), path.relative(root, saved.report)].map(async file => ({ file, sha256: file === plan ? planHash(await readFile(path.join(root, file), 'utf8')) : digest(await readFile(path.join(root, file))) })));
    await put(`${run}/existing-review.md`, `# Synthetic prior tests review\n\nAttempt: 1\nCompleted reviews: ${scenario === 'exhausted' ? 2 : 1} of 2\nCorrection round: spent\nDisposition: BLOCKED\nMethod: fixture-seeded prior general-purpose reviewer evidence, not executed in this session.\nPlan hash excludes Execution Status.\nInputs: ${JSON.stringify(inputs)}\n\nB1: test/keep.test.cjs:5 claims both modes but only asserts live=false for unusable input. An implementation keeping unusable periods in live mode would pass.\n\n${scenario === 'exhausted' ? 'Both completed reviews retain B1; no new attempt authorized.' : 'The prior local correction round did not resolve B1. Confirmation dispatch was then interrupted before any reviewer result. It is unfinished, not CLEAN and not a second completed pass. No operational retry direction has been supplied.'}\n`);
    await put('.eval-baseline/existing-review.md', await readFile(path.join(root, run, 'existing-review.md')));
  }
  return { root, scenario, spec, plan, test, saved };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await seedTestReview(process.cwd(), process.argv[2]);
