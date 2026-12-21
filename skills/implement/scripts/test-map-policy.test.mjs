import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { captureTestMapBaseline, checkTestMapWrites, testMapPolicy, TEST_MAP_FILES } from './test-map-policy.mjs';
import { assessContextMaintenance, checkContextMaintenance } from './context-maintenance.mjs';
import { reviewRequirements, validateReviewChecks, reviewChecksText } from './review-checks.mjs';

async function fixture(t, mode, content = null) {
  const repo = await realpath(await mkdtemp(path.join(os.tmpdir(), 'mode-map-')));
  t.after(() => rm(repo, { recursive: true, force: true }));
  await mkdir(path.join(repo, '.claude/testing'), { recursive: true });
  await mkdir(path.join(repo, '.claude/skills/test-strategy'), { recursive: true });
  await writeFile(path.join(repo, '.claude/skills/test-strategy/SKILL.md'), '# Strategy\nUse the existing runner.\n## Test Map\nMaintain mappings.\n');
  if (content !== null) for (const file of TEST_MAP_FILES) await writeFile(path.join(repo, file), content);
  const fields = { test_map_policy_version: '1', mode, review_context_version: '2', workspace_snapshot: JSON.stringify([{ root: repo }]), test_map_baseline: JSON.stringify(await captureTestMapBaseline([repo])) };
  return { repo, fields };
}

test('only explicit fresh-run TDD enables mapping; older contracts remain legacy', () => {
  for (const mode of ['none', 'lightweight', 'planned']) assert.equal(testMapPolicy({ test_map_policy_version: '1', mode }), 'disabled');
  assert.equal(testMapPolicy({ test_map_policy_version: '1', mode: 'tdd' }), 'enabled');
  for (const mode of ['lightweight', 'planned', 'tdd']) assert.equal(testMapPolicy({ mode }), 'legacy');
  assert.throws(() => testMapPolicy({ test_map_policy_version: '2' }), /Unsupported/);
});

for (const mode of ['lightweight', 'planned']) for (const content of [null, 'not valid map JSON', '{"schemaVersion":2,"snapshots":{}}']) {
  test(`${mode} skips maintenance and mapping review with ${content === null ? 'missing' : 'unusable'} map`, async t => {
    const { repo, fields } = await fixture(t, mode, content);
    // No maintenance record, map parse, or semantic freshness inspection.
    assert.deepEqual(await assessContextMaintenance(repo, [repo], undefined, { fields }), []);
    assert.deepEqual(await checkContextMaintenance(repo, fields), []);
    const requirements = await reviewRequirements([repo], [{ repo, skills: [], reason: 'Changed behavior.' }], [{ repo, affected_tests: ['test/changed.test.js'] }], { fields });
    assert.deepEqual(requirements[0].test_map, { policy: 'disabled', required: false, affected_tests: [] });
    // Keep real strategy loading/rule application; omit only the mapping result.
    const checks = [{ repo, skills: requirements[0].skills.map(skill => ({ ...skill, rules: [{ line: 2, rule: 'Use existing runner.', observation: 'Actual configured command inspected.', result: 'satisfied' }] })) }];
    assert.deepEqual(validateReviewChecks(checks, requirements), checks);
    assert.doesNotMatch(reviewChecksText(checks), /Test mapping|missing/i);
    assert.throws(() => validateReviewChecks([{ repo, skills: [] }], requirements), /test-strategy loading/);
  });
}

for (const mode of ['lightweight', 'planned']) test(`${mode} protects starting bytes without reverting user changes`, async t => {
  const { repo, fields } = await fixture(t, mode, 'pre-existing local user changes');
  for (const file of TEST_MAP_FILES) {
    const target = path.join(repo, file);
    await writeFile(target, 'unexpected worker edit');
    await assert.rejects(checkTestMapWrites(fields), /excluded by .* mode/);
    assert.equal(await readFile(target, 'utf8'), 'unexpected worker edit');
    await writeFile(target, 'pre-existing local user changes');
    await rm(target);
    await assert.rejects(checkContextMaintenance(repo, fields), /excluded by .* mode/);
    await writeFile(target, 'pre-existing local user changes');
  }
  await checkTestMapWrites(fields);
  await writeFile(path.join(repo, TEST_MAP_FILES[0]), 'unexpected worker edit');
  assert.deepEqual(await captureTestMapBaseline([repo], JSON.parse(fields.test_map_baseline)), JSON.parse(fields.test_map_baseline), 'never recapture an existing root');
});

test('creation, lost baselines and newly approved repos cannot bypass the write guard', async t => {
  const { repo, fields } = await fixture(t, 'lightweight');
  await writeFile(path.join(repo, TEST_MAP_FILES[0]), '{}');
  await assert.rejects(checkTestMapWrites(fields), /excluded by lightweight/);
  await assert.rejects(checkTestMapWrites({ ...fields, test_map_baseline: 'none' }), /do not recapture/);
  const added = await fixture(t, 'planned', 'older user content');
  fields.workspace_version = '1';
  fields.workspace_contract = JSON.stringify({ repos: [{ root: added.repo }] });
  await assert.rejects(checkTestMapWrites(fields), /missing for/);
  fields.test_map_baseline = JSON.stringify(await captureTestMapBaseline([added.repo], JSON.parse(fields.test_map_baseline)));
  await checkTestMapWrites(fields);
  await writeFile(path.join(added.repo, TEST_MAP_FILES[1]), 'worker edit');
  await assert.rejects(checkTestMapWrites(fields), /excluded by lightweight/);
});

test('write guard detects changes through a pre-existing map symlink', async t => {
  const { repo, fields } = await fixture(t, 'planned');
  const target = path.join(repo, 'user-map.json');
  await writeFile(target, 'existing content');
  await symlink(target, path.join(repo, TEST_MAP_FILES[0]));
  fields.test_map_baseline = JSON.stringify(await captureTestMapBaseline([repo]));
  await checkTestMapWrites(fields);
  await writeFile(target, 'changed content');
  await assert.rejects(checkTestMapWrites(fields), /excluded by planned/);
});

test('fresh TDD and old Lightweight/Planned still reject missing maintenance and review evidence', async t => {
  for (const mode of ['tdd', 'lightweight', 'planned']) {
    const { repo, fields } = await fixture(t, mode, '{}');
    if (mode !== 'tdd') delete fields.test_map_policy_version;
    await assert.rejects(assessContextMaintenance(repo, [repo], undefined, { fields }), /one assessment/);
    await assert.rejects(checkContextMaintenance(repo, fields), /assessment is missing/);
    const requirements = await reviewRequirements([repo], [{ repo, skills: [], reason: 'Affected test.' }], [{ repo, affected_tests: ['test/changed.test.js'] }], { fields });
    assert.equal(requirements[0].test_map.required, true);
    const skills = requirements[0].skills.map(skill => ({ ...skill, rules: [{ line: 2, rule: 'Keep testing rules.', observation: 'Read actual test assertions.', result: 'satisfied' }] }));
    assert.throws(() => validateReviewChecks([{ repo, skills }], requirements), /Assess the affected test mappings/);
  }
});

test('fresh TDD accepts maintained evidence and still invalidates it after map changes', async t => {
  const { repo, fields } = await fixture(t, 'tdd');
  const map = { schemaVersion: 1, productRepo: 'app', repos: [{ id: 'app', root: '.' }], tokens: [],
    locations: [{ id: 'local', repo: 'app', complete: false, paths: ['test'], config: [], assessedTokens: [] }],
    tests: [{ id: 'new', location: 'local', file: 'test/changed.test.js', identity: 'normal case', placement: 'separate', granularity: 'test', selector: null }],
    mappings: [], decisions: [], snapshots: {} };
  await writeFile(path.join(repo, TEST_MAP_FILES[0]), JSON.stringify(map));
  await writeFile(path.join(repo, TEST_MAP_FILES[1]), '# Existing TDD report');
  await writeFile(path.join(repo, 'maintenance.txt'), 'Assessed changed test assertions against the final documented behavior.');
  const record = { repo, status: 'maintained', affected_tests: ['test/changed.test.js'], reason: 'Affected mappings reconciled; full inventory remains incomplete.', evidence: ['maintenance.txt'] };
  const saved = await assessContextMaintenance(repo, [repo], [record], { fields });
  fields.test_map_maintenance = JSON.stringify(saved);
  assert.deepEqual(await checkContextMaintenance(repo, fields), saved);
  await writeFile(path.join(repo, TEST_MAP_FILES[0]), JSON.stringify({ ...map, snapshots: { app: {} } }));
  await assert.rejects(checkContextMaintenance(repo, fields), /evidence changed/);
});
