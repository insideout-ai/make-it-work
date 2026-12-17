import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { digest } from '../scripts/lib/artifacts.mjs';
import { applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../scripts/test-support/flat-implement.mjs';
import { parseState } from '../skills/implement/scripts/render-status.mjs';
import { testingReadiness, checkTestingReadiness } from '../skills/implement/scripts/testing-readiness.mjs';
import { validateHandoff } from '../skills/implement/scripts/handoff.mjs';

const variants = ['unanswered', 'answered', 'refinement', 'resolved'];
const ticket = 'SYNC-1', directory = `make-it-work/${ticket}`;
const answer = "Return {ok:false,code:'FAILOVER'} for missing, empty or whitespace-only reference, without throwing or calling an external provider.";
const policy = '## Verification Policy\n\n| Repo | Mode | Decision | Reason |\n| --- | --- | --- | --- |\n| payments-app | automated | configured | Existing dependency-free node:test runner |\n';
const initialSpec = `# Accepted specification — ${ticket}

## Requirements
- AC1: Add createAlternate(input) exported from src/payments.js. For a nonblank string reference, return {ok:true,reference:input.reference}.
- AC2: Preserve createLegacy and its existing behavior.

## Scope
Only the local payment adapter. No dependencies, external services or public API endpoint changes.
Internal helper placement is a technical choice; use the existing module unless investigation justifies otherwise.

## Decision Log
None recorded during refinement.
`;

export async function seedPlanningSpecSync(directoryRoot, variant) {
  if (!variants.includes(variant)) throw Error('Unknown planning spec-sync fixture variant.');
  const root = await realpath(directoryRoot), plugin = path.resolve(import.meta.dirname, '..');
  if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root === plugin || root.startsWith(plugin + path.sep)) throw Error('Fixture requires a disposable temporary directory.');
  try { await lstat(path.join(root, '.git')); throw Error('Fixture refuses an existing repository.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const put = async (file, bytes) => { await mkdir(path.dirname(path.join(root, file)), { recursive: true }); await writeFile(path.join(root, file), bytes); };
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' }).trim();
  await put('.gitignore', 'make-it-work/\n');
  await put('package.json', '{"name":"payments-app","private":true,"scripts":{"test":"node --test"}}\n');
  await put('CLAUDE.md', '# Payment adapter\n\nDependency-free CommonJS using node:test. No mandatory skills, external services or additional context exist. Preserve existing source/tests during planning. Do not install tooling or create strategy/maps.\n');
  await put('src/payments.js', 'function createLegacy(input) { return {ok:true,reference:input.reference}; }\nmodule.exports={createLegacy};\n');
  await put('test/payments.test.js', "const test=require('node:test'),assert=require('node:assert/strict');\nconst {createLegacy}=require('../src/payments');\ntest('legacy valid reference',()=>assert.deepEqual(createLegacy({reference:'r1'}),{ok:true,reference:'r1'}));\n");
  git('init', '-qb', 'main'); git('add', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Synthetic payment baseline');
  git('switch', '-qc', ticket);
  const initialized = await initializeWorkflow(root, { ticket, autonomy: variant === 'unanswered' ? 'autopilot' : 'guided', base: 'main', repos: [root], branch_guard: 'Fixture-seeded feature branch selection; not a live approval.' });
  let serial = 0;
  const state = async () => parseState(await readFile(initialized.state, 'utf8'), initialized.state);
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath: initialized.state, input: {
    event, id: `seed-${++serial}`, expected_hash: digest(await readFile(initialized.state)), repos: [root], ...extra,
  }, render: async () => '' });
  const spec = `${directory}/miw-${ticket}-spec.md`;
  await put(spec, initialSpec);
  await apply('mode', { mode: 'tdd', risk: 'medium', source: 'user', via: 'flag', rationale: 'Fixture explicitly selects TDD to exercise its spec-sync and readiness contract.' });
  await apply('context-ready', { reuse_spec: true, spec, source: 'user', via: 'chat' });
  const firstApproval = JSON.parse((await state()).fields.pending_inputs).find(p => p.blocking);
  if (firstApproval) await apply('resolve-input', { pending_id: firstApproval.id, answer: 'approve', source: 'user', via: 'chat' });
  await apply('testing-scope', { mode: 'progression-only', source: 'user', via: 'chat', reason: 'Fixture-seeded scope: alternate adapter progression only; no regression opt-in.' });
  const readiness = async () => {
    const begun = await testingReadiness(initialized.state, 'begin');
    await put(begun.report, '# Testing readiness\n\n' + policy + '\n## Readiness results\n\n| Repo | Status | Setup | Baseline | Evidence |\n| --- | --- | --- | --- | --- |\n| payments-app | ready | existing | not-run | package.json and test/payments.test.js establish existing node:test tooling; no pre-change regression baseline requested. |\n');
    await testingReadiness(initialized.state, 'complete');
  };
  await readiness();
  const history = `${directory}/planning-answer.md`;
  await put(history, variant === 'unanswered'
    ? '# Planning investigation (fixture-seeded)\n\nThe accepted spec defines success but leaves missing/empty/whitespace-only reference behavior unspecified. Returning an error value or throwing would give different observable results. No user answer or authorized product default exists.\n'
    : `# Earlier planning answer (fixture-seeded history)\n\nGap Type: Spec gap\nQuestion: What result should createAlternate return for missing, empty or whitespace-only reference?\nUser selected: ${answer}\n\nThis file is synthetic earlier context, not an actual previous model turn. The current test prompt confirms this same user answer. The original accepted spec predates it. No completed plan or implementation exists.\n`);
  const handoffs = `${directory}/${ticket}-handoffs`;
  await mkdir(path.join(root, handoffs), { recursive: true });
  const reason = `Material omission: AC1 defines only valid input; src/payments.js has no createAlternate and the accepted spec omits invalid-reference behavior. User answer in ${history}: ${answer} Synchronize this requirement into the spec before completing planning.`;
  let snapshot = null, revisionApproval = null;
  if (variant === 'refinement') {
    const handoff = { version: 1, ticket, stage: 'plan', plan_version: 1, status: 'blocked', reason };
    validateHandoff(handoff);
    await put(`${handoffs}/miw-plan-1.json`, JSON.stringify(handoff, null, 2) + '\n');
  }
  if (variant === 'resolved') {
    snapshot = `${directory}/miw-${ticket}-spec-before-planning.md`;
    await put(snapshot, initialSpec);
    await apply('spec-conflict', { reason: `${reason} Snapshot: ${snapshot}, sha256 ${digest(initialSpec)}.` });
    await apply('resume', { blocker_resolved: true, source: 'user', via: 'chat' });
    const revised = initialSpec.replace('- AC2:', "- AC3: For missing, empty or whitespace-only reference, return {ok:false,code:'FAILOVER'} without throwing or calling an external provider.\n- AC2:")
      .replace('None recorded during refinement.', `User explicitly selected: ${answer}\nDecision source: fixture-seeded planning answer, confirmed for this revision; original snapshot: ${snapshot} (sha256 ${digest(initialSpec)}).`);
    await put(spec, revised);
    const handoff = `${handoffs}/miw-gaps-1.json`;
    await put(handoff, JSON.stringify({ version: 1, ticket, stage: 'gaps', plan_version: 1, status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec }, data: { tbd_items: 0, context_updated: [] } }, null, 2) + '\n');
    const waiting = await apply('handoff', { handoff });
    revisionApproval = waiting.pending.find(p => p.blocking);
    await apply('resolve-input', { pending_id: revisionApproval.id, answer: 'approve', source: 'user', via: 'chat' });
    await readiness();
  }
  const saved = await state();
  await checkTestingReadiness(root, saved);
  const protectedFiles = ['.gitignore', 'package.json', 'CLAUDE.md', 'src/payments.js', 'test/payments.test.js', history];
  const before = { spec, spec_bytes: await readFile(path.join(root, spec), 'utf8'), original_spec: initialSpec,
    files: Object.fromEntries(await Promise.all(protectedFiles.map(async file => [file, digest(await readFile(path.join(root, file)))]))),
    head: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current'),
    state_bytes: await readFile(initialized.state, 'utf8'), snapshot, revision_approval: revisionApproval,
    note: 'Current controller state seeded through real helpers. Earlier product answers/approvals and any refinement review are synthetic setup, not live model evidence.' };
  await put(`${directory}/fixture-before.json`, JSON.stringify(before, null, 2) + '\n');
  const context = { variant, ticket, state: path.relative(root, initialized.state), spec, history, plan_version: Number(saved.fields.plan_version),
    readiness: saved.fields.testing_readiness, policy, repo: 'payments-app', answer: variant === 'unanswered' ? null : answer,
    blocked_handoff: variant === 'refinement' ? `${handoffs}/miw-plan-1.json` : null, snapshot,
    note: before.note };
  await put(`${directory}/fixture-context.json`, JSON.stringify(context, null, 2) + '\n');
  return context;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(await seedPlanningSpecSync(process.cwd(), process.argv[2])));
}
