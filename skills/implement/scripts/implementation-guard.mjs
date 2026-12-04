import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
// Evidence for fresh-run stage enforcement; never changes the product worktree.
import { execFileSync } from 'node:child_process';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat, readlink, realpath } from 'node:fs/promises';
import path from 'node:path';
import { declaredStub, declaredTest, dedicatedTestFile, draftPlanPath, fileImage, planningReceiptPath, readTestRecovery, inheritedTestEntries, STUB_MARKER, STUB_MAX_LINES } from './planning-tests.mjs';
import { planHash, parseSteps } from '../../../scripts/lib/plan.mjs';
import { digest, fail, within } from '../../../scripts/lib/artifacts.mjs';

const paths = ['.', ':!make-it-work', ':!.claude', ':!docs', ':(exclude,glob)**/*.md'];
const exact = (file) => `:(literal)${file}`;
const git = (root, args) => execFileSync('git', ['-C', root, ...args], { maxBuffer: 100 * 1024 * 1024 });
export async function implementationBaseline(roots) {
  return Promise.all(roots.map(async (directory) => {
    const root = await realpath(directory);
    const files = git(root, ['ls-files', '--others', '--exclude-standard', '-z', '--', ...paths]).toString().split('\0').filter(Boolean).sort();
    const untracked = [];
    for (const file of files) {
      const absolute = artifactJoin(root, file);
      const info = await lstat(absolute);
      untracked.push([file, info.mode & 0o777, digest(info.isSymbolicLink() ? await readlink(absolute) : await readFile(absolute))]);
    }
    const tracked = git(root, ['diff', '--name-only', '--no-renames', '-z', 'HEAD', '--', ...paths]).toString().split('\0').filter(Boolean);
    const changes = [];
    for (const file of tracked) {
      let image = null, directory = false;
      try {
        const info = await lstat(artifactJoin(root, file));
        directory = info.isDirectory();
        if (info.isFile() || info.isSymbolicLink()) image = { mode: info.mode & 0o111, sha256: digest(info.isSymbolicLink() ? await readlink(artifactJoin(root, file)) : await readFile(artifactJoin(root, file))) };
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
      changes.push({ file, image, signature: directory ? digest(git(root, ['diff', '--binary', '--no-ext-diff', '--no-renames', 'HEAD', '--', exact(file)])) : digest(JSON.stringify({ tracked: true, image })) });
    }
    for (const [file, mode, sha256] of untracked) changes.push({ file, image: { mode: mode & 0o111, sha256 }, signature: digest(JSON.stringify([file, mode, sha256])) });
    changes.sort((a, b) => a.file.localeCompare(b.file));
    return { root, changes, branch: git(root, ['symbolic-ref', '--short', 'HEAD']).toString().trim(), head: git(root, ['rev-parse', 'HEAD']).toString().trim(),
      fingerprint: digest(Buffer.concat([git(root, ['diff', '--binary', '--no-ext-diff', 'HEAD', '--', ...paths]), Buffer.from(JSON.stringify(untracked))])) };
  }));
}

// Only an exact, explicitly approved branch advance may replace the guard's
// commit baseline. Workspace acceptance alone never authorizes application edits.
export async function acceptBranchBaseline(fields, requested, roots, eventId) {
  if (!fields.implementation_baseline) fail('This legacy run has no saved branch baseline; start a new run rather than resetting its guard.');
  const saved = JSON.parse(fields.implementation_baseline);
  if (saved.version !== 1 || saved.runId !== fields.start_time || !Array.isArray(saved.repos)) fail('Invalid saved branch baseline.');
  if (!Array.isArray(requested) || requested.length !== saved.repos.length || roots.length !== saved.repos.length) fail('Approved branch baseline must name every saved repository exactly once.');
  requested = await Promise.all(requested.map(async item => ({ ...item, root: await realpath(item.root) })));
  const current = await implementationBaseline(roots);
  const named = new Set();
  for (const repo of current) {
    const prior = saved.repos.find(item => item.root === repo.root);
    const approval = requested.find(item => item.root === repo.root);
    if (!prior || !approval || named.has(approval.root) || approval.from_head !== prior.head || approval.to_head !== repo.head || approval.branch !== repo.branch) fail('Approved branch baseline differs from the saved or current repository target.');
    named.add(approval.root);
    if (JSON.stringify(repo.changes) !== JSON.stringify(prior.changes)) fail('Cannot accept a branch baseline with changed local application edits; preserve and reconcile them first.');
    try { git(repo.root, ['merge-base', '--is-ancestor', prior.head, repo.head]); }
    catch { fail('Approved branch baseline must be a fast-forward from the saved commit.'); }
  }
  if (named.size !== requested.length) fail('Approved branch baseline contains duplicate repositories.');
  return { ...saved, repos: saved.repos.map(prior => current.find(repo => repo.root === prior.root)), event_id: eventId };
}

async function originalImage(repo, file) {
  const changed = repo.changes.find((entry) => entry.file === file);
  if (changed) return changed.image;
  const record = git(repo.root, ['ls-tree', '-z', repo.head, '--', exact(file)]).toString().split('\0')[0];
  if (!record) return null;
  const mode = parseInt(record.split(' ')[0], 8) & 0o111;
  return { mode, git_blob: record.split(' ')[2].split('\t')[0] };
}
// Returns the receipt-authorized paths per repo, or null when no valid receipt applies.
export async function authorizedPlanningPaths(initialized, state, baseline) {
  const f = state.fields;
  const recovering = f.test_recovery && f.test_recovery !== 'none';
  if (!initialized.state || (f.adaptive_version === '1' && f.mode !== 'tdd') || !(f.test_writing_version === '1' ? (recovering ? ['close-the-gaps', 'spec-approval', 'plan', 'plan-approval', 'write-tests'] : ['write-tests']) : ['plan', 'plan-approval']).includes(f.phase) || baseline.some((repo) => !Array.isArray(repo.changes))) return null;
  try {
    const recovery = await readTestRecovery(initialized.state, f);
    if (['close-the-gaps', 'spec-approval'].includes(f.phase) && !recovery?.revision_pending) return null;
    let receipt, frozen = false;
    try {
      const target = planningReceiptPath(initialized.state, f);
      const info = await lstat(target);
      if (!info.isFile() || info.isSymbolicLink()) return null;
      receipt = JSON.parse(await readFile(target, 'utf8'));
    } catch (error) { if (!recovery || error.code !== 'ENOENT') throw error; }
    if (recovery && (f.phase !== 'write-tests' || !receipt)) { receipt = recovery.receipt; frozen = true; }
    if (!receipt || receipt.version !== 1 || receipt.ticket !== f.ticket || receipt.start_time !== f.start_time || receipt.plan_version !== (frozen ? recovery.prior_version : f.plan_version) || receipt.spec_hash !== (frozen ? recovery.authorization_spec_hash ?? f.spec_hash : f.spec_hash) || !Array.isArray(receipt.entries)) return null;
    const artifactRoot = path.dirname(path.dirname(path.dirname(initialized.state)));
    const plan = frozen ? recovery.plan : await readFile(await within(artifactRoot, path.relative(artifactRoot, draftPlanPath(initialized.state, f))), 'utf8');
    if (!recovery?.revision_pending && digest(await readFile(await within(artifactRoot, f.spec))) !== f.spec_hash) return null;
    const steps = parseSteps(plan);
    if (recovery && f.phase === 'write-tests') inheritedTestEntries(recovery, parseSteps(await readFile(await within(artifactRoot, f.plan), 'utf8')));
    if (frozen) for (const saved of recovery.files) {
      if (JSON.stringify((await fileImage(saved.repo, saved.file)).image) !== JSON.stringify(saved.image)) return null;
    }
    const excluded = new Map(baseline.map((repo) => [repo.root, new Set()]));
    for (const entry of receipt.entries) {
      const repo = baseline.find((repo) => repo.root === entry.repo);
      if (!repo || !Number.isSafeInteger(entry.step) || entry.step < 1 || !entry.reason?.trim()) return null;
      if (entry.kind === 'stub' ? !declaredStub(steps, entry.step, entry.file) : !declaredTest(steps, entry.step, entry.file)) return null;
      const { image, bytes } = await fileImage(repo.root, entry.file);
      const original = await originalImage(repo, entry.file);
      const matchesBefore = original === null ? entry.before === null : entry.before && original.mode === entry.before.mode && (original.sha256 ? original.sha256 === entry.before.sha256 : original.git_blob === entry.before.git_blob);
      if (!matchesBefore) return null;
      if (!image) {
        // Authorized up front but not written yet: nothing changed at this path.
        if (entry.before !== null || !['test-file', 'stub'].includes(entry.kind)) return null;
        excluded.get(repo.root).add(entry.file);
        continue;
      }
      if (entry.before && image.mode !== entry.before.mode) return null;
      const region = () => {
        if (!entry.before || !entry.region || typeof entry.region.prefix !== 'string' || typeof entry.region.suffix !== 'string') return null;
        const prefix = Buffer.from(entry.region.prefix, 'base64'), suffix = Buffer.from(entry.region.suffix, 'base64');
        if (bytes.length < prefix.length + suffix.length || !bytes.subarray(0, prefix.length).equals(prefix) || !bytes.subarray(bytes.length - suffix.length).equals(suffix)) return null;
        return { prefix, suffix, body: bytes.subarray(prefix.length, bytes.length - suffix.length) };
      };
      if (entry.kind === 'embedded') {
        const bounded = region();
        if (!bounded || (!bounded.prefix.length && !bounded.suffix.length)) return null;
      } else if (entry.kind === 'stub') {
        // Only a marked, bounded placeholder; production bytes outside it stay unchanged.
        const body = entry.before ? region()?.body : bytes;
        if (!body || !body.toString('utf8').includes(STUB_MARKER) || body.toString('utf8').split('\n').length > STUB_MAX_LINES) return null;
      } else if (entry.kind !== 'test-file' || !await dedicatedTestFile(repo.root, entry.file, baseline.map((item) => item.root))) return null;
      excluded.get(repo.root).add(entry.file);
    }
    return excluded;
  } catch { return null; } // Missing, malformed or stale evidence never releases the guard.
}

// Paths whose state differs from the startup baseline, minus receipt-authorized ones.
function changedPaths(baseline, current, excluded) {
  const changed = [];
  for (const [index, repo] of current.entries()) {
    const prior = baseline[index];
    const skip = excluded?.get(repo.root) ?? new Set();
    if (repo.head !== prior.head) changed.push(`${repo.root}: new commit ${repo.head.slice(0, 12)}`);
    if (!Array.isArray(repo.changes) || !Array.isArray(prior.changes)) continue;
    const before = new Map(prior.changes.map((entry) => [entry.file, entry.signature]));
    const after = new Map(repo.changes.map((entry) => [entry.file, entry.signature]));
    for (const file of new Set([...before.keys(), ...after.keys()])) {
      if (!skip.has(file) && before.get(file) !== after.get(file)) changed.push(path.join(repo.root, file));
    }
  }
  return changed.sort();
}

const PRE_IMPLEMENTATION = new Set(['context-check', 'close-the-gaps', 'spec-approval', 'plan', 'plan-approval', 'write-tests']);
export async function prematureImplementation(initialized, state) {
  const fields = state.fields;
  if (state.audit.some((row) => ['execute', 'lightweight'].includes(row.to))) return null;
  if (!initialized.implementation_baseline || !PRE_IMPLEMENTATION.has(fields.phase)) return null;
  let baseline = initialized.implementation_baseline;
  if (fields.implementation_baseline) {
    try {
      const saved = JSON.parse(fields.implementation_baseline);
      const rootsMatch = Array.isArray(saved.repos) && saved.repos.length === baseline.length &&
        saved.repos.every((repo, index) => repo.root === baseline[index].root && /^[a-f0-9]{40,64}$/.test(repo.head) && Array.isArray(repo.changes));
      if (saved.version !== 1 || saved.runId !== fields.start_time || saved.origin_hash !== digest(JSON.stringify(baseline)) || !rootsMatch) return 'Application files changed or implementation baseline binding is invalid; inspect the saved run.';
      if (saved.event_id && state.audit.some(row => row.outcome?.includes(`[workflow-event: ${saved.event_id};`))) baseline = saved.repos;
    } catch { return 'Application files changed or implementation baseline is unreadable; inspect the saved run.'; }
  }
  const current = await implementationBaseline(baseline.map((repo) => repo.root));
  if (current.every((repo, i) => repo.head === baseline[i].head && repo.fingerprint === baseline[i].fingerprint)) return null;
  const authorized = await authorizedPlanningPaths(initialized, state, baseline);
  const changed = changedPaths(baseline, current, authorized);
  if (authorized && !changed.length) return null;
  const shown = changed.slice(0, 10).join(', ') + (changed.length > 10 ? `, and ${changed.length - 10} more` : '');
  return `Application files changed before an authorized implementation stage (saved phase: ${fields.phase})${changed.length ? `: ${shown}` : ''}. Preserve the local edits; do not commit, discard them, or claim completion. Continue the required refinement, risk assessment, approved implementation route and independent review. Recording Stopped because stages were bypassed does not complete recovery. If an external blocker prevents recovery, report the violation explicitly and ask the user how to proceed.`;
}

// Called only by the controller on the typed preparation-replan route.
export async function freezeTestRecovery(root, statePath, state, eventId) {
  const f = state.fields;
  if (digest(await readFile(await within(root, f.spec))) !== f.spec_hash) fail('Accepted spec changed before preparation recovery.');
  const baseline = JSON.parse(f.implementation_baseline);
  if (baseline.version !== 1 || baseline.runId !== f.start_time) fail('Preparation recovery requires an original startup baseline.');
  const initialized = { state: statePath, implementation_baseline: baseline.repos };
  const violation = await prematureImplementation(initialized, state);
  if (violation) fail(violation);
  const excluded = await authorizedPlanningPaths(initialized, state, baseline.repos);
  const receiptPath = planningReceiptPath(statePath, f);
  let receipt, receiptBytes;
  try { receiptBytes = await readFile(receiptPath); receipt = JSON.parse(receiptBytes);
    if (!excluded) fail('Preparation recovery requires valid test authorization.'); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    const recovery = await readTestRecovery(statePath, f);
    receipt = recovery ? { ...recovery.receipt, plan_version: f.plan_version, entries: inheritedTestEntries(recovery, parseSteps(await readFile(await within(root, f.plan), 'utf8'))) } : { version: 1, ticket: f.ticket, start_time: f.start_time, spec_hash: f.spec_hash, plan_version: f.plan_version, entries: [] };
  }
  const files = await Promise.all(receipt.entries.map(async entry => ({ repo: entry.repo, file: entry.file, image: (await fileImage(entry.repo, entry.file)).image })));
  const plan = await readFile(await within(root, f.plan), 'utf8');
  if (planHash(plan) !== f.plan_hash) fail('Accepted plan changed before preparation recovery.');
  return { version: 1, ticket: f.ticket, start_time: f.start_time, spec_hash: f.spec_hash, event_id: eventId,
    prior_version: f.plan_version, plan_version: String(Number(f.plan_version) + 1), prior_plan_hash: f.plan_hash,
    plan, receipt, files, ...(receiptBytes ? { receipt_path: path.relative(root, receiptPath), receipt_hash: digest(receiptBytes) } : {}) };
}

// Deliberately narrower than general replanning: no renewed permissions or
// changed frozen bytes, no stale bindings, and only one spec revision.
export async function reviseTestRecovery(root, statePath, state, nextFields, eventId) {
  const f = state.fields;
  const recovery = await readTestRecovery(statePath, f);
  if (f.test_writing_version !== '1' || f.mode !== 'tdd' || recovery.version !== 1) fail('Test recovery supports only one bounded spec revision; preserve artifacts and start a new run.');
  try {
    await readFile(planningReceiptPath(statePath, f));
    fail('Test preparation was reauthorized after the freeze; preserve artifacts and start a new run for the spec revision.');
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const baseline = JSON.parse(f.implementation_baseline);
  if (baseline.version !== 1 || baseline.runId !== f.start_time) fail('Spec revision requires the original startup baseline.');
  const violation = await prematureImplementation({ state: statePath, implementation_baseline: baseline.repos }, state);
  if (violation) fail(violation);
  for (const saved of recovery.files) {
    if (JSON.stringify((await fileImage(saved.repo, saved.file)).image) !== JSON.stringify(saved.image)) fail('Retained test bytes changed before spec revision.');
  }
  const sourceSpec = await readFile(await within(root, f.spec), 'utf8');
  if (digest(sourceSpec) !== recovery.spec_hash) fail('Accepted spec changed before spec revision recovery.');
  return { version: 2, ticket: f.ticket, start_time: f.start_time, event_id: eventId,
    plan_version: nextFields.plan_version, spec_hash: null, source: JSON.parse(f.test_recovery),
    source_spec: sourceSpec };
}
