import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, realpath, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { implementReference } from '../../../scripts/lib/implement-layout.mjs';
import { initializeWorkflow, applyWorkflow } from './workflow.mjs';
import { parseState } from './render-status.mjs';
import { prepareReviewScope } from './review-scope.mjs';
import { writeReview } from '../../../scripts/review-report.mjs';

test('fresh Lightweight reaches completion with changed tests, stale maps and no mapping results', async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'lightweight-map-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
  git('init', '-b', 'main'); git('config', 'user.name', 'Test'); git('config', 'user.email', 'test@example.invalid');
  await mkdir(path.join(root, 'src'));
  await mkdir(path.join(root, '.claude/skills/domain-demo'), { recursive: true });
  await mkdir(path.join(root, '.claude/testing'), { recursive: true });
  await writeFile(path.join(root, '.claude/skills/domain-demo/SKILL.md'), '# Demo\nPreserve greeting behavior.\n');
  await writeFile(path.join(root, 'CLAUDE.md'), '# Skill Loading Gate\nLoad domain-demo.\n');
  await writeFile(path.join(root, '.gitignore'), '/make-it-work/\n');
  await writeFile(path.join(root, 'src/greeting.js'), 'module.exports = () => "Hello";\n');
  await writeFile(path.join(root, 'src/greeting.test.js'), '// Existing fixture\n');
  await writeFile(path.join(root, '.claude/testing/test-map.json'), 'malformed older map');
  await writeFile(path.join(root, '.claude/testing/TEST-MAP.md'), 'older report');
  git('add', '.'); git('commit', '-m', 'Fixture'); git('switch', '-c', 'DEMO');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'autopilot', base: 'main', repos: [root], branch_guard: 'Existing feature branch' });
  assert.equal(initialized.fields.test_map_policy_version, '1');
  const statePath = initialized.state;
  const ref = name => implementReference('DEMO', `DEMO-${name}`, initialized.fields);
  const file = name => path.join(root, ref(name));
  let sequence = 0;
  const apply = (event, extra = {}) => readFile(statePath, 'utf8').then(bytes => applyWorkflow({ root, statePath, input: { event, id: `map-${++sequence}`, expected_hash: digest(bytes), repos: [root], ...extra } }));
  const handoff = async (stage, body) => {
    const target = path.join(path.dirname(statePath), 'DEMO-handoffs', `${stage}-1.json`);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1, stage, status: 'done', ...body }));
    return path.relative(root, target);
  };
  await apply('context-ready');
  await apply('mode', { mode: 'lightweight', risk: 'low', source: 'assessed', rationale: 'Small greeting change.' });
  await writeFile(file('spec.md'), '# Greeting\nAC1: Include the supplied name.\n');
  await apply('handoff', { handoff: await handoff('gaps', { outcome: 'SPEC_SAVED', artifacts: { spec: ref('spec.md') }, data: { tbd_items: 0, context_updated: [] } }) });
  await writeFile(path.join(root, 'src/greeting.js'), 'module.exports = name => `Hello ${name}`;\n');
  await writeFile(path.join(root, 'src/greeting.test.js'), '// Changed test fixture\n');
  await writeFile(file('lightweight.md'), '# Implementation\n## Summary\nIncludes the name.\n## Changed paths\nsrc/greeting.js; src/greeting.test.js\n## Checks\nNo commands run; independent review remains.\n## Discoveries\nNone.\n## Risk signal\nnone\n');
  await apply('handoff', { handoff: await handoff('implement', { outcome: 'IMPLEMENTED', artifacts: { report: ref('lightweight.md') }, data: { changed_paths: ['src/greeting.js', 'src/greeting.test.js'], checks: [], discoveries: [], risk_signal: null } }) });

  // The controller rejects accidental map edits before freezing review scope.
  const map = path.join(root, '.claude/testing/test-map.json');
  await writeFile(map, 'worker edit');
  await assert.rejects(apply('review-context', { context_updated: [], review_requirements: [] }), /excluded by lightweight/);
  await writeFile(map, 'malformed older map'); // Explicit fixture restoration, never controller repair.
  await apply('review-context', { context_updated: [], review_requirements: [{ repo: root, skills: [{ name: 'domain-demo', method: 'Read' }], reason: 'Greeting domain.' }] });
  const target = await prepareReviewScope(root, statePath);
  const frozen = JSON.parse(await readFile(path.join(root, target.review_target), 'utf8'));
  assert.deepEqual(frozen.verification_context.test_map_policy, { version: 1, policy: 'disabled' });
  const checks = frozen.review_requirements.map(r => ({ repo: r.repo, skills: r.skills.map(s => ({ ...s, rules: [{ line: 2, rule: 'Preserve greeting behavior.', observation: 'Inspected greeting function.', result: 'satisfied' }] })) }));
  const review = await writeReview(root, { version: 1, ticket: 'DEMO', branch: 'DEMO', commit: `working tree on ${git('rev-parse', 'HEAD')}`, working_tree: true, coverage: 'Reviewed all changed fixture paths; semantic agent review is separate.', findings: [], repo_roots: { [path.basename(root)]: root }, review_limitations: [], review_checks: checks, review_target: target.review_target, review_target_sha256: target.sha256,
    review_scope: target.repos.map(repo => ({ repo: path.basename(root), base: repo.base, scope: 'branch', paths: repo.paths })), implement: { handoff_version: 1, plan_version: 1, review_cycle: 1, review_scope_version: 1 } });
  await apply('handoff', { handoff: path.relative(root, review.handoff) });
  await apply('sync-complete');
  await writeFile(file('final-draft.json'), JSON.stringify({ commit_message: 'Include name', pr_title: 'Include name', pr_description: 'Greeting behavior changed.' }));
  execFileSync(process.execPath, [path.resolve('skills/implement/scripts/final-package.mjs'), 'build', '--root', root, '--state', statePath, '--draft', file('final-draft.json'), '--repo', root, '--base', 'main'], { stdio: 'pipe' });
  assert.deepEqual(JSON.parse(await readFile(file('final-package.json'), 'utf8')).test_map_maintenance, []);
  await writeFile(map, 'late worker edit');
  await assert.rejects(apply('complete'), /excluded by lightweight/);
  await writeFile(map, 'malformed older map');
  await apply('complete');
  assert.equal(parseState(await readFile(statePath, 'utf8')).fields.status, 'Complete');
  assert.equal(await readFile(map, 'utf8'), 'malformed older map');
  assert.equal(await readFile(path.join(root, '.claude/testing/TEST-MAP.md'), 'utf8'), 'older report');
});
