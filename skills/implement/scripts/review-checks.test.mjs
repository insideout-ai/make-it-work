import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { reviewRequirements, validateReviewChecks } from './review-checks.mjs';

test('completed reviews require applied skill rules and bounded mapping assessment; stale mappings remain qualified', async t => {
  const root = await realpath(await mkdtemp(artifactJoin(os.tmpdir(), 'review-checks-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const [name, text] of [['domain-sessions', '# Sessions\nKeep session details when calendar lookup fails.\n'], ['test-strategy', '# Strategy\n## Test Map\nAssess actual assertions and retain unknown freshness.\n']]) {
    await mkdir(artifactJoin(root, '.claude/skills', name), { recursive: true });
    await writeFile(artifactJoin(root, '.claude/skills', name, 'SKILL.md'), text);
  }
  const req = await reviewRequirements([root], [{ repo: root, reason: 'Session detail changes', skills: [{ name: 'domain-sessions', method: 'Skill' }] }], [{ repo: root, affected_tests: ['src/session.test.js'] }]);
  assert.deepEqual(req[0].skills.map(s => s.name), ['domain-sessions', 'test-strategy']);
  const checks = [{ repo: root, skills: req[0].skills.map(s => ({ name: s.name, method: s.method, sha256: s.sha256,
    rules: [{ line: 2, rule: 'Keep documented session and testing behavior', observation: 'Inspected the fallback assertion and its session relationship', result: 'satisfied' }] })),
    test_map: { status: 'assessed', note: 'Affected assertions map to the session flow; persistent freshness is uncertain.', tests: [{ file: 'src/session.test.js', result: 'stale', observation: 'Assertion verifies session-only fallback; retained baseline is stale' }] } }];
  assert.deepEqual(validateReviewChecks(checks, req), checks);
  for (const change of [c => c[0].skills.pop(), c => c[0].skills[0].rules = [], c => c[0].skills[0].method = 'Read', c => c[0].test_map.status = 'blocked', c => c[0].test_map.tests = []]) {
    const invalid = structuredClone(checks); change(invalid); assert.throws(() => validateReviewChecks(invalid, req));
  }
  assert.throws(() => validateReviewChecks([], req), /every repository/);
  assert.equal(await readFile(artifactJoin(root, '.claude/skills/domain-sessions/SKILL.md'), 'utf8'), '# Sessions\nKeep session details when calendar lookup fails.\n');
});

test('saved map or inspected affected tests require mapping review without a strategy skill', async t => {
  const root = await realpath(await mkdtemp(artifactJoin(os.tmpdir(), 'focused-review-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const selection = [{ repo: root, skills: [], reason: 'Focused payment behavior.' }];
  const maintenance = [{ repo: root, affected_tests: ['test/pay.test.js'] }];
  let requirements = await reviewRequirements([root], selection, maintenance);
  assert.equal(requirements[0].test_map.required, true);
  assert.deepEqual(requirements[0].skills, []);
  const checks = [{ repo: root, skills: [], test_map: { status: 'not-applicable', note: 'No strategy.', tests: [] } }];
  assert.throws(() => validateReviewChecks(checks, requirements), /Assess the affected test mappings/);
  await mkdir(artifactJoin(root, '.claude/testing'), { recursive: true });
  await writeFile(artifactJoin(root, '.claude/testing/test-map.json'), '{}');
  requirements = await reviewRequirements([root], selection);
  assert.equal(requirements[0].test_map.required, true); // malformed map also needs an honest unresolved assessment
  checks[0].test_map = { status: 'assessed', note: 'Saved map is malformed; relationships unresolved.', tests: [] };
  assert.deepEqual(validateReviewChecks(checks, requirements), checks);
});
