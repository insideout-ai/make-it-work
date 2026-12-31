import { implementArtifactJoin as artifactJoin, implementReference } from '../../../scripts/lib/implement-layout.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmod, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { parseRemote, parseRemoteUrl, pullRequest, checkDeliveryPrerequisites, discoverPullRequest } from './deliver.mjs';
import { generateDashboard, parseState } from './render-status.mjs';
import { writeReview } from '../../../scripts/review-report.mjs';
import { summarizeAssurance } from './assurance-summary.mjs';
import { checkFinalPackage } from './final-package.mjs';
import { createHash } from 'node:crypto';
import { writeFeedback } from './write-feedback.mjs';

const packageCli = path.resolve('skills/implement/scripts/final-package.mjs');
const deliveryCli = path.resolve('skills/implement/scripts/deliver.mjs');
function git(repo, ...args) { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim(); }
const fixtureEnvs = new Map();
function cli(file, action, root, state, extra = [], env = fixtureEnvs.get(root) ?? process.env) {
  return JSON.parse(execFileSync(process.execPath, [file, action, '--root', root, '--state', state, ...extra], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] }));
}
function stateMarkdown(phase = 'final-approval', status = 'In Progress', marked = false, grouped = false) {
  const fields = {
    ...(marked ? { artifact_naming_version: '1' } : {}),
    ...(grouped ? { artifact_layout_version: '1' } : {}),
    ticket: 'DEMO', handoff_version: '1', final_package_version: '1', status, phase,
    autonomy: 'guided', start_time: '2026-01-01T10:00:00Z', execution_mode: 'inline', inline_pause_mode: 'run-straight-through',
    spec: 'make-it-work/DEMO/DEMO-spec.md', spec_hash: 'spec', plan: 'make-it-work/DEMO/DEMO-plan.md', plan_version: '1', plan_hash: 'plan',
    execution: 'passed', review: 'clean', review_cycle: '1', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none',
    replans_used: '0', gate: 'full-suite', pause_reason: 'none', branch: 'DEMO', base: 'main', head: 'abc',
    worktree_fingerprint: 'fingerprint', execute_report: 'make-it-work/DEMO/DEMO-execute.md', context_updated: 'none',
    current_activity: 'none', real_rows_from: '1',
  };
  if (grouped) for (const key of ['spec', 'plan', 'execute_report']) fields[key] = implementReference('DEMO', path.basename(fields[key]), fields);
  return `# Workflow state — DEMO\n\n\`\`\`\n${Object.entries(fields).map(([key, value]) => `${key}: ${value}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | final-sync | final-approval | ready |\n`;
}

async function fixture(t, { dashboard = false, qualified = false, marked = false, grouped = false, initial = {}, setup, ignore = 'make-it-work/\n', artifactLayout = 'external' } = {}) {
  const workspace = await mkdtemp(artifactJoin(os.tmpdir(), 'delivery-test-'));
  let root = workspace;
  t.after(() => rm(workspace, { recursive: true, force: true }));
  const prepareBin = artifactJoin(root, 'prepare-bin');
  await mkdir(prepareBin);
  await writeFile(artifactJoin(prepareBin, 'gh'), '#!/bin/sh\ncase "$1" in --version|auth) exit 0;; esac\nif [ "$1 $2" = "pr list" ]; then echo "[]"; exit 0; fi\nexit 91\n', { mode: 0o755 });
  const repo = artifactJoin(root, 'service');
  const bare = artifactJoin(root, 'remote.git');
  await mkdir(repo);
  git(root, 'init', '-q', '--bare', bare);
  git(repo, 'init', '-q');
  git(repo, 'branch', '-m', 'main');
  if (ignore !== null) await writeFile(artifactJoin(repo, '.gitignore'), ignore);
  await writeFile(artifactJoin(repo, 'code.txt'), 'before\n');
  for (const [file, text] of Object.entries(initial)) await writeFile(path.join(repo, file), text);
  git(repo, 'add', '.');
  git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Initial');
  git(repo, 'switch', '-qc', 'DEMO');
  git(repo, 'remote', 'add', 'origin', bare);
  git(repo, 'update-ref', 'refs/remotes/origin/main', 'HEAD');
  git(repo, 'config', 'url.' + bare + '.insteadOf', 'https://github.com/example/service.git');
  git(repo, 'remote', 'set-url', 'origin', 'https://github.com/example/service.git');
  await writeFile(artifactJoin(repo, 'code.txt'), 'after\n');
  if (artifactLayout === 'private') {
    root = path.join(repo, '.claude', 'miw-sessions', 'delivery');
    const exclude = path.resolve(repo, git(repo, 'rev-parse', '--git-path', 'info/exclude'));
    await writeFile(exclude, `${await readFile(exclude, 'utf8')}\n/.claude/miw-sessions/delivery/\n`);
  } else if (artifactLayout === 'legacy') root = repo;
  fixtureEnvs.set(root, { ...process.env, PATH: `${prepareBin}:${process.env.PATH}` });
  t.after(() => fixtureEnvs.delete(root));
  const artifacts = artifactJoin(root, 'make-it-work', 'DEMO');
  await mkdir(artifacts, { recursive: true });
  if (marked) await writeFile(path.join(artifacts, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1, ...(grouped ? { artifact_layout_version: 1, workflow: 'implement' } : {}) }));
  if (grouped) for (const category of ['artifacts', 'reports', 'previews']) await mkdir(path.join(artifacts, category));
  for (const name of ['spec', 'plan', 'execute', 'review']) await writeFile(artifactJoin(artifacts, `DEMO-${name}.md`), `# ${name}\n`);
  const draft = artifactJoin(artifacts, 'DEMO-final-draft.json');
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO: Update code', pr_title: 'DEMO: Update code', pr_description: 'Verified change.' }));
  const state = artifactJoin(artifacts, 'DEMO-state.md');
  await writeFile(state, stateMarkdown(undefined, undefined, marked, grouped));
  if (qualified) await writeReview(root, {
    version: 1, ticket: 'DEMO', branch: 'DEMO', commit: git(repo, 'rev-parse', 'HEAD'), working_tree: true,
    coverage: 'Earlier work was only skimmed from the diff.', findings: [], repo_roots: { service: repo },
    review_scope: [{ repo: 'service', scope: 'branch', base: 'main', paths: ['code.txt'] }],
    review_limitations: [{ repo: 'service', depth: 'skimmed', paths: ['code.txt'], reason: 'Requirements of earlier work were not verified' }],
    ...(qualified === true ? { validation_notes: [
      'Introduced TS2322 in the new component; shared wrapper typings are the evidenced cause; runtime impact remains unchecked',
      'Other build failures are suspected baseline issues by inspection; no clean baseline was run. Import integration and real service responses remain unverified.',
      'An earlier commit establishes an inherited starting-branch failure outside ticket fix scope; the branch build still fails. PR-destination provenance is unknown; no destination baseline build was performed.',
      'Compiler exit 2; complete stdout and stderr retained in compile.stdout.txt and compile.stderr.txt before filtering. Emitted-JavaScript tests exited 0; TypeScript compilation did not pass.',
      'A missing command utility failed startup with ENOENT and no compiler exit status; that compilation attempt was not performed.',
    ] } : {}),
    ui_verification: { status: 'not-applicable', note: 'No UI changes' },
  });
  const extraRepos = await setup?.({ root, workspace, repo, state, artifacts, draft }) ?? [];
  const built = cli(packageCli, 'build', root, state, ['--draft', draft, '--repo', repo, ...extraRepos.flatMap(item => ['--repo', item])]);
  cli(packageCli, 'approve', root, state, ['--hash', built.sha256]);
  await writeFile(state, stateMarkdown('complete', 'Complete', marked, grouped) + '| 2 | 2026-01-01T10:01:00Z | final-approval | complete | Implementation complete |\n');
  // Optional delivery starts after terminal feedback has been collected.
  await writeFeedback(state, { sessionReview: { version: 2, status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['Browser behavior unverified'] } });
  if (dashboard) await generateDashboard(state);
  return { root, workspace, repo, bare, state, artifacts };
}

async function select(f, repos, draft = { commit_message: 'DEMO: Selected changes', pr_title: 'DEMO: Selected changes', pr_description: 'Deliver the explicitly selected changes.' }) {
  const file = artifactJoin(f.artifacts, 'DEMO-selection.json');
  await writeFile(file, JSON.stringify({ version: 1, repos, draft }));
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, ['--selection', file]);
  return { ...prepared, data: JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8')) };
}

const githubMock = `#!${process.execPath}
const fs = require('node:fs');
const path = require('node:path');
const a = process.argv.slice(2);
if (a[0] === '--version' || a[0] === 'auth') process.exit(0);
if (process.env.DASHBOARD) fs.copyFileSync(process.env.DASHBOARD, process.env.RUNNING_SNAPSHOT);
const slug = a[a.indexOf('--repo') + 1];
const key = slug + '#' + a[a.indexOf('--head') + 1];
const file = path.join(__dirname, '..', 'mock-prs.json');
let prs = {}; try { prs = JSON.parse(fs.readFileSync(file)); } catch {}
let body = a.includes('--body-file') ? fs.readFileSync(0, 'utf8') : '';
if (process.env.GH_LOG) fs.appendFileSync(process.env.GH_LOG, a.join(' ') + '\\n' + body + '\\n');
if (a[1] === 'view') {
  if (process.env.OBS_JOURNAL && !JSON.parse(fs.readFileSync(process.env.OBS_JOURNAL)).repos.service.pr) throw new Error('PR receipt missing before observation');
  if (process.env.FAIL_OBSERVATION) { console.error('PRIVATE_TOKEN'); process.exit(1); }
  const cp = require('node:child_process');
  const head = process.env.OBS_REPO ? cp.execFileSync('git', ['-C', process.env.OBS_REPO, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim() : null;
  console.log(JSON.stringify({ number: 7, headRefName: 'DEMO', baseRefName: 'main', headRefOid: head,
    baseRefOid: process.env.OBS_BASE, mergeable: 'MERGEABLE', mergeStateStatus: 'BEHIND',
    statusCheckRollup: [{__typename:'CheckRun', name:'CI', status:'IN_PROGRESS', conclusion:null}] })); process.exit(0);
}
if (a[1] === 'list') {
  if (slug.endsWith('service-two') && process.env.FAIL_PREFLIGHT === '1') { console.error('second repository SSO required'); process.exit(1); }
  console.log(JSON.stringify(prs[key] ? [prs[key]] : [])); process.exit(0);
}
if (slug.endsWith('service-two') && process.env.FAIL_SECOND === '1') { console.error('temporary PR failure; second repository PR failed'); process.exit(1); }
if (a[1] === 'create') {
  const number = 7 + Object.keys(prs).filter(k => k.startsWith(slug + '#')).length;
  prs[key] = { number, url: 'https://github.com/' + slug + '/pull/' + number, isDraft: a.includes('--draft') };
  fs.writeFileSync(file, JSON.stringify(prs));
  if (process.env.LOSE_CREATE_RESPONSE === '1') { console.error('response lost after creation'); process.exit(1); }
}
const selected = a[1] === 'edit'
  ? Object.values(prs).find(pr => pr.number === Number(a[2]) && pr.url.startsWith('https://github.com/' + slug + '/pull/')) : prs[key];
console.log(selected?.url || 'unexpected mock call');
`;

async function mockDelivery(f) {
  const bin = artifactJoin(f.root, 'bin');
  await mkdir(bin);
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, githubMock);
  await chmod(gh, 0o755);
  for (const name of ['service', 'service-two']) {
    const repo = artifactJoin(f.workspace ?? f.root, name);
    if (!await stat(repo).catch(error => { if (error.code === 'ENOENT') return null; throw error; })) continue;
    git(repo, 'config', 'user.name', 'Test'); git(repo, 'config', 'user.email', 'test@example.test');
  }
  return { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_LOG: artifactJoin(f.root, 'gh.log') };
}

// Version-1 artifacts as saved before full_delivery_version existed.
async function legacyPrepared(f, prepared) {
  const file = artifactJoin(f.artifacts, 'DEMO-delivery-plan.json');
  const plan = JSON.parse(await readFile(file, 'utf8'));
  delete plan.full_delivery_version;
  delete plan.observation_version;
  for (const repo of plan.repos) delete repo.base_observation;
  delete plan.readiness_version;
  delete plan.pr_status;
  for (const repo of plan.repos) delete repo.pr_readiness;
  const temporary = await mkdtemp(path.join(os.tmpdir(), 'legacy-delivery-index-'));
  try {
    for (const repo of plan.repos) {
      repo.paths = repo.full_result.source_paths;
      delete repo.full_result;
      const env = { ...process.env, GIT_INDEX_FILE: path.join(temporary, 'index') };
      const indexed = (...args) => execFileSync('git', ['-C', repo.path, ...args], { env, encoding: 'utf8' }).trim();
      indexed('read-tree', repo.head);
      indexed('add', '-A', '--', ...repo.paths.map(file => `:(literal)${file}`));
      repo.target_tree = indexed('write-tree');
    }
  } finally { await rm(temporary, { recursive: true, force: true }); }
  const lines = [`# Optional delivery — ${plan.ticket}`, '', `Approved package SHA-256: \`${plan.package_sha256}\``, '',
    'This is a separate request to commit, push to origin, and create or update pull requests. It does not merge or post to Jira.', ''];
  for (const repo of plan.repos) lines.push(`## ${repo.name}`, '', `Repository: \`${repo.path}\``, `Origin: \`${repo.remote}\``, `Push transport: \`${repo.push_url}\``,
    `Branch: \`${repo.branch}\` → base \`${repo.base}\``, `Provider: ${repo.provider}`, '',
    `Commit message: ${plan.draft.commit_message}`, `PR title: ${plan.draft.pr_title}`, '',
    plan.draft.pr_description, '', 'Paths:', '', ...repo.paths.map(file => `- \`${file}\``), '');
  lines.push('Approval is for this exact delivery plan. Hooks may run during commit; if they change the approved tree, delivery stops before push.', '');
  const sha256 = createHash('sha256').update(JSON.stringify(plan)).digest('hex');
  await writeFile(file, JSON.stringify(plan));
  await writeFile(prepared.plan, lines.join('\n'));
  const progressFile = artifactJoin(f.artifacts, 'DEMO-delivery-progress.json');
  const progress = JSON.parse(await readFile(progressFile, 'utf8'));
  progress.plan_sha256 = sha256;
  await writeFile(progressFile, JSON.stringify(progress));
  return { ...prepared, sha256 };
}

async function sourceSnapshot(repo) {
  const index = path.resolve(repo, git(repo, 'rev-parse', '--git-path', 'index'));
  return {
    head: git(repo, 'rev-parse', 'HEAD'),
    status: git(repo, 'status', '--porcelain=v1', '--untracked-files=all'),
    diff: git(repo, 'diff', '--binary', 'HEAD'),
    index: (await readFile(index)).toString('base64'),
    ignore: await readFile(path.join(repo, '.gitignore'), 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; }),
  };
}

for (const artifactLayout of ['external', 'private']) {
  test(`${artifactLayout} artifacts do not add product ignore rules or invalidate approved multi-worktree delivery`, async t => {
    let second;
    const f = await fixture(t, {
      artifactLayout, ignore: null, marked: artifactLayout === 'private',
      setup: async ({ workspace, repo }) => {
        second = path.join(workspace, 'service-two');
        git(repo, 'worktree', 'add', '-qb', 'DEMO-two', second, 'HEAD');
        await writeFile(path.join(second, 'code.txt'), 'second change\n');
        return [second];
      },
    });
    const env = await mockDelivery(f);
    const repos = [f.repo, second];
    const before = await Promise.all(repos.map(sourceSnapshot));
    const authorityPaths = ['final-package.json', 'final-approval.json', 'final-draft.json'].map(name => artifactJoin(f.artifacts, `DEMO-${name}`));
    const authority = await Promise.all(authorityPaths.map(file => readFile(file, 'utf8')));
    const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
    const repeated = cli(deliveryCli, 'prepare', f.root, f.state);
    assert.equal(repeated.sha256, prepared.sha256);
    assert.deepEqual(await Promise.all(repos.map(sourceSnapshot)), before);
    assert.deepEqual(await Promise.all(authorityPaths.map(file => readFile(file, 'utf8'))), authority);
    const delivered = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env);
    assert.equal(delivered.delivered, true);
    assert.notEqual(delivered.repos.service.pr.id, delivered.repos['service-two'].pr.id);
    assert.equal((await readFile(env.GH_LOG, 'utf8')).match(/^pr create /gm).length, 2);
    assert.equal(cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env).delivered, true);
    assert.equal(git(f.repo, 'show', 'HEAD:code.txt'), 'after');
    assert.equal(git(second, 'show', 'HEAD:code.txt'), 'second change');
    for (const repo of repos) await assert.rejects(readFile(path.join(repo, '.gitignore')), { code: 'ENOENT' });
  });
}

test('protected legacy artifact storage preserves source and approval through preparation', async t => {
  const f = await fixture(t, { artifactLayout: 'legacy' });
  const before = await sourceSnapshot(f.repo);
  const approval = await readFile(artifactJoin(f.artifacts, 'DEMO-final-approval.json'), 'utf8');
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
  assert.equal(cli(deliveryCli, 'prepare', f.root, f.state).sha256, prepared.sha256);
  assert.deepEqual(await sourceSnapshot(f.repo), before);
  assert.equal(await readFile(artifactJoin(f.artifacts, 'DEMO-final-approval.json'), 'utf8'), approval);
});

for (const artifactLayout of ['legacy', 'private']) {
  for (const preparedBefore of [false, true]) {
    test(`missing ${artifactLayout} artifact protection preserves ${preparedBefore ? 'saved' : 'absent'} delivery records`, async t => {
      const f = await fixture(t, { artifactLayout, ignore: artifactLayout === 'private' ? null : 'make-it-work/\n' });
      if (preparedBefore) cli(deliveryCli, 'prepare', f.root, f.state);
      const records = [...(preparedBefore ? ['delivery-plan.json', 'delivery-progress.json'] : []), 'final-package.json', 'final-approval.json'].map(name => artifactJoin(f.artifacts, `DEMO-${name}`));
      const beforeRecords = await Promise.all(records.map(file => readFile(file, 'utf8')));
      const beforeFiles = await readdir(f.artifacts);
      const protection = artifactLayout === 'legacy' ? path.join(f.repo, '.gitignore')
        : path.resolve(f.repo, git(f.repo, 'rev-parse', '--git-path', 'info/exclude'));
      await writeFile(protection, '# Protection removed outside preparation\n');
      const before = await sourceSnapshot(f.repo);
      assert.throws(() => cli(deliveryCli, 'prepare', f.root, f.state), /protection is missing|no longer ignored/);
      assert.deepEqual(await sourceSnapshot(f.repo), before);
      assert.deepEqual(await Promise.all(records.map(file => readFile(file, 'utf8'))), beforeRecords);
      assert.equal(await readFile(protection, 'utf8'), '# Protection removed outside preparation\n');
      assert.deepEqual(await readdir(f.artifacts), beforeFiles);
    });
  }
}

test('delivery refuses changed content before any commit', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t);
  const prepared = cli(deliveryCli, 'prepare', root, state);
  await writeFile(artifactJoin(repo, 'code.txt'), 'later\n');
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256]), /stale|Working tree changed/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '1');
  await assert.rejects(readFile(artifactJoin(artifacts, 'DEMO-status.html')), { code: 'ENOENT' });
});

test('review-depth qualifications survive package, delivery preview and generated PR text', async (t) => {
  const f = await fixture(t, { qualified: true });
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
  const preview = await readFile(prepared.plan, 'utf8');
  assert.match(preview, /Review qualification.*skimmed.*code\.txt/);
  assert.match(preview, /Requirements of earlier work were not verified/);
  const plan = JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8'));
  assert.match(plan.draft.pr_description, /Review qualification.*skimmed.*code\.txt/);
  assert.match(preview, /Validation qualification.*Introduced TS2322/);
  assert.match(plan.draft.pr_description, /Introduced TS2322.*runtime impact remains unchecked/);
  const pkg = JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-final-package.json'), 'utf8'));
  assert.match(pkg.validation_notes[0], /Introduced TS2322/);
  assert.match(summarizeAssurance(pkg).text, /Introduced TS2322/);
  assert.match(pkg.validation_notes[1], /suspected baseline issues.*no clean baseline was run/);
  assert.match(pkg.validation_notes[2], /branch build still fails.*provenance is unknown/);
  assert.match(pkg.validation_notes[3], /Compiler exit 2.*tests exited 0.*compilation did not pass/);
  assert.match(pkg.validation_notes[4], /ENOENT.*not performed/);
  for (const qualification of pkg.validation_notes) for (const text of [preview, plan.draft.pr_description, summarizeAssurance(pkg).text]) {
    assert.ok(text.includes(qualification), 'Every compilation, provenance and runtime-test qualification must survive delivery.');
  }
  assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), '1');
});

test('historical review evidence without validation notes preserves the exact saved package approval', async (t) => {
  const f = await fixture(t, { qualified: 'scope-only' });
  const hash = value => createHash('sha256').update(value).digest('hex');
  const evidencePath = artifactJoin(f.artifacts, 'DEMO-review-evidence.json');
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  delete evidence.validation_notes;
  const evidenceBytes = JSON.stringify(evidence, null, 2) + '\n';
  await writeFile(evidencePath, evidenceBytes);
  const packagePath = artifactJoin(f.artifacts, 'DEMO-final-package.json');
  const pkg = JSON.parse(await readFile(packagePath, 'utf8'));
  delete pkg.validation_notes;
  pkg.evidence.review_scope.sha256 = hash(evidenceBytes);
  const packageBytes = JSON.stringify(pkg, null, 2) + '\n';
  await writeFile(packagePath, packageBytes);
  const approvalPath = artifactJoin(f.artifacts, 'DEMO-final-approval.json');
  const approval = JSON.parse(await readFile(approvalPath, 'utf8'));
  approval.package_sha256 = hash(JSON.stringify(pkg));
  const approvalBytes = JSON.stringify(approval, null, 2) + '\n';
  await writeFile(approvalPath, approvalBytes);
  const checked = await checkFinalPackage(await realpath(f.root), await realpath(f.state), true);
  assert.equal(checked.approved, true);
  assert.deepEqual(checked.validation_notes, []);
  assert.equal(await readFile(packagePath, 'utf8'), packageBytes);
  assert.equal(await readFile(approvalPath, 'utf8'), approvalBytes);
});

test('delivery commits, pushes, creates a PR, and resumes without duplication', async (t) => {
  const { root, repo, bare, state, artifacts } = await fixture(t, { dashboard: true });
  const dashboard = artifactJoin(artifacts, 'DEMO-status.html');
  const originalState = await readFile(state, 'utf8');
  const originalApproval = await readFile(artifactJoin(artifacts, 'DEMO-final-approval.json'), 'utf8');
  // The fixture rewrites a GitHub-shaped remote to a local bare transport; no network is contacted.
  const bin = artifactJoin(root, 'bin');
  await mkdir(bin);
  const ghLog = artifactJoin(root, 'gh.log');
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, githubMock);
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.test');
  await chmod(gh, 0o755);
  const runningSnapshot = artifactJoin(root, 'running.html');
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}`, GH_LOG: ghLog, DASHBOARD: dashboard, RUNNING_SNAPSHOT: runningSnapshot };
  const prepared = cli(deliveryCli, 'prepare', root, state, [], env);
  assert.match(await readFile(prepared.plan, 'utf8'), /https:\/\/github.com\/example\/service.git/);
  assert.match(await readFile(prepared.plan, 'utf8'), /Review scope — service: unknown/);
  assert.match(await readFile(prepared.plan, 'utf8'), /Browser verification: pending/);
  assert.match(await readFile(dashboard, 'utf8'), /phase-mode">Awaiting approval/);
  const result = cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env);
  assert.equal(result.delivered, true);
  assert.equal(result.repos.service.pr.url, 'https://github.com/example/service/pull/7');
  assert.match(await readFile(ghLog, 'utf8'), /Review scope — service: unknown/);
  assert.match(await readFile(ghLog, 'utf8'), /Browser verification: pending/);
  assert.match(await readFile(runningSnapshot, 'utf8'), /phase-mode">Running/);
  assert.match(await readFile(runningSnapshot, 'utf8'), /http-equiv="refresh"/);
  const html = await readFile(dashboard, 'utf8');
  assert.match(html, /phase-mode">Delivered/);
  assert.match(html, /href="https:\/\/github.com\/example\/service\/pull\/7"/);
  assert.doesNotMatch(html, /http-equiv="refresh"|Changes remain local and uncommitted/);
  assert.equal(await readFile(state, 'utf8'), originalState);
  assert.equal(await readFile(artifactJoin(artifacts, 'DEMO-final-approval.json'), 'utf8'), originalApproval);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.equal(git(root, '--git-dir', bare, 'rev-parse', 'refs/heads/DEMO'), git(repo, 'rev-parse', 'HEAD'));
  const repeated = cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env);
  assert.equal(repeated.repos.service.commit, result.repos.service.commit);
  assert.equal((await readFile(ghLog, 'utf8')).match(/^pr create /gm).length, 1);
  assert.equal(JSON.parse(await readFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), 'utf8')).repos.service.pushed, result.repos.service.commit);
  assert.equal(cli(deliveryCli, 'status', root, state).status, 'delivered');
});

test('repository SSO failure stops delivery before staging, committing or pushing', async (t) => {
  const { root, repo, state } = await fixture(t);
  const bin = artifactJoin(root, 'bin');
  await mkdir(bin);
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, '#!/bin/sh\nif [ "$1" = "--version" ] || [ "$1" = "auth" ]; then exit 0; fi\necho "organization SAML SSO authorization required" >&2\nexit 1\n');
  await chmod(gh, 0o755);
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const before = { head: git(repo, 'rev-parse', 'HEAD'), index: git(repo, 'write-tree'),
    refs: git(repo, 'ls-remote', '--heads', 'origin'), status: git(repo, 'status', '--porcelain') };
  assert.throws(() => cli(deliveryCli, 'prepare', root, state, [], env), /SAML SSO/);
  assert.deepEqual({ head: git(repo, 'rev-parse', 'HEAD'), index: git(repo, 'write-tree'),
    refs: git(repo, 'ls-remote', '--heads', 'origin'), status: git(repo, 'status', '--porcelain') }, before);
  const progress = cli(deliveryCli, 'status', root, state);
  assert.equal(progress.status, 'failed');
  assert.deepEqual(progress.repos, {});
});

test('a hook-rewritten tree stops delivery before push', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.test');
  const bin = artifactJoin(root, 'bin');
  await mkdir(bin);
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, '#!/bin/sh\nif [ "$2" = "list" ]; then echo "[]"; fi\nexit 0\n');
  await chmod(gh, 0o755);
  const hook = artifactJoin(repo, '.git', 'hooks', 'pre-commit');
  await writeFile(hook, '#!/bin/sh\nprintf "hook changed\\n" > code.txt\ngit add code.txt\n');
  await chmod(hook, 0o755);
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const prepared = cli(deliveryCli, 'prepare', root, state, [], env);
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env), /hook changed approved tree/);
  assert.equal(git(repo, 'ls-remote', '--heads', 'origin', 'refs/heads/DEMO'), '');
  const progress = cli(deliveryCli, 'status', root, state);
  assert.equal(progress.status, 'partial');
  assert.equal(progress.repos.service.commit, git(repo, 'rev-parse', 'HEAD'));
  const html = await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(html, /Partially delivered/);
  assert.match(html, /Not pushed/);
  assert.doesNotMatch(html, /Changes remain local and uncommitted/);
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env), /Committed content changed/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '2');
});

test('a PR failure resumes after the recorded commit and push', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  git(repo, 'config', 'user.name', 'Test');
  git(repo, 'config', 'user.email', 'test@example.test');
  const bin = artifactJoin(root, 'bin');
  await mkdir(bin);
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, '#!/bin/sh\nif [ "$1" = "--version" ] || [ "$1" = "auth" ]; then exit 0; fi\nif [ "$2" = "list" ]; then echo "[]"; exit 0; fi\nif [ "$FAIL_PR" = "1" ]; then echo "temporary PR failure" >&2; exit 1; fi\necho "https://github.com/example/service/pull/2"\n');
  await chmod(gh, 0o755);
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const prepared = await legacyPrepared({ artifacts }, cli(deliveryCli, 'prepare', root, state, [], env));
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], { ...env, FAIL_PR: '1' }), /temporary PR failure/);
  const progress = JSON.parse(await readFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), 'utf8'));
  assert.equal(progress.repos.service.commit, git(repo, 'rev-parse', 'HEAD'));
  assert.equal(progress.repos.service.pushed, progress.repos.service.commit);
  assert.equal(progress.repos.service.pr, undefined);
  assert.equal(progress.status, 'partial');
  const partialHtml = await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(partialHtml, /temporary PR failure/);
  assert.match(partialHtml, /<td>Pushed<\/td><td>Not created/);
  assert.doesNotMatch(partialHtml, /Changes remain local and uncommitted/);
  // An older helper saved only these fields. Resume must preserve the actual commit/push.
  await writeFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), JSON.stringify({ version: 1, plan_sha256: progress.plan_sha256, repos: progress.repos }));
  const completed = cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env);
  assert.equal(completed.repos.service.pr.url, 'https://github.com/example/service/pull/2');
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.match(await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8'), /phase-mode">Delivered/);
});

test('legacy report evidence markers do not block delivery under capture-only finalization', async t => {
  const { root, state, artifacts } = await fixture(t);
  await writeFile(state, (await readFile(state, 'utf8')).replace('status: Complete', 'status: Complete\nfeedback_evidence_version: 1'));
  assert.equal(cli(deliveryCli, 'offer', root, state).status, 'offered');
});

test('offering and declining update delivery alone and never authorize a commit', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const original = await readFile(state, 'utf8');
  const sessionPath = artifactJoin(artifacts, 'workflow-feedback.md'), session = await readFile(sessionPath);
  await rm(sessionPath);
  // A missing retrospective report must not block delivery.
  assert.equal(cli(deliveryCli, 'offer', root, state).status, 'offered');
  await writeFile(sessionPath, session);
  const dashboard = artifactJoin(artifacts, 'DEMO-status.html');
  const offered = cli(deliveryCli, 'offer', root, state);
  assert.equal(offered.status, 'offered');
  assert.match(await readFile(dashboard, 'utf8'), /Awaiting choice/);
  assert.match(await readFile(dashboard, 'utf8'), /http-equiv="refresh"/);
  cli(deliveryCli, 'decline', root, state);
  assert.match(await readFile(dashboard, 'utf8'), /Not requested/);
  assert.doesNotMatch(await readFile(dashboard, 'utf8'), /http-equiv="refresh"/);
  const prepared = cli(deliveryCli, 'prepare', root, state);
  assert.match(await readFile(prepared.plan, 'utf8'), /Optional delivery/);
  assert.equal(cli(deliveryCli, 'status', root, state).status, 'awaiting-approval');
  cli(deliveryCli, 'decline', root, state);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(await readFile(state, 'utf8'), original);
});

test('delivery offer settles missing cost before taking its lock; failures never gate the offer', async t => {
  const { root, state, artifacts } = await fixture(t);
  const file = artifactJoin(artifacts, 'implementation-cost.json');
  await rm(file, { force: true });
  const before = parseState(await readFile(state, 'utf8'), state).fields;
  const result = cli(deliveryCli, 'offer', root, state);
  assert.equal(result.status, 'offered');
  assert.equal(result.cost.status, 'unavailable');
  assert.ok(result.cost.resultPath, 'offer must not make its own cost attempt skip as delivery-running');
  assert.deepEqual(parseState(await readFile(state, 'utf8'), state).fields, before);
  await rm(file);
  assert.equal(cli(deliveryCli, 'offer', root, state).cost.status, 'skipped');
  await assert.rejects(readFile(file), { code: 'ENOENT' });
});

test('an orphan cost lock cannot block the delivery offer or alter the approved package', async t => {
  const { root, state, artifacts } = await fixture(t);
  await rm(artifactJoin(artifacts, 'implementation-cost.json'), { force: true });
  const lock = artifactJoin(artifacts, 'implementation-cost.json.lock');
  await writeFile(lock, '');
  const fields = parseState(await readFile(state, 'utf8'), state).fields;
  const approvalFile = artifactJoin(artifacts, 'DEMO-final-approval.json');
  const approval = await readFile(approvalFile);
  const result = cli(deliveryCli, 'offer', root, state);
  assert.equal(result.status, 'offered');
  assert.equal(result.cost.status, 'unavailable');
  assert.equal(result.cost.resultPath, undefined);
  assert.equal(await readFile(lock, 'utf8'), '');
  assert.deepEqual(parseState(await readFile(state, 'utf8'), state).fields, fields);
  assert.deepEqual(await readFile(approvalFile), approval);
});

test('a stale package is displayed as failed before delivery starts', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  cli(deliveryCli, 'offer', root, state);
  await writeFile(artifactJoin(repo, 'code.txt'), 'changed after approval\n');
  assert.throws(() => cli(deliveryCli, 'prepare', root, state), /stale/);
  assert.equal(cli(deliveryCli, 'status', root, state).status, 'failed');
  const html = await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(html, /Delivery failed/);
  assert.doesNotMatch(html, /Changes remain local and uncommitted|http-equiv="refresh"/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '1');
});

test('the offer reports local delivery blockers before the user opts in, and clears them once fixed', async t => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const journal = async () => JSON.parse(await readFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), 'utf8'));
  const dashboard = () => readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  const ready = cli(deliveryCli, 'offer', root, state);
  assert.equal(ready.status, 'offered');
  assert.equal(ready.readiness.ready, true);
  assert.deepEqual(ready.readiness.blockers, []);
  assert.deepEqual(ready.readiness.warnings, []);
  assert.deepEqual(ready.readiness.available_repos, ['service']);
  assert.match(await dashboard(), /Delivery is waiting for your decision/);
  const saved = await journal();
  assert.equal(saved.readiness.ready, true);
  // An unchanged result does not rewrite the journal.
  assert.equal(cli(deliveryCli, 'offer', root, state).readiness.ready, true);
  assert.equal((await journal()).updated_at, saved.updated_at);

  git(repo, 'remote', 'set-url', 'origin', 'https://git.example.test/team/service.git');
  const blocked = cli(deliveryCli, 'offer', root, state);
  assert.equal(blocked.status, 'offered', 'a blocked offer adds no delivery status');
  assert.equal(blocked.readiness.ready, false);
  assert.equal(blocked.readiness.blockers.length, 1);
  assert.equal(blocked.readiness.blockers[0].repo, 'service');
  assert.equal(blocked.readiness.blockers[0].step, 'origin remote');
  assert.deepEqual(blocked.readiness.available_repos, []);
  assert.match(blocked.readiness.blockers[0].reason, /Unsupported origin remote "https:\/\/git\.example\.test\/team\/service\.git"/);
  assert.equal((await journal()).readiness.ready, false);
  const html = await dashboard();
  assert.match(html, /Delivery is not available yet/);
  assert.match(html, /service — origin remote/);
  assert.match(html, /Unsupported origin remote &quot;https:\/\/git\.example\.test\/team\/service\.git&quot;/);
  assert.doesNotMatch(html, /Delivery is waiting for your decision/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '1');

  git(repo, 'remote', 'set-url', 'origin', 'https://github.com/example/service.git');
  assert.equal(cli(deliveryCli, 'offer', root, state).readiness.ready, true);
  assert.equal((await journal()).readiness.ready, true);
  assert.match(await dashboard(), /Delivery is waiting for your decision/);
});

test('offer readiness checks provider credentials locally without leaking them', async t => {
  const { root, repo, state, artifacts } = await fixture(t);
  const base = { ...fixtureEnvs.get(root) };
  delete base.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON;
  git(repo, 'remote', 'set-url', 'origin', 'git@ssh.bitbucket.org:team/service.git');
  const missing = cli(deliveryCli, 'offer', root, state, [], base);
  assert.equal(missing.readiness.ready, false);
  assert.deepEqual(missing.readiness.blockers.map(item => [item.repo, item.step]), [['service', 'credentials']]);
  assert.match(missing.readiness.blockers[0].reason, /MAKE_IT_WORK_BITBUCKET_TOKEN_JSON outside chat.*"auth":"bearer"/);
  const malformed = execFileSync(process.execPath, [deliveryCli, 'offer', '--root', root, '--state', state],
    { encoding: 'utf8', env: { ...base, MAKE_IT_WORK_BITBUCKET_TOKEN_JSON: '{"auth":"basic","token":"secret-value"}' }, stdio: ['ignore', 'pipe', 'pipe'] });
  assert.equal(JSON.parse(malformed).readiness.blockers[0].step, 'credentials');
  assert.doesNotMatch(malformed, /secret-value/);
  assert.doesNotMatch(await readFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), 'utf8'), /secret-value/);
  const valid = cli(deliveryCli, 'offer', root, state, [], { ...base, MAKE_IT_WORK_BITBUCKET_TOKEN_JSON: '{"auth":"bearer","token":"secret-value"}' });
  assert.equal(valid.readiness.ready, true);

  // GitHub: only the CLI's presence is checked here; authentication stays a preparation check.
  git(repo, 'remote', 'set-url', 'origin', 'https://github.com/example/service.git');
  const broken = artifactJoin(root, 'broken-bin');
  await mkdir(broken);
  await writeFile(artifactJoin(broken, 'gh'), '#!/bin/sh\nexit 1\n', { mode: 0o755 });
  const unavailable = cli(deliveryCli, 'offer', root, state, [], { ...base, PATH: `${broken}${path.delimiter}${base.PATH}` });
  assert.deepEqual(unavailable.readiness.blockers.map(item => [item.repo, item.step]), [['service', 'gh availability']]);
  assert.equal(cli(deliveryCli, 'offer', root, state, [], base).readiness.ready, true);
});

test('offer readiness warns about an unknown remote base and a commit hook without installed dependencies', async t => {
  const { root, repo, state } = await fixture(t, { initial: { 'package.json': '{}\n' } });
  // A repository-local hooks path keeps the test independent of the developer's global Git configuration.
  git(repo, 'config', 'core.hooksPath', '.git/fixture-hooks');
  assert.deepEqual(cli(deliveryCli, 'offer', root, state).readiness.warnings, []);
  const hooks = path.resolve(repo, git(repo, 'rev-parse', '--git-path', 'hooks'));
  assert.equal(hooks, path.resolve(repo, '.git/fixture-hooks'));
  await mkdir(hooks, { recursive: true });
  await writeFile(artifactJoin(hooks, 'pre-commit'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  git(repo, 'update-ref', '-d', 'refs/remotes/origin/main');
  const warned = cli(deliveryCli, 'offer', root, state);
  assert.equal(warned.readiness.ready, true, 'warnings never block the offer');
  assert.deepEqual(warned.readiness.warnings.map(item => [item.repo, item.step]), [['service', 'base branch'], ['service', 'commit hook']]);
  assert.match(warned.readiness.warnings[0].reason, /origin\/main is not known locally/);
  assert.match(warned.readiness.warnings[1].reason, /pre-commit hook.*node_modules/);
  await mkdir(artifactJoin(repo, 'node_modules'));
  assert.deepEqual(cli(deliveryCli, 'offer', root, state).readiness.warnings.map(item => item.step), ['base branch']);
});

test('readiness belongs to a pending offer only and never survives a decline or a failed preparation', async t => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const journal = async () => JSON.parse(await readFile(artifactJoin(artifacts, 'DEMO-delivery-progress.json'), 'utf8'));
  git(repo, 'remote', 'set-url', 'origin', 'https://git.example.test/team/service.git');
  assert.equal(cli(deliveryCli, 'offer', root, state).readiness.ready, false);
  assert.throws(() => cli(deliveryCli, 'prepare', root, state), /Unsupported origin remote/);
  const failed = await journal();
  assert.equal(failed.status, 'failed');
  assert.equal(Object.hasOwn(failed, 'readiness'), false);
  // A repeated offer after a failure returns that record as it is: readiness describes a pending offer only.
  const repeated = cli(deliveryCli, 'offer', root, state);
  assert.equal(repeated.status, 'failed');
  assert.equal(Object.hasOwn(repeated, 'readiness'), false);
  assert.equal(Object.hasOwn(await journal(), 'readiness'), false);
  cli(deliveryCli, 'decline', root, state);
  assert.equal(Object.hasOwn(await journal(), 'readiness'), false);
  git(repo, 'remote', 'set-url', 'origin', 'https://github.com/example/service.git');
  cli(deliveryCli, 'offer', root, state);
  cli(deliveryCli, 'decline', root, state);
  const declined = await journal();
  assert.equal(declined.status, 'declined');
  assert.equal(Object.hasOwn(declined, 'readiness'), false);
});

test('one blocked repository is reported without hiding the delivery question for the others', async t => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const second = artifactJoin(root, 'service-two');
  git(root, 'clone', '-q', repo, second);
  git(second, 'branch', 'main', 'origin/main');
  git(second, 'remote', 'set-url', 'origin', 'https://git.example.test/example/service-two.git');
  await writeFile(artifactJoin(second, 'code.txt'), 'second change\n');
  await writeFile(state, stateMarkdown());
  const built = cli(packageCli, 'build', root, state, ['--draft', artifactJoin(artifacts, 'DEMO-final-draft.json'), '--repo', repo, '--repo', second]);
  cli(packageCli, 'approve', root, state, ['--hash', built.sha256]);
  await writeFile(state, stateMarkdown('complete', 'Complete') + '| 2 | 2026-01-01T10:01:00Z | final-approval | complete | Implementation complete |\n');
  const offered = cli(deliveryCli, 'offer', root, state);
  assert.equal(offered.readiness.ready, false);
  assert.deepEqual(offered.readiness.blockers.map(item => [item.repo, item.step]), [['service-two', 'origin remote']]);
  assert.deepEqual(offered.readiness.available_repos, ['service']);
  const html = await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(html, /Delivery is waiting for your decision/, 'the unblocked repository can still be delivered');
  assert.match(html, /Blocked repositories<\/summary><ul><li><strong>service-two — origin remote:<\/strong>/);
  assert.doesNotMatch(html, /Delivery is not available yet/);
});

test('dashboard checkpoint failure stops before publishing and retains the journal', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const prepared = cli(deliveryCli, 'prepare', root, state);
  const dashboard = artifactJoin(artifacts, 'DEMO-status.html');
  await rm(dashboard);
  await mkdir(dashboard);
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256]), /dashboard refresh failed/);
  const progress = cli(deliveryCli, 'status', root, state);
  assert.equal(progress.status, 'failed');
  assert.match(progress.error, /dashboard refresh failed/);
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(git(repo, 'ls-remote', '--heads', 'origin', 'refs/heads/DEMO'), '');
});

test('delivery skips unchanged supporting repositories while retaining them in the approved package', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t);
  const support = artifactJoin(root, 'support');
  git(root, 'clone', '-q', repo, support);
  git(support, 'branch', 'main', 'origin/main');
  // No remote setup for support: it must not be prepared for delivery.
  git(support, 'remote', 'remove', 'origin');
  await writeFile(state, stateMarkdown());
  const built = cli(packageCli, 'build', root, state, ['--draft', artifactJoin(artifacts, 'DEMO-final-draft.json'), '--repo', repo, '--repo', support]);
  cli(packageCli, 'approve', root, state, ['--hash', built.sha256]);
  await writeFile(state, stateMarkdown('complete', 'Complete') + '| 2 | 2026-01-01T10:01:00Z | final-approval | complete | Implementation complete |\n');
  await writeFeedback(state, { sessionReview: { version: 2, status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['Browser behavior unverified'] } });
  const prepared = cli(deliveryCli, 'prepare', root, state);
  assert.deepEqual(prepared.repos.map((entry) => entry.name), ['service']);
  const pkg = JSON.parse(await readFile(artifactJoin(artifacts, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(pkg.repos.map((entry) => entry.name), ['service', 'support']);
});

test('multi-repo partial delivery shows each actual result and resumes without duplicate commits', async (t) => {
  const { root, repo, state, artifacts } = await fixture(t, { dashboard: true });
  const second = artifactJoin(root, 'service-two');
  const secondRemote = artifactJoin(root, 'remote-two.git');
  git(root, 'clone', '-q', repo, second);
  git(second, 'branch', 'main', 'origin/main');
  git(root, 'init', '-q', '--bare', secondRemote);
  git(second, 'config', 'url.' + secondRemote + '.insteadOf', 'https://github.com/example/service-two.git');
  git(second, 'remote', 'set-url', 'origin', 'https://github.com/example/service-two.git');
  await writeFile(artifactJoin(second, 'code.txt'), 'second change\n');
  for (const target of [repo, second]) {
    git(target, 'config', 'user.name', 'Test');
    git(target, 'config', 'user.email', 'test@example.test');
  }
  await writeFile(state, stateMarkdown());
  const built = cli(packageCli, 'build', root, state, ['--draft', artifactJoin(artifacts, 'DEMO-final-draft.json'), '--repo', repo, '--repo', second]);
  cli(packageCli, 'approve', root, state, ['--hash', built.sha256]);
  await writeFile(state, stateMarkdown('complete', 'Complete') + '| 2 | 2026-01-01T10:01:00Z | final-approval | complete | Implementation complete |\n');
  await writeFeedback(state, { sessionReview: { version: 2, status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['Browser behavior unverified'] } });
  await generateDashboard(state);
  const bin = artifactJoin(root, 'bin');
  await mkdir(bin);
  const gh = artifactJoin(bin, 'gh');
  await writeFile(gh, githubMock);
  await chmod(gh, 0o755);
  const env = { ...process.env, PATH: `${bin}:${process.env.PATH}` };
  const prepared = cli(deliveryCli, 'prepare', root, state, ['--pr-status', 'draft'], env);
  const snapshot = target => ({ head: git(target, 'rev-parse', 'HEAD'), index: git(target, 'write-tree'),
    refs: git(target, 'ls-remote', '--heads', 'origin'), status: git(target, 'status', '--porcelain') });
  const before = [snapshot(repo), snapshot(second)];
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], { ...env, FAIL_PREFLIGHT: '1' }), /service-two.*SSO/);
  assert.deepEqual([snapshot(repo), snapshot(second)], before);
  assert.deepEqual(cli(deliveryCli, 'status', root, state).repos, {});
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], { ...env, FAIL_SECOND: '1' }), /second repository PR failed/);
  const progress = cli(deliveryCli, 'status', root, state);
  assert.equal(progress.status, 'partial');
  assert.equal(progress.repos.service.pr.url, 'https://github.com/example/service/pull/7');
  assert.equal(progress.repos['service-two'].pushed, git(second, 'rev-parse', 'HEAD'));
  const html = await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(html, /Partially delivered/);
  assert.match(html, /href="https:\/\/github.com\/example\/service\/pull\/7"/);
  assert.match(html, /<td>example\/service-two<br>Branch: DEMO<\/td>[\s\S]*<td>Pushed<\/td><td>Not created/);
  const packageData = JSON.parse(await readFile(built.json, 'utf8'));
  const diffFile = artifactJoin(artifacts, packageData.repos[0].diff_file);
  const savedDiff = await readFile(diffFile);
  const heads = [git(repo, 'rev-parse', 'HEAD'), git(second, 'rev-parse', 'HEAD')];
  await writeFile(diffFile, 'changed after the recorded commits\n');
  assert.throws(() => cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env), /Saved package diff changed/);
  assert.deepEqual([git(repo, 'rev-parse', 'HEAD'), git(second, 'rev-parse', 'HEAD')], heads);
  await writeFile(diffFile, savedDiff);
  const delivered = cli(deliveryCli, 'run', root, state, ['--hash', prepared.sha256], env);
  assert.equal(delivered.delivered, true);
  assert.equal(delivered.repos.service.pr.status, 'draft');
  assert.equal(delivered.repos['service-two'].pr.status, 'draft');
  assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.equal(git(second, 'rev-list', '--count', 'HEAD'), '2');
  assert.match(await readFile(artifactJoin(artifacts, 'DEMO-status.html'), 'utf8'), /phase-mode">Delivered/);
});

test('remote parsing accepts provider SSH hosts, ports and aliases, and explains rejections', () => {
  const never = () => { throw new Error('Listed hosts and HTTPS remotes must not be resolved.'); };
  const bitbucket = { provider: 'bitbucket', owner: 'team', repo: 'service' };
  const github = { provider: 'github', owner: 'team', repo: 'service' };
  for (const url of ['git@bitbucket.org:team/service.git', 'git@ssh.bitbucket.org:team/service.git', 'git@altssh.bitbucket.org:team/service',
    'ssh://git@altssh.bitbucket.org:443/team/service.git', 'ssh://git@bitbucket.org/team/service.git/', 'https://bitbucket.org/team/service.git']) {
    assert.deepEqual(parseRemote(url, { resolveHost: never }), bitbucket, url);
  }
  for (const url of ['git@github.com:team/service.git', 'ssh://git@ssh.github.com:443/team/service.git', 'https://github.com/team/service']) {
    assert.deepEqual(parseRemote(url, { resolveHost: never }), github, url);
  }
  assert.deepEqual(parseRemoteUrl('ssh://git@Altssh.Bitbucket.org:443/team/service.git'),
    { scheme: 'ssh', host: 'altssh.bitbucket.org', port: 443, owner: 'team', repo: 'service' });

  const resolved = [];
  assert.deepEqual(parseRemote('git@work-bitbucket:team/service.git', { resolveHost: host => { resolved.push(host); return 'bitbucket.org'; } }), bitbucket);
  assert.deepEqual(resolved, ['work-bitbucket']);
  assert.throws(() => parseRemote('git@work-bitbucket:team/service.git', { resolveHost: () => 'git.example.test' }),
    /Unsupported origin remote "git@work-bitbucket:team\/service\.git".*git@HOST:OWNER\/REPO\.git.*ssh\.bitbucket\.org.*SSH config alias/s);
  assert.throws(() => parseRemote('git@work-bitbucket:team/service.git', { resolveHost: () => null }), /Unsupported origin remote/);

  assert.throws(() => parseRemote('https://git.example.test/team/service.git', { resolveHost: never }),
    /Unsupported origin remote "https:\/\/git\.example\.test\/team\/service\.git"/);
  assert.throws(() => parseRemote('https://reader:secret-token@bitbucket.org/team/service.git', { resolveHost: never }), error => {
    assert.match(error.message, /Unsupported origin remote "https:\/\/<credentials removed>@bitbucket\.org\/team\/service\.git".*without credentials embedded in the URL/s);
    assert.doesNotMatch(error.message, /secret-token|reader/);
    return true;
  });
  // Credentials never reach the message, which is saved in the journal and shown on the dashboard.
  for (const [url, shown] of [
    ['https://user:p@ss@github.com/o/r.git', 'https://<credentials removed>@github.com/o/r.git'],
    ['https://token@github.com/o/r.git', 'https://<credentials removed>@github.com/o/r.git'],
    ['ssh://deploy:secret@git.example.test/o/r.git', 'ssh://<credentials removed>@git.example.test/o/r.git'],
    ['ftps://user:secret@host.example.test/o/r.git', 'ftps://<credentials removed>@host.example.test/o/r.git'],
    ['ssh://git@git.example.test/o/r.git', 'ssh://git@git.example.test/o/r.git'],
  ]) {
    assert.throws(() => parseRemote(url, { resolveHost: () => null }), error => {
      assert.ok(error.message.includes(`Unsupported origin remote "${shown}"`), error.message);
      assert.doesNotMatch(error.message, /secret|p@ss|ss@github|token@/);
      return true;
    }, url);
  }
  // The SSH-only endpoints do not serve HTTPS Git.
  for (const url of ['https://ssh.github.com/team/service.git', 'https://ssh.bitbucket.org/team/service.git', 'https://altssh.bitbucket.org/team/service.git']) {
    assert.throws(() => parseRemote(url, { resolveHost: never }), /Unsupported origin remote/, url);
  }
  // An option-like host is never handed to ssh.
  assert.throws(() => parseRemote('git@-oProxyCommand=touch-x:team/service.git', { resolveHost: never }), /Unsupported origin remote/);
});

test('the default SSH alias lookup asks ssh for the configured hostname and fails closed', async t => {
  const directory = await mkdtemp(artifactJoin(os.tmpdir(), 'delivery-ssh-'));
  const before = process.env.PATH;
  t.after(async () => { process.env.PATH = before; await rm(directory, { recursive: true, force: true }); });
  const log = artifactJoin(directory, 'ssh.log');
  await writeFile(artifactJoin(directory, 'ssh'), `#!/bin/sh\nprintf '%s\\n' "$*" >> "${log}"\n[ "$3" = "broken" ] && exit 255\necho "user git"\necho "hostname Bitbucket.org"\n`, { mode: 0o755 });
  process.env.PATH = `${directory}${path.delimiter}${before}`;
  assert.deepEqual(parseRemote('git@work-bitbucket:team/service.git'), { provider: 'bitbucket', owner: 'team', repo: 'service' });
  assert.throws(() => parseRemote('git@broken:team/service.git'), /Unsupported origin remote "git@broken:team\/service\.git"/);
  assert.deepEqual(parseRemote('git@bitbucket.org:team/service.git'), { provider: 'bitbucket', owner: 'team', repo: 'service' });
  assert.equal(await readFile(log, 'utf8'), '-G -- work-bitbucket\n-G -- broken\n');
});

test('Bitbucket PR creation uses the approved source, base, and text', async (t) => {
  assert.deepEqual(parseRemote('git@bitbucket.org:team/service.git'), { provider: 'bitbucket', owner: 'team', repo: 'service' });
  const beforeToken = process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON;
  const beforeBase = process.env.MAKE_IT_WORK_BITBUCKET_API_BASE;
  const beforeFetch = global.fetch;
  t.after(() => {
    if (beforeToken === undefined) delete process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON;
    else process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = beforeToken;
    if (beforeBase === undefined) delete process.env.MAKE_IT_WORK_BITBUCKET_API_BASE;
    else process.env.MAKE_IT_WORK_BITBUCKET_API_BASE = beforeBase;
    global.fetch = beforeFetch;
  });
  process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = JSON.stringify({ auth: 'bearer', token: 'test-token' });
  process.env.MAKE_IT_WORK_BITBUCKET_API_BASE = 'https://example.test/api';
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => options.method === 'GET' ? { values: [] }
      : { id: 7, links: { html: { href: 'https://bitbucket.org/team/service/pull-requests/7' } } } };
  };
  const result = await pullRequest({ provider: 'bitbucket', owner: 'team', repo: 'service', name: 'service', branch: 'DEMO', base: 'main' },
    { pr_title: 'Approved title', pr_description: 'Approved body' });
  assert.equal(result.action, 'created');
  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /pullrequests\?q=/);
  assert.deepEqual(JSON.parse(calls[1].options.body), { title: 'Approved title', description: 'Approved body',
    source: { branch: { name: 'DEMO' } }, destination: { branch: { name: 'main' } } });
});

test('selected delivery preserves omitted work and package approval, rejects the old hash, and resumes', async t => {
  const f = await fixture(t, { dashboard: true, qualified: true, initial: { 'other.txt': 'before\n' }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'other.txt'), 'unrelated tracked work\n');
    await writeFile(path.join(repo, 'notes.txt'), 'unrelated untracked work\n');
  } });
  const env = await mockDelivery(f);
  const snapshot = () => ({ head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'), status: git(f.repo, 'status', '--porcelain') });
  const before = snapshot();
  const preserved = await Promise.all(['DEMO-final-package.json', 'DEMO-final-approval.json', 'DEMO-state.md'].map(name => readFile(path.join(f.artifacts, name), 'utf8')));
  const full = cli(deliveryCli, 'prepare', f.root, f.state);
  const selected = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
  assert.notEqual(selected.sha256, full.sha256);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(selected.data.repos[0].selection.omitted_local_paths, ['notes.txt', 'other.txt']);
  assert.match(await readFile(selected.plan, 'utf8'), /has not been separately reviewed or tested/);
  assert.match(selected.data.draft.pr_description, /Full source-package review/);
  for (const note of JSON.parse(preserved[0]).validation_notes) assert.ok(selected.data.draft.pr_description.includes(note));
  assert.match(selected.data.draft.pr_description, /skimmed/);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', full.sha256], env), /hash/);
  assert.deepEqual(snapshot(), before);
  const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], env);
  assert.equal(result.delivered, true);
  assert.deepEqual(git(f.repo, 'diff-tree', '--no-commit-id', '--name-only', '-r', 'HEAD').split('\n'), ['code.txt']);
  assert.equal(await readFile(path.join(f.repo, 'other.txt'), 'utf8'), 'unrelated tracked work\n');
  assert.equal(await readFile(path.join(f.repo, 'notes.txt'), 'utf8'), 'unrelated untracked work\n');
  assert.match(git(f.repo, 'status', '--porcelain'), /other.txt/);
  assert.equal(git(f.repo, 'diff', '--cached', '--name-only'), '');
  assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:other.txt'), 'before');
  assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:code.txt'), 'after');
  const repeated = cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], env);
  assert.equal(repeated.repos.service.commit, result.repos.service.commit);
  assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.deepEqual(await Promise.all(['DEMO-final-package.json', 'DEMO-final-approval.json', 'DEMO-state.md'].map(name => readFile(path.join(f.artifacts, name), 'utf8'))), preserved);
});

test('candidate preview and local push expose inherited content absent from the source package net diff', async t => {
  let inherited;
  const f = await fixture(t, { initial: { 'prior.txt': 'base\n' }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'prior.txt'), 'earlier unrelated work\n');
    git(repo, 'add', 'prior.txt');
    git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier branch work');
    inherited = git(repo, 'rev-parse', 'HEAD');
    await writeFile(path.join(repo, 'prior.txt'), 'base\n');
    await writeFile(path.join(repo, 'notes.txt'), 'omit me\n');
  } });
  const selected = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
  const scope = selected.data.repos[0].selection;
  assert.deepEqual(scope.branch_paths, ['code.txt', 'prior.txt']);
  assert.deepEqual(scope.outside_package_paths, ['prior.txt']);
  assert.deepEqual(scope.inherited_commits, [inherited]);
  assert.deepEqual(scope.omitted_local_paths, ['notes.txt', 'prior.txt']);
  assert.match(await readFile(selected.plan, 'utf8'), /omitted committed work remains reachable/);
  assert.match(await readFile(path.join(f.artifacts, scope.branch_diff_file), 'utf8'), /earlier unrelated work/);
  cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], await mockDelivery(f));
  assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:prior.txt'), 'earlier unrelated work');
  assert.equal(await readFile(path.join(f.repo, 'prior.txt'), 'utf8'), 'base\n');
});

test('source tests passing do not become candidate test evidence when a helper change is omitted', async t => {
  const f = await fixture(t, { initial: {
    'util.mjs': 'export const value = 1;\n',
    'app.mjs': "import { value } from './util.mjs';\nexport const result = value * 2;\n",
    'test.mjs': "import assert from 'node:assert/strict';\nimport { result } from './app.mjs';\nassert.equal(result, 2);\n",
  }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'util.mjs'), 'export const value = 1;\nexport const twice = n => n * 2;\n');
    await writeFile(path.join(repo, 'app.mjs'), "import { value, twice } from './util.mjs';\nexport const result = twice(value);\n");
  } });
  execFileSync(process.execPath, [path.join(f.repo, 'test.mjs')]);
  const selected = await select(f, [{ name: 'service', paths: ['app.mjs'] }]);
  const candidate = path.join(f.root, 'candidate');
  await mkdir(candidate);
  const archive = execFileSync('git', ['-C', f.repo, 'archive', selected.data.repos[0].target_tree]);
  execFileSync('tar', ['-x', '-C', candidate], { input: archive });
  assert.throws(() => execFileSync(process.execPath, [path.join(candidate, 'test.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] }), /does not provide an export named 'twice'/);
  assert.match(selected.data.draft.pr_description, /passing source-tree checks do not establish/);
  assert.match(await readFile(selected.plan, 'utf8'), /has not been separately reviewed or tested/);
  assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), '1');
});

test('literal selection supports additions, deletions and rename pairs while preserving omitted changes', async t => {
  const f = await fixture(t, { marked: true, initial: { 'old.txt': 'rename\n', 'delete.txt': 'delete\n' }, setup: async ({ repo }) => {
    await rm(path.join(repo, 'old.txt'));
    await rm(path.join(repo, 'delete.txt'));
    await writeFile(path.join(repo, 'new [*].txt'), 'rename\n');
    await writeFile(path.join(repo, 'new other.txt'), 'leave untracked\n');
  } });
  const selected = await select(f, [{ name: 'service', paths: ['old.txt', 'delete.txt', 'new [*].txt'] }]);
  assert.match(path.basename(selected.plan), /^miw-DEMO-/);
  assert.match(selected.data.repos[0].selection.branch_diff_file, /^miw-DEMO-/);
  assert.deepEqual(selected.data.repos[0].selection.commit_paths, ['delete.txt', 'new [*].txt', 'old.txt']);
  cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], await mockDelivery(f));
  assert.deepEqual(git(f.repo, 'diff-tree', '--no-renames', '--no-commit-id', '--name-only', '-r', 'HEAD').split('\n').sort(), ['delete.txt', 'new [*].txt', 'old.txt']);
  assert.equal(git(f.repo, 'show', 'HEAD:code.txt'), 'before');
  assert.equal(await readFile(path.join(f.repo, 'code.txt'), 'utf8'), 'after\n');
  assert.match(git(f.repo, 'status', '--porcelain'), /new other.txt/);
});

test('invalid or empty selections can be corrected before actions and cannot alter checkout or package', async t => {
  const f = await fixture(t);
  const before = { head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'), status: git(f.repo, 'status', '--porcelain') };
  for (const repos of [[], [{ name: 'unknown', paths: ['code.txt'] }], [{ name: 'service', paths: [] }],
    [{ name: 'service', paths: ['../code.txt'] }], [{ name: 'service', paths: ['code.txt', 'code.txt'] }],
    [{ name: 'service', paths: ['code.txt'] }, { name: 'service', paths: ['code.txt'] }]]) {
    await assert.rejects(select(f, repos), /Selection|Select/);
  }
  await assert.rejects(select(f, [{ name: 'service', paths: ['code.txt'] }], {}), /draft/);
  assert.deepEqual({ head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'), status: git(f.repo, 'status', '--porcelain') }, before);
  const fixed = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
  assert.equal(fixed.data.selection_version, 1);
  cli(deliveryCli, 'prepare', f.root, f.state);
  assert.equal(JSON.parse(await readFile(path.join(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8')).selection_version, undefined);
  assert.equal((await select(f, [{ name: 'service', paths: ['code.txt'] }])).sha256, fixed.sha256);
  const journalFile = path.join(f.artifacts, 'DEMO-delivery-progress.json');
  const journal = await readFile(journalFile, 'utf8');
  await writeFile(path.join(f.artifacts, 'DEMO-delivery.lock'), 'another operation\n');
  await assert.rejects(select(f, [{ name: 'service', paths: ['code.txt'] }]), /running or interrupted/);
  assert.equal(await readFile(journalFile, 'utf8'), journal);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', fixed.sha256]), /running or interrupted/);
  assert.equal(await readFile(journalFile, 'utf8'), journal);
});

test('committed-only selection cannot silently broaden scope and can be corrected or declined', async t => {
  const f = await fixture(t, { initial: { 'prior.txt': 'before\n' }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'prior.txt'), 'committed earlier\n');
    git(repo, 'add', 'prior.txt');
    git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier branch work');
  } });
  const before = git(f.repo, 'rev-parse', 'HEAD');
  await assert.rejects(select(f, [{ name: 'service', paths: ['prior.txt'] }]), /no new commit changes/);
  assert.equal(git(f.repo, 'rev-parse', 'HEAD'), before);
  assert.equal(git(f.repo, 'diff', '--cached', '--name-only'), '');
  assert.equal(cli(deliveryCli, 'decline', f.root, f.state).status, 'declined');
  const fixed = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
  assert.deepEqual(fixed.data.repos[0].selection.omitted_package_paths, ['prior.txt']);
  assert.deepEqual(fixed.data.repos[0].selection.branch_paths, ['code.txt', 'prior.txt']);
});

test('selected delivery rejects changed content, tampered candidate diffs and hook-rewritten trees', async t => {
  for (const mode of ['content', 'diff', 'hook']) await t.test(mode, async t => {
    const f = await fixture(t, { setup: async ({ repo }) => writeFile(path.join(repo, 'notes.txt'), 'omit\n').then(() => undefined) });
    const selected = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
    const env = await mockDelivery(f);
    if (mode === 'content') await writeFile(path.join(f.repo, 'code.txt'), 'changed\n');
    if (mode === 'diff') await writeFile(path.join(f.artifacts, selected.data.repos[0].selection.branch_diff_file), 'tampered\n');
    if (mode === 'hook') {
      const hook = path.join(f.repo, '.git/hooks/pre-commit');
      await writeFile(hook, '#!/bin/sh\nprintf "hook changed\\n" > code.txt\ngit add code.txt\n');
      await chmod(hook, 0o755);
    }
    assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], env), /stale|Candidate diff changed|hook changed approved tree/);
    assert.equal(git(f.repo, 'ls-remote', '--heads', 'origin', 'refs/heads/DEMO'), '');
    assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), mode === 'hook' ? '2' : '1');
  });
});

test('selected multi-repo delivery omits a repository and retains the same plan through partial retry', async t => {
  let second, skipped;
  const f = await fixture(t, { setup: async ({ root, repo }) => {
    second = path.join(root, 'service-two'); skipped = path.join(root, 'skip');
    for (const target of [second, skipped]) {
      git(root, 'clone', '-q', repo, target);
      git(target, 'branch', 'main', 'origin/main');
      await writeFile(path.join(target, 'code.txt'), 'additional change\n');
    }
    const bare = path.join(root, 'remote-two.git');
    git(root, 'init', '-q', '--bare', bare);
    git(second, 'config', `url.${bare}.insteadOf`, 'https://github.com/example/service-two.git');
    git(second, 'remote', 'set-url', 'origin', 'https://github.com/example/service-two.git');
    git(skipped, 'remote', 'remove', 'origin');
    return [second, skipped];
  } });
  const selected = await select(f, [{ name: 'service-two', paths: ['code.txt'] }, { name: 'service', paths: ['code.txt'] }]);
  assert.deepEqual(selected.data.repos.map(repo => repo.name), ['service', 'service-two']);
  assert.deepEqual(selected.data.selection.omitted_repos, ['skip']);
  const env = await mockDelivery(f);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], { ...env, FAIL_SECOND: '1' }), /temporary PR failure/);
  const progressPath = path.join(f.artifacts, 'DEMO-delivery-progress.json');
  const partial = await readFile(progressPath, 'utf8');
  assert.equal(JSON.parse(partial).status, 'partial');
  await assert.rejects(select(f, [{ name: 'service', paths: ['code.txt'] }]), /already started/);
  assert.equal(await readFile(progressPath, 'utf8'), partial);
  assert.equal(cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], env).delivered, true);
  for (const repo of [f.repo, second]) assert.equal(git(repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.equal(git(skipped, 'rev-list', '--count', 'HEAD'), '1');
  assert.equal(await readFile(path.join(skipped, 'code.txt'), 'utf8'), 'additional change\n');
});

test('new full delivery restores canceled binary, mode, addition and deletion changes without staging excluded work', async t => {
  for (const noPrefix of [false, true]) await t.test(noPrefix ? 'no-prefix marked package' : 'standard legacy-named package', async t => {
    const originalBytes = Buffer.from([0, 1, 2, 255]);
    const f = await fixture(t, { marked: noPrefix, initial: {
      'restore [*].txt': 'restore\n', 'data.bin': originalBytes, 'script.sh': '#!/bin/sh\nexit 0\n',
    }, setup: async ({ repo }) => {
      git(repo, 'config', 'core.filemode', 'true');
      git(repo, 'config', 'diff.noprefix', String(noPrefix));
      await rm(path.join(repo, 'restore [*].txt'));
      await writeFile(path.join(repo, 'earlier.txt'), 'remove again\n');
      await writeFile(path.join(repo, 'data.bin'), Buffer.from([0, 3, 4, 254]));
      await chmod(path.join(repo, 'script.sh'), 0o755);
      git(repo, 'add', '-A', '--', 'restore [*].txt', 'earlier.txt', 'data.bin', 'script.sh');
      git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier branch changes');
      await writeFile(path.join(repo, 'restore [*].txt'), 'restore\n');
      await rm(path.join(repo, 'earlier.txt'));
      await writeFile(path.join(repo, 'data.bin'), originalBytes);
      await chmod(path.join(repo, 'script.sh'), 0o644);
      await writeFile(path.join(repo, 'new [*].bin'), Buffer.from([0, 8, 9, 253]));
      await writeFile(path.join(repo, '.git/info/exclude'), 'local-notes.txt\n.env.local\n');
      await writeFile(path.join(repo, 'local-notes.txt'), 'excluded local work\n');
      await writeFile(path.join(repo, '.env.local'), 'fixture-only secret\n');
    } });
    const saved = await Promise.all(['DEMO-final-package.json', 'DEMO-final-approval.json', 'DEMO-state.md'].map(name => readFile(artifactJoin(f.artifacts, name))));
    const before = { head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'), status: git(f.repo, 'status', '--porcelain') };
    const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
    const plan = JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8'));
    assert.equal(plan.full_delivery_version, 1);
    assert.deepEqual(plan.repos[0].full_result.source_paths, ['code.txt', 'new [*].bin', 'restore [*].txt']);
    assert.deepEqual(plan.repos[0].full_result.reversal_paths, ['data.bin', 'earlier.txt', 'script.sh']);
    assert.match(await readFile(prepared.plan, 'utf8'), /Required reversals outside the source-package path list:/);
    assert.deepEqual({ head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'), status: git(f.repo, 'status', '--porcelain') }, before);
    const env = await mockDelivery(f);
    const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env);
    assert.equal(result.delivered, true);
    assert.equal(git(f.repo, 'status', '--porcelain'), '');
    assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:restore [*].txt'), 'restore');
    assert.equal(git(f.root, '--git-dir', f.bare, 'ls-tree', 'DEMO', '--', 'earlier.txt'), '');
    assert.match(git(f.root, '--git-dir', f.bare, 'ls-tree', 'DEMO', '--', 'script.sh'), /^100644 /);
    assert.deepEqual(execFileSync('git', ['--git-dir', f.bare, 'show', 'DEMO:data.bin']), originalBytes);
    assert.deepEqual(execFileSync('git', ['--git-dir', f.bare, 'show', 'DEMO:new [*].bin']), Buffer.from([0, 8, 9, 253]));
    assert.equal(git(f.root, '--git-dir', f.bare, 'ls-tree', 'DEMO', '--', 'local-notes.txt', '.env.local'), '');
    assert.equal(await readFile(path.join(f.repo, 'local-notes.txt'), 'utf8'), 'excluded local work\n');
    assert.deepEqual(await Promise.all(['DEMO-final-package.json', 'DEMO-final-approval.json', 'DEMO-state.md'].map(name => readFile(artifactJoin(f.artifacts, name)))), saved);
    assert.equal(cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env).repos.service.commit, result.repos.service.commit);
  });
});

test('a repository with zero net package paths still includes the commit needed to cancel inherited work', async t => {
  const f = await fixture(t, { initial: { 'setting.txt': 'false\n' }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'setting.txt'), 'true\n');
    git(repo, 'add', 'setting.txt');
    git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier setting');
    await writeFile(path.join(repo, 'setting.txt'), 'false\n');
    await writeFile(path.join(repo, 'code.txt'), 'before\n');
  } });
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
  const plan = JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8'));
  assert.deepEqual(plan.repos[0].full_result.source_paths, []);
  assert.deepEqual(plan.repos[0].full_result.commit_paths, ['setting.txt']);
  cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], await mockDelivery(f));
  assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:setting.txt'), 'false');
});

test('an already saved legacy full plan retains its exact approved tree instead of being migrated', async t => {
  const f = await fixture(t, { initial: { 'setting.txt': 'false\n' }, setup: async ({ repo }) => {
    await writeFile(path.join(repo, 'setting.txt'), 'true\n');
    git(repo, 'add', 'setting.txt');
    git(repo, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier setting');
    await writeFile(path.join(repo, 'setting.txt'), 'false\n');
  } });
  const legacy = await legacyPrepared(f, cli(deliveryCli, 'prepare', f.root, f.state));
  const file = artifactJoin(f.artifacts, 'DEMO-delivery-plan.json');
  const saved = await readFile(file, 'utf8');
  cli(deliveryCli, 'run', f.root, f.state, ['--hash', legacy.sha256], await mockDelivery(f));
  assert.equal(await readFile(file, 'utf8'), saved);
  assert.equal(git(f.root, '--git-dir', f.bare, 'show', 'DEMO:setting.txt'), 'true');
  assert.equal(await readFile(path.join(f.repo, 'setting.txt'), 'utf8'), 'false\n');
});

test('preparation blockers precede approval and execution revalidates changed credentials', async t => {
  const f = await fixture(t);
  const env = await mockDelivery(f);
  const gh = path.join(f.root, 'bin/gh');
  const original = await readFile(gh, 'utf8');
  const snapshot = () => ({ head: git(f.repo, 'rev-parse', 'HEAD'), index: git(f.repo, 'write-tree'),
    status: git(f.repo, 'status', '--porcelain'), refs: git(f.root, '--git-dir', f.bare, 'for-each-ref') });
  const before = snapshot();
  await writeFile(gh, '#!/bin/sh\nif [ "$1" = "auth" ]; then echo "PRIVATE_TOKEN_DO_NOT_DISCLOSE" >&2; exit 1; fi\nexit 0\n');
  let failure;
  try { cli(deliveryCli, 'prepare', f.root, f.state, [], env); } catch (error) { failure = error; }
  assert.match(String(failure), /gh authentication.*check failed/);
  assert.match(String(failure), /Preparation stopped before delivery approval.*package draft/);
  assert.doesNotMatch(String(failure), /PRIVATE_TOKEN_DO_NOT_DISCLOSE/);
  await assert.rejects(readFile(path.join(f.artifacts, 'DEMO-delivery-plan.json')), { code: 'ENOENT' });
  assert.deepEqual(snapshot(), before);
  await writeFile(gh, original);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, [], env);
  await writeFile(gh, '#!/bin/sh\nif [ "$1" = "--version" ]; then exit 0; fi\nexit 1\n');
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env), /gh authentication/);
  assert.deepEqual(snapshot(), before);
  assert.deepEqual(cli(deliveryCli, 'status', f.root, f.state).repos, {});
});

test('missing CLI fails preparation without staging or replacing a saved plan', async t => {
  const f = await fixture(t);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
  const savedPlan = await readFile(path.join(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8');
  const bin = path.join(f.root, 'missing-gh'); await mkdir(bin);
  const { symlink } = await import('node:fs/promises');
  await symlink(execFileSync('which', ['git'], { encoding: 'utf8' }).trim(), path.join(bin, 'git'));
  assert.throws(() => cli(deliveryCli, 'prepare', f.root, f.state, [], { ...process.env, PATH: bin }), /gh is missing from PATH/);
  assert.equal(await readFile(path.join(f.artifacts, 'DEMO-delivery-plan.json'), 'utf8'), savedPlan);
  assert.equal(cli(deliveryCli, 'status', f.root, f.state).status, 'failed');
  assert.match(prepared.sha256, /^[a-f0-9]{64}$/);
  assert.equal(git(f.repo, 'diff', '--cached', '--name-only'), '');
  assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), '1');
});

test('provider preflight selects each provider, checks every repo and bounds failures without leaking credentials', async t => {
  const f = await fixture(t);
  const bin = path.join(f.root, 'provider-bin'); await mkdir(bin);
  const gh = path.join(bin, 'gh');
  const log = path.join(f.root, 'provider.log');
  await writeFile(gh, `#!/bin/sh\necho "$*" >> '${log}'\ncase "$1" in --version|auth) exit 0;; esac\necho '[]'\n`, { mode: 0o755 });
  const previous = { PATH: process.env.PATH, token: process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON, base: process.env.MAKE_IT_WORK_BITBUCKET_API_BASE, fetch: globalThis.fetch };
  t.after(() => {
    process.env.PATH = previous.PATH;
    for (const [key, value] of [['MAKE_IT_WORK_BITBUCKET_TOKEN_JSON', previous.token], ['MAKE_IT_WORK_BITBUCKET_API_BASE', previous.base]]) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
    globalThis.fetch = previous.fetch;
  });
  process.env.PATH = `${bin}:${process.env.PATH}`;
  process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = JSON.stringify({ auth: 'bearer', token: 'PRIVATE_TOKEN' });
  process.env.MAKE_IT_WORK_BITBUCKET_API_BASE = 'https://fixture.invalid/2.0';
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: true, json: async () => ({ slug: 'example' }) };
  };
  const github = { provider: 'github', name: 'g1', owner: 'org', repo: 'one', branch: 'feature', base: 'main' };
  const bitbucket = { provider: 'bitbucket', name: 'b1', owner: 'team', repo: 'two' };
  await checkDeliveryPrerequisites([github, bitbucket, { ...github, name: 'g2', repo: 'three' }, { ...bitbucket, name: 'b2', repo: 'four' }]);
  const commands = await readFile(log, 'utf8');
  assert.equal(commands.match(/--version/g).length, 1); assert.equal(commands.match(/auth status/g).length, 1);
  assert.equal(commands.match(/^pr list/gm).length, 2);
  assert.match(commands, /pr list --repo org\/one/); assert.match(commands, /pr list --repo org\/three/);
  assert.deepEqual(calls.map(call => call.url), ['https://fixture.invalid/2.0/repositories/team/two', 'https://fixture.invalid/2.0/repositories/team/four']);
  assert.ok(calls.every(call => call.options.method === 'GET' && call.options.signal && call.options.redirect === 'error'));
  assert.equal(calls[0].options.headers.Authorization, 'Bearer PRIVATE_TOKEN');
  for (const status of [401, 403, 404]) {
    globalThis.fetch = async () => ({ ok: false, status });
    await assert.rejects(checkDeliveryPrerequisites([bitbucket]), new RegExp(`b1.*HTTP ${status}`));
  }
  globalThis.fetch = async () => { throw new Error('PRIVATE_TOKEN network failure'); };
  await assert.rejects(checkDeliveryPrerequisites([bitbucket]), error => /connectivity/.test(error.message) && !/PRIVATE_TOKEN/.test(error.message));
  process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = '{"token":"PRIVATE_TOKEN"';
  await assert.rejects(checkDeliveryPrerequisites([bitbucket]), error => /credentials/.test(error.message) && !/PRIVATE_TOKEN/.test(error.message));
  process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = JSON.stringify({ auth: 'basic', user: 'user', token: 'PRIVATE_TOKEN' });
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.headers.Authorization, `Basic ${Buffer.from('user:PRIVATE_TOKEN').toString('base64')}`);
    return new Promise((_resolve, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
  };
  // Keep the event loop alive: AbortSignal.timeout's timer is deliberately unref'ed.
  const hold = setTimeout(() => {}, 1000);
  try { await assert.rejects(checkDeliveryPrerequisites([bitbucket], { timeout: 10 }), /timed out/); }
  finally { clearTimeout(hold); }
  await writeFile(gh, '#!/bin/sh\nexec sleep 2\n');
  await assert.rejects(checkDeliveryPrerequisites([github], { timeout: 20 }), /timed out/);
});

async function setGithubPr(f, isDraft, number = 7) {
  await writeFile(path.join(f.root, 'mock-prs.json'), JSON.stringify({ 'example/service#DEMO': {
    number, url: `https://github.com/example/service/pull/${number}`, isDraft,
  } }));
}

test('readiness adjustment changes approval hash, preserves selected scope and explicit choice', async t => {
  const f = await fixture(t, { initial: { 'other.txt': 'before\n' } });
  await writeFile(path.join(f.repo, 'other.txt'), 'after\n');
  // Rebuild the package to include both files before selecting one.
  await writeFile(f.state, stateMarkdown());
  const pkg = cli(packageCli, 'build', f.root, f.state, ['--draft', path.join(f.artifacts, 'DEMO-final-draft.json'), '--repo', f.repo]);
  cli(packageCli, 'approve', f.root, f.state, ['--hash', pkg.sha256]);
  await writeFile(f.state, stateMarkdown('complete', 'Complete'));
  const before = await sourceSnapshot(f.repo);
  const regular = cli(deliveryCli, 'prepare', f.root, f.state);
  assert.match(await readFile(regular.plan, 'utf8'), /PR readiness: Ready for review/);
  const draft = cli(deliveryCli, 'prepare', f.root, f.state, ['--pr-status', 'draft']);
  assert.notEqual(draft.sha256, regular.sha256);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', regular.sha256]), /hash.*mismatch/);
  const selected = await select(f, [{ name: 'service', paths: ['code.txt'] }]);
  assert.equal(selected.data.pr_status, 'draft');
  assert.deepEqual(selected.data.repos[0].paths, ['code.txt']);
  assert.equal(selected.data.repos[0].pr_readiness.status, 'draft');
  assert.match(await readFile(selected.plan, 'utf8'), /PR readiness: Draft/);
  assert.deepEqual(await sourceSnapshot(f.repo), before);
  const env = await mockDelivery(f);
  const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', selected.sha256], env);
  assert.equal(result.repos.service.pr.status, 'draft');
  assert.match(await readFile(env.GH_LOG, 'utf8'), /pr create .*--draft/);
});

test('draft creation with a lost response resumes without duplicate creation or conversion', async t => {
  const f = await fixture(t, { dashboard: true });
  const env = await mockDelivery(f);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, ['--pr-status', 'draft'], env);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], { ...env, LOSE_CREATE_RESPONSE: '1' }), /response lost/);
  assert.equal(cli(deliveryCli, 'status', f.root, f.state).status, 'partial');
  assert.throws(() => cli(deliveryCli, 'prepare', f.root, f.state, ['--pr-status', 'ready'], env), /already started/);
  const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env);
  assert.equal(result.repos.service.pr.status, 'draft');
  const log = await readFile(env.GH_LOG, 'utf8');
  assert.equal(log.match(/^pr create /gm).length, 1);
  assert.equal(log.match(/^pr edit /gm).length, 1);
  assert.doesNotMatch(log, /pr ready/);
  assert.equal(result.repos.service.pr.url, 'https://github.com/example/service/pull/7');
  const dashboard = await readFile(path.join(f.artifacts, 'DEMO-status.html'), 'utf8');
  const deliverySummary = dashboard.match(/<dt>Delivery<\/dt><dd>(.*?)<\/dd>/)?.[1];
  assert.match(deliverySummary, /href="https:\/\/github.com\/example\/service\/pull\/7"/);
});

test('existing drafts are preserved by default; explicit conflicts and changed identities stop before commit', async t => {
  const f = await fixture(t);
  const env = await mockDelivery(f);
  await setGithubPr(f, true);
  const before = await sourceSnapshot(f.repo);
  assert.throws(() => cli(deliveryCli, 'prepare', f.root, f.state, ['--pr-status', 'ready'], env), /readiness conflicts.*https:\/\/github.com/);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, [], env);
  assert.match(await readFile(prepared.plan, 'utf8'), /Draft[\s\S]*Update existing PR 7; preserve readiness/);
  for (const [isDraft, id, pattern] of [[false, 7, /readiness changed/], [true, 8, /changed or disappeared/]]) {
    await setGithubPr(f, isDraft, id);
    assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env), pattern);
    assert.deepEqual(await sourceSnapshot(f.repo), before);
  }
  await writeFile(path.join(f.root, 'mock-prs.json'), '{}');
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env), /disappeared/);
  await setGithubPr(f, true);
  const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env);
  assert.equal(result.repos.service.pr.action, 'updated');
  assert.equal(result.repos.service.pr.status, 'draft');
  assert.doesNotMatch(await readFile(env.GH_LOG, 'utf8'), /pr create|pr ready/);
});

test('readiness options reject invalid values and non-prepare commands', async t => {
  const f = await fixture(t);
  for (const [action, status] of [['prepare', 'yes'], ['run', 'draft'], ['status', 'ready']]) {
    assert.throws(() => cli(deliveryCli, action, f.root, f.state, ['--pr-status', status]), /--pr-status requires prepare and draft\|ready/);
  }
});

test('Bitbucket readiness verifies draft/ready creation, preserves updates and rejects unsafe provider results', async t => {
  const oldFetch = global.fetch;
  const oldToken = process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON;
  t.after(() => { global.fetch = oldFetch; if (oldToken === undefined) delete process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON; else process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = oldToken; });
  process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON = JSON.stringify({ auth: 'bearer', token: 'fixture' });
  const base = { provider: 'bitbucket', owner: 'team', repo: 'service', name: 'service', branch: 'DEMO', base: 'main' };
  const draft = { pr_title: 'Approved', pr_description: 'Approved\nbody' };
  let found = [], writes = [], reject = false, forceStatus, hideResult = false;
  global.fetch = async (url, options) => {
    if (options.method === 'GET') {
      const q = new URL(url).searchParams.get('q');
      assert.match(q, /destination.branch.name="main"/);
      return { ok: true, json: async () => ({ values: found }) };
    }
    const body = JSON.parse(options.body);
    writes.push({ method: options.method, body });
    if (reject) return { ok: false, status: 400 };
    found = hideResult ? [] : [{ id: 7, draft: forceStatus ?? body.draft ?? found[0]?.draft,
      links: { html: { href: 'https://bitbucket.org/team/service/pull-requests/7' } } }];
    return { ok: true, json: async () => found[0] ?? {} };
  };
  for (const status of ['draft', 'ready']) {
    found = []; writes = [];
    const repo = { ...base, pr_readiness: { status, existing_id: null } };
    const result = await pullRequest(repo, draft);
    assert.equal(result.status, status);
    assert.equal(writes[0].body.draft, status === 'draft');
    assert.equal(writes[0].method, 'POST');
    await pullRequest({ ...repo, pr_readiness: { status, existing_id: 7 } }, draft);
    assert.equal(writes[1].method, 'PUT');
    assert.equal('draft' in writes[1].body, false);
  }
  const repo = { ...base, pr_readiness: { status: 'draft', existing_id: null } };
  found = []; writes = []; reject = true;
  await assert.rejects(pullRequest(repo, draft), /HTTP 400/);
  assert.equal(writes.length, 1);
  reject = false; forceStatus = false;
  await assert.rejects(pullRequest(repo, draft), /readiness changed/);
  found = []; forceStatus = undefined; hideResult = true;
  await assert.rejects(pullRequest(repo, draft), /could not be verified/);
  hideResult = false;
  found = [{ id: 7, links: { html: { href: 'https://bitbucket.org/team/service/pull-requests/7' } } }];
  await assert.rejects(discoverPullRequest(base), /Unknown PR identity or readiness/);
  found = [found[0], found[0]];
  await assert.rejects(discoverPullRequest(base), /Multiple open PRs/);
});

test('a matching PR appearing after approval cannot be adopted without a recorded PR attempt', async t => {
  const f = await fixture(t);
  const env = await mockDelivery(f);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, ['--pr-status', 'draft'], env);
  const before = await sourceSnapshot(f.repo);
  await setGithubPr(f, true);
  assert.throws(() => cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], env), /Unapproved matching PR appeared/);
  assert.deepEqual(await sourceSnapshot(f.repo), before);
  assert.deepEqual(cli(deliveryCli, 'status', f.root, f.state).repos, {});
  assert.doesNotMatch(await readFile(env.GH_LOG, 'utf8'), /pr create|pr edit/);
});


test('fresh base warnings, post-PR snapshots and explicit recovery preserve exact publication and restart context', async t => {
  const f = await fixture(t, { dashboard: true });
  const originalState = await readFile(f.state, 'utf8');
  const originalHead = git(f.repo, 'rev-parse', 'HEAD');
  git(f.repo, 'push', f.bare, `${originalHead}:refs/heads/main`);
  const journal = artifactJoin(f.artifacts, 'DEMO-delivery-progress.json');
  const initial = cli(deliveryCli, 'inspect-base', f.root, f.state);
  assert.equal(initial.repos[0].status, 'current'); assert.equal(initial.restart.available, true);
  assert.equal(initial.restart.invocation, '/make-it-work:implement DEMO');
  assert.equal(initial.restart.artifact_root, await realpath(f.root));
  assert.match(initial.restart.guidance, /same checkout.*preserve the previous artifact root/);
  assert.equal(initial.revalidation.available, true);
  assert.equal(initial.revalidation.same_session, true);
  assert.equal(initial.revalidation.previous_state, await realpath(f.state));
  assert.equal(git(f.repo, 'rev-parse', 'HEAD'), originalHead);
  await assert.rejects(readFile(journal), { code: 'ENOENT' });
  const env = await mockDelivery(f);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state, [], env);
  assert.equal(cli(deliveryCli, 'prepare', f.root, f.state, [], env).sha256, prepared.sha256);
  const tree = git(f.repo, 'rev-parse', 'HEAD^{tree}');
  const advanced = git(f.repo, 'commit-tree', tree, '-p', originalHead, '-m', 'Parallel work merged');
  git(f.repo, 'push', f.bare, `${advanced}:refs/heads/main`);
  const observedEnv = { ...env, OBS_REPO: f.repo, OBS_BASE: advanced, OBS_JOURNAL: journal };
  const result = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], observedEnv);
  assert.equal(result.delivered, true);
  assert.equal(result.observations.service.prepared_base.status, 'current');
  assert.equal(result.observations.service.before_publication.status, 'behind');
  assert.equal(result.observations.service.post_pr.base.behind, 1);
  assert.equal(result.observations.service.post_pr.ci.status, 'pending');
  assert.equal(result.observations.service.post_pr.mergeability.status, 'blocked');
  assert.equal(cli(deliveryCli, 'inspect-base', f.root, f.state).restart.available, false);
  assert.equal(cli(deliveryCli, 'inspect-base', f.root, f.state).revalidation.available, true, 'fully delivered single-repo runs may revalidate separately');
  const html = await readFile(artifactJoin(f.artifacts, 'DEMO-status.html'), 'utf8');
  assert.match(html, /Behind base by 1/); assert.match(html, /pending/); assert.match(html, /blocked/);
  const log = await readFile(env.GH_LOG, 'utf8');
  cli(deliveryCli, 'status', f.root, f.state);
  assert.deepEqual(cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], observedEnv).observations, result.observations);
  assert.equal(await readFile(env.GH_LOG, 'utf8'), log, 'Completed observations are historical, with no new provider calls');
  // Model an interruption after the durable PR receipt but before the snapshot save.
  const progress = JSON.parse(await readFile(journal, 'utf8'));
  delete progress.observations.service.post_pr; progress.status = 'partial';
  await writeFile(journal, JSON.stringify(progress));
  const recovered = cli(deliveryCli, 'run', f.root, f.state, ['--hash', prepared.sha256], { ...observedEnv, FAIL_OBSERVATION: '1' });
  assert.equal(recovered.delivered, true); assert.equal(recovered.observations.service.post_pr.ci.status, 'unknown');
  assert.doesNotMatch(JSON.stringify(recovered), /PRIVATE_TOKEN/);
  assert.equal((await readFile(env.GH_LOG, 'utf8')).match(/^pr create /gm).length, 1);
  assert.equal(git(f.repo, 'rev-list', '--count', 'HEAD'), '2');
  assert.equal(await readFile(f.state, 'utf8'), originalState);
});

test('inspect-base explains behind status even when package validation refuses preparation', async t => {
  const f = await fixture(t);
  git(f.repo, 'config', 'user.name', 'Test'); git(f.repo, 'config', 'user.email', 'test@example.test');
  const advanced = git(f.repo, 'commit-tree', git(f.repo, 'rev-parse', 'HEAD^{tree}'), '-p', 'HEAD', '-m', 'New base');
  git(f.repo, 'push', f.bare, `${advanced}:refs/heads/main`);
  const preview = cli(deliveryCli, 'prepare', f.root, f.state);
  assert.match(await readFile(preview.plan, 'utf8'), /Base freshness: Behind base by 1 commit/);
  await writeFile(artifactJoin(f.repo, 'code.txt'), 'package is stale now');
  const inspection = cli(deliveryCli, 'inspect-base', f.root, f.state);
  assert.equal(inspection.repos[0].status, 'behind');
  assert.throws(() => cli(deliveryCli, 'prepare', f.root, f.state), /stale|changed/i);
  assert.equal(git(f.root, '--git-dir', f.bare, 'for-each-ref', 'refs/heads/DEMO'), '');
});


test('grouped packages retain report links and exact diff evidence through delivery preparation', async t => {
  const f = await fixture(t, { marked: true, grouped: true, dashboard: true });
  const root = await realpath(f.root), state = await realpath(f.state);
  await checkFinalPackage(root, state, true);
  const json = JSON.parse(await readFile(artifactJoin(f.artifacts, 'DEMO-final-package.json'), 'utf8'));
  assert.ok(json.repos.every(repo => repo.diff_file.startsWith('reports/')));
  const markdown = await readFile(artifactJoin(f.artifacts, 'DEMO-final-package.md'), 'utf8');
  assert.match(markdown, /\.\.\/reports\/miw-DEMO-final-service\.diff/);
  const prepared = cli(deliveryCli, 'prepare', f.root, f.state);
  assert.ok(prepared.sha256);
  assert.equal(git(f.repo, 'log', '-1', '--format=%s'), 'Initial');
  await writeFile(path.join(f.artifacts, json.repos[0].diff_file), 'tampered evidence');
  await assert.rejects(checkFinalPackage(root, state, true), /diff|changed|stale/i);
});
