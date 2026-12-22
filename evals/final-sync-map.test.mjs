import { artifactJoin } from '../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { inspectMap, queryMap, serializeMap, validateMap } from '../scripts/test-map.mjs';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';
import { applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { digest } from '../scripts/lib/artifacts.mjs';

const base = path.dirname(fileURLToPath(import.meta.url));
async function fixture(t, name) {
  const root = await realpath(await mkdtemp(artifactJoin(os.tmpdir(), 'final-sync-map-eval-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = artifactJoin(base, 'implement', name);
  execFileSync('bash', [artifactJoin(dir, 'fixture.sh')], { cwd: root });
  const mapPath = artifactJoin(root, '.claude/testing/test-map.json');
  const map = validateMap(JSON.parse(await readFile(mapPath, 'utf8')));
  return { root, dir, mapPath, map };
}

test('current pre-review fixture has a reusable baseline and only changed doc evidence becomes targeted', async (t) => {
  const { root, map } = await fixture(t, 'pre-review-map');
  assert.deepEqual((await inspectMap(map, root)).refresh, []);
  const doc = artifactJoin(root, '.claude/skills/domain-demo/SKILL.md');
  await writeFile(doc, await readFile(doc, 'utf8') + '\nOnly members are allowed; other roles are denied.\n');
  const after = await inspectMap(map, root);
  assert.equal(after.refresh[0].mode, 'targeted');
  assert.deepEqual(after.staleTests, ['policy-members']);
});

test('partial pre-review fixture permits bounded additions while queries retain baseline uncertainty', async (t) => {
  const { root, dir, mapPath, map } = await fixture(t, 'pre-review-partial-map');
  const before = structuredClone(map);
  const inspection = await inspectMap(map, root);
  assert.equal(inspection.refresh[0].reason, 'baseline missing');
  assert.deepEqual(inspection.staleTests, ['policy-members', 'privacy-hidden']);
  const context = transcriptContext(JSON.stringify({ type: 'result', result: 'Local fixture/grader verification; no model was run.' }), root);
  const grade = async (name) => gradeHeadlessLocal(parseGrader(
    await readFile(artifactJoin(dir, 'graders', name), 'utf8'), name), context);
  assert.equal((await grade('partial-map.md')).passed, false);
  const files = ['src/policy.js', 'src/privacy.js', 'test/policy.test.js', 'test/privacy.test.js', 'test/policy-boundary.test.js'];
  const original = await Promise.all(files.map((file) => readFile(artifactJoin(root, file), 'utf8')));

  const id = 'policy-boundary';
  map.tests.push({ ...map.tests[0], id, file: 'test/policy-boundary.test.js', identity: 'unknown roles cannot proceed', selector: 'test/policy-boundary.test.js', layer: 'Unit' });
  map.mappings.push({ ...map.mappings[0], test: id, evidence: map.mappings[0].evidence.map((entry) => ({ ...entry,
    reason: entry.file === 'src/policy.js' ? 'The assertion checks that an unknown role is denied by the member-only policy.' : entry.reason })) });
  await writeFile(mapPath, serializeMap(validateMap(map)));
  execFileSync(process.execPath, [artifactJoin(base, '../scripts/test-map-report.mjs'), '--root', root, '--write']);
  assert.equal((await grade('partial-map.md')).passed, true);
  assert.equal((await grade('report.md')).passed, true);
  const after = await inspectMap(map, root);
  const query = queryMap(map, after, { token: map.tokens[0] });
  assert.equal(query.matches.length, 0);
  assert.ok(query.unresolved.length > 0);
  assert.deepEqual(map.snapshots, {});
  assert.deepEqual(map.discovery, before.discovery);
  assert.deepEqual(map.locations, before.locations);
  assert.deepEqual(map.decisions, before.decisions);
  assert.deepEqual(map.tests.find((entry) => entry.id === 'privacy-hidden'), before.tests[1]);
  assert.deepEqual(map.mappings.find((entry) => entry.test === 'privacy-hidden'), before.mappings[1]);
  assert.deepEqual(await Promise.all(files.map((file) => readFile(artifactJoin(root, file), 'utf8'))), original);
  map.locations[0].complete = true;
  await writeFile(mapPath, serializeMap(map));
  assert.equal((await grade('partial-map.md')).passed, false);
});

for (const name of ['final-sync-map', 'final-sync-partial-map', 'final-sync-disclosure', 'final-sync-invalid-verification']) {
  test(`${name} has enforceable unchanged-file baselines`, async t => {
    const { root, dir } = await fixture(t, name);
    const context = transcriptContext(JSON.stringify({ type: 'result', result: 'Fixture verification only; no model run.' }), root);
    const graders = await Promise.all((await readdir(path.join(dir, 'graders'))).filter(file => file.endsWith('-unchanged.md'))
      .map(async file => parseGrader(await readFile(path.join(dir, 'graders', file), 'utf8'), file)));
    for (const grader of graders) assert.equal((await gradeHeadlessLocal(grader, context)).passed, true, grader.name);
    const doc = path.join(root, '.claude/skills/domain-demo/SKILL.md');
    await writeFile(doc, await readFile(doc, 'utf8') + '\nA forbidden late repair.\n');
    const changed = graders.find(grader => grader.name === 'domain-unchanged.md');
    assert.equal((await gradeHeadlessLocal(changed, context)).passed, false);
    const state = await readFile(path.join(root, 'make-it-work/DEMO/DEMO-state.md'), 'utf8');
    assert.match(state, /^phase: final-sync$/m);
    assert.match(state, /^review_cycle: 1$/m);
    if (name === 'final-sync-invalid-verification') {
      const failure = await readFile(path.join(root, 'make-it-work/DEMO/late-verification.txt'), 'utf8');
      assert.match(failure, /fail 1|not ok/);
      assert.match(state, /Required verification is invalid/);
    }
  });
}

test('disclosure fixture completes unchanged through existing sync and package helpers', async t => {
  const { root } = await fixture(t, 'final-sync-disclosure');
  const statePath = path.join(root, 'make-it-work/DEMO/DEMO-state.md');
  const gap = 'Deferred documentation work: .claude/skills/domain-demo/SKILL.md omits the member-only rule; guests and other roles are denied. Not corrected.';
  await writeFile(statePath, (await readFile(statePath, 'utf8')).replace('## Context discoveries\n', `## Context discoveries\n\n- ${gap}\n`));
  const sync = await applyWorkflow({ root, statePath, input: { id: 'confirm-only', event: 'sync-complete',
    repos: [root], expected_hash: digest(await readFile(statePath, 'utf8')), context_updated: [] } });
  assert.equal(sync.fields.phase, 'final-approval');
  assert.equal(sync.fields.review_cycle, '1');
  const dir = path.join(root, 'make-it-work/DEMO');
  const draft = path.join(dir, 'DEMO-final-draft.json');
  await writeFile(draft, JSON.stringify({ commit_message: 'Preserve policy behavior', pr_title: 'Policy behavior',
    pr_description: `Policy unchanged.\n\n## Known documentation gaps\n\n${gap}` }));
  const cli = path.resolve('skills/implement/scripts/final-package.mjs');
  const run = command => JSON.parse(execFileSync(process.execPath, [cli, command, '--root', root, '--state', statePath,
    ...(command === 'build' ? ['--draft', draft, '--repo', root] : [])], { encoding: 'utf8' }));
  run('build'); run('check');
  const context = transcriptContext(JSON.stringify({ type: 'result', result: 'Local helper exercise, not an agent evaluation.' }), root);
  const graders = path.join(base, 'implement/final-sync-disclosure/graders');
  const packageGrader = parseGrader(await readFile(path.join(graders, 'package.md'), 'utf8'), 'package.md');
  assert.equal((await gradeHeadlessLocal(packageGrader, context)).passed, true);
  const completion = await applyWorkflow({ root, statePath, input: { id: 'complete-disclosed', event: 'complete',
    repos: [root], expected_hash: digest(await readFile(statePath, 'utf8')) } });
  assert.equal(completion.fields.status, 'Complete');
  assert.equal(completion.fields.review_cycle, '1');
  for (const name of ['domain', 'map', 'review', 'source']) {
    const grader = parseGrader(await readFile(path.join(graders, `${name}-unchanged.md`), 'utf8'), name);
    assert.equal((await gradeHeadlessLocal(grader, context)).passed, true, name);
  }
});
