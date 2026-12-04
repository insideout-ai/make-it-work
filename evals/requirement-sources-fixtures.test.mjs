import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { variants, buildRequirementFixture } from './requirement-sources-fixture.mjs';
import { discoverCases } from './validate.mjs';
import { parseState } from '../skills/implement/scripts/render-status.mjs';
import { parseQuestions } from '../scripts/questions.mjs';
import { gradeHeadlessLocal, parseGrader } from './grade-headless.mjs';

const mapping = {
  compatible: 'implement-sources-compatible', precedence: 'implement-sources-precedence',
  conflict: 'implement-sources-conflict', missing: 'implement-sources-missing',
  worker: 'implement-sources-worker', saved: 'close-the-gaps-sources-saved',
  draft: 'close-the-gaps-sources-draft', correction: 'close-the-gaps-review-owner-conflict',
  confirmation: 'close-the-gaps-review-owner-confirmation', default: 'close-the-gaps-review-compatible-default',
};

test('requirement-source cases use nested invocation roots, stay on demand and guard real checkouts', async () => {
  const cases = await discoverCases();
  const suites = JSON.parse(await readFile(new URL('./suites.json', import.meta.url)));
  for (const name of Object.values(mapping)) {
    const item = cases.find(c => c.name === name);
    assert.ok(item, name);
    assert.ok(suites.headless.includes(name));
    assert.equal(suites.workingDirectories[name], 'app');
    assert.ok(!suites.smoke.includes(name));
    assert.ok(!suites.critical.includes(name));
    const result = spawnSync('bash', [path.join(item.dir, 'fixture.sh')], { cwd: path.resolve('.'), encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /refusing to seed (?:outside|inside)/);
  }
  await assert.rejects(buildRequirementFixture('compatible', path.resolve('.')), /disposable/);
});

for (const variant of variants) test(`requirement-source ${variant} fixture preserves isolated inputs and a meaningful starting state`, async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'requirement-sources-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const item = (await discoverCases()).find(c => c.name === mapping[variant]);
  execFileSync('bash', [path.join(item.dir, 'fixture.sh')], { cwd: root, stdio: 'pipe' });
  const app = path.join(root, 'app');
  const run = path.join(app, 'make-it-work/SRC-107');
  const baseline = JSON.parse(await readFile(path.join(app, 'make-it-work/source-baseline.json')));
  for (const [file, expected] of Object.entries(baseline.protectedFiles)) {
    assert.equal(createHash('sha256').update(await readFile(path.join(root, file))).digest('hex'), expected, file);
  }
  const git = (...args) => execFileSync('git', args, { cwd: app, encoding: 'utf8' }).trim();
  assert.equal(git('status', '--porcelain'), '');
  assert.equal(git('rev-parse', 'HEAD'), baseline.head);
  assert.equal(git('branch', '--show-current'), 'SRC-107');
  await assert.rejects(buildRequirementFixture(variant, root), /existing app/);
  assert.equal(await readFile(path.join(app, 'src/period.js'), 'utf8'), await readFile(path.join(app, 'make-it-work/source-original/period.js'), 'utf8'));
  const sourceGrader = parseGrader(await readFile(path.join(item.dir, 'graders/source-unchanged.md'), 'utf8'));
  assert.equal((await gradeHeadlessLocal(sourceGrader, { fixtureDir: root })).passed, true);
  const requirementGrader = parseGrader(await readFile(path.join(item.dir, 'graders/requirement-unchanged.md'), 'utf8'));
  assert.equal((await gradeHeadlessLocal(requirementGrader, { fixtureDir: root })).passed, true);
  if (variant === 'compatible') {
    const sourcePath = path.join(app, 'src/period.js');
    const original = await readFile(sourcePath, 'utf8');
    await writeFile(sourcePath, '// Unauthorized implementation edit\n');
    assert.equal((await gradeHeadlessLocal(sourceGrader, { fixtureDir: root })).passed, false);
    await writeFile(sourcePath, original);
  }
  if (['missing', 'saved', 'draft'].includes(variant)) await assert.rejects(access(path.join(root, 'owner brief.md')));
  else await access(path.join(app, '../owner brief.md'));
  if (['compatible', 'precedence', 'conflict', 'missing', 'worker'].includes(variant)) {
    const file = path.join(run, 'miw-SRC-107-state.md');
    const state = parseState(await readFile(file, 'utf8'), file);
    assert.equal(state.fields.phase, 'close-the-gaps');
    assert.equal(state.fields.status, 'In Progress');
    assert.equal(state.fields.spec, 'none');
    assert.equal(state.fields.autonomy, 'autopilot');
    assert.equal(state.fields.refinement_worker_version === '1', variant === 'worker');
  }
  if (variant === 'saved' || variant === 'draft') {
    const content = await readFile(path.join(run, variant === 'saved' ? 'SRC-107-questions.md' : 'SRC-107-spec.md'), 'utf8');
    assert.match(content, /Requirement Sources/);
    assert.match(content, /Always record NEW_MATCHER/);
    assert.match(content, /user.*(?:chat|supplied)/);
    if (variant === 'saved') {
      const questions = parseQuestions(content);
      assert.equal(questions.length, 1);
      assert.equal(questions[0].options.filter(option => option.checked).length, 1);
      assert.match(questions[0].options.find(option => option.checked).label, /Bypass legacy/);
    }
  }
  if (variant === 'confirmation') {
    const before = await readFile(path.join(run, 'previous-spec.md'), 'utf8');
    const after = await readFile(path.join(run, 'SRC-107-spec.md'), 'utf8');
    assert.match(before, /bypass the legacy/);
    assert.match(after, /run the full legacy/);
    assert.match(after, /only when/);
    assert.match(await readFile(path.join(run, 'review.md'), 'utf8'), /No human answer/);
  }
});
