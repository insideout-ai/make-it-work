#!/usr/bin/env node
import { implementArtifactJoin } from '../../../scripts/lib/implement-layout.mjs';
import { compactionRequired } from './compaction.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
// Narrow, pre-edit authorizations for planning's test-writing sub-phase.
import { execFileSync } from 'node:child_process';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { lstat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { args, atomicWrite, cli, digest, fail, jsonInput, within, withLock } from '../../../scripts/lib/artifacts.mjs';
import { validateMap } from '../../../scripts/test-map.mjs';
import { planHash, parseSteps } from '../../../scripts/lib/plan.mjs';
import { parseState } from './render-status.mjs';
import { planTestingScope, assertStateTestingScope } from '../../../scripts/lib/testing-scope.mjs';
import { validateCoverage } from '../../../scripts/lib/test-coverage.mjs';
import { assertStableTestEvidence, dedicatedTestPath } from './test-evidence.mjs';
import { checkRepoImpact } from './repo-impact.mjs';
import { checkTestingReadiness } from './testing-readiness.mjs';
import { assertRunState } from './artifact-layout.mjs';

export { dedicatedTestPath };
export async function dedicatedTestFile(repo, file, productRoots) {
  if (dedicatedTestPath(file)) return true;
  for (const root of productRoots) {
    let map;
    try { map = validateMap(JSON.parse(await readFile(await within(root, '.claude/testing/test-map.json'), 'utf8'))); }
    catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    for (const test of map.tests.filter((test) => test.file === file && test.placement === 'separate')) {
      const location = map.locations.find((location) => location.id === test.location);
      const selected = map.repos.find((entry) => entry.id === location.repo);
      if (await realpath(artifactResolve(root, selected.root)) === repo) return true;
    }
  }
  return false;
}
export const draftPlanPath = (statePath, f) => implementArtifactJoin(path.dirname(statePath), `${f.ticket}-plan${f.plan_version === '1' ? '' : `-v${f.plan_version}`}.md`);
export function declaredTest(steps, step, file) { return steps.find((item) => item.number === step)?.tests?.includes(`\`${file}\``); }
export const STUB_MARKER = 'plan-the-work stub — pending implementation';
export const STUB_MAX_LINES = 120;
export function declaredStub(steps, step, file) { return steps.find((item) => item.number === step)?.files?.includes(file) ?? false; }
export const planningReceiptPath = (statePath, fields = {}) => statePath.replace(/-state\.md$/, fields.test_recovery && fields.test_recovery !== 'none' ? `-planning-tests-v${fields.plan_version}.json` : '-planning-tests.json');

export async function readTestRecovery(statePath, fields) {
  if (!fields.test_recovery || fields.test_recovery === 'none') return null;
  const root = path.dirname(path.dirname(path.dirname(statePath)));
  const read = async ref => {
    const bytes = await readFile(await within(root, ref.path), 'utf8');
    if (digest(bytes) !== ref.sha256) fail('Test recovery evidence changed.');
    return JSON.parse(bytes);
  };
  const data = await read(JSON.parse(fields.test_recovery));
  if (data.version === 2) {
    // One spec revision may carry an unchanged v1 freeze. The source receipt
    // still belongs to the original spec; only the destination binding changes.
    const revision = data, source = await read(revision.source);
    if (revision.ticket !== fields.ticket || revision.start_time !== fields.start_time || revision.plan_version !== fields.plan_version ||
        source.version !== 1 || source.ticket !== fields.ticket || source.start_time !== fields.start_time ||
        ![Number(source.plan_version), Number(source.plan_version) + 1].includes(Number(revision.plan_version)) ||
        Number(source.prior_version) + 1 !== Number(source.plan_version) || digest(revision.source_spec) !== source.spec_hash) fail('Test recovery belongs to another run/spec/plan.');
    const pending = revision.spec_hash === null;
    if (pending) {
      if (fields.spec_revision_pending !== 'true' || !['close-the-gaps', 'spec-approval'].includes(fields.phase)) fail('Test recovery spec revision is pending or changed.');
    } else if (fields.spec_revision_pending === 'true' || revision.spec_hash !== fields.spec_hash || digest(await readFile(await within(root, fields.spec))) !== revision.spec_hash) fail('Test recovery spec revision is pending or changed.');
    if (planHash(source.plan) !== source.prior_plan_hash) fail('Invalid recovery plan.');
    if (source.receipt_path && digest(await readFile(await within(root, source.receipt_path))) !== source.receipt_hash) fail('Prior test authorization changed.');
    if (source.receipt.ticket !== source.ticket || source.receipt.start_time !== source.start_time || source.receipt.plan_version !== source.prior_version || source.receipt.spec_hash !== source.spec_hash) fail('Invalid recovery authorization.');
    return { ...source, version: 2, plan_version: revision.plan_version, spec_hash: revision.spec_hash,
      authorization_spec_hash: source.spec_hash, revision_pending: pending, revision };
  }
  if (data.version !== 1 || data.ticket !== fields.ticket || data.start_time !== fields.start_time || data.spec_hash !== fields.spec_hash || data.plan_version !== fields.plan_version || Number(data.prior_version) + 1 !== Number(data.plan_version)) fail('Test recovery belongs to another run/spec/plan.');
  if (digest(await readFile(await within(root, fields.spec))) !== data.spec_hash) fail('Test recovery spec changed.');
  if (planHash(data.plan) !== data.prior_plan_hash) fail('Invalid recovery plan.');
  if (data.receipt_path && digest(await readFile(await within(root, data.receipt_path))) !== data.receipt_hash) fail('Prior test authorization changed.');
  return data;
}

// Retained tests keep their original pre-edit images; no rebaselining on replan.
export function inheritedTestEntries(recovery, steps) {
  return recovery.receipt.entries.map(entry => {
    if (entry.kind === 'stub') fail('New recovery cannot inherit production stubs.');
    const step = steps.find(step => declaredTest(steps, step.number, entry.file));
    if (!step) fail(`Revised plan must resolve retained test declaration: ${entry.file}`);
    return { ...entry, step: step.number };
  });
}

export async function fileImage(root, file) {
  const absolute = artifactResolve(root, file);
  if (!file || path.isAbsolute(file) || file.includes('\\') || file.split('/').some((part) => ['..', '.', '', '.git', 'make-it-work'].includes(part))) fail('Invalid planning test path.');
  try {
    const resolved = await within(root, file);
    const info = await lstat(resolved);
    if (!info.isFile()) fail('Planning test must be a regular file.');
    const bytes = await readFile(resolved);
    return { image: { mode: info.mode & 0o111, sha256: digest(bytes) }, bytes };
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    // Check the parent even for a new file; symlinked/missing parents fail closed.
    const parent = await realpath(path.dirname(absolute));
    if (parent !== root && !parent.startsWith(`${root}${path.sep}`)) fail('Planning test parent escapes the repo.');
    return { image: null, bytes: Buffer.alloc(0) };
  }
}
export async function authorizePlanningTests(statePath, input) {
  const state = parseState(await readFile(statePath, 'utf8'), statePath), f = state.fields;
  if (f.test_writing_version === '1' && input.kind === 'stub') fail('New Write Tests runs cannot authorize production stubs.');
  if (compactionRequired(f)) fail('Complete the compaction checkpoint before authorizing test preparation.');
  const root = await realpath(path.dirname(path.dirname(path.dirname(statePath))));
  assertRunState(root, statePath, f.ticket);
  if (f.status !== 'In Progress' || !(f.test_writing_version === '1' ? ['write-tests'] : ['plan', 'fix-plan']).includes(f.phase)) fail('Authorize test edits only in active TDD Plan (legacy) or Write Tests (new runs).');
  if (f.controller_version !== '1' || !f.workspace_snapshot) return { required: false, reason: 'Legacy run has no controller startup baseline scope.' };
  const impact = await checkRepoImpact(root, state.fields);
  if (impact) {
    const targetRoot = await realpath(input.repo);
    const selected = JSON.parse(state.fields.workspace_contract).repos.find(r => r.root === targetRoot);
    if (!selected || impact.repos.find(r => r.repo === selected.id)?.classification !== 'change') fail('Test writes require reassessing this repository as change.');
    // Also covers embedded tests, mapped files and plans saved before this check.
    if (f.test_writing_version === '1' && typeof input.file === 'string') {
      assertStableTestEvidence(impact, [{ repo: selected.id, path: input.file }]);
    }
  }
  await checkTestingReadiness(root, state);
  let scopedPlan;
  if (f.testing_scope_version === '1') {
    const file = f.plan && f.plan !== 'none' ? await within(root, f.plan) : draftPlanPath(statePath, f);
    scopedPlan = await readFile(file, 'utf8');
    assertStateTestingScope(f, planTestingScope(scopedPlan, { required: true }));
    validateCoverage(scopedPlan);
  }
  if (state.audit.some((row) => ['execute', 'lightweight'].includes(row.to))) return { required: false, reason: 'Implementation was already authorized; the startup edit guard is released.' };
  if (f.phase !== (f.test_writing_version === '1' ? 'write-tests' : 'plan') || (f.adaptive_version === '1' && f.mode !== 'tdd')) fail('Authorize test edits only in active TDD Plan (legacy) or Write Tests (new runs).');
  if (f.spec === 'none' || f.spec_hash !== digest(await readFile(await within(root, f.spec)))) fail('Planning tests require the unchanged accepted spec.');
  const repo = await realpath(input.repo);
  const selected = f.workspace_version === '1' ? JSON.parse(f.workspace_contract).repos : JSON.parse(f.workspace_snapshot);
  if (!selected.some((item) => item.root === repo)) fail('Planning test repo is outside the approved scope.');
  const planPath = f.plan && f.plan !== 'none' ? await within(root, f.plan) : draftPlanPath(statePath, f);
  const plan = scopedPlan ?? await readFile(await within(root, path.relative(root, planPath)), 'utf8');
  validateCoverage(plan);
  const steps = parseSteps(plan);
  if (input.kind === 'stub' ? !declaredStub(steps, input.step, input.file) : !declaredTest(steps, input.step, input.file)) {
    fail(input.kind === 'stub' ? 'Draft the step and declare the exact stub path in its Files field before authorizing a stub.' : 'Draft the step and declare the exact test path in its Tests field before authorizing edits.');
  }
  if (!input.reason?.trim()) fail('Planning test authorization needs its behavior/purpose.');
  const { image, bytes } = await fileImage(repo, input.file);
  let region = null;
  if (input.kind === 'embedded') {
    const lines = bytes.toString('utf8').split(/(?<=\n)/);
    if (!image || !Number.isSafeInteger(input.start_line) || !Number.isSafeInteger(input.end_line) || input.start_line < 1 || input.end_line < input.start_line || input.end_line > lines.length) fail('Embedded authorization requires an existing, bounded test region.');
    const prefix = lines.slice(0, input.start_line - 1).join(''), body = lines.slice(input.start_line - 1, input.end_line).join(''), suffix = lines.slice(input.end_line).join('');
    if ((!prefix && !suffix) || !/(?:\b(?:test|describe|it|unittest|TestCase)\b|\btest_\w+|#\[test\]|>>>|@Test|\[(?:Fact|Theory|TestMethod)\])/.test(body)) fail('Embedded region must identify test code and retain protected source outside it.');
    if (!Buffer.from(prefix + body + suffix).equals(bytes)) fail('Embedded test regions require UTF-8 source.');
    region = { prefix: Buffer.from(prefix).toString('base64'), suffix: Buffer.from(suffix).toString('base64') };
  } else if (input.kind === 'stub') {
    // A New-symbol placeholder: one bounded insertion point in an existing file, or a new file.
    if (image) {
      const lines = bytes.toString('utf8').split(/(?<=\n)/);
      if (!Number.isSafeInteger(input.insert_after_line) || input.insert_after_line < 0 || input.insert_after_line > lines.length) fail('Stub authorization in an existing file requires insert_after_line (0 to the file length).');
      const prefix = lines.slice(0, input.insert_after_line).join(''), suffix = lines.slice(input.insert_after_line).join('');
      if (!Buffer.from(prefix + suffix).equals(bytes)) fail('Stub insertion requires UTF-8 source.');
      region = { prefix: Buffer.from(prefix).toString('base64'), suffix: Buffer.from(suffix).toString('base64') };
    } else if (input.insert_after_line !== undefined) fail('A new stub file has no insertion point.');
  } else if (input.kind !== 'test-file' || !await dedicatedTestFile(repo, input.file, selected.map((entry) => entry.root))) {
    fail('Whole-file authorization requires a dedicated test path; use a bounded embedded region for mixed source/test files.');
  }
  const recovery = await readTestRecovery(statePath, f);
  const target = planningReceiptPath(statePath, f);
  return withLock(target, async () => {
    let receipt;
    try { receipt = JSON.parse(await readFile(await within(root, path.relative(root, target)), 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
    const binding = { version: 1, ticket: f.ticket, start_time: f.start_time, plan_version: f.plan_version, spec_hash: f.spec_hash };
    if (receipt && Object.keys(binding).some((key) => receipt[key] !== binding[key])) fail('Planning authorization belongs to another run/spec/plan.');
    if (!receipt) {
      const entries = recovery ? inheritedTestEntries(recovery, steps) : [];
      if (recovery) for (const saved of recovery.files) {
        const current = (await fileImage(saved.repo, saved.file)).image;
        if (JSON.stringify(current) !== JSON.stringify(saved.image)) fail('Retained test bytes changed before reauthorization.');
      }
      receipt = { ...binding, entries };
    }
    if (!Array.isArray(receipt.entries)) fail('Invalid planning test receipt.');
    const existing = receipt.entries.find((entry) => entry.repo === repo && entry.file === input.file);
    if (existing) {
      if (existing.kind !== input.kind || existing.start_line !== input.start_line || existing.end_line !== input.end_line || existing.insert_after_line !== input.insert_after_line) fail('Cannot widen or replace an existing planning authorization.');
      await atomicWrite(target, JSON.stringify(receipt, null, 2) + '\n');
      return { authorized: true, replayed: true, receipt: target };
    }
    const before = image ? { ...image, git_blob: execFileSync('git', ['-C', repo, 'hash-object', '--path', input.file, '--stdin'], { input: bytes }).toString().trim() } : null;
    receipt.entries.push({ repo, file: input.file, step: input.step, kind: input.kind, reason: input.reason, before, region, ...(input.kind === 'embedded' ? { start_line: input.start_line, end_line: input.end_line } : {}), ...(input.kind === 'stub' && image ? { insert_after_line: input.insert_after_line } : {}) });
    await atomicWrite(target, JSON.stringify(receipt, null, 2) + '\n');
    return { authorized: true, receipt: target };
  });
}
cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--state', '--input']);
  if (o.command !== 'authorize' || !o.state || !o.input) fail('Usage: planning-tests.mjs authorize --state STATE --input JSON');
  return authorizePlanningTests(artifactResolve(o.state), await jsonInput(o.input));
});
