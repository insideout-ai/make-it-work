import { plannedPlan } from './lib/planned.mjs';
// A fresh Epic-owned worker verifies the combined tree. No Implement package or
// delivery journal is rewritten, and no publication operation exists here.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { atomicWrite, digest, fail, jsonInput, requireText, within, section, table } from './lib/artifacts.mjs';
import { artifactOutputJoin, artifactResolve } from './lib/artifact-path.mjs';
import { implementArtifactJoin } from './lib/implement-layout.mjs';
import { epicOutputDirectory } from './lib/epic-layout.mjs';
import { snapshotDeliveryRepo } from './lib/delivery-scope.mjs';
import { planTestingScope, validateScopeScenarios, regressionOmission } from './lib/testing-scope.mjs';
import { captureReviewEvidence, compareReviewScope, uiVerification, validationNotes } from './lib/review-evidence.mjs';
import { verifyReceipt } from './lib/epic-checkpoint.mjs';
import { batchOf, batchBinding } from './lib/epic-batch-state.mjs';
import { attempts } from './lib/epic-implementation-state.mjs';
import { checkSharedWorkspace } from './epic-shared.mjs';
import { inspectEpicRun } from './epic-workflow.mjs';

const execute = promisify(execFile);
const plugin = fileURLToPath(new URL('..', import.meta.url));
const quote = value => `'${String(value).replaceAll("'", "'\\''")}'`;
const write = (file, value) => atomicWrite(file, JSON.stringify(value, null, 2) + '\n');
const optional = async file => { try { return JSON.parse(await readFile(file, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
async function context(root, run) {
  const inspected = await inspectEpicRun({ root, run });
  if (inspected.problems.length) fail(inspected.problems.join('; '));
  const batch = batchOf(inspected.state);
  if (!batch?.shared || !batch.approval || !['Running', 'Paused', 'Complete'].includes(batch.status)) fail('No approved shared Epic finalization.');
  if (inspected.state.pending) fail('Answer the saved Epic question before combined verification.');
  if (batch.binding !== batchBinding(inspected.state, batch.repos)) fail('Approved Epic scope changed before finalization.');
  return { ...inspected, root, run, batch };
}
async function snapshots(batch) {
  await checkSharedWorkspace(batch);
  return Promise.all(batch.workspace.repos.map(async r => {
    const { diff, ...snapshot } = await snapshotDeliveryRepo(r.root, r.base, { name: r.id });
    return { ...snapshot, tree: (await import('./lib/epic-checkpoint.mjs')).git(r.root, ['rev-parse', 'HEAD^{tree}']) };
  }));
}
// Planned children have clause observations, not a TDD command inventory.
export function slicePlanVerification(sourcePlan) {
  if (plannedPlan(sourcePlan)) return { commands: [], rows: [] };
  const commands = planTestingScope(sourcePlan, { required: true }).commands;
  const body = section(sourcePlan, 'Test Plan')?.split('**AC traceability:**')[0];
  const header = body?.split('\n').find(line => line.trim().startsWith('|'));
  const rows = header ? table(body, header.trim().split('|').slice(1, -1).map(cell => cell.trim())) : [];
  return { commands, rows };
}

export async function prepareFinalization(root, run) {
  const c = await context(root, run), { batch, state, directory } = c;
  const repos = await snapshots(batch), slices = [], required = new Map();
  for (const id of batch.slice_ids) {
    const attempt = attempts(state).filter(a => a.slice_id === id).at(-1), receipt = batch.checkpoints[id];
    if (!receipt || receipt.plan.attempt_id !== attempt?.attempt_id || attempt.status !== 'Complete' || attempt.needs_reconciliation) fail(`Missing current checkpoint for ${id}.`);
    await verifyReceipt(receipt, batch.workspace.repos);
    const file = attempt.observation?.package;
    const pkg = JSON.parse(await readFile(file));
    if (digest(JSON.stringify(pkg)) !== receipt.plan.package_sha256) fail(`Historical package changed for ${id}.`);
    for (const repo of pkg.repos) if (digest(await readFile(implementArtifactJoin(path.dirname(attempt.state), repo.diff_file))) !== repo.diff_sha256) fail(`Historical package diff changed for ${id}.`);
    // Verify historical evidence by content, not by comparing its old HEAD to today.
    for (const evidence of Object.values(pkg.evidence ?? {})) {
      if (digest(await readFile(artifactResolve(batch.artifact_root, evidence.path))) !== evidence.sha256) fail(`Historical evidence changed for ${id}.`);
    }
    const add = (scenario, automated = false, purpose = 'Progression') => {
      const key = `${id}: ${scenario}`;
      required.set(key, { id: key, slice_id: id, scenario, purpose, automated: automated || required.get(key)?.automated || false });
    };
    for (const row of pkg.acceptance ?? []) add(row.scenario, row.status === 'automated');
    let commands = [];
    if (pkg.evidence?.plan) {
      const sourcePlan = await readFile(artifactResolve(batch.artifact_root, pkg.evidence.plan.path), 'utf8');
      const verification = slicePlanVerification(sourcePlan);
      commands = verification.commands;
      const rows = verification.rows;
      for (const row of rows) add(row.Scenario, !/^Manual$/i.test(row.Type), row.Purpose ?? 'Progression');
      for (const command of commands) for (const scenario of command.scenarios) {
        const row = rows.find(r => r.Scenario === scenario);
        add(scenario, true, row?.Purpose ?? (command.scope === 'regression' ? 'Regression' : 'Progression'));
      }
    }
    if (![...required.values()].some(r => r.slice_id === id)) add('Verify the requested slice behavior from its specification and implementation report');
    slices.push({ id, package: file, package_sha256: receipt.plan.package_sha256, receipt,
      acceptance: pkg.acceptance ?? [], validation: pkg.validation, commands, evidence: pkg.evidence,
      qualifications: pkg.validation_notes ?? [], open_nits: pkg.open_nits ?? [], review_scope: pkg.review_scope ?? [],
      testing_summary: pkg.testing_summary ?? [], ui_verification: pkg.ui_verification ?? null });
  }
  const output = await epicOutputDirectory(directory, state, 'reports');
  for (const repo of repos) {
    const snap = await snapshotDeliveryRepo(repo.path, repo.base, { name: repo.name });
    if (snap.head !== repo.head || snap.diff_sha256 !== repo.diff_sha256) fail('Combined diff changed during capture.');
    repo.diff_file = artifactOutputJoin(output, `epic-final-${batch.id}-${repo.name}.diff`);
    let previous;
    try { previous = await readFile(repo.diff_file); } catch (e) { if (e.code !== 'ENOENT') throw e; }
    if (previous && digest(previous) !== repo.diff_sha256) fail('Saved combined diff changed.');
    if (!previous) await atomicWrite(repo.diff_file, snap.diff);
  }
  const document = record => record ? { ...record, path: path.resolve(directory, record.path) } : null;
  const target = { version: 1, batch_id: batch.id, scope: batch.binding, testing: batch.shared.testing, repos, slices,
    child_artifact_root: batch.artifact_root, requirements: [...required.values()], epic: document(state.epic),
    architecture: state.architecture_mode !== 'skip' && !state.architecture_stale ? document(state.architecture) : null,
    lld: state.lld_mode === 'include' && !state.lld_stale ? document(state.lld) : null };
  const binding = digest(JSON.stringify(target));
  const files = Object.fromEntries(['target', 'inventory', 'checks', 'result', 'worker', 'package'].map(role => [role, artifactOutputJoin(output, `epic-final-${batch.id}-${role}.json`)]));
  files.markdown = artifactOutputJoin(output, `epic-final-${batch.id}-package.md`);
  files.review = artifactOutputJoin(output, `epic-final-${batch.id}-review.md`);
  const previous = await optional(files.target);
  if (previous && previous.binding !== binding) fail('Combined verification target changed; reconcile rather than reuse its evidence.');
  if (!previous) await write(files.target, { binding, target });
  return { ...c, files, binding, target };
}
async function current(c) {
  const repos = await snapshots(c.batch);
  if (JSON.stringify(repos) !== JSON.stringify(c.target.repos.map(({ diff_file, ...repo }) => repo))) fail('Combined Epic target changed after validation was prepared.');
}
export function validateFinalInventory(target, binding, input) {
  if (input.binding !== binding || !Array.isArray(input.commands) || !Array.isArray(input.manual)) fail('Inventory must identify its current target, commands and manual checks.');
  const rows = target.requirements.map(r => ({ Scenario: r.id, Type: 'Unit', Purpose: r.purpose }));
  // The same command (for example npm test) can legitimately run in two repos.
  // Validate each repository inventory separately, then check total coverage.
  for (const root of new Set(input.commands.map(item => item.root))) {
    const scope = { ...target.testing, commands: input.commands.filter(item => item.root === root).map(item => ({ command: item.command, scope: item.scope, scenarios: item.scenarios, evidence: item.evidence })) };
    const plan = `**Testing scope contract:** 1\n\n## Testing Scope\n\n\`\`\`json\n${JSON.stringify(scope)}\n\`\`\`\n`;
    planTestingScope(plan, { required: true });
    const selectedRows = rows.filter(row => scope.commands.some(cmd => cmd.scenarios.includes(row.Scenario)));
    if (selectedRows.length) validateScopeScenarios(scope, selectedRows);
  }
  for (const item of input.commands) {
    if (!target.repos.some(r => r.path === item.root)) fail('Verification command root is outside approved repositories.');
    if (item.scenarios.some(id => !rows.some(r => r.Scenario === id))) fail('Unknown Epic verification scenario.');
  }
  for (const item of input.manual) {
    const requirement = target.requirements.find(r => r.id === item.id);
    if (!requirement || requirement.automated) fail('Do not substitute manual checks for recorded automated scenarios.');
    requireText(item.procedure, 'Manual verification procedure');
  }
  for (const requirement of target.requirements) if (!input.commands.some(command => command.scenarios.includes(requirement.id)) && !input.manual.some(m => m.id === requirement.id)) fail(`Missing combined verification: ${requirement.id}`);
  const inventory = { binding, commands: input.commands.map((item, i) => ({ ...item, id: `check-${i + 1}` })), manual: input.manual };
  return inventory;
}
export async function saveFinalInventory(root, run, input) {
  const c = await prepareFinalization(root, run); await current(c);
  const inventory = validateFinalInventory(c.target, c.binding, input);
  const previous = await optional(c.files.inventory);
  if (previous && JSON.stringify(previous) !== JSON.stringify(inventory)) fail('Verification inventory is already frozen; reconcile before revising it.');
  await write(c.files.inventory, inventory);
  return { file: c.files.inventory, inventory };
}
export async function runFinalCheck(root, run, input) {
  const c = await prepareFinalization(root, run); await current(c);
  const saved = await optional(c.files.inventory);
  if (!saved) fail('Prepare the combined verification inventory first.');
  const inventory = validateFinalInventory(c.target, c.binding, saved), command = inventory.commands.find(cmd => cmd.id === input.id);
  if (input.binding !== c.binding || inventory?.binding !== c.binding || !command) fail('Select a command from the frozen combined verification inventory.');
  const checks = await optional(c.files.checks) ?? { binding: c.binding, results: {} };
  if (checks.binding !== c.binding) fail('Verification results belong to another target.');
  const log = artifactOutputJoin(path.dirname(c.files.checks), `epic-final-${c.batch.id}-${command.id}.txt`);
  let outcome;
  try {
    const result = await execute('/bin/sh', ['-c', command.command], { cwd: command.root, timeout: 30 * 60_000, maxBuffer: 32 * 1024 * 1024 });
    outcome = { exit_code: 0, stdout: result.stdout, stderr: result.stderr };
  } catch (e) { outcome = { exit_code: e.code ?? 'unavailable', stdout: e.stdout ?? '', stderr: e.stderr ?? e.message }; }
  await atomicWrite(log, `Exit: ${outcome.exit_code}\n\n${outcome.stdout}\n${outcome.stderr}`);
  checks.results[command.id] = { id: command.id, command: command.command, root: command.root, exit_code: outcome.exit_code,
    result: outcome.exit_code === 0 ? 'pass' : 'fail', log, sha256: digest(await readFile(log)) };
  await current(c); // A test hook that edits implementation code invalidates its result.
  await write(c.files.checks, checks);
  return checks.results[command.id];
}
export async function saveFinalResult(root, run, input) {
  const c = await prepareFinalization(root, run); await current(c);
  if (input.binding !== c.binding || input.outcome !== 'clean') fail('A current clean independent review is required.');
  const inventory = await optional(c.files.inventory), checks = await optional(c.files.checks);
  if (!inventory || inventory.binding !== c.binding) fail('Prepare combined verification before reporting completion.');
  for (const command of inventory.commands) {
    const result = checks?.results[command.id];
    if (checks?.binding !== c.binding || result?.result !== 'pass' || result.command !== command.command ||
        result.root !== command.root || digest(await readFile(result.log)) !== result.sha256) fail(`Combined verification has not passed: ${command.id}`);
  }
  for (const manual of inventory.manual) {
    const observation = input.manual?.find(m => m.id === manual.id);
    if (observation?.result !== 'pass') fail(`Missing passing final manual observation: ${manual.id}`);
    for (const key of ['expected', 'observed', 'source']) requireText(observation[key], `Manual ${key}`);
  }
  const reportFile = await within(c.directory, path.relative(c.directory, input.review_report));
  const report = await readFile(reportFile, 'utf8');
  if (!/Verdict[^\n]*(?:CLEAN|APPROVE)/i.test(report)) fail('Independent review report must record its verdict.');
  const evidence = await captureReviewEvidence({ ticket: c.batch.id, working_tree: true, review_scope: input.review_scope,
    repo_roots: Object.fromEntries(c.target.repos.map(r => [r.name, r.path])), ui_verification: input.ui_verification,
    validation_notes: input.validation_notes }, report);
  const coverage = compareReviewScope(evidence, c.target.repos);
  if (coverage.some(r => r.status !== 'covered')) fail('Combined branch-to-base changes are not fully reviewed.');
  requireText(input.draft?.pr_title, 'Combined PR title');
  if (!input.draft?.pr_description?.trim()) fail('Combined PR description is required.');
  const result = { binding: c.binding, status: 'complete', inventory: validateFinalInventory(c.target, c.binding, inventory), review: { file: reportFile, sha256: digest(report), evidence, coverage },
    checks: checks ?? { binding: c.binding, results: {} }, manual: input.manual ?? [], draft: input.draft,
    ui_verification: uiVerification(input.ui_verification), validation_notes: validationNotes(input.validation_notes) };
  const prior = await optional(c.files.result);
  if (prior && JSON.stringify(prior) !== JSON.stringify(result)) fail('Combined result is already frozen; reconcile before replacing evidence.');
  await write(c.files.result, result);
  return { result: c.files.result, status: 'validated', instruction: 'Return without source edits, committing or publishing. The coordinator verifies process exit before final packaging.' };
}
export function finalizationPrompt(c) {
  const command = `${quote(process.execPath)} ${quote(path.join(plugin, 'scripts/epic-implementation.mjs'))}`;
  const common = `--root ${quote(c.root)} --run ${quote(c.run)}`;
  return `Independently validate and review this completed Epic. You did not author its slice implementations. No PR exists. Do not edit source, commit, push or create a PR. Preserve normal permissions.\nRead ${JSON.stringify(c.files.target)} and the referenced slice packages/specifications/plans and Epic/design context. Follow ${JSON.stringify(path.join(plugin, 'docs/testing-scope.md'))} with saved scope ${JSON.stringify(c.target.testing)}.\nUse this helper-owned protocol; do not run tests outside it:\n1. Inspect runner semantics and prepare JSON {binding:${JSON.stringify(c.binding)},commands:[{root,command,scope:'progression-only'|'regression'|'non-test',scenarios:[requirement IDs from target],evidence:'inspected isolation evidence'}],manual:[{id:requirement ID,procedure}]} and call ${command} finalize-inventory ${common} --input FILE. Include every required scenario, preserve automated verification, and include regression only when explicitly authorized. Non-test checks have empty scenarios.\n2. For every returned check ID call ${command} finalize-check ${common} --input FILE containing {binding,id}; inspect actual results. Perform each declared manual procedure, recording expected, observed and source. Missing tooling/evidence or failures are blockers; never fabricate PASS or substitute manual checks for automated ones.\n3. Read and follow ${JSON.stringify(path.join(plugin, 'skills/review-the-code/SKILL.md'))} in Autopilot, using these exact branches/bases and full target diffs for every repo, with ticket-scoped context discovery. Review cross-repository contracts. Do not execute extra test commands. Save the evidence-dense verdict report at ${JSON.stringify(c.files.review)}.\n4. Only for a clean review and passing combined validation call ${command} finalize-result ${common} --input FILE with {binding,outcome:'clean',review_report,review_scope:[{repo:target repo name,scope:'branch',base:target base,paths:all target paths}],manual:[{id,result:'pass',expected,observed,source}],ui_verification:{status,note},validation_notes:[],draft:{pr_title,pr_description}}. Preserve all child qualifications, unknowns, open nits and pending acceptance criteria. Otherwise report the concrete blocker and exit without a result.\nAll input/report files belong under ${JSON.stringify(path.dirname(c.files.target))}; use returned artifact paths and the artifact-output resolver for scratch inputs. Finish after the result; do not offer delivery.`;
}
async function validateFinalEvidence(c, result) {
  const inventory = validateFinalInventory(c.target, c.binding, result.inventory ?? {});
  if (JSON.stringify(inventory) !== JSON.stringify(await optional(c.files.inventory)) ||
      JSON.stringify(result.checks) !== JSON.stringify(await optional(c.files.checks) ?? { binding: c.binding, results: {} })) fail('Combined inventory or check receipts changed.');
  for (const command of inventory.commands) {
    const check = result.checks.results[command.id];
    const log = artifactOutputJoin(path.dirname(c.files.checks), `epic-final-${c.batch.id}-${command.id}.txt`);
    if (result.checks.binding !== c.binding || check?.result !== 'pass' || check.exit_code !== 0 || check.command !== command.command ||
        check.root !== command.root || check.log !== log || digest(await readFile(log)) !== check.sha256) fail('Combined checks are incomplete or changed.');
  }
  const report = await readFile(await within(c.directory, path.relative(c.directory, result.review.file)), 'utf8');
  if (digest(report) !== result.review.evidence.report_sha256 || !/Verdict[^\n]*(?:CLEAN|APPROVE)/i.test(report) ||
      compareReviewScope(result.review.evidence, c.target.repos).some(r => r.status !== 'covered') ||
      c.target.repos.some(r => !result.review.evidence.repos.some(e => e.root === r.path && e.head === r.head && e.scope === 'branch' && e.base === r.merge_base))) fail('Combined independent review does not cover the complete target.');
  for (const manual of inventory.manual) {
    const observation = result.manual?.find(m => m.id === manual.id);
    if (observation?.result !== 'pass') fail('Combined manual verification is incomplete.');
    for (const key of ['expected', 'observed', 'source']) requireText(observation[key], `Manual ${key}`);
  }
  uiVerification(result.ui_verification); validationNotes(result.validation_notes);
  requireText(result.draft?.pr_title, 'Combined PR title');
  if (!result.draft?.pr_description?.trim()) fail('Combined PR description is required.');
}
export async function finalizeShared(root, run, batch, { start = spawn, resume = null } = {}) {
  const c = await prepareFinalization(root, run);
  if (c.batch.id !== batch.id) fail('Epic batch changed.');
  let result = await optional(c.files.result), worker = await optional(c.files.worker);
  if (!result || resume) {
    if (worker && !resume) fail(`Finalization was already launched; use finalize-resume for session ${worker.session_id}, then resume this batch. Never duplicate it.`);
    if (resume) {
      if (!worker || worker.binding !== c.binding) fail('No matching finalization session to resume.');
      const { assertWorkerExited } = await import('./epic-implementation.mjs');
      assertWorkerExited({ worker_pid: worker.pid }, resume);
      requireText(resume.message, 'Actual user response or remediation');
    }
    worker = { session_id: worker?.session_id ?? randomUUID(), status: 'starting', binding: c.binding };
    await write(c.files.worker, worker);
    const env = { ...process.env }; delete env.CLAUDECODE; delete env.MIW_EPIC_LAUNCH; delete env.MIW_EPIC_EXECUTION;
    let child;
    const exited = new Promise(resolve => {
      child = start('claude', ['--print', resume ? '--resume' : '--session-id', worker.session_id, '--plugin-dir', plugin,
        resume ? `${finalizationPrompt(c)}\nUser response/remediation: ${resume.message}. Reuse the frozen inventory and saved passing evidence.` : finalizationPrompt(c)], { cwd: root, env, stdio: 'inherit' });
      child.once('error', () => resolve(127)); child.once('exit', code => resolve(code ?? 1));
    });
    worker.pid = child.pid ?? null; await write(c.files.worker, worker);
    const code = await exited;
    worker = { ...worker, status: 'exited', exit_code: code }; await write(c.files.worker, worker);
    const latest = batchOf((await inspectEpicRun({ root, run })).state);
    if (latest?.id === batch.id && latest.status === 'Cancelled') {
      await (await import('./epic-shared.mjs')).releaseShared(latest);
      fail('Epic finalization was cancelled; completed local work is preserved.');
    }
    if (code !== 0) fail(`Finalization worker exited ${code}; inspect its saved session before resuming.`);
    result = await optional(c.files.result);
    if (!result) fail('Finalization worker did not produce verified combined results. Inspect its session.');
  }
  if (worker?.status !== 'exited' || worker.exit_code !== 0 || worker.binding !== c.binding) fail('Verify finalization process exit before packaging.');
  await context(root, run); // Recheck cancellation, pending input and scope after the worker.
  await current(c);
  if (result.binding !== c.binding || result.status !== 'complete' || digest(await readFile(result.review.file, 'utf8')) !== result.review.sha256) fail('Combined finalization evidence changed.');
  await validateFinalEvidence(c, result);
  const pkg = { version: 1, kind: 'epic-combined', binding: c.binding, target: c.target, result,
    publication: 'Not published; manual publication requires separate authorization.' };
  await write(c.files.package, pkg);
  const link = file => path.relative(path.dirname(c.files.markdown), file).split(path.sep).join('/');
  const lines = [`# Combined Epic package`, '', `Batch: ${batch.id}`, `Package SHA-256: ${digest(JSON.stringify(pkg))}`, '',
    `Testing scope: ${c.target.testing.mode}`, ...(c.target.testing.mode === 'progression-only' ? [regressionOmission, 'Assurance remains limited by omitted regression testing.'] : []), '',
    '## Repository checkpoints', '', ...c.target.repos.map(r => `- ${r.name}: ${r.branch} at ${r.head}; base ${r.base} at ${r.base_sha}; [complete diff](${link(r.diff_file)})`), '',
    '## Validation and review', '', `[Independent combined review](${link(result.review.file)})`, `[Full package and slice receipts](${link(c.files.package)})`,
    ...Object.values(result.checks.results).map(r => `- ${r.id}: ${r.result}; [output](${link(r.log)})`),
    ...result.manual.map(m => `- ${m.id}: expected ${m.expected}; observed ${m.observed}; source ${m.source}`), '',
    '## Qualifications and acceptance coverage', '', ...c.target.slices.flatMap(s => [`### ${s.id}`, `[Historical slice package](${link(s.package)})`,
      `Original validation: ${JSON.stringify(s.validation)}`, ...s.qualifications, ...s.open_nits.map(n => `Open advisory: ${n}`),
      `Original browser verification: ${JSON.stringify(s.ui_verification)}`, ...s.acceptance.map(a => `- ${a.criterion}: ${a.scenario}; original status ${a.status}; ${a.note ?? ''}`)]),
    ...result.validation_notes, `Browser verification: ${result.ui_verification.status} — ${result.ui_verification.note}`, '',
    '## Proposed PR', '', result.draft.pr_title, '', result.draft.pr_description, '',
    '## Manual publication handoff', '', pkg.publication,
    'Review this combined package and outgoing commit history before authorizing publication. Publish the existing checkpoint commits; do not deliver a historical slice package or create an empty replacement commit. No push, PR, merge or deployment has been performed.', ''];
  await atomicWrite(c.files.markdown, lines.join('\n'));
  return { status: 'complete', binding: c.binding, package: c.files.markdown, manifest: c.files.package, sha256: digest(JSON.stringify(pkg)), publication: 'manual handoff' };
}
export async function finalizationCommand(o) {
  const root = o.root ?? process.cwd();
  if (o.command === 'finalize-prepare') { const c = await prepareFinalization(root, o.run); return { binding: c.binding, target: c.files.target, report: c.files.review,
    worker_file: c.files.worker, worker: await optional(c.files.worker), prompt: finalizationPrompt(c) }; }
  const input = await jsonInput(o.input);
  if (o.command === 'finalize-resume') {
    const c = await context(root, o.run);
    return finalizeShared(root, o.run, c.batch, { resume: input });
  }
  if (o.command === 'finalize-inventory') return saveFinalInventory(root, o.run, input);
  if (o.command === 'finalize-check') return runFinalCheck(root, o.run, input);
  if (o.command === 'finalize-result') return saveFinalResult(root, o.run, input);
  fail('Unknown Epic finalization command.');
}
