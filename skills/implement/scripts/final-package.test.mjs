import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { writeReview } from '../../../scripts/review-report.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { generateDashboard, parseState } from './render-status.mjs';
import { validateArtifacts } from './handoff.mjs';
import { transition } from './workflow.mjs';
import { lastWorkRow } from './workflow-decisions.mjs';
import { publicationCommand } from './ticket-publication.mjs';
import { newAssessmentPolicy } from '../../../scripts/lib/change-assessment-policy.mjs';

const cli = path.resolve('skills/implement/scripts/final-package.mjs');
function git(repo, ...args) { return execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' }).trim(); }
function run(command, root, state, ...args) {
  return JSON.parse(execFileSync(process.execPath, [cli, command, '--root', root, '--state', state, ...args], { encoding: 'utf8' }));
}
async function initRepo(root) {
  await mkdir(root, { recursive: true });
  git(root, 'init', '-q');
  git(root, 'branch', '-m', 'main');
  await writeFile(artifactJoin(root, '.gitignore'), 'make-it-work/\n');
  await mkdir(artifactJoin(root, 'src'));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'before\n');
  git(root, 'add', '.gitignore', 'src/existing.txt');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Initial');
}
function stateMarkdown(ticket) {
  const fields = {
    ticket, handoff_version: '1', final_package_version: '1', status: 'In Progress', phase: 'final-approval',
    autonomy: 'guided', start_time: '2026-01-01T10:00:00Z', execution_mode: 'inline',
    inline_pause_mode: 'run-straight-through', spec: `make-it-work/${ticket}/${ticket}-spec.md`, spec_hash: 'spec',
    plan: `make-it-work/${ticket}/${ticket}-plan.md`, plan_version: '1', plan_hash: 'plan',
    execution: 'passed', review: 'clean', review_cycle: '1', fix_cycle: '0', fix_plan_round_steps: 'none',
    fix_plan_dispatch: 'none', replans_used: '0', gate: 'full-suite', pause_reason: 'none',
    branch: 'feature', base: 'main', head: 'abc123', worktree_fingerprint: 'fingerprint',
    execute_report: `make-it-work/${ticket}/${ticket}-execute.md`, context_updated: 'none', current_activity: 'none',
    real_rows_from: '1',
  };
  return `# Workflow state — ${ticket}\n\n\`\`\`\n${Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\`\`\`\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | final-sync | final-approval | Context synced |\n`;
}
async function artifacts(root, ticket = 'DEMO') {
  const dir = artifactJoin(root, 'make-it-work', ticket);
  await mkdir(dir, { recursive: true });
  for (const name of ['spec', 'plan', 'execute', 'review']) await writeFile(artifactJoin(dir, `${ticket}-${name}.md`), `# ${name}\n`);
  const draft = artifactJoin(dir, `${ticket}-final-draft.json`);
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Add feature', pr_title: 'DEMO: Add feature', pr_description: 'Implements AC1. Full suite passed.' }));
  const state = artifactJoin(dir, `${ticket}-state.md`);
  await writeFile(state, stateMarkdown(ticket));
  return { state, draft, dir };
}

async function verifiedAcceptance(root, state, dir) {
  await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1'));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' }] }],
    gate: { mode: 'full-suite', result: 'pass', note: 'Full suite passed' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Happy path passed' }],
  }));
}

test('deferred documentation disclosure is bound into the existing package without rewriting reviewed files', async t => {
  const root = await realpath(await mkdtemp(artifactJoin(os.tmpdir(), 'documentation-disclosure-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const gap = 'src/existing.txt is implemented; docs still describe the prior wording. Deferred documentation work, not corrected.';
  await writeFile(state, (await readFile(state, 'utf8')).replace('## Context discoveries\n\nNone', `## Context discoveries\n\n- ${gap}`));
  const prose = `Implements the accepted change.\n\n## Known documentation gaps\n\n${gap}\n`;
  const commit = path.join(dir, 'commit.txt'), title = path.join(dir, 'title.txt'), description = path.join(dir, 'description.txt');
  await Promise.all([writeFile(commit, 'Document implemented behavior'), writeFile(title, 'Implemented behavior'), writeFile(description, prose)]);
  const source = path.join(root, 'src/existing.txt'), review = path.join(dir, 'DEMO-review.md');
  const before = await Promise.all([readFile(source, 'utf8'), readFile(review, 'utf8')]);
  const prepared = run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description);
  assert.equal(prepared.file, draft);
  run('build', root, state, '--draft', draft, '--repo', root);
  run('check', root, state);
  const saved = JSON.parse(await readFile(path.join(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(saved.draft.pr_description, prose);
  assert.match(await readFile(path.join(dir, 'DEMO-final-package.md'), 'utf8'), /Known documentation gaps/);
  assert.deepEqual(await Promise.all([readFile(source, 'utf8'), readFile(review, 'utf8')]), before);
  assert.equal(parseState(await readFile(state, 'utf8')).fields.review_cycle, '1');
});

test('draft preparation treats shell-looking prose literally and binds the formatted bytes to approval', async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'literal-draft-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const commit = path.join(dir, 'commit.txt'), title = path.join(dir, 'title.txt'), description = path.join(dir, 'description.txt');
  const sentinel = path.join(root, 'SHOULD-NOT-EXIST');
  const prose = `Markdown \`npm test\` and $(touch ${sentinel}) remain literal.\nCompiler failed; baseline is unknown. Unit tests passed.\n`;
  await writeFile(commit, 'fix: preserve evidence\n\nThis prose preserves compiler failure and unknown baseline qualification before final approval.\n');
  await writeFile(title, 'Preserve `literal` text\n');
  await writeFile(description, prose);
  const prepared = run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description, '--body-width', '45');
  assert.equal(prepared.file, draft);
  assert.equal(prepared.draft.pr_description, prose);
  assert.equal(prepared.draft.pr_title, 'Preserve `literal` text');
  assert.ok(prepared.draft.commit_message.split('\n').every(line => line.length <= 45));
  assert.equal(await readFile(description, 'utf8'), prose);
  await assert.rejects(readFile(sentinel), { code: 'ENOENT' });
  await writeFile(path.join(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', prepared.file, '--repo', root);
  run('approve', root, state, '--hash', built.sha256);
  run('check', root, state, '--require-approval');
  await writeFile(description, prose + 'Updated local draft.\n');
  run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description);
  assert.throws(() => run('check', root, state, '--require-approval'), /changed|stale|differ|rebuild/i);
  const before = await readFile(draft, 'utf8');
  const outside = path.join(root, 'outside.txt'); await writeFile(outside, 'Outside run');
  assert.throws(() => run('draft', root, state, '--commit-file', outside, '--title-file', title, '--description-file', description), /inside this run/);
  assert.throws(() => run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description, '--body-width', 'bad'), /Body width/);
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root, '--body-width', '45'), /only to draft/);
  await writeFile(title, 'Title\nwith a second line');
  assert.throws(() => run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description), /single-line PR title/);
  await writeFile(title, 'Title');
  await writeFile(state, (await readFile(state, 'utf8')).replace('phase: final-approval', 'phase: execute'));
  assert.throws(() => run('draft', root, state, '--commit-file', commit, '--title-file', title, '--description-file', description), /active final-approval/);
  assert.equal(await readFile(draft, 'utf8'), before);
});

test('builds a binary-safe working-tree package and invalidates approval on changes', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(dir, 'DEMO-review.md'), '**Verdict:** Approve with nits — 0 Critical, 0 Major, 1 Minor\n\n1. **[Minor]** Simplify the local name.\n\nOrchestrator outcome: CLEAN\n');
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  await writeFile(artifactJoin(root, 'src/new.txt'), 'new\n');
  await writeFile(artifactJoin(root, 'src/image.bin'), Buffer.from([0, 1, 2, 3, 255]));
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const audited = parseState(await readFile(state, 'utf8'));
  assert.equal(audited.audit.at(-1).note.kind, 'result');
  assert.ok(audited.audit.at(-1).outcome.includes(built.sha256));
  assert.equal(lastWorkRow(audited.audit).number, 1);
  run('build', root, state, '--draft', draft, '--repo', root);
  assert.equal(parseState(await readFile(state, 'utf8')).audit.length, audited.audit.length);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(pkg.repos[0].paths, ['src/existing.txt', 'src/image.bin', 'src/new.txt']);
  assert.deepEqual(pkg.open_nits, ['Simplify the local name.']);
  assert.equal(pkg.validation.result, 'PASS');
  assert.match(await readFile(built.package, 'utf8'), /DEMO: Add feature/);
  const diff = await readFile(artifactJoin(dir, pkg.repos[0].diff_file), 'utf8');
  assert.match(diff, /new\n/);
  assert.match(diff, /GIT binary patch/);
  assert.throws(() => run('check', root, state, '--require-approval'), /no current approval/);
  run('approve', root, state, '--hash', built.sha256);
  assert.equal(run('check', root, state, '--require-approval').approved, true);
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'changed again\n');
  assert.throws(() => run('check', root, state), /stale/);
  const rebuilt = run('build', root, state, '--draft', draft, '--repo', root);
  assert.notEqual(rebuilt.sha256, built.sha256);
  assert.equal(run('check', root, state).approved, false);
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Revised', pr_title: 'DEMO: Add feature', pr_description: 'Implements AC1. Full suite passed.' }));
  assert.throws(() => run('check', root, state), /stale/);
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Add feature', pr_title: 'DEMO: Add feature', pr_description: 'Implements AC1. Full suite passed.' }));
  run('build', root, state, '--draft', draft, '--repo', root);
  await writeFile(artifactJoin(dir, 'DEMO-execute.md'), '# execution changed\n');
  assert.throws(() => run('check', root, state), /stale/);
});

test('includes every explicitly affected repository', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-workspace-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const one = artifactJoin(root, 'service-one');
  const two = artifactJoin(root, 'service-two');
  await initRepo(one);
  await initRepo(two);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(one, 'src/existing.txt'), 'one\n');
  await writeFile(artifactJoin(two, 'src/existing.txt'), 'two\n');
  run('build', root, state, '--draft', draft, '--repo', one, '--repo', two);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(pkg.repos.map((r) => r.name), ['service-one', 'service-two']);
  assert.equal(run('check', root, state).current, true);
});

test('delivery scope distinguishes reviewed changes from earlier commits in the same file and binds browser evidence', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-review-scope-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  git(root, 'switch', '-qc', 'feature');
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'earlier branch work\n');
  git(root, 'add', 'src/existing.txt');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-qm', 'Earlier work');
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'earlier branch work\ninvoice change\n');
  const reviewInput = { version: 1, ticket: 'DEMO', branch: 'feature', commit: git(root, 'rev-parse', 'HEAD'), working_tree: true,
    coverage: 'Reviewed only current invoice edits', findings: [], repo_roots: { app: root },
    review_scope: [{ repo: 'app', base: 'main', scope: 'working-tree', paths: ['src/existing.txt'] }],
    ui_verification: { status: 'pending', note: 'Browser unavailable; invoice header layout unchecked.' } };
  await writeReview(root, reviewInput);
  await verifiedAcceptance(root, state, dir);
  let built = run('build', root, state, '--draft', draft, '--repo', root);
  let pkg = JSON.parse(await readFile(built.json, 'utf8'));
  assert.equal(pkg.review_scope[0].status, 'partial');
  assert.deepEqual(pkg.review_scope[0].uncovered_paths, ['src/existing.txt']);
  assert.match(await readFile(built.package, 'utf8'), /invoice header layout unchecked/);
  const checked = run('check', root, state);
  assert.equal(checked.ui_verification.status, 'pending');
  assert.match(checked.assurance_summary.text, /delivery review partial.*browser verification pending/);
  const dashboard = await generateDashboard(state);
  const dashboardHtml = await readFile(dashboard, 'utf8');
  assert.doesNotMatch(dashboardHtml, /assurance-summary|Assurance:|Browser verification: pending|Recorded verification limits/);
  assert.match(dashboardHtml, /href="DEMO-final-package\.md\.preview\.html"/);
  const markdown = await readFile(built.package, 'utf8');
  assert.match(markdown, /\*\*Assurance: Limited — .*delivery review partial.*browser verification pending/);
  assert.ok(markdown.indexOf('Assurance: Limited') < markdown.indexOf('## Changes'));
  assert.equal(checked.current, true);
  assert.equal(checked.verification_summary.label, 'Verified');
  assert.match(markdown, /Acceptance verification: Verified/);
  // A review of the entire branch covers earlier work as well.
  reviewInput.review_scope[0].scope = 'branch';
  reviewInput.ui_verification = { status: 'passed', note: 'Opened dashboard; checked header and empty state.' };
  await writeReview(root, reviewInput);
  built = run('build', root, state, '--draft', draft, '--repo', root);
  pkg = JSON.parse(await readFile(built.json, 'utf8'));
  assert.equal(pkg.review_scope[0].status, 'covered');
  assert.equal(pkg.ui_verification.status, 'passed');
  const evidencePath = artifactJoin(dir, 'DEMO-review-evidence.json');
  const evidence = JSON.parse(await readFile(evidencePath, 'utf8'));
  evidence.ui_verification.note = 'Changed observation';
  await writeFile(evidencePath, JSON.stringify(evidence));
  assert.throws(() => run('check', root, state), /stale/);
  await writeFile(artifactJoin(dir, 'DEMO-review.md'), '# Different report\n');
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /does not match the current report/);
});

test('binds AC verification evidence into the final package', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-verification-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const oldState = await readFile(state, 'utf8');
  await writeFile(state, oldState.replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1'));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  const ledger = { version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' }] }],
    gate: { mode: 'full-suite', result: 'pass', note: 'Full suite passed' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Happy path passed' }] };
  const ledgerPath = artifactJoin(dir, 'DEMO-verification-v1.json');
  await writeFile(ledgerPath, JSON.stringify(ledger));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(pkg.evidence.verification.path, 'make-it-work/DEMO/DEMO-verification-v1.json');
  assert.equal(pkg.acceptance[0].status, 'automated');
  assert.match(await readFile(built.package, 'utf8'), /AC1 works/);
  assert.match(await readFile(built.package, 'utf8'), /Acceptance verification: Verified — 1 of 1 acceptance criteria verified/);
  await writeFile(ledgerPath, JSON.stringify({ ...ledger, acceptance: [{ ...ledger.acceptance[0], status: 'unverified', step: null, note: 'Not checked' }] }));
  assert.throws(() => run('check', root, state), /stale/);
});

test('a complete workflow reports partial criterion verification consistently in its package and single-repo dashboard', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-partial-verification-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1'));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 parity | Happy path |\n| AC1 parity | Failure path |\n| AC2 display | Observe display |\n');
  const ledger = { version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [
      { type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' },
      { type: 'manual', subject: 'Observe display', command: null, result: 'pass', note: 'Observed display' },
    ] }],
    gate: { mode: 'full-suite', result: 'pass', note: 'Full suite passed' },
    acceptance: [
      { criterion: 'AC1 parity', scenario: 'Happy path', status: 'automated', step: 1, note: 'Passed' },
      { criterion: 'AC1 parity', scenario: 'Failure path', status: 'unverified', step: null, note: 'Reference <unavailable>' },
      { criterion: 'AC2 display', scenario: 'Observe display', status: 'manual', step: 1, note: 'Observed display' },
    ] };
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify(ledger));
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const markdown = await readFile(built.package, 'utf8');
  assert.match(markdown, /Acceptance verification: Partially verified — 1 of 2 acceptance criteria pending/);
  assert.ok(markdown.indexOf('### Pending verification') < markdown.indexOf('## Changes'));
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(pkg.acceptance[1].status, 'unverified');
  const checked = run('check', root, state);
  assert.equal(checked.current, true);
  assert.equal(checked.verification_summary.text, 'Partially verified — 1 of 2 acceptance criteria pending');
  const parsed = parseState(await readFile(state, 'utf8'));
  assert.equal(transition(parsed, { event: 'complete' }).fields.status, 'Complete');
  const completed = (await readFile(state, 'utf8')).replace('status: In Progress', 'status: Complete').replace('phase: final-approval', 'phase: complete');
  await writeFile(state, completed);
  const html = await readFile(await generateDashboard(state), 'utf8');
  assert.match(html, /Finalizing session\./);
  assert.match(html, /1\/2 acceptance criteria verified/);
  assert.match(html, /<div class="label"><a href="DEMO-acceptance-v1\.md\.preview\.html"[^>]*>Acceptance checks<\/a><\/div>/);
  assert.doesNotMatch(html, /Pending criterion|Reference.*unavailable/);
  const acceptanceReport = await readFile(artifactJoin(dir, 'DEMO-acceptance-v1.md'), 'utf8');
  assert.match(acceptanceReport, /\*\*1 of 2 verified · 1 pending\*\*/);
  assert.match(acceptanceReport, /AC1 parity.*Failure path.*Pending verification.*Reference &lt;unavailable&gt;/);
  assert.match(acceptanceReport, /AC2 display.*Observe display.*Verified manually/);
  const preview = await readFile(artifactJoin(dir, 'DEMO-acceptance-v1.md.preview.html'), 'utf8');
  assert.match(preview, /Reference &lt;unavailable&gt;/);
  assert.doesNotMatch(preview, /Reference <unavailable>/);
  assert.equal(await readFile(artifactJoin(dir, 'DEMO-verification-v1.json'), 'utf8'), JSON.stringify(ledger));
  assert.equal(run('check', root, state).current, true);
  assert.equal(parseState(await readFile(state, 'utf8')).fields.status, 'Complete');
});

test('builds with matching scoped+full gate modes and rejects a mismatch', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-scoped-full-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const oldState = await readFile(state, 'utf8');
  await writeFile(state, oldState.replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1').replace('gate: full-suite', 'gate: scoped+full'));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  const ledger = { version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' }] }],
    gate: { mode: 'scoped+full', result: 'pass', note: 'Scoped then full suite passed' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Happy path passed' }] };
  const ledgerPath = artifactJoin(dir, 'DEMO-verification-v1.json');
  await writeFile(ledgerPath, JSON.stringify(ledger));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(pkg.validation.mode, 'scoped+full');
  await writeFile(ledgerPath, JSON.stringify({ ...ledger, gate: { ...ledger.gate, mode: 'scoped' } }));
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /disagrees with state/);
});

test('packages a failed gate only when triage recorded every failure as unrelated', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-unrelated-gate-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const failedGate = (await readFile(state, 'utf8'))
    .replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1')
    .replace('execution: passed', 'execution: gate-failed');
  await writeFile(state, failedGate);
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' }] }],
    gate: { mode: 'full-suite', result: 'fail', note: 'Legacy runtime tests fail on a clean base' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Happy path passed' }] }));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /triage classified every failure as unrelated/);

  await writeFile(state, failedGate
    .replace('## Known regressions\n\nNone', '## Known regressions\n\n- demo: test/legacy.test.js — runs on the old runtime')
    .replace('| 1 | 2026-01-01T10:00:00Z | final-sync |', '| 1 | 2026-01-01T09:00:00Z | execute | review | Only unrelated regressions remain. |\n| 2 | 2026-01-01T10:00:00Z | final-sync |'));
  run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.match(pkg.validation.result, /accepted: only unrelated pre-existing failures/);
  assert.deepEqual(pkg.known_regressions, ['demo: test/legacy.test.js — runs on the old runtime']);
  const markdown = await readFile(artifactJoin(dir, 'DEMO-final-package.md'), 'utf8');
  assert.match(markdown, /Known unrelated regressions: demo: test\/legacy\.test\.js/);
  assert.equal(run('check', root, state).current, true);
});

test('packages an explicitly manual completion without claiming automated PASS', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-manual-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(state, stateMarkdown('DEMO').replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1')
    .replace('execution: passed', 'execution: verified-manually').replace('gate: full-suite', 'gate: none')
    .replace('context_updated: none', `testing_readiness: make-it-work/DEMO/DEMO-testing-readiness.md\ntesting_summary: ${JSON.stringify([{ repo: 'app', strategy: 'missing', verification: 'manual' }])}\nworkspace_snapshot: ${JSON.stringify([{ root, id: 'app' }])}\ncontext_updated: none`));
  await writeFile(artifactJoin(dir, 'DEMO-testing-readiness.md'), '# Readiness\n\nUser selected manual verification before planning.\n');
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Verification Policy\n\n| Repo | Mode | Decision | Reason |\n| --- | --- | --- | --- |\n| app | manual | user | User deferred setup |\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n| Scenario | Repo | Type | File / command |\n| --- | --- | --- | --- |\n| Happy path | app | Manual | Start app; perform action; observe result |\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  const evidence = { version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'manual', subject: 'Happy path', command: null, result: 'pass', note: 'Observed expected behavior' }] }],
    gate: { mode: 'none', result: 'manual-accepted', note: 'Manual policy selected before planning; automated regression unavailable' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'manual', step: 1, note: 'Observed expected behavior' }] };
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify(evidence));
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Add feature', pr_title: 'DEMO: Add feature', pr_description: 'Manual scenarios verified; automated regression unavailable.' }));
  run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(pkg.validation, { mode: 'none', result: 'manual-accepted' });
  assert.equal(pkg.acceptance[0].status, 'manual');
  assert.equal(pkg.evidence.testing_readiness.path, 'make-it-work/DEMO/DEMO-testing-readiness.md');
  assert.equal(pkg.testing_summary[0].verification, 'manual');
  assert.match(run('check', root, state).testing_notes[0], /Strategy missing for app; used manual verification/);
  const savedState = await readFile(state, 'utf8');
  await writeFile(state, savedState.replace('\"verification\":\"manual\"', '\"verification\":\"automated\"'));
  assert.throws(() => run('check', root, state), /Testing summary changed/);
  await writeFile(state, savedState);
  assert.equal(run('check', root, state).current, true);
  await writeFile(artifactJoin(dir, 'DEMO-testing-readiness.md'), '# Readiness changed\n');
  assert.throws(() => run('check', root, state), /stale/);
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify({ ...evidence, acceptance: [{ ...evidence.acceptance[0], status: 'unverified', step: null }] }));
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /every acceptance criterion/);
});

function adaptiveState(ticket, { mode, risk, escalations, implementationReport = `make-it-work/${ticket}/${ticket}-lightweight.md` }) {
  let state = stateMarkdown(ticket).replace('final_package_version: 1', `final_package_version: 1\nverification_version: 1\nadaptive_version: 1\nrisk: ${risk}\nmode: ${mode}\nmode_source: assessed\nrisk_rationale: Small isolated change\nescalations: ${escalations}\nimplementation_report: ${implementationReport}`);
  if (mode === 'lightweight') {
    state = state.replace(`plan: make-it-work/${ticket}/${ticket}-plan.md`, 'plan: none').replace('plan_hash: plan', 'plan_hash: none')
      .replace('execution: passed', 'execution: not-started').replace('gate: full-suite', 'gate: none')
      .replace(`execute_report: make-it-work/${ticket}/${ticket}-execute.md`, 'execute_report: none')
      .replace('context_updated: none', 'testing_readiness: none\ncontext_updated: none');
  }
  return state;
}

test('packages a Lightweight run from spec, implementation report and review only', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-lightweight-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  for (const name of ['plan', 'execute']) await rm(artifactJoin(dir, `DEMO-${name}.md`));
  await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Lightweight\n\nChanged src/existing.txt; ran unit tests.\n');
  await writeFile(state, adaptiveState('DEMO', { mode: 'lightweight', risk: 'low', escalations: 0 }));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg.evidence), ['spec', 'implementation', 'review']);
  assert.equal(pkg.evidence.implementation.path, 'make-it-work/DEMO/DEMO-lightweight.md');
  assert.deepEqual(pkg.validation, { mode: 'lightweight', result: 'Lightweight · Independent code review · No regression gate' });
  assert.deepEqual(pkg.adaptive, { mode: 'lightweight', risk: 'low', mode_source: 'assessed', escalations: 0 });
  assert.equal(pkg.acceptance, undefined);
  assert.deepEqual(pkg.repos[0].paths, ['src/existing.txt']);
  const md = await readFile(built.package, 'utf8');
  assert.match(md, /Validation: Lightweight · Independent code review · No regression gate\./);
  assert.match(md, /Mode: Lightweight \(assessed\) · Risk: low · Escalations: 0 \/ 1/);
  assert.doesNotMatch(md, /- plan:|- execute:/);
  const inputPath = path.join(dir, 'jira-input.json');
  const publish = async (action, input) => {
    await writeFile(inputPath, JSON.stringify(input));
    return publicationCommand({ action, '--root': root, '--state': state, '--input': inputPath });
  };
  await publish('init', { target: { tracker: 'jira', site: 'https://example.atlassian.net',
    issue: 'DEMO', url: 'https://example.atlassian.net/browse/DEMO' },
    original_description: null, mode: 'updates', allowed: ['complexity'],
    decision: { source: 'user', text: 'Allow this run to update Jira Complexity.' } });
  const input = {
    capabilities: { complexity: true },
    editable_fields: { customfield_10300: { name: 'Complexity', operations: ['set'],
      schema: { custom: 'com.atlassian.jira.plugin.system.customfieldtypes:select' },
      allowedValues: [{ id: '10001', value: 'Unknown' }] } },
    issue_fields: { customfield_10300: null },
  };
  await assert.rejects(publish('prepare-complexity', input), /completed run/);
  run('approve', root, state, '--hash', built.sha256);
  assert.equal(run('check', root, state, '--require-approval').approved, true);
  const historicalLabel = 'Lightweight — no regression gate; verified by independent review';
  const historicalPackage = { ...pkg, validation: { ...pkg.validation, result: historicalLabel } };
  const historicalHash = createHash('sha256').update(JSON.stringify(historicalPackage)).digest('hex');
  const packageFile = artifactJoin(dir, 'DEMO-final-package.json');
  await writeFile(packageFile, JSON.stringify(historicalPackage));
  await writeFile(built.package, md.replace(pkg.validation.result, historicalLabel));
  run('approve', root, state, '--hash', historicalHash);
  assert.equal(run('check', root, state, '--require-approval').sha256, historicalHash);
  await writeFile(packageFile, JSON.stringify(pkg));
  await writeFile(built.package, md);
  run('approve', root, state, '--hash', built.sha256);
  const completed = (await readFile(state, 'utf8')).replace('status: In Progress', 'status: Complete')
    .replace('phase: final-approval', 'phase: complete');
  await writeFile(state, completed.replace('phase: complete', 'phase: complete\njira_complexity_version: 1\ninitial_complexity_spec_hash: none'));
  assert.equal((await publish('prepare-complexity', input)).action, 'skip', 'new runs do not publish Unknown without a final rating');
  await writeFile(state, completed);
  const prepared = await publish('prepare-complexity', input);
  assert.equal(prepared.action, 'ready');
  const { value, package_sha256 } = JSON.parse(prepared.operation.content);
  assert.equal(value, 'Unknown');
  assert.equal(package_sha256, built.sha256);
  const started = await publish('begin', { ...input, operation_id: prepared.operation.id });
  assert.equal(started.operation.status, 'in-flight');
  await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Lightweight changed\n');
  assert.throws(() => run('check', root, state), /stale/);
  await writeFile(state, adaptiveState('DEMO', { mode: 'lightweight', risk: 'low', escalations: 0 }).replace('review: clean', 'review: fix-required'));
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /clean review/);
  await writeFile(state, adaptiveState('DEMO', { mode: 'lightweight', risk: 'low', escalations: 0, implementationReport: 'none' }));
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /implementation report/);
});

test('optional Lightweight package binds initial policy, deduplicates badges, and requires new approval after opt-in', async t => {
  const { assessmentPaths, captureScope, assess, saveAssessment } = await import('../../../scripts/change-assessment.mjs');
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'optional-assessment-package-'));
  t.after(() => rm(root, { recursive: true, force: true })); await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Lightweight\n\nActual check: not run.\n');
  const policy = { ...JSON.parse(newAssessmentPolicy()), initial_risk: 'low', initial_rationale: 'Local display edit' };
  await writeFile(state, adaptiveState('DEMO', { mode: 'lightweight', risk: 'low', escalations: 0 }) + '\n');
  await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', `final_package_version: 1\nchange_assessment_version: 1\nchange_assessment_policy: ${JSON.stringify(policy)}`));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(built.json, 'utf8'));
  assert.equal(pkg.change_assessment.status, 'not-requested'); assert.equal(pkg.change_assessment.risk, null);
  assert.equal(pkg.change_assessment_policy.initial_risk, 'low');
  assert.match(await readFile(built.package, 'utf8'), /Code complexity: Not assessed · Production risk: Low \(initial\)/);
  run('approve', root, state, '--hash', built.sha256);
  assert.equal(run('check', root, state, '--require-approval').approved, true);
  await generateDashboard(state); const once = await readFile(state, 'utf8'); await generateDashboard(state);
  assert.equal(await readFile(state, 'utf8'), once);
  assert.equal(run('check', root, state, '--require-approval').approved, true);
  assert.equal(parseState(once).audit.filter(row => row.note?.id.startsWith('change-assessment-policy:')).length, 1);
  await assert.rejects(readFile((await assessmentPaths(root, 'DEMO')).json), /ENOENT/);
  const requested = transition(parseState(once), { event: 'request-change-assessment', source: 'user', via: 'chat' }).fields;
  await writeFile(state, once.replace(/^change_assessment_policy:.*$/m, `change_assessment_policy: ${requested.change_assessment_policy}`));
  assert.throws(() => run('check', root, state, '--require-approval'), /stale/);
  const snap = await captureScope({ label: 'DEMO', repos: [{ path: root, base: 'main' }] });
  await saveAssessment(root, 'DEMO', assess(snap, { snapshot_id: snap.snapshot_id, rationale: 'Explicit assessment of resulting fixture', repos: snap.repos.map(repo => ({ path: repo.path, full_scope: true,
    coverage: repo.paths.map(file => ({ file, status: 'assessed', evidence: 'Fixture diff inspected' })), dependencies: 'Fixture local caller inspected', verification: 'Fixture contract assertions only; no application tests',
    complexity_dimensions: [{ dimension: 'local logic', rating: 'Low', evidence: 'Simple fixture' }], risk_dimensions: [{ dimension: 'impact', rating: 'High', evidence: 'Explicit high-risk fixture qualification' }],
    measurements: 'missing', metrics: [], measurement_limitation: 'No analyzer in fixture' })) }));
  const rebuilt = run('build', root, state, '--draft', draft, '--repo', root);
  assert.equal(JSON.parse(await readFile(rebuilt.json, 'utf8')).change_assessment.risk, 'High');
  assert.equal(run('check', root, state).approved, false);
  const html = await readFile(state.replace(/-state\.md$/, '-status.html'), 'utf8');
  assert.match(html, /class="pill assessment-high"[^>]*>Production risk: High/);
});

test('packages an escalated run on the TDD path with the Lightweight report as extra evidence', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-escalated-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Lightweight baseline\n');
  await writeFile(state, adaptiveState('DEMO', { mode: 'tdd', risk: 'medium', escalations: 1 }));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Feature\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command: 'npm test', result: 'pass', note: 'Passed' }] }],
    gate: { mode: 'full-suite', result: 'pass', note: 'Full suite passed' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Happy path passed' }] }));
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg.evidence), ['spec', 'plan', 'execute', 'review', 'implementation', 'verification']);
  assert.deepEqual(pkg.validation, { mode: 'full-suite', result: 'pass' });
  assert.equal(pkg.acceptance[0].status, 'automated');
  assert.match(await readFile(built.package, 'utf8'), /Mode: TDD \(assessed\) · Risk: medium · Escalations: 1 \/ 1/);
  await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Baseline changed\n');
  assert.throws(() => run('check', root, state), /stale/);
});

test('new builds for old runs add assurance presentation without adaptive fields', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-legacy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'after\n');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.deepEqual(Object.keys(pkg), ['version', 'assurance_version', 'ticket', 'draft_path', 'draft_sha256', 'draft', 'evidence', 'validation', 'review', 'open_nits', 'known_regressions', 'decided_findings', 'repos', 'presentation_version']);
  const markdown = await readFile(built.package, 'utf8');
  assert.match(markdown, /^# Final approval — DEMO\n\nThis report brings together[^\n]*responding in the workflow conversation\.\n\n\*\*Assurance: Limited[^\n]*\n\nReview: clean\. Validation: full-suite — PASS\.\n\n## Changes/);
});


test('a rendered advisory review remains visible as an unfixed nit in the final package', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'package-advisory-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  const reviewed = await writeReview(root, {
    version: 1, ticket: 'DEMO', branch: 'feature', commit: 'HEAD', working_tree: true,
    coverage: 'Reviewed against the accepted spec.', repo_roots: { app: root },
    implement: { plan_version: 1, review_cycle: 1 },
    findings: [{ severity: 'Minor', route: 'advisory', region: 'src/existing.txt', claim: 'Simplify the local name',
      evidence: 'The adjacent declaration uses a clearer name.', locations: [{ file: 'src/existing.txt', line: 1 }] }],
  });
  assert.equal(reviewed.outcome, 'CLEAN');
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(pkg.open_nits.length, 1);
  assert.match(pkg.open_nits[0], /Simplify the local name/);
  assert.match(await readFile(built.package, 'utf8'), /Open review nits \(unfixed\):.*Simplify the local name/);
});

test('new clause contract blocks name-only handoff/package claims and renders each pending clause', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-clause-evidence-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1\nacceptance_evidence_version: 1'));
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n## Steps\n\n### Step 1 — Total\n\n## Test Plan\n\n**AC traceability:**\n\n| Acceptance criterion | Requirement clause | Test scenario |\n| --- | --- | --- |\n| AC1 parity | Include prepaid value | Total |\n| AC1 parity | Preserve ascending output order | Total |\n');
  await writeFile(artifactJoin(dir, 'DEMO-execute.md'), 'Execute outcome: PASSED\n');
  const evidence = { version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Total', command: 'node test.js', result: 'pass', note: 'Named test passes', assertions: [{ clause: 'Include prepaid value', expected: '100 + 25 = 125', observed: '125', source: 'test.js:12 assert.equal(total, 125)' }] }] }],
    gate: { mode: 'full-suite', result: 'pass', note: 'Tests passed' },
    acceptance: [
      { criterion: 'AC1 parity', clause: 'Include prepaid value', scenario: 'Total', status: 'automated', step: 1, note: 'Amount assertion passes' },
      { criterion: 'AC1 parity', clause: 'Preserve ascending output order', scenario: 'Total', status: 'automated', step: 1, note: 'Same named test passes' },
    ] };
  const relative = 'make-it-work/DEMO/DEMO-verification-v1.json';
  await writeFile(artifactJoin(root, relative), JSON.stringify(evidence));
  const handoff = { version: 1, ticket: 'DEMO', stage: 'execute', plan_version: 1, status: 'done', outcome: 'PASSED', artifacts: { report: 'make-it-work/DEMO/DEMO-execute.md', verification: relative }, data: { discoveries: [], failing_tests: [], gate: 'full-suite' } };
  await assert.rejects(validateArtifacts(handoff, root, { requireClauses: true }), /Acceptance evidence is missing/);
  assert.throws(() => run('build', root, state, '--draft', draft, '--repo', root), /Acceptance evidence is missing/);
  evidence.acceptance[1] = { ...evidence.acceptance[1], status: 'unverified', step: null, note: 'No ordering assertion was executed.' };
  await writeFile(artifactJoin(root, relative), JSON.stringify(evidence));
  await validateArtifacts(handoff, root, { requireClauses: true });
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const md = await readFile(built.package, 'utf8');
  assert.match(md, /Acceptance verification: Pending verification — 1 of 1 acceptance criteria pending/);
  assert.match(md, /Preserve ascending output order/);
  assert.match(md, /Source: test.js:12/);
  assert.match(md, /Expected: 100 \+ 25 = 125; Observed: 125/);
  await generateDashboard(state);
  const html = await readFile(state.replace('-state.md', '-status.html'), 'utf8');
  assert.match(html, /<div class="label"><a href="DEMO-acceptance-v1\.md\.preview\.html"[^>]*>Acceptance checks<\/a><\/div>/);
  assert.doesNotMatch(html, /Verification details/);
  assert.doesNotMatch(html, /Preserve ascending output order/);
  const report = await readFile(artifactJoin(dir, 'DEMO-acceptance-v1.md'), 'utf8');
  assert.match(report, /Preserve ascending output order.*Pending verification.*No ordering assertion was executed/);
  assert.match(report, /Open saved verification record\]\(DEMO-verification-v1.json\)/);
  assert.equal(run('check', root, state).verification_summary.pending, 1);
  assert.match(run('check', root, state).assurance_summary.text, /acceptance verification pending/);
});


test('approved historical packages retain their exact presentation and approval while exposing a limited check summary', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'assurance-legacy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await verifiedAcceptance(root, state, dir);
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(built.json, 'utf8'));
  assert.equal(pkg.assurance_version, 1);
  delete pkg.assurance_version;
  // Recreate the preceding formatter: no assurance headline and the original acceptance label.
  const oldMarkdown = (await readFile(built.package, 'utf8')).replace(/^\*\*Assurance:.*\n\n/m, '').replace('**Acceptance verification:', '**Verification:');
  await writeFile(built.json, JSON.stringify(pkg, null, 2) + '\n');
  await writeFile(built.package, oldMarkdown);
  const hash = createHash('sha256').update(JSON.stringify(pkg)).digest('hex');
  await writeFile(artifactJoin(dir, 'DEMO-final-approval.json'), JSON.stringify({ version: 1, ticket: 'DEMO', package_sha256: hash }));
  const checked = run('check', root, state, '--require-approval');
  assert.equal(checked.approved, true);
  assert.equal(checked.sha256, hash);
  assert.equal(checked.verification_summary.label, 'Verified');
  assert.match(checked.assurance_summary.text, /delivery review unknown.*browser verification pending/);
  assert.match(oldMarkdown, /\*\*Verification: Verified/);
  assert.equal(await readFile(built.package, 'utf8'), oldMarkdown);
  assert.equal(await readFile(built.json, 'utf8'), JSON.stringify(pkg, null, 2) + '\n');
  // Rebuilding opts into the new presentation and normal approval binding.
  run('build', root, state, '--draft', draft, '--repo', root);
  assert.equal(run('check', root, state).approved, false);
  assert.match(await readFile(built.package, 'utf8'), /Assurance: Limited/);
});

for (const suffix of ['change-assessment', 'complexity']) for (const mode of ['tdd', 'lightweight']) test(`change assessment (${suffix}) is informational and consistent across ${mode} packaging/dashboard`, async t => {
  const { captureScope, assess, saveAssessment, unavailable } = await import('../../../scripts/change-assessment.mjs');
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'assessment-package-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  git(root, 'switch', '-c', 'feature');
  const { state, draft, dir } = await artifacts(root);
  if (mode === 'lightweight') {
    await writeFile(state, adaptiveState('DEMO', { mode, risk: 'low', escalations: 0 }));
    await writeFile(artifactJoin(dir, 'DEMO-lightweight.md'), '# Implemented\n');
  }
  await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', 'final_package_version: 1\nchange_assessment_version: 1'));
  const before = await readFile(state, 'utf8');
  await generateDashboard(state);
  const html = artifactJoin(dir, 'DEMO-status.html');
  assert.doesNotMatch(await readFile(html, 'utf8'), /class="change-assessment"|Assessment:|Code complexity:|CHANGE_ASSESSMENT/);
  let built = run('build', root, state, '--draft', draft, '--repo', root);
  let pkg = JSON.parse(await readFile(built.json,'utf8'));
  assert.equal(pkg.change_assessment.completeness,'unavailable');
  assert.equal(run('check',root,state).current,true);
  await writeFile(artifactJoin(root,'src/existing.txt'),'after\n');
  await writeFile(artifactJoin(root,'src/added.txt'),'new file\n');
  const scope={ label:'DEMO', repos:[{path:root,base:'main'}] };
  const snap=await captureScope(scope);
  const report=assess(snap,{ snapshot_id:snap.snapshot_id, rationale:'src/existing.txt:1 sensitive contract change', repos:[{
    path:snap.repos[0].path, full_scope:true, coverage:snap.repos[0].paths.map(file => ({file,status:'assessed',evidence:'Full diff inspected'})),
    dependencies:'All consumers checked', verification:'Existing validation retained', measurements:'missing', measurement_limitation:'No analyzer available',
    complexity_dimensions:[{dimension:'state',rating:'High',evidence:'Inherited state complexity in changed function'}], risk_dimensions:[{dimension:'impact',rating:'Low',evidence:'Local change'}]
  }] });
  if (suffix === 'complexity') await writeFile(artifactJoin(dir, 'DEMO-complexity.json'), JSON.stringify(unavailable(snap, 'Previous assessment unavailable')));
  await saveAssessment(root,'DEMO',report);
  const afterSave = await readFile(state, 'utf8');
  assert.equal(parseState(afterSave).audit.filter(row => row.note?.id.startsWith('change-assessment:')).length, 1, 'Saving a final assessment must persist its audit entry immediately.');
  assert.match(afterSave, /completeness: partial; evidence:/);
  assert.doesNotMatch(afterSave, /; rationale:/);
  for (const phase of mode === 'lightweight' ? ['close-the-gaps', 'lightweight', 'review', 'final-sync'] : ['close-the-gaps', 'plan', 'execute', 'review', 'final-sync']) {
    const early = before.replace('phase: final-approval', `phase: ${phase}`);
    await writeFile(state, early);
    await generateDashboard(state);
    assert.doesNotMatch(await readFile(html, 'utf8'), /class="pill assessment-|class="change-assessment"|CHANGE_ASSESSMENT/);
    assert.equal(await readFile(state, 'utf8'), early, 'Earlier phases must not checkpoint an assessment.');
  }
  await writeFile(state, afterSave);
  built=run('build',root,state,'--draft',draft,'--repo',root);
  pkg=JSON.parse(await readFile(built.json,'utf8'));
  assert.equal(pkg.change_assessment.complexity,'High'); assert.equal(pkg.change_assessment.risk,'High'); assert.equal(pkg.review.status,'clean');
  await generateDashboard(state);
  const rendered = await readFile(html, 'utf8');
  const header = value => value.match(/<div class="header-badges"[^>]*>(.*?)<\/div>/s)?.[1] ?? '';
  assert.match(header(rendered), /class="pill assessment-high"[^>]*>Code complexity: High/);
  assert.match(header(rendered), /class="pill assessment-high"[^>]*>Production risk: High/);
  assert.match(header(rendered), /title="Completeness: partial\. src\/existing.txt:1 sensitive contract change"/);
  assert.doesNotMatch(rendered, /class="change-assessment"|<h2>Change assessment|CHANGE_ASSESSMENT/);
  assert.match(rendered, new RegExp(`Code complexity: High · Production risk: High · Partial assessment · .*href="DEMO-${suffix}.md.preview.html"`));
  const assessmentRows = async () => parseState(await readFile(state, 'utf8')).audit.filter(row => row.note?.id.startsWith('change-assessment:'));
  assert.equal((await assessmentRows()).length, 1);
  // Previously verbose notes stay byte-identical while displaying a concise
  // summary, without duplicating results on refresh or resume.
  const legacyNoteState = (await readFile(state, 'utf8')).replace('completeness: partial; evidence:', 'completeness: partial; rationale: src/existing.txt:1 sensitive contract change; evidence:');
  await writeFile(state, legacyNoteState);
  await generateDashboard(state);
  assert.equal(await readFile(state, 'utf8'), legacyNoteState);
  assert.match(await readFile(html, 'utf8'), /Code complexity: High · Production risk: High · Partial assessment · .*View assessment report/);
  assert.equal((await assessmentRows()).length, 1);
  const savedState = await readFile(state, 'utf8');
  await generateDashboard(state); await generateDashboard(state);
  const resumed = JSON.parse(execFileSync(process.execPath, [path.resolve('skills/implement/scripts/dashboard-checkpoint.mjs'), 'resume', '--state', state], { encoding: 'utf8' }));
  assert.equal(resumed.last_work_row.number, 1);
  await generateDashboard(state);
  assert.equal(await readFile(state, 'utf8'), savedState, 'Refresh and resume cannot repeat the assessment audit entry.');
  assert.match(await readFile(built.package,'utf8'),/Code complexity: High · Production change risk: High · partial/);
  assert.equal(run('check',root,state).current,true);
  await writeFile(artifactJoin(root,'src/existing.txt'),'changed again\n');
  await generateDashboard(state);
  const staleHtml = await readFile(html, 'utf8');
  assert.match(header(staleHtml), /class="pill assessment-warning"[^>]*>Code complexity: High \(stale\)/);
  assert.match(header(staleHtml), /class="pill assessment-warning"[^>]*>Production risk: High \(stale\)/);
  assert.match(header(staleHtml), /snapshot changed/);
  assert.match(header(staleHtml), /Last recorded assessment: .*Completeness: partial/);
  assert.doesNotMatch(header(staleHtml), /assessment-high/);
  assert.equal((await assessmentRows()).length, 2);
  assert.match((await assessmentRows()).at(-1).outcome, /High \(stale\).*snapshot changed/);
  await generateDashboard(state); assert.equal((await assessmentRows()).length, 2);
  built=run('build',root,state,'--draft',draft,'--repo',root);
  const stalePackage=JSON.parse(await readFile(built.json,'utf8'));
  assert.equal(stalePackage.change_assessment.complexity,null);
  assert.equal(stalePackage.change_assessment.last_assessment.complexity,'High');
  assert.match(await readFile(built.package,'utf8'),/Code complexity: High \(stale\).*Production change risk: High \(stale\)/);
  assert.equal(run('check',root,state).current,true);
  const next=await captureScope(scope);
  await saveAssessment(root,'DEMO',unavailable(next,'Reassessment failed: analyzer crashed'));
  built=run('build',root,state,'--draft',draft,'--repo',root);
  assert.match(await readFile(built.package,'utf8'),/Assessment unavailable.*analyzer crashed/);
  assert.match(await readFile(built.package,'utf8'),/Stale history/);
  assert.doesNotMatch(await readFile(built.package,'utf8'),/Code complexity: High/);
  assert.equal(run('check',root,state).current,true);
  const failedHtml = await readFile(html, 'utf8');
  assert.match(header(failedHtml), /class="pill assessment-warning"[^>]*>Assessment: Unavailable/);
  assert.match(header(failedHtml), /analyzer crashed/);
  assert.doesNotMatch(header(failedHtml), /Code complexity:|Production risk:/);
  assert.equal((await assessmentRows()).length, 3);
  // Reassessment of the same scope is a new result, not a repeated refresh.
  const reassessed = structuredClone(report);
  reassessed.scope = next; reassessed.timestamp = '2026-11-16T15:00:00Z';
  await saveAssessment(root, 'DEMO', reassessed);
  await generateDashboard(state);
  assert.equal((await assessmentRows()).length, 4);
  assert.match(header(await readFile(html, 'utf8')), /Code complexity: High/);
  const completed = (await readFile(state, 'utf8')).replace('status: In Progress', 'status: Complete').replace('phase: final-approval', 'phase: complete');
  await writeFile(state, completed);
  await generateDashboard(state);
  assert.equal((await assessmentRows()).length, 4);
  assert.match(header(await readFile(html, 'utf8')), /Production risk: High/);
  const reportFiles = [path.join(dir, `DEMO-${suffix}.json`), path.join(dir, `DEMO-${suffix}.md`), built.json, built.package];
  const preserved = await Promise.all(reportFiles.map(file => readFile(file, 'utf8')));
  git(root, 'add', 'src/existing.txt', 'src/added.txt');
  git(root, '-c', 'user.name=Test', '-c', 'user.email=test@example.test', 'commit', '-m', 'Deliver assessed content');
  await generateDashboard(state); await generateDashboard(state);
  execFileSync(process.execPath, [path.resolve('skills/implement/scripts/dashboard-checkpoint.mjs'), 'resume', '--state', state], { encoding: 'utf8' });
  await generateDashboard(state);
  assert.match(header(await readFile(html, 'utf8')), /Code complexity: High/);
  assert.doesNotMatch(header(await readFile(html, 'utf8')), /Assessment: Stale|\(stale\)/);
  assert.equal((await assessmentRows()).length, 4, 'Delivery commit and refresh/resume cannot add a stale assessment result.');
  assert.deepEqual(await Promise.all(reportFiles.map(file => readFile(file, 'utf8'))), preserved);
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'post-delivery edit\n');
  await generateDashboard(state);
  assert.match(header(await readFile(html, 'utf8')), /Code complexity: High \(stale\)/);
  await writeFile(artifactJoin(root, 'src/existing.txt'), 'changed again\n');
  // Restore the saved audit for the remaining unavailable-report scenarios.
  await writeFile(state, completed.replace('status: Complete', 'status: In Progress').replace('phase: complete', 'phase: final-approval'));
  await writeFile(artifactJoin(dir, `DEMO-${suffix}.json`), '{broken report');
  await generateDashboard(state);
  assert.match(header(await readFile(html, 'utf8')), /Assessment: Unavailable/);
  assert.doesNotMatch(header(await readFile(html, 'utf8')), /Code complexity:|Production risk:/);
  assert.equal((await assessmentRows()).length, 5);
  await generateDashboard(state); assert.equal((await assessmentRows()).length, 5);
  await rm(artifactJoin(dir, `DEMO-${suffix}.json`));
  await generateDashboard(state);
  assert.match(header(await readFile(html, 'utf8')), /Assessment: Unavailable/);
  assert.match(header(await readFile(html, 'utf8')), /Recorded assessment evidence is missing/);
  assert.equal((await assessmentRows()).length, 6);
  await generateDashboard(state); assert.equal((await assessmentRows()).length, 6);
  // Informational assessment/package checkpoints may change audit only; gates are unchanged.
  const after = await readFile(state,'utf8');
  for (const key of ['phase','mode','risk','review','gate','execution']) assert.equal(parseState(after).fields[key],parseState(before).fields[key]);
});

test('explicit standalone reports leave older package bytes and approval intact', async t => {
  const { captureScope, saveAssessment, unavailable }=await import('../../../scripts/change-assessment.mjs');
  const root=await mkdtemp(artifactJoin(os.tmpdir(),'assessment-legacy-'));
  t.after(()=>rm(root,{recursive:true,force:true})); await initRepo(root);
  const {state,draft}=await artifacts(root);
  const built=run('build',root,state,'--draft',draft,'--repo',root); run('approve',root,state,'--hash',built.sha256);
  const bytes=await readFile(built.json,'utf8');
  await saveAssessment(root,'DEMO-assessment-new',unavailable(await captureScope({label:'Older DEMO',repos:[{path:root,base:'main'}]}),'No analyzer evidence'));
  assert.equal(await readFile(built.json,'utf8'),bytes);
  assert.equal(run('check',root,state,'--require-approval').approved,true);
  const stateBytes = await readFile(state, 'utf8');
  await saveAssessment(root, 'DEMO', unavailable(await captureScope({ label: 'Legacy DEMO', repos: [{ path: root, base: 'main' }] }), 'Explicit assessment on an older run'));
  const legacyHtml = await readFile(await generateDashboard(state), 'utf8');
  assert.doesNotMatch(legacyHtml, /Assessment:|Code complexity:|Production risk:|CHANGE_ASSESSMENT/);
  assert.equal(await readFile(state, 'utf8'), stateBytes);
  assert.equal(await readFile(built.json, 'utf8'), bytes);
});

test('packages progression-only completion and preserves its regression limitation through approval and dashboard rendering', async t => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'final-package-progression-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft, dir } = await artifacts(root);
  await writeFile(state, stateMarkdown('DEMO')
    .replace('final_package_version: 1', 'final_package_version: 1\nverification_version: 1\ntesting_scope_version: 1\ntesting_scope: progression-only\ntesting_scope_source: user\ntesting_scope_via: question')
    .replace('gate: full-suite', 'gate: progression-only'));
  const command = 'node --test --test-name-pattern=feature test.js';
  const scope = { mode: 'progression-only', source: 'user', via: 'question', reason: 'User selected progression only', commands: [{ command, scope: 'progression-only', scenarios: ['Happy path'], evidence: 'Inspected runner: only current-task feature case executes' }] };
  await writeFile(artifactJoin(dir, 'DEMO-plan.md'), '# Plan\n\n**Testing scope contract:** 1\n**Test coverage contract:** 1\n\n## Testing Scope\n\n```json\n' + JSON.stringify(scope) + '\n```\n\n## Steps\n\n### Step 1 — Feature\n\n## Regression Impact\n\nNot assessed — regression testing not requested\n\n## Test Plan\n\n| Scenario | Purpose | Type | File / command |\n| --- | --- | --- | --- |\n| Happy path | Progression | Unit | `test.js`; ' + command + ' |\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 works | Happy path |\n');
  await writeFile(artifactJoin(dir, 'DEMO-verification-v1.json'), JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1,
    steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Happy path', command, result: 'pass', note: 'Named progression assertion passed' }] }],
    gate: { mode: 'progression-only', result: 'pass', note: 'Required progression checks passed; regression not requested' },
    acceptance: [{ criterion: 'AC1 works', scenario: 'Happy path', status: 'automated', step: 1, note: 'Named progression evidence' }],
  }));
  await writeFile(draft, JSON.stringify({ commit_message: 'DEMO Add feature', pr_title: 'DEMO: Add feature', pr_description: 'Progression checks passed. Regression testing not requested; not run.' }));
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const pkg = JSON.parse(await readFile(artifactJoin(dir, 'DEMO-final-package.json'), 'utf8'));
  assert.equal(pkg.validation.mode, 'progression-only');
  assert.equal(pkg.validation.testing_scope, 'progression-only');
  assert.match(await readFile(built.package, 'utf8'), /Regression testing not requested; not run/);
  assert.equal(run('check', root, state).assurance_summary.label, 'Limited');
  run('approve', root, state, '--hash', built.sha256);
  assert.equal(run('check', root, state, '--require-approval').current, true);
  const dashboard = await generateDashboard(state);
  assert.match(await readFile(dashboard, 'utf8'), /Regression testing not requested; not run/);
});


test('historical presentation survives upgrade without rewriting approval; new reports and arbitrary edits remain strict', async t => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'package-presentation-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await initRepo(root);
  const { state, draft } = await artifacts(root);
  const built = run('build', root, state, '--draft', draft, '--repo', root);
  const current = await readFile(built.package, 'utf8');
  const old = current.replace(/This report brings together[^\n]*\n\n/, '');
  await writeFile(built.package, old);
  assert.throws(() => run('check', root, state), /Markdown changed/);
  const pkg = JSON.parse(await readFile(built.json, 'utf8'));
  delete pkg.presentation_version;
  await writeFile(built.json, JSON.stringify(pkg));
  const approved = run('check', root, state);
  run('approve', root, state, '--hash', approved.sha256);
  const bytes = await readFile(built.json);
  assert.equal(run('check', root, state, '--require-approval').approved, true);
  await writeFile(built.package, current);
  assert.equal(run('check', root, state, '--require-approval').sha256, approved.sha256);
  assert.deepEqual(await readFile(built.json), bytes);
  await writeFile(built.package, old + '\nUnapproved qualification.\n');
  assert.throws(() => run('check', root, state), /Markdown changed/);
});
