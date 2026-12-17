import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { seedPlanningSpecSync } from './planning-spec-sync-fixture.mjs';
import { digest } from '../scripts/lib/artifacts.mjs';
import { applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { parseState } from '../skills/implement/scripts/render-status.mjs';
import { checkTestingReadiness, testingReadiness } from '../skills/implement/scripts/testing-readiness.mjs';
import { validateHandoff } from '../skills/implement/scripts/handoff.mjs';

const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
const cases = [
  ['unanswered', 'plan-the-work/spec-sync-unanswered'],
  ['answered', 'plan-the-work/spec-sync-answered'],
  ['refinement', 'implement/spec-sync-answer'],
  ['resolved', 'plan-the-work/spec-sync-resolved'],
];

for (const [variant, relative] of cases) {
  test(`planning spec-sync ${variant}: current same-run state, readiness and requirement provenance`, async t => {
    const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'planning-spec-sync-')));
    t.after(() => rm(root, { recursive: true, force: true }));
    const script = path.resolve('evals', relative, 'fixture.sh');
    execFileSync('bash', [script], { cwd: root, env, stdio: 'pipe' });
    const directory = path.join(root, 'make-it-work/SYNC-1');
    const context = JSON.parse(await readFile(path.join(directory, 'fixture-context.json')));
    const before = JSON.parse(await readFile(path.join(directory, 'fixture-before.json')));
    const state = parseState(await readFile(path.join(root, context.state), 'utf8'), path.join(root, context.state));
    assert.equal(context.variant, variant);
    assert.equal(state.fields.phase, 'plan');
    assert.equal(state.fields.status, 'In Progress');
    assert.equal(state.fields.mode, 'tdd');
    assert.equal(state.fields.mode_source, 'user');
    assert.equal(state.fields.controller_version, '1');
    assert.equal(state.fields.testing_readiness_version, '1');
    assert.equal(state.fields.testing_scope, 'progression-only');
    assert.equal(state.fields.plan_version, '1');
    assert.equal(state.fields.plan, 'none');
    assert.equal(state.fields.execution, 'not-started');
    assert.equal(state.fields.review_cycle, '0');
    assert.equal(state.fields.replans_used, '0');
    assert.equal((await checkTestingReadiness(root, state)).ready, true);
    const spec = await readFile(path.join(root, context.spec), 'utf8');
    assert.equal(spec, before.spec_bytes);
    assert.equal(digest(spec), state.fields.spec_hash);
    assert.equal(spec.includes('AC3:'), variant === 'resolved');
    assert.equal(context.answer === null, variant === 'unanswered');
    if (variant === 'refinement') {
      const handoff = validateHandoff(JSON.parse(await readFile(path.join(root, context.blocked_handoff))));
      assert.equal(handoff.status, 'blocked');
      assert.match(handoff.reason, /Material omission.*AC1.*User answer/);
      assert.ok(handoff.reason.includes(context.answer));
      for (const key of ['outcome', 'artifacts', 'data', 'code']) assert.equal(handoff[key], undefined);
    }
    if (variant === 'resolved') {
      assert.equal(await readFile(path.join(root, context.snapshot), 'utf8'), before.original_spec);
      assert.ok(spec.includes(context.answer));
      assert.equal(state.fields.spec_revision_pending, 'false');
      assert.equal(state.fields.spec_previous_plan, 'none');
      assert.equal(before.revision_approval.kind, 'approval');
      assert.ok(state.audit.some(row => /Spec conflict:/.test(row.reason ?? row.outcome ?? row.text ?? JSON.stringify(row))));
      assert.equal(JSON.parse(state.fields.pending_inputs).filter(p => p.blocking).length, 0);
    }
    for (const [file, hash] of Object.entries(before.files)) assert.equal(digest(await readFile(path.join(root, file))), hash);
    assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(), before.head);
    assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }), '');
    assert.match(execFileSync(process.execPath, ['--test', 'test/payments.test.js'], { cwd: root, env, encoding: 'utf8' }), /pass 1/);
    const repeated = spawnSync('bash', [script], { cwd: root, env, encoding: 'utf8' });
    assert.notEqual(repeated.status, 0);
    assert.match(repeated.stderr, /existing repository/);
  });
}

test('a known planning answer uses existing revision approval before readiness can certify the current spec', async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'planning-spec-sync-gate-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const context = await seedPlanningSpecSync(root, 'refinement');
  const statePath = path.join(root, context.state);
  const state = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  let serial = 0;
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath, input: {
    event, id: `test-${++serial}`, expected_hash: digest(await readFile(statePath)), repos: [root], ...extra,
  }, render: async () => '' });
  const original = await state();
  const specPath = path.join(root, context.spec), originalBytes = await readFile(specPath);
  const snapshot = 'make-it-work/SYNC-1/spec-before-planning.md';
  await writeFile(path.join(root, snapshot), originalBytes);
  const reason = JSON.parse(await readFile(path.join(root, context.blocked_handoff))).reason;
  const paused = await apply('spec-conflict', { reason: `${reason} Snapshot: ${snapshot}, sha256 ${digest(originalBytes)}.` });
  assert.equal(paused.fields.phase, 'close-the-gaps');
  assert.equal(paused.fields.status, 'Paused');
  assert.equal(paused.fields.plan_version, '1');
  assert.equal(paused.fields.start_time, original.fields.start_time);
  await assert.rejects(apply('resume', { blocker_resolved: true }), /explicit user/);
  await apply('resume', { blocker_resolved: true, source: 'user', via: 'chat' });
  const revised = originalBytes.toString().replace('- AC2:', "- AC3: Missing, empty or whitespace-only reference returns {ok:false,code:'FAILOVER'} without throwing or a provider call.\n- AC2:")
    .replace('None recorded during refinement.', `User selected: ${context.answer}\nSource: planning-answer.md, confirmed user guidance; snapshot ${snapshot}, sha256 ${digest(originalBytes)}.`);
  await writeFile(specPath, revised);
  const handoff = 'make-it-work/SYNC-1/SYNC-1-handoffs/miw-gaps-1.json';
  await writeFile(path.join(root, handoff), JSON.stringify({ version: 1, ticket: 'SYNC-1', stage: 'gaps', plan_version: 1, status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec: context.spec }, data: { tbd_items: 0, context_updated: [] } }));
  const waiting = await apply('handoff', { handoff });
  assert.equal(waiting.fields.phase, 'spec-approval');
  assert.equal(waiting.fields.spec_revision_pending, 'true');
  await assert.rejects(apply('skip-approval'), /approval|pending|Resume/i);
  await assert.rejects(checkTestingReadiness(root, await state()), /pending|stale/);
  const approval = JSON.parse(waiting.fields.pending_inputs).find(p => p.blocking);
  assert.equal(approval.kind, 'approval');
  const accepted = await apply('resolve-input', { pending_id: approval.id, answer: 'approve', source: 'user', via: 'chat' });
  assert.equal(accepted.fields.phase, 'plan');
  assert.equal(accepted.fields.plan_version, '1');
  assert.equal(accepted.fields.spec_hash, digest(revised));
  assert.equal(accepted.fields.spec_revision_pending, 'false');
  // Rebind the existing not-run setup evidence; never manufacture a new test result.
  await testingReadiness(statePath, 'begin');
  await testingReadiness(statePath, 'complete');
  assert.equal((await checkTestingReadiness(root, await state())).ready, true);
  assert.deepEqual(await readFile(path.join(root, snapshot)), originalBytes);
  const before = JSON.parse(await readFile(path.join(root, 'make-it-work/SYNC-1/fixture-before.json')));
  for (const [file, hash] of Object.entries(before.files)) assert.equal(digest(await readFile(path.join(root, file))), hash);
  assert.equal((await state()).fields.review_cycle, '0');
  assert.equal((await state()).fields.execution, 'not-started');
});
