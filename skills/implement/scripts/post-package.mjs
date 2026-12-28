import { implementArtifactJoin, implementOutputPath, implementRunFor } from '../../../scripts/lib/implement-layout.mjs';
// Explicit, snapshot-bound post-package exceptions. No validation command is run here.
import { execFileSync } from 'node:child_process';
import { lstat, realpath, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { artifactOutputJoin, artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { atomicWrite, digest, fail, withLock } from '../../../scripts/lib/artifacts.mjs';
import { snapshotDeliveryRepo, SENSITIVE_PATH } from '../../../scripts/lib/delivery-scope.mjs';
import { summarizeAssurance } from './assurance-summary.mjs';
import { fullDeliveryScope } from './delivery-full-tree.mjs';
import { runDirectory, assertRunState } from './artifact-layout.mjs';
import { parseState } from './render-status.mjs';

export const EXCEPTION_DISCLOSURE = 'Limited assurance — post-review edits not revalidated or independently reviewed.';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hash = value => digest(JSON.stringify(value));
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 100 * 1024 * 1024 });
const text = (root, ...args) => git(root, ...args).toString('utf8').trim();
const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const local = (j, name) => artifactOutputJoin(j.root, 'make-it-work', j.ticket, name);
const journalPath = j => local(j, 'revalidation.json');
const packagePaths = j => ({ json: local(j, `${j.ticket}-final-package.json`), md: local(j, `${j.ticket}-final-package.md`), approval: local(j, `${j.ticket}-final-approval.json`), state: local(j, `${j.ticket}-state.md`) });
const save = j => atomicWrite(journalPath(j), JSON.stringify(j, null, 2) + '\n');
const nonempty = value => typeof value === 'string' && !!value.trim();

async function bytes(file) {
  // Artifact symlinks cannot turn a bound historical path into another private file.
  if ((await realpath(file)) !== file || !(await lstat(file)).isFile()) fail('Recovery evidence must remain a regular file at its bound path.');
  return readFile(file);
}
async function localEvidence(root, ticket, item) {
  if (!item || !nonempty(item.path) || path.isAbsolute(item.path)) fail('Invalid historical evidence path.');
  const file = artifactResolve(root, item.path);
  const directory = runDirectory(root, ticket);
  if (!file.startsWith(directory + path.sep) || item.path.includes('..') || ![directory, path.join(directory, 'artifacts'), path.join(directory, 'reports')].includes(path.dirname(file)) || !(await realpath(file)).startsWith((await realpath(directory)) + path.sep)) fail('Historical evidence must belong to its recorded run.');
  const data = await bytes(file);
  if (digest(data) !== item.sha256) fail('Historical evidence changed.');
  return data;
}

async function historical(p) {
  const file = implementArtifactJoin(runDirectory(p.root, p.f.ticket), `${p.f.ticket}-final-package.json`);
  const raw = await bytes(file), pkg = JSON.parse(raw);
  if (p.f.final_package_version !== '1' || pkg.version !== 1 || pkg.ticket !== p.f.ticket || pkg.repos?.length !== 1 ||
      pkg.review?.status !== 'clean' || !pkg.evidence?.review || !pkg.evidence?.review_scope ||
      pkg.repos[0].path !== p.repo.root || pkg.repos[0].branch !== p.f.branch || pkg.repos[0].base !== p.f.base ||
      !Array.isArray(pkg.review_scope) || pkg.review_scope.length !== 1 || pkg.review_scope[0].status !== 'covered') {
    fail('A trustworthy, fully reviewed original package is required; use ordinary revalidation.');
  }
  const files = [{ path: path.relative(p.root, p.file), sha256: digest(await bytes(p.file)) }, { path: path.relative(p.root, file), sha256: digest(raw) }];
  const items = [...Object.values(pkg.evidence), { path: pkg.draft_path, sha256: pkg.draft_sha256 }];
  for (const item of items) { await localEvidence(p.root, pkg.ticket, item); files.push(item); }
  const evidence = JSON.parse((await localEvidence(p.root, pkg.ticket, pkg.evidence.review_scope)).toString());
  if (evidence.report_sha256 !== pkg.evidence.review.sha256 || !evidence.delivery_target ||
      !items.some(item => item.path === evidence.delivery_target.path && item.sha256 === evidence.delivery_target.sha256)) fail('Original review target provenance is unavailable.');
  const frozen = JSON.parse((await localEvidence(p.root, pkg.ticket, { path: evidence.delivery_target.path, sha256: evidence.delivery_target.sha256 })).toString());
  const keys = ['name','path','base','base_sha','comparison_base_sha','merge_base','branch','head','paths','diff_sha256'];
  if (frozen.repos?.length !== 1 || keys.some(key => !same(frozen.repos[0][key], pkg.repos[0][key])) ||
      evidence.repos?.length !== 1 || evidence.repos[0].scope !== 'branch' || evidence.repos[0].root !== p.repo.root ||
      pkg.repos[0].paths.some(file => !evidence.repos[0].paths.some(row => row.path === file && /^[a-f0-9]{64}$/.test(row.diff_sha256)))) fail('Original review does not bind the full saved package.');
  const oldRepo = pkg.repos[0];
  if (typeof oldRepo.diff_file !== 'string' || !/^(?:reports\/)?[A-Za-z0-9._-]+\.diff$/.test(oldRepo.diff_file)) fail('Invalid original diff path.');
  const diffPath = implementArtifactJoin(runDirectory(p.root, pkg.ticket), oldRepo.diff_file);
  const diff = await bytes(diffPath);
  if (digest(diff) !== oldRepo.diff_sha256) fail('Original package diff changed.');
  files.push({ path: path.relative(p.root, diffPath), sha256: digest(diff) });
  const markdown = implementArtifactJoin(runDirectory(p.root, pkg.ticket), `${pkg.ticket}-final-package.md`);
  if (!(await import('./final-package.mjs')).packageMarkdownMatches((await bytes(markdown)).toString(), pkg)) fail('Original package presentation does not match its manifest; use ordinary revalidation.');
  for (const item of pkg.command_facts?.files ?? []) if (item.sha256) { await localEvidence(p.root,pkg.ticket,item); files.push(item); }
  files.push({ path: path.relative(p.root, markdown), sha256: digest(await bytes(markdown)) });
  if (p.f.autonomy === 'guided') {
    const approval = implementArtifactJoin(runDirectory(p.root, pkg.ticket), `${pkg.ticket}-final-approval.json`);
    const data = await bytes(approval), stamp = JSON.parse(data);
    if (stamp.version !== 1 || stamp.ticket !== pkg.ticket || stamp.package_sha256 !== hash(pkg)) fail('Original package approval does not match.');
    files.push({ path: path.relative(p.root, approval), sha256: digest(data) });
  }
  return { pkg, diff, binding: { root: p.root, state: p.file, package: path.relative(p.root, file), package_sha256: hash(pkg), files } };
}

async function unstarted(root, ticket, allowOwnLock = false) {
  const dir = runDirectory(root, ticket);
  if (!allowOwnLock) {
    try { await lstat(implementArtifactJoin(dir, `${ticket}-delivery.lock`)); fail('Delivery is locked; preserve its recovery route.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  try {
    const progress = JSON.parse(await readFile(implementArtifactJoin(dir, `${ticket}-delivery-progress.json`), 'utf8'));
    if (progress.version !== 1 || !progress.repos || Array.isArray(progress.repos) ||
        !['offered', 'awaiting-approval', 'declined', 'failed'].includes(progress.status) || Object.keys(progress.repos).length || progress.started_at) fail('Post-package recovery requires delivery not yet started.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function captures(p, j, pkg, source) {
  const historicalRecords = new Set((pkg.command_facts?.files ?? []).map(item => item.sha256));
  const files = [], records = [];
  for (const root of [...new Set([p.root, j.root])]) {
    const dir = path.dirname(implementOutputPath(runDirectory(root, p.f.ticket), 'capture.json', 'reports'));
    for (const name of (await readdir(dir)).filter(n => /^(?:miw-)?command-capture-.*\.json$/.test(n)).sort()) {
      const file = path.join(dir, name), raw = await bytes(file), sha256 = digest(raw);
      files.push({ root, path: path.relative(root, file), sha256 });
      if (historicalRecords.has(sha256)) continue;
      let record;
      try { record = JSON.parse(raw); } catch { records.push({ sha256, record: null }); continue; }
      let intact = record.version === 1 && record.ticket === p.f.ticket && record.status === 'finished' && record.capture_complete === true &&
        record.repo?.root === p.repo.root && record.streams?.stdout && record.streams?.stderr;
      for (const stream of Object.values(record.streams ?? {})) {
        const data = await localEvidence(root, p.f.ticket, stream);
        files.push({ root, path: stream.path, sha256: digest(data) });
        intact &&= stream.complete === true;
      }
      records.push({ sha256, record, intact });
    }
  }
  const failures = [];
  for (const item of records.filter(item => !item.intact || item.record?.process?.result !== 'pass')) {
    const failed = item.record;
    // A real, intact rerun of the same command on the current tree can establish repair.
    const repaired = failed?.command && records.some(({ record, intact }) => intact && record?.process?.result === 'pass' &&
      Date.parse(record.registered_at) > Date.parse(failed.registered_at) &&
      record.source_unchanged === true && record.before?.head === source.head && record.before?.fingerprint === source.fingerprint &&
      record.repo?.root === p.repo.root && same(record.command, failed.command) && record.cwd === failed.cwd);
    if (!repaired) failures.push(`Additional captured validation ${item.sha256.slice(0, 12)} is failed, unavailable or incomplete.`);
  }
  return { files, failures };
}

async function current(p, j) {
  const { checkoutEvidence, noOtherRun } = await import('./revalidate.mjs');
  await noOtherRun(p, j.root);
  await unstarted(p.root, p.f.ticket);
  const evidence = await checkoutEvidence(p), old = await historical(p), repo = old.pkg.repos[0];
  if (evidence.snapshot.head !== repo.head || evidence.base_sha !== repo.base_sha ||
      (!repo.comparison_base_sha && evidence.local_base_sha !== repo.base_sha)) fail('Post-package recovery requires unchanged HEAD and base; use ordinary revalidation.');
  const candidate = await snapshotDeliveryRepo(p.repo.root, repo.base, { name: repo.name, comparison_base_sha: repo.comparison_base_sha });
  if (candidate.paths.some(file => SENSITIVE_PATH.test(file))) fail('Sensitive paths retain the existing manual-delivery restriction.');
  const oldTree = (await fullDeliveryScope(repo, old.diff)).scope.reviewed_tree;
  const tree = (await fullDeliveryScope(candidate, candidate.diff)).scope.reviewed_tree;
  const delta = git(p.repo.root, 'diff', '--binary', '--no-ext-diff', '--no-textconv', '--no-renames', oldTree, tree, '--', '.', ':(exclude)make-it-work');
  const paths = git(p.repo.root, 'diff', '--name-only', '--no-renames', '-z', oldTree, tree, '--', '.', ':(exclude)make-it-work').toString().split('\0').filter(Boolean).sort();
  return { preview: { previous_run_id: p.f.start_time, previous_state: p.file, artifact_root: j.root, repo: p.repo, ...evidence,
    original: old.binding, candidate: (({ diff, ...data }) => data)(candidate), reviewed_tree: oldTree, current_tree: tree,
    delta: { sha256: digest(delta), paths }, captures: await captures(p, j, old.pkg, evidence.snapshot) }, delta, old, candidate };
}

export async function readPostPackage(file) {
  file = await realpath(artifactResolve(file));
  const j = JSON.parse(await bytes(file));
  if (j.version !== 2 || j.intent !== 'post-package' || !nonempty(j.id) ||
      !['awaiting-assessment', 'awaiting-answer', 'approved', 'starting', 'started', 'stopped', 'skip-approved', 'packaged'].includes(j.status) ||
      !path.isAbsolute(j.root ?? '') || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(j.ticket ?? '') ||
      file !== journalPath(j) || !Array.isArray(j.decisions) || !j.preview || j.preview_hash !== hash(j.preview) ||
      j.preview.artifact_root !== j.root || j.preview.previous_state !== j.previous_state || !same(j.repo, j.preview.repo)) fail('Invalid post-package journal.');
  const { readSessionWorkspace } = await import('../../../scripts/lib/session-workspace.mjs');
  const session = await readSessionWorkspace(j.root);
  if (session?.version !== 4 || session.previous_state !== j.previous_state || session.previous_run_id !== j.previous_run_id ||
      !same(session.repositories, [j.repo]) || session.ticket !== j.ticket) fail('Post-package session binding changed.');
  if (j.assessment) {
    if (j.assessment_hash !== hash(j.assessment) || j.assessment.preview_hash !== j.preview_hash) fail('Post-package assessment binding changed.');
    validateAssessment(j, j.assessment);
  }
  if (['approved', 'starting', 'started', 'skip-approved', 'packaged'].includes(j.status)) {
    const approval = j.approval;
    if (!j.assessment || approval?.source !== 'user' || !['chat', 'question'].includes(approval.via) ||
        approval.preview_hash !== j.preview_hash || approval.assessment_hash !== j.assessment_hash ||
        !j.decisions.some(d => same(d, approval)) ||
        !(['approved', 'starting', 'started'].includes(j.status) ? approval.answer === 'start' : approval.answer === 'skip' && canSkip(j))) fail('Post-package decision is missing or stale.');
  }
  return j;
}
function present(j) {
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const command = action => `node ${quote(fileURLToPath(new URL('./revalidate.mjs', import.meta.url)))} ${action} --journal ${quote(journalPath(j))}`;
  return { journal: journalPath(j), status: j.status, preview: j.preview, preview_hash: j.preview_hash, assessment: j.assessment ?? null,
    assessment_hash: j.assessment_hash ?? null, recommendation: j.assessment ? recommendation(j) : null, pending: j.pending ?? null,
    commands: { start: command('start'), inspect: command('inspect') },
    delta_file: local(j, 'post-package.diff'), disclosure: EXCEPTION_DISCLOSURE };
}
async function fresh(j) {
  const { previous } = await import('./revalidate.mjs');
  const p = await previous(j.previous_state), value = await current(p, j);
  if (digest(await bytes(local(j, 'post-package.diff'))) !== j.preview.delta.sha256) fail('Displayed post-package delta changed; prepare it again before approval.');
  if (!same(value.preview, j.preview)) fail('Recovery content or evidence changed; prepare again, reassess and obtain fresh consent.');
  return value;
}

export async function preparePostPackage(root, previousState) {
  const { previous, prepareRevalidation } = await import('./revalidate.mjs');
  const p = await previous(previousState);
  let j;
  try { j = await readPostPackage(artifactOutputJoin(root, 'make-it-work', p.f.ticket, 'revalidation.json')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (!j) {
    await prepareRevalidation(root, previousState);
    j = JSON.parse(await readFile(artifactOutputJoin(root, 'make-it-work', p.f.ticket, 'revalidation.json'), 'utf8'));
    Object.assign(j, { version: 2, intent: 'post-package', created_at: new Date().toISOString() });
  }
  if (j.previous_state !== p.file) fail('Recovery destination belongs to another original run.');
  if (['starting', 'started', 'stopped'].includes(j.status)) fail('Use the saved run/stop; do not replace this recovery.');
  await unstarted(j.root, j.ticket);
  const value = await current(p, j);
  if (!same(j.preview, value.preview)) {
    Object.assign(j, { status: 'awaiting-assessment', preview: value.preview, preview_hash: hash(value.preview), assessment: null, assessment_hash: null, approval: null, pending: null });
  }
  await atomicWrite(local(j, 'post-package.diff'), value.delta);
  await save(j);
  if (!value.preview.delta.paths.length) return { unchanged: true, previous_state: p.file, instruction: 'Use the existing package if its ordinary current-package check succeeds.' };
  return present(j);
}

function validateAssessment(j, a) {
  if (!['Low', 'Medium', 'High', 'Unknown'].includes(a.risk) || !nonempty(a.rationale) ||
      typeof a.behavior_unchanged !== 'boolean' || !Array.isArray(a.paths) ||
      !Array.isArray(a.limitations) || !Array.isArray(a.known_failures) ||
      !['complete', 'partial', 'unavailable'].includes(a.completeness) ||
      !nonempty(a.dependencies) || !nonempty(a.verification) ||
      !a.project_requirements || typeof a.project_requirements.skip_permitted !== 'boolean' || !nonempty(a.project_requirements.evidence)) fail('Delta assessment requires path evidence, dependencies, verification, project requirements, risk and limitations.');
  if (a.paths.length !== j.preview.delta.paths.length || j.preview.delta.paths.some(file => a.paths.filter(row => row.file === file && nonempty(row.evidence) && ['assessed', 'unsupported'].includes(row.status)).length !== 1)) fail('Assess every delta path exactly once.');
  if (a.risk !== 'Unknown' && (a.completeness !== 'complete' || a.paths.some(row => row.status !== 'assessed'))) fail('Incomplete impact must be Unknown; numerical metrics are not required.');
}
const canSkip = j => j.assessment && j.assessment.risk !== 'Unknown' && j.assessment.completeness === 'complete' && j.assessment.project_requirements.skip_permitted &&
  !j.assessment.known_failures.length && !j.preview.captures.failures.length;
const recommendation = j => canSkip(j) && j.assessment.risk === 'Low' && j.assessment.behavior_unchanged ? 'skip' : 'start';
function question(j) {
  return { id: `post-package-${hash([j.preview_hash, j.assessment_hash])}`, header: 'Post-package changes',
    question: `Risk: ${j.assessment.risk}. ${j.assessment.rationale} ${EXCEPTION_DISCLOSURE} Choose whether to revalidate.`,
    options: [{ id: 'start', label: `Revalidate${recommendation(j) === 'start' ? ' (Recommended)' : ''}`, description: 'Use the existing same-conversation validation and independent review route.' },
      ...(canSkip(j) ? [{ id: 'skip', label: `Skip revalidation${recommendation(j) === 'skip' ? ' (Recommended)' : ''}`, description: 'Accept no new checks or independent review for these exact edits; fresh package and delivery approvals still required.' }] : []),
      { id: 'stop', label: 'Stop', description: 'Keep everything local; do not create or deliver an exception package.' }].sort((a,b) => Number(b.id === recommendation(j)) - Number(a.id === recommendation(j))) };
}
export async function assessPostPackage(file, input) {
  return withLock(file, async () => {
    const j = await readPostPackage(file); await unstarted(j.root, j.ticket); await fresh(j);
    if (!['awaiting-assessment', 'awaiting-answer'].includes(j.status)) fail('Prepare a fresh assessment before changing the saved decision.');
    if (input.preview_hash !== j.preview_hash) fail('Assessment must identify the exact preview.');
    validateAssessment(j, input);
    j.assessment = input; j.assessment_hash = hash(input); j.approval = null; j.status = 'awaiting-answer'; j.pending = question(j);
    await save(j); return present(j);
  });
}
export async function answerPostPackage(file, input) {
  return withLock(file, async () => {
    const j = await readPostPackage(file); await unstarted(j.root, j.ticket); await fresh(j);
    if (!j.assessment) fail('Assess the complete delta before asking for a decision.');
    if (input.source !== 'user' || !['chat', 'question'].includes(input.via) || input.preview_hash !== j.preview_hash || input.assessment_hash !== j.assessment_hash ||
        input.pending_id !== question(j).id || !['start', 'skip', 'stop'].includes(input.answer)) fail('Record an explicit user decision for the exact preview and assessment.');
    if (input.answer === 'skip' && !canSkip(j)) fail('Skip is unavailable for unknown impact, mandatory checks or known failures.');
    if (j.approval && Object.entries(input).every(([key, value]) => same(j.approval[key], value))) return present(j);
    if (j.status !== 'awaiting-answer') fail('Resolve the saved pending recovery question.');
    const decision = { ...input, at: new Date().toISOString() };
    j.decisions.push(decision); j.pending = null; j.status = input.answer === 'skip' ? 'skip-approved' : input.answer === 'start' ? 'approved' : 'stopped';
    j.approval = input.answer === 'stop' ? null : decision;
    await save(j); return present(j);
  });
}
export async function inspectPostPackage(file) { const j = await readPostPackage(file); await fresh(j); return { ...present(j), delta: (await bytes(local(j, 'post-package.diff'))).toString('utf8') }; }

function exceptionMarkdown(pkg, { purpose = true } = {}) {
  return `# Post-package exception — ${pkg.ticket}\n\n**${EXCEPTION_DISCLOSURE}**\n\n${purpose ? 'This report describes changes made after the original final review. Use the changes and limitations below to decide whether to approve this exact candidate in the workflow conversation.\n\n' : ''}Risk: ${pkg.recovery.assessment.risk}. ${pkg.recovery.assessment.rationale}\n\nThe original test, coverage and review results are historical and do not certify the current candidate.\n\n${pkg.validation_notes.map(n => `- ${n}`).join('\n')}\n\n## Changes since the reviewed package\n\n${pkg.recovery.delta.paths.map(n => `- ${JSON.stringify(n)}`).join('\n')}\n\n## Delivery text\n\nCommit:\n\n${pkg.draft.commit_message}\n\nPR title: ${pkg.draft.pr_title}\n\n${pkg.draft.pr_description}\n\nApproval covers this exact candidate and these qualifications. Delivery requires separate approval.\n`;
}
export function exceptionMarkdownMatches(markdown, pkg) {
  if (pkg.presentation_version !== undefined && pkg.presentation_version !== 1) return false;
  return markdown === exceptionMarkdown(pkg) || pkg.presentation_version === undefined && markdown === exceptionMarkdown(pkg, { purpose: false });
}

function deliveryState(j) {
  const fields = { ticket: j.ticket, artifact_naming_version: '1', final_package_version: '1', post_package_exception_version: '1',
    post_package_journal: path.relative(j.root, journalPath(j)), status: 'Complete', phase: 'complete', autonomy: j.autonomy,
    start_time: j.created_at, execution_mode: 'none', inline_pause_mode: 'none', spec: 'none', spec_hash: 'none', plan: 'none', plan_version: '1', plan_hash: 'none',
    execution: 'not-started', review: 'not-started', review_cycle: '0', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none', replans_used: '0', gate: 'none',
    pause_reason: 'none', branch: j.preview.snapshot.branch, base: j.preview.base, head: j.preview.snapshot.head,
    worktree_fingerprint: j.preview.snapshot.fingerprint, execute_report: 'none', context_updated: 'none', current_activity: 'none', real_rows_from: '1' };
  return `# Workflow state — ${j.ticket} (delivery-only exception)\n\n\`\`\`\n${Object.entries(fields).map(([k,v]) => `${k}: ${v}`).join('\n')}\n\`\`\`\n\nThis is a delivery record, not a newly completed implementation. ${EXCEPTION_DISCLOSURE}\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nOriginal results remain historical.\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | ${j.created_at} | complete | complete | ${EXCEPTION_DISCLOSURE} |\n`;
}
function intactDeliveryState(text, state, j) {
  const original = deliveryState(j);
  if (!text.startsWith(original)) return false;
  const added = text.slice(original.length).trimEnd().split('\n').filter(Boolean);
  return added.every(line => /^\| [0-9]+ \|/.test(line)) && state.audit.length === added.length + 1 &&
    state.audit.slice(1).every(row => row.from === 'complete' && row.to === 'complete' && row.decision?.resume === 'transparent');
}
export async function buildException(file, draftFile) {
  return withLock(file, async () => {
    const j = await readPostPackage(file); await unstarted(j.root, j.ticket);
    if (!['skip-approved', 'packaged'].includes(j.status)) fail('Approve skipping revalidation for this exact assessment first.');
    const value = await fresh(j), target = packagePaths(j);
    const draftPath = artifactResolve(draftFile);
    if (path.dirname(draftPath) !== runDirectory(j.root, j.ticket)) fail('Exception draft must be a local recovery artifact.');
    const draft = JSON.parse(await bytes(draftPath));
    if (Object.keys(draft).some(k => !['commit_message','pr_title','pr_description'].includes(k)) || ['commit_message','pr_title','pr_description'].some(k => !nonempty(draft[k]))) fail('Provide complete scope-accurate delivery text.');
    const historicalNotes = [`Historical source assurance: ${summarizeAssurance(value.old.pkg).text}`, ...(value.old.pkg.validation_notes ?? []), ...(value.old.pkg.known_regressions ?? []).map(n => `Historical known regression: ${n}`), ...(value.old.pkg.open_nits ?? []).map(n => `Historical open review nit: ${n}`)];
    const validation_notes = [EXCEPTION_DISCLOSURE, 'Original validation, coverage, acceptance and review results apply to the original package only.', ...historicalNotes,
      ...j.assessment.limitations.map(n => `Delta assessment limitation: ${n}`)];
    draft.pr_description += `\n\n## Post-package assurance\n\n${validation_notes.join('\n\n')}\n\nAssessed risk: ${j.assessment.risk}. ${j.assessment.rationale}`;
    const receipt = local(j, 'post-package-exception.json');
    const recovery = { version: 1, journal: path.relative(j.root, file), preview_hash: j.preview_hash, assessment_hash: j.assessment_hash,
      original: j.preview.original, delta: j.preview.delta, assessment: j.assessment, approval: j.approval };
    await atomicWrite(receipt, JSON.stringify(recovery, null, 2) + '\n');
    const diff_file = `${j.ticket}-exception.diff`;
    const pkg = { version: 2, exception_version: 1, assurance_version: 1, presentation_version: 1, ticket: j.ticket,
      draft_path: path.relative(j.root, draftPath), draft_sha256: digest(await bytes(draftPath)), draft,
      evidence: { exception: { path: path.relative(j.root, receipt), sha256: digest(await bytes(receipt)) }, delta: { path: path.relative(j.root,local(j,'post-package.diff')), sha256:j.preview.delta.sha256 } },
      recovery, repos: [{ ...j.preview.candidate, diff_file }], review: { status: 'waived', cycle: 0 },
      review_scope: [{ repo: j.preview.candidate.name, status: 'unknown', uncovered_paths: j.preview.candidate.paths }], ui_verification: { status: 'pending', note: 'Post-review edits were not independently verified.' },
      validation: { mode: 'post-package-exception', result: 'not-run' }, validation_notes,
      known_regressions: value.old.pkg.known_regressions ?? [], open_nits: value.old.pkg.open_nits ?? [], decided_findings: value.old.pkg.decided_findings ?? [] };
    // Preserve superseded exception outputs by content identity before rebuilding.
    for (const name of [target.json, target.md, target.approval]) {
      try { const old = await bytes(name); await atomicWrite(local(j, `history-${digest(old)}-${path.basename(name)}`), old); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    await atomicWrite(implementArtifactJoin(runDirectory(j.root,j.ticket), diff_file), value.candidate.diff);
    await atomicWrite(target.md, exceptionMarkdown(pkg)); await atomicWrite(target.json, JSON.stringify(pkg, null, 2) + '\n');
    await atomicWrite(target.state, deliveryState(j));
    j.status = 'packaged'; await save(j);
    await generateExceptionDashboard(target.state);
    return { state: target.state, package: target.md, json: target.json, sha256: hash(pkg), requires_approval: true, disclosure: EXCEPTION_DISCLOSURE };
  });
}

// Integrity-only checking continues after the approved delivery creates its own commit.
export async function checkException(root, statePath, requireApproval = true, { currentSource = true, allowOwnLock = false } = {}) {
  const stateText = (await bytes(statePath)).toString();
  const state = parseState(stateText, statePath), f = state.fields;
  assertRunState(root, statePath, f.ticket);
  const file = implementArtifactJoin(root, f.post_package_journal ?? 'missing');
  if (path.dirname(file) !== runDirectory(root, f.ticket)) fail('Invalid exception journal location.');
  const j = await readPostPackage(file), target = packagePaths(j);
  if (j.root !== root || j.ticket !== f.ticket || statePath !== target.state || !intactDeliveryState(stateText,state,j) || j.status !== 'packaged') fail('Exception delivery record changed.');
  const pkg = JSON.parse(await bytes(target.json));
  if (pkg.version !== 2 || pkg.exception_version !== 1 || !same(pkg.recovery, JSON.parse((await bytes(local(j,'post-package-exception.json'))).toString())) ||
      pkg.recovery.preview_hash !== j.preview_hash || pkg.recovery.assessment_hash !== j.assessment_hash || !same(pkg.recovery.approval,j.approval) ||
      !same(pkg.recovery.original,j.preview.original) || !same(pkg.recovery.assessment,j.assessment) || !same(pkg.recovery.delta,j.preview.delta) ||
      pkg.ticket !== j.ticket || pkg.review.status !== 'waived' || pkg.validation.result !== 'not-run' ||
      !same(pkg.repos,[{...j.preview.candidate,diff_file:`${j.ticket}-exception.diff`}]) ||
      !pkg.validation_notes.includes(EXCEPTION_DISCLOSURE) || !pkg.draft.pr_description.includes(EXCEPTION_DISCLOSURE)) fail('Invalid exception package or waived assurance.');
  const originalPkg = JSON.parse((await bytes(artifactResolve(j.preview.original.root,j.preview.original.package))).toString());
  const originalNotes = [`Historical source assurance: ${summarizeAssurance(originalPkg).text}`, ...(originalPkg.validation_notes ?? []),
    ...(originalPkg.known_regressions ?? []).map(n => `Historical known regression: ${n}`), ...(originalPkg.open_nits ?? []).map(n => `Historical open review nit: ${n}`)];
  if (originalNotes.some(n => !pkg.validation_notes.includes(n) || !pkg.draft.pr_description.includes(n)) ||
      !same(pkg.known_regressions, originalPkg.known_regressions ?? []) || !same(pkg.open_nits, originalPkg.open_nits ?? []) ||
      !same(pkg.decided_findings, originalPkg.decided_findings ?? []) || pkg.acceptance || pkg.command_facts || pkg.test_coverage ||
      pkg.validation.mode !== 'post-package-exception') fail('Exception cannot change historical qualifications or claim current verification.');
  if (!exceptionMarkdownMatches(await readFile(target.md,'utf8'), pkg)) fail('Exception package presentation changed.');
  await localEvidence(root,j.ticket,{path:pkg.draft_path,sha256:pkg.draft_sha256});
  await localEvidence(root,j.ticket,pkg.evidence.exception);
  if (!same(pkg.evidence.delta,{path:path.relative(root,local(j,'post-package.diff')),sha256:j.preview.delta.sha256})) fail('Exception delta evidence changed.');
  await localEvidence(root,j.ticket,pkg.evidence.delta);
  for (const item of j.preview.captures.files) await localEvidence(item.root,j.ticket,item);
  for (const item of j.preview.original.files) await localEvidence(j.preview.original.root,j.ticket,item);
  if (digest(await bytes(implementArtifactJoin(runDirectory(root,j.ticket),pkg.repos[0].diff_file))) !== pkg.repos[0].diff_sha256) fail('Exception diff changed.');
  if (currentSource) { await unstarted(root,j.ticket,allowOwnLock); await fresh(j); }
  let approved = false;
  try { const stamp=JSON.parse(await bytes(target.approval)); approved=stamp.version===2 && stamp.ticket===j.ticket && stamp.package_sha256===hash(pkg); }
  catch(error) { if(error.code!=='ENOENT') throw error; }
  if(requireApproval && !approved) fail('Exception package requires explicit current approval in every autonomy mode.');
  return { current: true, approved, sha256: hash(pkg), package: target.md, assurance_summary: { label:'Limited', text:EXCEPTION_DISCLOSURE,limitations:pkg.validation_notes },
    review_scope:pkg.review_scope,ui_verification:pkg.ui_verification,validation_notes:pkg.validation_notes };
}
export async function approveException(root,statePath,expectedHash) {
  const result=await checkException(root,statePath,false);
  if(result.sha256!==expectedHash) fail('Exception package approval hash does not match.');
  const f=parseState(await readFile(statePath,'utf8')).fields;
  await atomicWrite(implementArtifactJoin(runDirectory(root,f.ticket),`${f.ticket}-final-approval.json`),JSON.stringify({version:2,ticket:f.ticket,package_sha256:expectedHash,source:'user',approved_at:new Date().toISOString()},null,2)+'\n');
  return {approved:true,sha256:expectedHash};
}
export async function generateExceptionDashboard(statePath) {
  const f=parseState(await readFile(statePath,'utf8')).fields, root=path.dirname(path.dirname(path.dirname(statePath)));
  const j=await readPostPackage(implementArtifactJoin(root,f.post_package_journal));
  const link=name=>escape(path.basename(name));
  const delivery = await (await import('./delivery-progress.mjs')).readDelivery(root, f.ticket);
  const originalDashboard = implementArtifactJoin(path.dirname(j.previous_state), `${j.ticket}-status.html`);
  const { renderDeliveryDetails } = await import('./render-status.mjs');
  const refresh = ['offered', 'awaiting-approval', 'running'].includes(delivery.status) ? '<meta http-equiv="refresh" content="3">' : '';
  const html=`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Post-package assurance</title>${refresh}<style>.delivery-details .table-scroll{overflow-x:auto}.delivery-details table{min-width:1100px}.delivery-details td{vertical-align:top;max-width:24rem;overflow-wrap:anywhere}</style><body><main><h1>Post-package delivery exception</h1><p>This report records delivery of changes made after the original final review. Read the risk assessment and validation limits below, then open the exception package for the exact changes and approval details. Respond to any approval request in the workflow conversation.</p><p><strong>${escape(EXCEPTION_DISCLOSURE)}</strong></p><p>This is a delivery-only record. The original implementation remains complete and unchanged.</p><p>Delivery: ${escape(delivery.status)}${delivery.error ? ` — ${escape(delivery.error)}` : ''}</p>${renderDeliveryDetails(delivery)}<p>Assessed risk: ${escape(j.assessment.risk)}. ${escape(j.assessment.rationale)}</p><p>This recovery ran no validation commands. Revalidation and independent review of edits: waived by explicit user decision.</p><p><a href="${link(packagePaths(j).md)}">Current exception package and qualifications</a> · <a href="${escape(encodeURI(originalDashboard).replace(/[?#]/g, encodeURIComponent))}">Original implementation dashboard</a> · <a href="${link(local(j,'post-package.diff'))}">Exact post-review changes</a></p></main></body></html>`;
  await atomicWrite(statePath.replace(/-state\.md$/,'-status.html'),html); return html;
}
