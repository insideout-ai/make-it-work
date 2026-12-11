import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { allocateSession } from '../../../scripts/session-workspace.mjs';
import { writeAssessmentReport } from '../../../scripts/repo-assessment.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { prepareScope, approveScope, runScope } from './workspace-scope.mjs';
import { applyWorkflow, transition } from './workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { parseState } from './render-status.mjs';
import { prepareRename, runRename, renameStatus } from './branch-rename.mjs';
import { renameRecord } from './branch-rename-guard.mjs';
import { checkpointDashboard } from './dashboard-checkpoint.mjs';
import { deliverySnapshots } from './review-scope.mjs';
import { testingReadiness, readinessPaths, checkTestingReadiness } from './testing-readiness.mjs';
import { assessRepoImpact, checkRepoImpact, impactDefinition } from './repo-impact.mjs';

const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: 'pipe' }).trim();
const consent = { source: 'user', via: 'chat', workers: [] };
async function fixture(t, count = 1) {
  const temp = await realpath(await mkdtemp(path.join(os.tmpdir(), 'branch-rename-')));
  t.after(() => rm(temp, { recursive: true, force: true }));
  const source = path.join(temp, 'source'); await mkdir(source);
  for (const id of ['api', 'web'].slice(0, count)) {
    const repo = path.join(source, id); await mkdir(repo);
    git(repo, 'init', '-qb', 'main'); git(repo, 'config', 'user.name', 'Test'); git(repo, 'config', 'user.email', 'test@example.invalid');
    await writeFile(path.join(repo, 'code.txt'), 'baseline\n'); git(repo, 'add', '.'); git(repo, 'commit', '-qm', 'Baseline');
  }
  const session = await allocateSession(count === 1 ? path.join(source, 'api') : source, { ticket: 'DEMO' });
  const root = session.artifact_root;
  const report = await writeAssessmentReport(count === 1 ? path.join(source, 'api') : source, { ticket: 'DEMO', markdown: '# Repositories\n\n## Assessment Evidence\n',
    assessments: session.repositories.map(repo => ({ id: repo.id, status: 'Definite', search: 'code.txt:1' })) }, { artifactRoot: root });
  const preview = await prepareScope(root, { ticket: 'DEMO', report: path.relative(root, report.file),
    repos: session.repositories.map(repo => ({ id: repo.id, base: 'main', reason: 'code.txt:1' })) });
  await approveScope(root, 'DEMO', preview.hash, consent); await runScope(root, 'DEMO', preview.hash);
  const roots = preview.plan.repos.map(repo => repo.root);
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'guided', repos: roots, branch_guard: 'Approved worktree' });
  const statePath = initialized.state;
  let serial = 0;
  const apply = async (event, extra = {}) => applyWorkflow({ root, statePath, render: async () => null, input: {
    id: `event-${++serial}`, event, expected_hash: digest(await readFile(statePath, 'utf8')), repos: roots, ...extra } });
  const state = async () => parseState(await readFile(statePath, 'utf8'), statePath);
  const repo = roots[0], repo_id = preview.plan.repos[0].id;
  await apply('pause', { reason: 'User requested branch rename' });
  const prepare = (branch = 'DEMO-descriptive', extra = {}) => prepareRename(root, statePath, { repo_id, branch, workers: [], ...extra });
  const run = (hash, input = consent, options = { render: async () => null }) => runRename(root, statePath, hash, input, options);
  return { temp, source, root, statePath, repo, repo_id, roots, apply, state, prepare, run };
}
async function changeFields(f, changes) {
  let md = await readFile(f.statePath, 'utf8');
  for (const [key, value] of Object.entries(changes)) md = md.replace(new RegExp(`^${key}:.*$`, 'm'), `${key}: ${value}`);
  await writeFile(f.statePath, md);
}

test('approved pre-review rename preserves staged, unstaged, untracked work and original evidence; resume and delivery snapshots use new name', async t => {
  const f = await fixture(t);
  await f.apply('resume', { blocker_resolved: true });
  await writeFile(path.join(f.repo, 'code.txt'), 'staged\n'); git(f.repo, 'add', 'code.txt');
  await writeFile(path.join(f.repo, 'code.txt'), 'unstaged\n'); await writeFile(path.join(f.repo, 'new.txt'), 'untracked\n');
  await f.apply('pause', { reason: 'Rename at checkpoint' });
  const before = await f.state(), head = git(f.repo, 'rev-parse', 'HEAD'), index = git(f.repo, 'ls-files', '--stage');
  const scopePath = artifactJoin(path.dirname(f.statePath), 'DEMO-workspace.json'), originalScope = await readFile(scopePath, 'utf8');
  const p = await f.prepare();
  assert.equal(git(f.repo, 'branch', '--show-current'), p.from);
  await assert.rejects(f.run(p.hash, { source: 'policy', via: 'chat', workers: [] }), /explicit user/);
  await assert.rejects(f.run('wrong'), /exact prepared/);
  await f.run(p.hash);
  assert.equal(git(f.repo, 'branch', '--show-current'), p.to);
  assert.equal(git(f.repo, 'rev-parse', 'HEAD'), head);
  assert.equal(git(f.repo, 'ls-files', '--stage'), index);
  assert.equal(await readFile(path.join(f.repo, 'code.txt'), 'utf8'), 'unstaged\n');
  assert.equal(await readFile(path.join(f.repo, 'new.txt'), 'utf8'), 'untracked\n');
  const after = await f.state();
  assert.equal(after.fields.review_baseline, before.fields.review_baseline);
  assert.equal(after.fields.implementation_baseline, before.fields.implementation_baseline);
  assert.equal(await readFile(scopePath, 'utf8'), originalScope);
  assert.equal((await renameStatus(f.root, f.statePath)).status, 'applied');
  assert.equal((await f.run(p.hash)).replayed, true);
  await f.apply('resume', { blocker_resolved: true });
  assert.equal((await deliverySnapshots(f.root, await f.state()))[0].branch, p.to);
  git(f.repo, 'branch', '-m', 'manual-rename');
  await assert.rejects(f.apply('context-ready'), /Branch differs/);
});

test('renames can chain and affect only the selected repository in a multi-repo session', async t => {
  const f = await fixture(t, 2), other = f.roots.find(root => root !== f.repo), originalOther = git(other, 'branch', '--show-current');
  await f.run((await f.prepare()).hash);
  await f.run((await f.prepare('DEMO-second-name')).hash);
  assert.equal(git(other, 'branch', '--show-current'), originalOther);
  assert.equal(JSON.parse((await f.state()).fields.workspace_contract).branch_renames.length, 2);
  await f.apply('resume', { blocker_resolved: true });
  assert.equal((await deliverySnapshots(f.root, await f.state())).find(repo => repo.path === f.repo).branch, 'DEMO-second-name');
});

test('stale state, staging-only, content, untracked, HEAD and base changes reject approved rename', async t => {
  for (const mutation of ['state', 'index', 'content', 'untracked', 'head', 'base']) {
    await t.test(mutation, async t => {
      const f = await fixture(t);
      await writeFile(path.join(f.repo, 'code.txt'), 'local work\n'); await f.apply('pause', { reason: 'Snapshot local work' });
      const p = await f.prepare();
      if (mutation === 'state') await f.apply('pause', { reason: 'Changed checkpoint' });
      if (mutation === 'index') git(f.repo, 'add', 'code.txt');
      if (mutation === 'content') await writeFile(path.join(f.repo, 'code.txt'), 'changed\n');
      if (mutation === 'untracked') await writeFile(path.join(f.repo, 'new.txt'), 'new\n');
      if (mutation === 'head') { git(f.repo, 'add', '.'); git(f.repo, 'commit', '-qm', 'Changed HEAD'); }
      if (mutation === 'base') {
        const sha = git(f.repo, 'commit-tree', 'HEAD^{tree}', '-p', 'HEAD', '-m', 'Moved base'); git(f.repo, 'update-ref', 'refs/heads/main', sha);
      }
      await assert.rejects(f.run(p.hash), /state changed|snapshot changed/i);
      assert.equal(git(f.repo, 'branch', '--show-current'), p.from);
    });
  }
});

test('review entry locks naming permanently even if review cycle is reset', async t => {
  const f = await fixture(t);
  const current = await f.state();
  const entered = transition({ ...current, fields: { ...current.fields, status: 'In Progress', phase: 'final-sync', review: 'clean' } },
    { event: 'refresh-review', delivery_scope_changed: true });
  assert.equal(entered.fields.code_review_started, 'true');
  await changeFields(f, { code_review_started: 'true', phase: 'execute', review_cycle: '0' });
  await assert.rejects(f.prepare(), /locked once code review/);
});

test('legacy capability, pending inputs, review artifacts and live worker observations refuse naming changes', async t => {
  for (const blocker of ['legacy', 'pending', 'review', 'workers', 'dispatch']) {
    await t.test(blocker, async t => {
      const f = await fixture(t);
      if (blocker === 'legacy') await writeFile(f.statePath, (await readFile(f.statePath, 'utf8')).replace(/^branch_rename_version:.*\n/m, '').replace(/^code_review_started:.*\n/m, ''));
      if (blocker === 'pending') await f.apply('await-input', { pending: { id: 'question', kind: 'question', question: 'Choose?', choices: [{ id: 'yes', label: 'Yes' }] } });
      if (blocker === 'review') await writeFile(artifactJoin(path.dirname(f.statePath), 'DEMO-review-target-1.json'), '{}');
      if (blocker === 'dispatch') await writeFile(artifactJoin(path.dirname(f.statePath), 'DEMO-refinement-worker.json'), JSON.stringify({ status: 'running' }));
      await assert.rejects(f.prepare('DEMO-name', blocker === 'workers' ? { workers: ['running-agent'] } : {}), /does not support|blocking inputs|locked|workers|worker/);
    });
  }
});

test('invalid, existing and upstream-bound branch names are refused', async t => {
  const f = await fixture(t);
  for (const name of ['bad name', '-bad', 'main', 'bad|name']) await assert.rejects(f.prepare(name), /Invalid|different/);
  git(f.repo, 'branch', 'taken'); await assert.rejects(f.prepare('taken'), /already exists/);
  await assert.rejects(f.prepare('TAKEN'), /already exists/);
  await assert.rejects(f.prepare('taken/child'), /namespace/);
  git(f.repo, 'branch', 'parent/child'); await assert.rejects(f.prepare('parent'), /namespace/);
  const branch = git(f.repo, 'branch', '--show-current');
  git(f.repo, 'config', `branch.${branch}.remote`, 'origin');
  await assert.rejects(f.prepare(), /Upstream-bound/);
});

test('fresh remote checks reject published names and unavailable push destinations', async t => {
  const f = await fixture(t), remote = path.join(f.temp, 'remote.git');
  git(f.temp, 'init', '--bare', remote); git(f.repo, 'remote', 'add', 'origin', remote);
  const p = await f.prepare();
  git(f.repo, 'push', 'origin', `HEAD:refs/heads/${p.to}`);
  await assert.rejects(f.run(p.hash), /published/);
  git(f.repo, 'push', 'origin', '--delete', p.to);
  git(f.repo, 'remote', 'set-url', '--push', 'origin', path.join(f.temp, 'missing.git'));
  await assert.rejects(f.prepare(), /Cannot verify/);
});

test('interrupted operations recover before Git rename, after Git rename and after state write', async t => {
  for (const boundary of ['before-git', 'after-git', 'after-state']) {
    await t.test(boundary, async t => {
      const f = await fixture(t), p = await f.prepare(), saved = await renameRecord(f.statePath);
      // Materialize the exact durable boundary of an interrupted run. Result
      // construction is captured from a real successful operation, not duplicated.
      await f.run(p.hash);
      const applied = JSON.parse(await readFile(saved.file, 'utf8'));
      applied.status = 'running';
      if (boundary !== 'after-state') await writeFile(f.statePath, applied.original_state);
      if (boundary === 'before-git') git(f.repo, 'branch', '-m', p.from);
      await writeFile(saved.file, JSON.stringify(applied));
      await assert.rejects(f.apply('resume', { blocker_resolved: true }), /rename recovery is pending/);
      await assert.rejects(checkpointDashboard(f.statePath, { activity: 'Continue work' }), /rename recovery is pending/);
      await assert.rejects(checkpointDashboard(f.statePath), /rename recovery is pending/);
      await f.run(p.hash);
      assert.equal(git(f.repo, 'branch', '--show-current'), p.to);
      assert.equal((await f.state()).audit.filter(row => row.outcome.startsWith('Branch renamed:')).length, 1);
      await f.apply('resume', { blocker_resolved: true });
    });
  }
});

test('recovery refuses drift and a state lock prevents concurrent rename or workflow changes', async t => {
  const f = await fixture(t), p = await f.prepare(), saved = await renameRecord(f.statePath);
  await writeFile(`${f.statePath}.lock`, 'other process');
  await assert.rejects(f.run(p.hash), /Checkpoint is locked/);
  await assert.rejects(f.apply('resume', { blocker_resolved: true }), /Checkpoint is locked/);
  await rm(`${f.statePath}.lock`);
  await f.run(p.hash);
  const record = JSON.parse(await readFile(saved.file, 'utf8')); record.status = 'running';
  await writeFile(saved.file, JSON.stringify(record));
  await writeFile(path.join(f.repo, 'code.txt'), 'concurrent change');
  await assert.rejects(f.run(p.hash), /snapshot changed/);
  assert.equal((await renameStatus(f.root, f.statePath)).status, 'running');
});

test('CLI recovers an ambiguous Git failure during planning, renders the dashboard and supports a later implementation rename', async t => {
  const f = await fixture(t);
  await changeFields(f, { phase: 'plan' });
  const helper = path.resolve('skills/implement/scripts/branch-rename.mjs');
  const request = path.join(f.temp, 'request.json'), approval = path.join(f.temp, 'approval.json');
  await writeFile(request, JSON.stringify({ repo_id: f.repo_id, branch: 'DEMO-cli-name', workers: [] }));
  await writeFile(approval, JSON.stringify(consent));
  const cli = (action, extra = [], env = process.env) => JSON.parse(execFileSync(process.execPath,
    [helper, action, '--root', f.root, '--state', f.statePath, ...extra], { encoding: 'utf8', env, stdio: 'pipe' }));
  const p = cli('prepare', ['--input', request]);
  const bin = path.join(f.temp, 'bin'); await mkdir(bin);
  const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
  const quotedGit = "'" + realGit.replaceAll("'", "'\\''") + "'";
  await writeFile(path.join(bin, 'git'), `#!/bin/sh\nif [ "$3" = "branch" ] && [ "$4" = "-m" ]; then\n  ${quotedGit} "$@"\n  exit 71\nfi\nexec ${quotedGit} "$@"\n`, { mode: 0o755 });
  assert.throws(() => cli('run', ['--hash', p.hash, '--input', approval], { ...process.env, PATH: `${bin}:${process.env.PATH}` }));
  assert.equal(git(f.repo, 'branch', '--show-current'), p.to, 'Git succeeded even though its command reported failure');
  assert.equal(cli('status').status, 'running');
  assert.equal((await f.state()).fields.branch, p.from, 'state remains at the old durable checkpoint');
  const recovered = cli('run', ['--hash', p.hash, '--input', approval]);
  assert.equal(recovered.status, 'applied'); assert.ok(recovered.dashboard);
  assert.match(await readFile(recovered.dashboard, 'utf8'), /DEMO-cli-name/);
  await f.apply('resume', { blocker_resolved: true });
  await f.apply('pause', { reason: 'Another naming request' });
  await changeFields(f, { phase: 'execute' });
  await f.run((await f.prepare('DEMO-implementation-name')).hash);
  assert.equal((await f.state()).fields.phase, 'execute');
  await f.apply('resume', { blocker_resolved: true });
});

test('pending and completed readiness and multi-repo impact retain exact evidence across renames; stale spec, role and dependency checks stay strict', async t => {
  const f = await fixture(t, 2), spec = artifactJoin(path.dirname(f.statePath), 'DEMO-spec.md');
  await writeFile(spec, '# Accepted behavior\n');
  await changeFields(f, { phase: 'plan', status: 'In Progress', spec: path.relative(f.root, spec), spec_hash: digest('# Accepted behavior\n') });
  const selected = JSON.parse((await f.state()).fields.workspace_contract).repos;
  const definition = { version: 1,
    repos: selected.map(repo => ({ repo: repo.id, role: repo.role, classification: 'change', planned_paths: ['code.txt'], reason: 'Accepted behavior changes here.', evidence: [{ repo: repo.id, path: 'code.txt' }] })),
    checks: selected.map(repo => ({ id: `manual-${repo.id}`, repos: [repo.id], run_repo: repo.id, scope: 'manual', command: null,
      scenario: 'User-selected manual behavior check', expected: 'Accepted behavior is observed.', prerequisites: 'Manual environment.', source: 'user', reason: 'Explicit verification choice.' })) };
  const assessed = await assessRepoImpact(f.root, (await f.state()).fields, definition);
  const impactPath = artifactJoin(path.dirname(f.statePath), 'DEMO-impact-v1.json');
  const impactBytes = JSON.stringify(assessed); await writeFile(impactPath, impactBytes);
  await changeFields(f, { repo_impact: path.relative(f.root, impactPath), repo_impact_hash: digest(impactBytes), repo_impact_definition_hash: digest(JSON.stringify(impactDefinition(assessed))) });
  const started = await testingReadiness(f.statePath, 'begin');
  const policy = '| Repo | Mode | Decision | Reason |\n| --- | --- | --- | --- |\n' + selected.map(repo => `| ${repo.id} | manual | user | User-selected check |`).join('\n');
  const results = '| Repo | Status | Setup | Baseline | Evidence |\n| --- | --- | --- | --- | --- |\n' + selected.map(repo => `| ${repo.id} | manual | manual | not-applicable | User selected manual verification |`).join('\n');
  await writeFile(artifactJoin(f.root, started.report), `# Readiness\n\n## Verification Policy\n\n${policy}\n\n## Readiness results\n\n${results}\n`);
  await f.apply('pause', { reason: 'Rename before readiness completion' });
  await f.run((await f.prepare('DEMO-before-ready')).hash);
  await f.apply('resume', { blocker_resolved: true });
  await testingReadiness(f.statePath, 'complete');
  const receiptPath = artifactJoin(f.root, readinessPaths((await f.state()).fields).receipt);
  const receiptBytes = await readFile(receiptPath, 'utf8');
  await f.apply('pause', { reason: 'Rename during implementation' });
  await changeFields(f, { phase: 'execute' });
  await f.run((await f.prepare('DEMO-during-implementation')).hash);
  const state = await f.state();
  assert.equal((await checkTestingReadiness(f.root, state)).ready, true);
  assert.ok(await checkRepoImpact(f.root, state.fields));
  assert.equal(await readFile(receiptPath, 'utf8'), receiptBytes);
  assert.equal(await readFile(impactPath, 'utf8'), impactBytes);
  const stale = { ...state, fields: { ...state.fields, spec_hash: 'changed' } };
  await assert.rejects(checkTestingReadiness(f.root, stale), /stale/);
  await assert.rejects(checkRepoImpact(f.root, stale.fields), /stale/);
  const forged = JSON.parse(receiptBytes); forged.scope[0].role = 'support';
  await writeFile(receiptPath, JSON.stringify(forged));
  await assert.rejects(checkTestingReadiness(f.root, state), /stale/);
  await writeFile(receiptPath, receiptBytes);
  await writeFile(path.join(f.repo, 'code.txt'), 'Changed dependency evidence\n');
  await assert.rejects(checkRepoImpact(f.root, state.fields), /dependency evidence changed/);
  await writeFile(path.join(f.repo, 'code.txt'), 'baseline\n');
  const saved = await renameRecord(f.statePath), record = JSON.parse(await readFile(saved.file, 'utf8'));
  record.original_state += '\n';
  await writeFile(saved.file, JSON.stringify(record));
  await assert.rejects(checkRepoImpact(f.root, state.fields), /changed more than/);
});
