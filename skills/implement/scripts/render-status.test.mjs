import { WORKFLOW_STAGE_TIMERS } from '../../../scripts/lib/workflow-timing.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { generateDashboard, parseState, buildTimeline, groupFinalization, renderStatus, renderDeliveryDetails } from './render-status.mjs';
import { summarizeDelivery } from './delivery-progress.mjs';
import { checkpointDashboard, checkpointDecision, checkpointResult, lostReview, recordLostReview } from './dashboard-checkpoint.mjs';
import { lastWorkRow } from './workflow-decisions.mjs';
import { runRegression } from '../../../scripts/regression.mjs';
import { inspectState, writeFeedback } from './write-feedback.mjs';
import { initializePublication, updatePublication } from './ticket-publication.mjs';
import { verifyLegacyFeedbackReport as feedbackHold, feedbackStateHash } from './feedback-handoff.mjs';
import { finalizeFeedback } from './feedback-finalization.mjs';
import { feedbackReadback } from './feedback-readback.mjs';
import { FEEDBACK_EMAIL_URL, FEEDBACK_SHARING_REMINDER } from '../../../scripts/lib/feedback-sharing.mjs';
import { noteCell } from './audit-notes.mjs';
import { createPendingInput } from './pending-input.mjs';

test('latest merged observations replace obsolete warnings while keeping history and original review qualifications', () => {
  const state = parseState(completedState());
  const original = 'a'.repeat(40), updated = 'b'.repeat(40), merge = 'c'.repeat(40);
  const delivery = { status: 'delivered', lifecycle: 'merged', repos: [{ name: 'app', commit: original, pushed: true,
    pr: 'https://github.com/example/app/pull/25', prStatus: 'ready',
    observations: { post_pr: { observed_at: '2026-01-01T00:00:00Z', head: original, base: { status: 'behind', behind: 9 }, mergeability: { status: 'conflicting' } } },
    followups: [{ observed_at: '2026-01-01T01:00:00Z', head: updated, lifecycle: { status: 'merged', merge_commit: merge },
      local: { status: 'available', head: updated, dirty: false }, base: { status: 'not-applicable' }, ci: { status: 'none reported' }, review: 'changed' }] }] };
  const html = renderStatus({ state, delivery, template: '{{STATUS_BANNER}}{{DELIVERY_STATUS}}{{PHASE_TIMELINE}}', logoBase64: '',
    summaryDetails: { changed: 'Implemented in the worktree (not committed).' } });
  assert.match(html, /Pull requests merged\./); assert.match(html, /Delivery needs attention/);
  assert.match(html, /Merged pull request/); assert.match(html, /Not applicable — PR merged/);
  assert.match(html, /Branch changed since review; revalidation pending/); assert.match(html, /none reported/);
  assert.doesNotMatch(html, /Implemented in the worktree \(not committed\)/);
  const history = html.match(/<details><summary>Earlier observations<\/summary>[\s\S]*?<\/details>/)?.[0];
  assert.match(history, /Behind base by 9/); assert.match(history, /conflicting/);
  assert.doesNotMatch(html.replace(history, ''), /Behind base by 9|conflicting/);
  assert.match(html, new RegExp(updated)); assert.match(html, new RegExp(merge));
  delivery.repos[0].followups.push({ observed_at: '2026-01-01T02:00:00Z', lifecycle: { status: 'unknown' }, ci: { status: 'unknown' }, review: 'unknown' });
  delivery.lifecycle = null;
  const failed = renderStatus({ state, delivery, template: '{{DELIVERY_STATUS}}', logoBase64: '' });
  assert.match(failed, /PR status unavailable/); assert.match(failed, /coverage unknown/);
});
import { generateArtifactPreviews } from '../../../scripts/lib/artifact-preview.mjs';
import { qualifyAuditLinks } from '../../../scripts/lib/audit-presentation.mjs';

test('dashboard JSON reports cover Execute/Review verification, timing and cost', async t => {
  const directory = await workspace(t);
  const verification = 'DEMO-verification-v1.json';
  const source = JSON.stringify({ version: 1, ticket: 'DEMO', plan_version: 1, steps: [], acceptance: [], gate: { result: 'not-run' } });
  const hash = createHash('sha256').update(source).digest('hex');
  await writeFile(path.join(directory, verification), source);
  await writeFile(path.join(directory, 'time-breakdown-execute-1.json'), JSON.stringify({ version: 1, phase: 'execute', pass: 'execute:1', total_ms: 0, totals: {}, intervals: [] }));
  await writeFile(path.join(directory, 'implementation-cost.json'), JSON.stringify({ version: 1, status: 'unavailable', usd: null, reason: 'No archive' }));
  await writeFile(path.join(directory, 'DEMO-delivery-progress.json'), JSON.stringify({ version: 1, status: 'partial', repos: {} }));
  const notes = [
    { id: 'verification:1', text: 'Verification ledger validated (partial check). Gate: not-run; acceptance: 0/2 verified.', reference: `make-it-work/DEMO/${verification}; sha256:${hash}` },
    { id: 'time-breakdown:execute:1', text: 'Execute time breakdown (elapsed estimate): 0s total', reference: 'time-breakdown-execute-1.json' },
    { id: 'cost-result:1', text: 'Implementation cost unavailable: No archive', reference: 'implementation-cost.json' },
  ];
  for (const phase of ['execute', 'review']) {
    const state = parseState(stateMarkdown({ fields: { phase }, rows: notes.map(note => ['2026-01-01T10:00:00Z', phase, phase, noteCell({ kind: 'result', ...note })]) }));
    const dashboardPath = path.join(directory, 'DEMO-status.html');
    const rendered = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '',
      planStatus: { complete: 0, total: 1, mode: 'Inline' }, cost: { status: 'unavailable', reason: 'No archive' }, delivery: { status: 'partial', repos: [] } });
    const html = await generateArtifactPreviews(await qualifyAuditLinks(rendered, dashboardPath), { dashboardPath });
    for (const label of ['View verification record', 'View timing details', 'View cost details']) {
      assert.ok(new RegExp(`href="[^"]+\\.json\\.preview\\.html"[^>]*>${label}</a>`).test(html), `${phase}: ${label}`);
    }
    assert.match(await readFile(artifactJoin(directory, `${verification}.preview.html`), 'utf8'), /Requirements verification/);
  }
});

test('audit messages summarize evidence-heavy results while retaining complete saved diagnoses and limitations', () => {
  const cases = [
    ['result', 'fix-diagnosis-1', 'Step 3, fix attempt 2: Permission check missing; cause: Incorrect branch; next: Validate the caller; expected: Unauthorized calls fail; previous result: First attempt missed a caller', 'make-it-work/DEMO/DEMO-plan.md.execution.json#attempt-2; test evidence', /Fix attempt 2 for step 3: Permission check missing\. Next: Validate the caller\./, /View diagnosis/],
    ['result', 'lightweight-diagnosis-1', 'Lightweight fix round 1 diagnosis: F1: Permission check missing; cause: Incorrect branch; next: Validate the caller', 'make-it-work/DEMO/DEMO-lightweight.md#fix-round-1; review.md', /Fix round 1: Permission check missing\./, /href="DEMO-lightweight.md#fix-round-1"/],
    ['result', 'lightweight-diagnosis-2', 'Lightweight fix round 2 diagnosis: F1: First issue; cause: One cause; next: First fix; F2: Second issue; cause: Other cause; next: Second fix', 'make-it-work/DEMO/DEMO-lightweight.md#fix-round-2; review.md', /Fix round 2: 2 issues diagnosed\./, /View diagnosis/],
    ['interruption', 'lost-review:1', 'The review agent for cycle 2, dispatched 2026-01-01T10:00:00Z, ended without a report or handoff; review must run again', 'DEMO-review-target-2.json', /Review round 2 ended without a report\. Review must run again\./, /Review round 2/],
    ['result', 'guardrail-stop:1', 'Guardrail stop. Steps: 3. Stopped at: 2026-01-01T10:00:00.000Z. Requirement needs clarification.', 'make-it-work/DEMO/DEMO-plan.md.execution.json#stop-1', /Execution stopped at step 3: Requirement needs clarification\./, /View stop details/],
    ['result', 'guardrail-resolve:1', 'Guardrail resolved with user guidance via chat. Resolved at: 2026-01-01T10:01:00Z. Reject unauthorized callers.', 'make-it-work/DEMO/DEMO-plan.md.execution.json#stop-1', /Execution stop resolved with your guidance: Reject unauthorized callers\./, /View resolution details/],
    ['result', 'cost-result:1', 'Estimated implementation cost: ~$0.42 (partial)', 'implementation-cost.json', /Estimated cost: ~\$0.42 \(partial\)\./, /View cost details/],
    ['result', 'cost-result:2', 'Implementation cost unavailable: No current saved transcript archive is available.', 'implementation-cost.json', /Implementation cost unavailable: No current saved transcript archive is available\./, /View cost details/],
    ['result', 'time-breakdown:execute:1', 'Execute time breakdown (elapsed estimate): 12m 0s total — coding 10m 0s; tests/verification 2m 0s', 'time-breakdown-execute-1.json', /Implementation time: about 12m 0s \(elapsed estimate\)\./, /View timing details/],
    ['result', 'feedback-archive-unavailable:1', 'Local transcript ZIP unavailable (ENOSPC); feedback report remains saved', 'workflow-feedback.md', /Session archive unavailable: there was not enough disk space\. Feedback remains saved\./, /Read feedback/],
  ];
  for (const [kind, id, text, reference, summary, details] of cases) {
    const state = parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'context-check', 'context-check', noteCell({ kind, id, text, reference })]] }));
    const original = JSON.stringify(state);
    const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
    assert.match(html, summary, id);
    assert.match(html, details, id);
    assert.doesNotMatch(html, /; cause:|; expected:|Stopped at:|; evidence:|dispatched 2026|ARCHIVE_FAILED|ENOSPC/, id);
    assert.equal(JSON.stringify(state), original, id);
    assert.ok(state.audit[0].outcome.includes(text));
  }
});

test('audit readiness keeps limitations visible while selection and long rationale stay in the existing report', () => {
  const selection = [{ Repo: 'web', Behavior: 'Customer export', Tests: 'export tests', 'Why these tests': 'Long selection rationale '.repeat(50), 'Selection evidence': 'test map', Result: 'passed selected tests', Limitations: 'Payment integration was not checked' }];
  const note = noteCell({ kind: 'result', id: 'readiness:1', text: `Testing readiness completed before planning. Baselines: web=pass.; selection: ${JSON.stringify(selection)}`,
    reference: `make-it-work/DEMO/DEMO-readiness-v1.json; make-it-work/DEMO/DEMO-testing-readiness.md; sha256:${'a'.repeat(64)}` });
  const state = parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'context-check', 'context-check', note]] }));
  const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.match(html, /Tests before changes passed/);
  assert.match(html, /Limitations: web: Payment integration was not checked/);
  assert.match(html, /View test report/);
  assert.doesNotMatch(html, /Long selection rationale|Selected tests:|; evidence:|sha256:/);
  assert.ok(state.audit[0].outcome.includes('Long selection rationale'));
});

test('verification audit counts recorded evidence without claiming validated requirements passed', () => {
  const text = 'Verification ledger validated (partial check). Gate: fail; acceptance: 2/4 verified.';
  const note = noteCell({ kind: 'result', id: 'verification:1', text, reference: `make-it-work/DEMO/DEMO-verification-v1.json; sha256:${'a'.repeat(64)}` });
  const state = parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'context-check', 'context-check', note]] }));
  const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.match(html, /Requirements verification checked \(partial check\)\. 2\/4 acceptance checks have recorded outcomes; completion tests: failed/);
  assert.doesNotMatch(html, /requirements passed|ledger validated|sha256:/);
  assert.match(html, /View verification record/);
});

async function reportReadEvents(reportPath) {
  const timestamp = new Date(Date.now() + 1000).toISOString();
  return [
    { type: 'assistant', timestamp, message: { content: [{ type: 'tool_use', id: 'read-feedback', name: 'Read', input: { file_path: reportPath } }] } },
    { type: 'user', timestamp, message: { content: [{ type: 'tool_result', tool_use_id: 'read-feedback', content: await readFile(reportPath, 'utf8') }] } },
  ];
}

function withoutFeedbackNotes(markdown) {
  return markdown.replace(/^\| \d+ \| [^\n]*\[audit-note: (?:activity|result); id: (?:feedback-(?:start|saved|unavailable|archive-saved|archive-unavailable)|cost-(?:start|result|finalization-unavailable)):[a-f0-9]{64}\] \|\n/gm, '');
}

const DEFAULT_FIELDS = {
  ticket: 'DEMO',
  status: 'In Progress',
  phase: 'context-check',
  autonomy: 'pending',
  start_time: '2026-01-01T10:00:00Z',
  execution_mode: 'none',
  inline_pause_mode: 'none',
  spec: 'none',
  spec_hash: 'none',
  plan: 'none',
  plan_version: '1',
  plan_hash: 'none',
  execution: 'not-started',
  review: 'not-started',
  review_cycle: '0',
  fix_cycle: '0',
  fix_plan_round_steps: 'none',
  fix_plan_dispatch: 'none',
  replans_used: '0',
  gate: 'none',
  pause_reason: 'none',
  branch: 'demo',
  base: 'main',
  head: 'abc123',
  worktree_fingerprint: 'fingerprint',
  execute_report: 'none',
  context_updated: 'none',
  current_activity: 'none',
  real_rows_from: '1',
};

function stateMarkdown({ fields = {}, rows = [], regressions = [], findings = [] } = {}) {
  const merged = { ...DEFAULT_FIELDS, ...fields };
  const fieldBlock = Object.entries(merged).map(([key, value]) => `${key}: ${value}`).join('\n');
  const auditRows = rows.map((row, index) =>
    `| ${index + 1} | ${row[0]} | ${row[1]} | ${row[2]} | ${row[3]} |`
  ).join('\n');
  const list = (items) => items.length ? items.map((item) => `- ${item}`).join('\n') : 'None';
  return `# Workflow state — ${merged.ticket}

\`\`\`
${fieldBlock}
\`\`\`

## Known regressions

${list(regressions)}

## Decided findings

${list(findings)}

## Context discoveries

None

## Audit log

| # | Time | From | To | Outcome / reason |
| --- | --- | --- | --- | --- |
${auditRows}
`;
}

function planMarkdown(mode = 'Inline', complete = 0, total = 1) {
  return `# Plan

## Execution Status

**Mode:** ${mode} — execute steps in this session.

**Progress:** Step ${complete} of ${total} complete.

## Steps

Details.
`;
}

function phaseCostFixture(phases, entries, fields = {}) {
  const state = parseState(stateMarkdown({
    fields: { status: 'Complete', phase: 'complete', final_package_version: '1', ...fields },
    rows: phases.map((to, index) => [`2026-01-01T10:${String(index).padStart(2, '0')}:00Z`, phases[index - 1] ?? 'start', to, 'Transition']),
  }));
  const rows = entries.map(([phase, usd]) => ({ phase, label: phase, usd, requests: 1 }));
  const cost = { status: 'partial', usd: rows.reduce((sum, row) => sum + row.usd, 0), pricedRequests: rows.length,
    phaseBreakdown: { version: 1, rows } };
  return { state, cost };
}

test('phase costs match circles, appear only on the last repeated phase, and preserve the separate total', () => {
  const fixture = phaseCostFixture(['context-check', 'close-the-gaps', 'plan', 'write-tests', 'execute', 'review',
    'fix-plan', 'write-tests', 'execute', 'review', 'final-sync', 'final-approval', 'complete'],
  [['context-check', 0.01], ['close-the-gaps', 0.02], ['plan', 0.03], ['write-tests', 0.04],
    ['execute', 0.05], ['review', 0.06], ['fix-plan', 0.07], ['finalizing', 0.08], ['unattributed', 0.09]],
  { test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none' });
  const original = JSON.stringify(fixture);
  const html = renderStatus({ ...fixture, template: '{{PHASE_TIMELINE}}<aside>{{STATUS_PANEL}}</aside>', logoBase64: '' });
  const steps = html.split('<aside>')[0].split('<div class="phase-step">').slice(1);
  const phaseSteps = phase => steps.filter(step => step.includes(`title="${phase}:`));
  for (const phase of ['write-tests', 'execute', 'review']) {
    const rounds = phaseSteps(phase);
    assert.equal(rounds.length, 2);
    assert.doesNotMatch(rounds[0], /class="phase-cost"/);
    assert.match(rounds[1], /class="phase-cost".*all rounds/);
  }
  for (const [phase, amount] of [['context-check', '0.0100'], ['close-the-gaps', '0.0200'], ['plan', '0.0300'], ['fix-plan', '0.0700']]) {
    assert.ok(phaseSteps(phase)[0].includes(`~$${amount}`));
    assert.doesNotMatch(phaseSteps(phase)[0], /all rounds/);
  }
  assert.match(phaseSteps('complete')[0], /class="phase-cost"[^>]*>~\$0.0800<\/div>/);
  assert.equal((html.match(/class="phase-cost"/g) ?? []).length, 8);
  assert.doesNotMatch(html, /~\$0.0900|<table>|Estimated cost by workflow phase/);
  assert.match(html, /Estimated ~\$0.45 \(partial\)/);
  assert.equal(JSON.stringify(fixture), original);
});

test('lightweight implementation and fix costs map separately while skipped circles have no costs', () => {
  const fixture = phaseCostFixture(['context-check', 'close-the-gaps', 'lightweight', 'review', 'lightweight', 'review', 'final-sync', 'complete'],
    [['lightweight', 0.11], ['lightweight-fix', 0.22], ['review', 0.33], ['finalizing', 0.44], ['plan', 0.55]], ADAPTIVE_FIELDS);
  const html = renderStatus({ ...fixture, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
  const steps = html.split('<div class="phase-step">').slice(1);
  assert.match(steps.find(step => step.includes('Implement (Lightweight)')), /~\$0.1100/);
  assert.match(steps.find(step => step.includes('Fix (Lightweight)')), /~\$0.2200/);
  for (const step of steps.filter(step => step.includes('phase-dot skipped'))) assert.doesNotMatch(step, /class="phase-cost"/);
  assert.doesNotMatch(html, /~\$0.5500/);
});

test('missing, pending, calculating, unavailable, invalid and unmatched breakdowns omit circle costs', () => {
  const fixture = phaseCostFixture(['context-check', 'final-sync', 'complete'], [['context-check', 1]]);
  for (const cost of [null, { status: 'pending' }, { status: 'calculating' }, { status: 'unavailable' },
    { ...fixture.cost, phaseBreakdown: undefined },
    { ...fixture.cost, usd: 99 },
    { ...fixture.cost, phaseBreakdown: { version: 1, rows: [{ phase: 'unattributed', label: 'Unattributed', usd: 1, requests: 1 }] } }]) {
    const html = renderStatus({ state: fixture.state, cost, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
    assert.doesNotMatch(html, /class="phase-cost"/);
  }
});

async function workspace(t) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'render-status-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = artifactJoin(root, 'make-it-work', 'DEMO');
  await mkdir(directory, { recursive: true });
  return directory;
}

async function renderFixture(t, state, plan = null) {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, state);
  if (plan !== null) await writeFile(artifactJoin(directory, 'DEMO-plan.md'), plan);
  const outputPath = await generateDashboard(statePath);
  return { directory, outputPath, html: await readFile(outputPath, 'utf8') };
}

test('dashboard can display the initial ticket sketch before and after it is embedded', async t => {
  const f = await renderFixture(t, stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Start']] }));
  const statePath = artifactJoin(f.directory, 'DEMO-state.md');
  assert.doesNotMatch(f.html, /<img class="ticket-sketch"/);
  await writeFile(path.join(f.directory, 'miw-ticket-sketch.attempt'), '');
  const pending = await readFile(await generateDashboard(statePath), 'utf8');
  assert.match(pending, /<img class="ticket-sketch" src="miw-ticket-sketch\.svg"[^>]* hidden onload=/);

  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 100"><path d="M 10 10 L 130 90" stroke="black" /></svg>';
  await writeFile(path.join(f.directory, 'miw-ticket-sketch.svg'), svg);
  const ready = await readFile(await generateDashboard(statePath), 'utf8');
  assert.ok(ready.includes(`<img class="ticket-sketch" src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}"`));
  assert.ok(ready.indexOf('<img class="ticket-sketch"') < ready.indexOf('data-dashboard-section="workflow"'));
});

test('audit ZIP outcome links the saved archive and does not link unavailable or unsafe references', () => {
  const outcome = reference => noteCell({ kind: 'result', id: 'feedback-archive-saved:fixture',
    text: 'Local transcript ZIP saved (raw, potentially sensitive)', reference });
  const render = outcome => renderStatus({ state: parseState(stateMarkdown({ rows: [['2026-01-01T10:01:00Z', 'context-check', 'context-check', outcome]] })), template: '{{AUDIT_ROWS}}', logoBase64: '' });
  const saved = render(outcome('miw-session-debug.zip'));
  assert.match(saved, /href="miw-session-debug\.zip" download>Download ZIP/);
  const unique = 'miw-session-debug-20261130T142305123Z-a1b2c3d4e5f6.zip';
  assert.ok(render(outcome(unique)).includes(`href="${unique}" download>Download ZIP`));
  for (const unsafe of [`../${unique}`, `subdir/${unique}`, `https://example.com/${unique}`, `${unique}"onclick="alert(1)`]) {
    assert.doesNotMatch(render(outcome(unsafe)), /<a /);
  }
  assert.match(saved, /raw, potentially sensitive/);
  assert.doesNotMatch(render(outcome('https://example.com/archive.zip')), /<a /);
  const unavailable = noteCell({ kind: 'result', id: 'feedback-archive-unavailable:fixture',
    text: 'Local transcript ZIP unavailable (EACCES); feedback report remains saved', reference: 'workflow-feedback.md' });
  assert.match(render(unavailable), /Session archive unavailable: a required file could not be accessed/);
  assert.doesNotMatch(render(unavailable), /Download ZIP/);
});

test('completion downloads follow the latest archive outcome after this completion', () => {
  const terminal = ['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed'];
  const outcome = (status, reference = 'miw-session-debug.zip') => ['2026-01-01T10:02:00Z', 'complete', 'complete',
    noteCell({ kind: 'result', id: `feedback-archive-${status}:fixture`, text: status === 'saved' ? 'Local transcript ZIP saved (raw, potentially sensitive)' : 'Local transcript ZIP unavailable', reference })];
  const render = rows => renderStatus({
    state: parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete' }, rows: rows.map((row, index) => [`2026-01-01T10:0${index + 1}:00Z`, ...row.slice(1)]) })),
    template: '{{STATUS_BANNER}} {{FEEDBACK_NOTE}} {{FEEDBACK_ARTIFACTS}}', logoBase64: '', feedback: { status: 'saved' },
  });
  const saved = render([terminal, outcome('saved')]);
  assert.match(saved, /href="miw-session-debug.zip" download>Download transcripts ZIP/);
  const unique = 'miw-session-debug-20261130T142305123Z-a1b2c3d4e5f6.zip';
  const latest = render([terminal, outcome('saved'), outcome('saved', unique)]);
  assert.ok(latest.includes(`href="${unique}" download>Download transcripts ZIP`));
  assert.doesNotMatch(latest, /href="miw-session-debug.zip"/);
  assert.match(saved, /raw, potentially sensitive/);
  assert.match(saved, /href="workflow-feedback.md" download>Download feedback file/);
  for (const rows of [
    [terminal], [terminal, outcome('saved'), outcome('unavailable')],
    [terminal, outcome('saved', '../miw-session-debug.zip')],
    [terminal, outcome('saved', 'subdir/miw-session-debug.zip')],
    [outcome('saved'), terminal], [terminal, outcome('saved', 'https://example.com/archive.zip')],
  ]) {
    const html = render(rows);
    assert.match(html, /Transcripts ZIP unavailable/);
    assert.doesNotMatch(html, /download>Download transcripts ZIP/);
    assert.match(html, /download>Download feedback file/);
  }
});

test('generated dashboard opens its spec and audit links in readable previews', async t => {
  const state = stateMarkdown({ fields: { spec: 'make-it-work/DEMO/DEMO-spec.md' }, rows: [['2026-01-01T10:00:00Z', 'context-check', 'context-check', 'Checking context']] });
  const f = await renderFixture(t, state);
  const spec = artifactJoin(f.directory, 'DEMO-spec.md');
  await writeFile(spec, '# Session payment details\n\n## Acceptance criteria\n\n```gherkin\nGiven a paid session\nThen show its payment date\n```\n');
  await generateDashboard(artifactJoin(f.directory, 'DEMO-state.md'));
  const html = await readFile(f.outputPath, 'utf8');
  assert.match(html, /href="DEMO-spec.md.preview.html"[^>]*target="_blank" rel="noopener noreferrer"/);
  const preview = await readFile(`${spec}.preview.html`, 'utf8');
  assert.match(preview, /<h1 id="session-payment-details">/);
  assert.match(preview, /<code class="language-gherkin">/);
  assert.match(preview, /href="DEMO-status.html">Back to dashboard/);
  assert.match(preview, /Source: make-it-work\/DEMO\/DEMO-spec.md<\/span>/);
  assert.match(preview, />Open original Markdown<\/a>/);
  assert.match(html, /href="DEMO-spec.md.preview.html"[^>]*>Spec<\/a>/);
  assert.equal(await readFile(artifactJoin(f.directory, 'DEMO-state.md'), 'utf8'), state);
});

// Timing/history tests render a session whose feedback was already finalized.
async function renderSettledFixture(t, state, plan = null) {
  const f = await renderFixture(t, state, plan), statePath = artifactJoin(f.directory, 'DEMO-state.md');
  const parsed = parseState(state), runId = parsed.fields.start_time, stateHash = feedbackStateHash(parsed.fields, parsed.audit);
  const block = `<!-- run:${runId} -->\n### Session review\n<!-- feedback-state:${stateHash} -->\n<!-- /run:${runId} -->\n`;
  await writeFile(artifactJoin(f.directory, 'workflow-feedback.md'), block);
  await writeFile(artifactJoin(path.dirname(f.directory), 'implement-feedback.md'), block);
  const reportPath = artifactJoin(f.directory, 'workflow-feedback.md');
  const readback = feedbackReadback(await reportReadEvents(reportPath), { reportPath, report: block, modifiedAt: (await stat(reportPath)).mtimeMs, terminalTime: Date.parse(runId), root: f.directory });
  await finalizeFeedback(statePath, { runId, stateHash, status: 'saved', kind: 'fixture', readback }, { now: () => parsed.audit.findLast(row => row.to === 'complete' && row.from !== row.to)?.time ?? parsed.audit.at(-1).time });
  await generateDashboard(statePath);
  return { ...f, html: await readFile(f.outputPath, 'utf8') };
}

test('terminal dashboard collects session feedback then refreshes to saved with informational audit notes and unchanged approval artifacts', async t => {
  const state = stateMarkdown({ fields: { status: 'Complete', phase: 'complete' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] });
  const f = await renderFixture(t, state);
  const statePath = artifactJoin(f.directory, 'DEMO-state.md');
  assert.match(f.html, /data-workflow-feedback-status="collecting"/);
  assert.match(f.html, /data-workflow-feedback-status="collecting"[^>]*>Transcripts ZIP pending/);
  assert.match(f.html, /Finalizing session\./);
  assert.match(f.html, /<strong>Implementation complete\./);
  assert.match(f.html, /http-equiv="refresh"/);
  const approvalPath = artifactJoin(f.directory, 'DEMO-final-package.approval.json');
  await writeFile(approvalPath, 'Historical approval bytes');
  const result = await writeFeedback(statePath, { sessionReview: { version: 2, status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['Browser behavior unverified'] } });
  assert.equal(result.dashboardUpdated, true);
  const beforeReadback = await readFile(f.outputPath, 'utf8');
  assert.doesNotMatch(beforeReadback, /Email feedback|mailto:|Save this session’s feedback/);
  await feedbackHold({ hook_event_name: 'Stop' }, statePath, parseState(state).fields,
    await reportReadEvents(result.sessionOutputPath));
  const html = await readFile(f.outputPath, 'utf8');
  assert.match(html, /data-workflow-feedback-status="saved"/);
  assert.doesNotMatch(html, /class="feedback-progress"|Session retrospective: Feedback saved/);
  assert.equal((html.match(/>Download feedback file<\/a>/g) ?? []).length, 1);
  assert.match(html, /href="workflow-feedback.md" download>Download feedback file/);
  assert.doesNotMatch(html, /Feedback files:|Share feedback|Email feedback|mailto:|Cumulative feedback/);
  assert.doesNotMatch(html, /http-equiv="refresh"/);
  assert.equal(withoutFeedbackNotes(await readFile(statePath, 'utf8')), state);
  assert.equal(await readFile(approvalPath, 'utf8'), 'Historical approval bytes');
  await writeFile(result.sessionOutputPath, (await readFile(result.sessionOutputPath, 'utf8')) + '\nUpdated report body\n');
  await generateDashboard(statePath);
  assert.doesNotMatch(await readFile(f.outputPath, 'utf8'), /Email feedback|mailto:|Save this session’s feedback/);
  // A new run cannot inherit a saved badge from this run's report.
  await writeFile(statePath, state.replace('2026-01-01T10:00:00Z', '2026-01-01T09:59:00Z'));
  await generateDashboard(statePath);
  assert.match(await readFile(f.outputPath, 'utf8'), /data-workflow-feedback-status="collecting"/);
});

test('completion keeps assurance details in artifacts and downloads only the session export', async t => {
  const state = stateMarkdown({ fields: { status: 'Complete', phase: 'complete', final_package_version: '1' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] });
  const f = await renderFixture(t, state);
  assert.doesNotMatch(f.html, /assurance-summary|Assurance:|Recorded verification limits/);
  assert.match(f.html, /href="DEMO-final-package\.md"/);
  const pkg = { version: 1, ticket: 'DEMO', repos: [{ name: 'app' }], review_scope: [{ repo: 'app', status: 'covered', limitations: [{ depth: 'skimmed', paths: ['old.js'], reason: 'Inherited work not fully assessed' }] }], ui_verification: { status: 'pending', note: 'No browser observations' }, validation_notes: ['Detailed compiler baseline investigation stays in the report'], validation: { mode: 'lightweight', result: 'No regression gate' }, open_nits: ['A nonblocking note'], known_regressions: [] };
  const packagePath = artifactJoin(f.directory, 'DEMO-final-package.json'), bytes = JSON.stringify(pkg);
  await writeFile(packagePath, bytes);
  await generateDashboard(artifactJoin(f.directory, 'DEMO-state.md'));
  const html = renderStatus({ state: parseState(state), template: '{{ASSURANCE_SUMMARY}} {{STATUS_BANNER}} {{FEEDBACK_NOTE}} {{FEEDBACK_ARTIFACTS}}', logoBase64: '', feedback: { status: 'saved', shareReady: true }, assurance: { label: 'Limited', browser: 'pending', limitations: ['Inherited work not fully assessed'] } });
  assert.doesNotMatch(html, /Assurance:|Browser verification:|Inherited work not fully assessed|ASSURANCE_SUMMARY/);
  assert.match(html, /href="workflow-feedback.md"/);
  assert.match(html, /download>Download feedback file/);
  assert.doesNotMatch(html, /Email feedback|mailto:|Cumulative feedback|Feedback files:|Share feedback/);
  assert.equal(await readFile(packagePath, 'utf8'), bytes);
  assert.match(await readFile(f.outputPath, 'utf8'), /Browser verification pending/);
  assert.match(await readFile(f.outputPath, 'utf8'), /Validation has recorded limitations/);
  assert.match(await readFile(f.outputPath, 'utf8'), /id="artifacts"/);
  assert.match(await readFile(f.outputPath, 'utf8'), /View reports/);
  assert.doesNotMatch(await readFile(f.outputPath, 'utf8'), /Inherited work not fully assessed|Detailed compiler baseline investigation|completion-details|Verification details|Delivery status reflects/);
  assert.equal(await readFile(artifactJoin(f.directory, 'DEMO-state.md'), 'utf8'), state);
});

test('feedback belongs to finalization and optional delivery appears only after collection settles', () => {
  const state = parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete', final_package_version: '1' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] }));
  const options = { state, template: '{{STATUS_BANNER}} {{PHASE_TIMELINE}} {{FEEDBACK_PROGRESS}} {{FEEDBACK_NOTE}}', logoBase64: '' };
  const pending = renderStatus({ ...options, feedback: { status: 'collecting' } });
  assert.match(pending, /Finalizing session\./);
  assert.match(pending, /phase-dot current spinning/);
  assert.match(pending, /phase-mode">Collecting session feedback<\/div>/);
  assert.doesNotMatch(pending, /Optional delivery:/);
  assert.doesNotMatch(pending, /Email feedback|mailto:|Save this session’s feedback/);
  const unread = renderStatus({ ...options, feedback: { status: 'saved' } });
  assert.doesNotMatch(unread, /Email feedback|mailto:|Save this session’s feedback/);
  const saved = renderStatus({ ...options, feedback: { status: 'saved', shareReady: true } });
  assert.match(saved, /Implementation complete\./);
  assert.match(saved, /Optional delivery:/);
  assert.doesNotMatch(saved, /class="feedback-progress"/);
  assert.match(saved, /download>Download feedback file/);
  assert.match(saved, /phase-mode">Session feedback saved<\/div>/);
  const unavailable = renderStatus({ ...options, feedback: { status: 'unavailable' } });
  assert.match(unavailable, /phase-mode">Session feedback unavailable<\/div>/);
  assert.match(unavailable, /data-workflow-feedback-status="unavailable"/);
  assert.doesNotMatch(unavailable, /class="feedback-progress"|href="workflow-feedback.md"|Email feedback|mailto:/);
  assert.doesNotMatch(unavailable, /phase-dot current spinning/);
});

test('dashboard downloads respect artifact naming and omit email sharing', async () => {
  const state = parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete', artifact_naming_version: '1' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] }));
  const html = renderStatus({ state, template: '{{STATUS_BANNER}} {{FEEDBACK_NOTE}} {{FEEDBACK_ARTIFACTS}}', logoBase64: '', feedback: { status: 'saved', shareReady: true } });
  assert.match(html, /href="miw-workflow-feedback\.md"/);
  assert.match(html, /href="miw-workflow-feedback.md" download>Download feedback file/);
  assert.doesNotMatch(html, /mailto:|Email feedback|Share feedback/);
  for (const relative of ['../references/feedback-legacy.md', '../../feedback-on-session/SKILL.md']) {
    const guidance = await readFile(new URL(relative, import.meta.url), 'utf8');
    const links = [...guidance.matchAll(/\[Email feedback\]\((mailto:[^)]+)\)/g)].map(match => match[1]);
    assert.deepEqual(links, [FEEDBACK_EMAIL_URL]);
    assert.ok(guidance.includes(FEEDBACK_SHARING_REMINDER));
  }
});

test('assessment badges appear only in final approval/completion after a recorded result, in both modes', () => {
  const report = { audit_id: 'change-assessment:fixture', complexity: 'Low', risk: 'Medium', completeness: 'partial', rationale: 'Missing analyzer; inspected "scope" <boundary>' };
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
    ['2026-01-01T10:01:00Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id: report.audit_id, text: 'Change assessment — Code complexity: Low; Production risk: Medium; completeness: partial', reference: 'DEMO-complexity.md' })],
  ];
  for (const mode of ['lightweight', 'tdd']) for (const phase of ['close-the-gaps', 'spec-approval', 'plan', 'plan-approval', 'execute', 'review', 'fix-plan', 'final-sync', 'final-approval', 'complete']) {
    const fields = { phase, status: phase === 'complete' ? 'Complete' : 'In Progress', final_package_version: '1', change_assessment_version: '1', adaptive_version: '1', mode, risk: 'low', mode_source: 'assessed', risk_rationale: 'Initial risk', escalations: '0', implementation_report: 'none' };
    const options = { state: parseState(stateMarkdown({ fields, rows })), template: '{{WORKFLOW_HEADER}} {{CHANGE_ASSESSMENT}}', logoBase64: '', planStatus: { mode: 'Inline', complete: 0, total: 1 }, assessment: report };
    const html = renderStatus(options);
    assert.doesNotMatch(html, /CHANGE_ASSESSMENT|<section|<h2>Change assessment/);
    if (['final-approval', 'complete'].includes(phase)) {
      assert.match(html, /class="pill assessment-low"[^>]*>Code complexity: Low/);
      assert.match(html, /class="pill assessment-medium"[^>]*>Production risk: Medium/);
      assert.match(html, /title="Completeness: partial\. Missing analyzer; inspected &quot;scope&quot; &lt;boundary&gt;"/);
      const row = html.indexOf('<span class="assessment-badge-row"');
      assert.ok(row > html.indexOf('Mode: '), 'Assessment badges must follow the primary settings in their own row.');
      assert.ok(html.indexOf('>Code complexity: Low') > row);
      assert.ok(html.indexOf('>Production risk: Medium') > row);
      const audit = renderStatus({ ...options, template: '{{AUDIT_ROWS}}' });
      assert.match(audit, /Code complexity: Low · Production risk: Medium · Partial assessment · .*View assessment report/);
      assert.doesNotMatch(audit, /rationale:|Missing analyzer/);
      assert.doesNotMatch(audit, /<boundary>/);
      assert.doesNotMatch(renderStatus({ ...options, template: '{{AUDIT_ROWS}}', assessment: { ...report, audit_id: 'another-assessment' } }), /rationale:/);
      assert.doesNotMatch(renderStatus({ ...options, assessment: { ...report, audit_id: 'not-recorded' } }), /Code complexity:|Production risk:|Assessment:/);
      delete fields.change_assessment_version;
      assert.doesNotMatch(renderStatus({ ...options, state: parseState(stateMarkdown({ fields, rows })) }), /Code complexity:|Production risk:|Assessment:/);
    } else assert.doesNotMatch(html, /Code complexity:|Production risk:|Assessment:|assessment-low|assessment-medium|assessment-badge-row/);
  }
});

test('intentional omission badges disclose actual initial risk with neutral unassessed complexity', () => {
  const id = 'change-assessment-policy:initial';
  const rows = [['2026-01-01T10:01:00Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id, text: 'Post-change assessment not requested', reference: 'DEMO-state.md' })]];
  for (const risk of ['Low', 'Medium', 'High', null]) for (const phase of ['review', 'final-approval', 'complete']) {
    const state = parseState(stateMarkdown({ fields: { phase, status: phase === 'complete' ? 'Complete' : 'In Progress', final_package_version: '1', change_assessment_version: '1' }, rows }));
    const report = { status: 'not-requested', audit_id: id, initial_risk: risk, initial_rationale: '<initial scope>', rationale: 'Based on the initial scope assessment. No post-change assessment was performed.' };
    const html = renderStatus({ state, template: '{{WORKFLOW_HEADER}}', assessment: report });
    if (phase === 'review') { assert.doesNotMatch(html, /Production risk:|Code complexity:/); continue; }
    assert.match(html, /Code complexity: Not assessed/);
    assert.ok(html.includes(`Production risk: ${risk ? `${risk} (initial)` : 'Not assessed'}`));
    assert.match(html, /No post-change assessment was performed/);
    assert.match(html, /&lt;initial scope&gt;/);
    assert.doesNotMatch(html, /assessment-warning|assessment-low|assessment-high|Assessment: Unavailable|<initial scope>/);
  }
});
test('state parsing rejects corrupt assessment policy rather than treating it as a legacy run', () => {
  for (const policy of ['null', '{}', 'bad JSON', '{"version":2,"full_requested":false,"initial_risk":null,"initial_rationale":null}']) {
    assert.throws(() => parseState(stateMarkdown({ fields: { change_assessment_policy: policy } })), /change_assessment_policy/);
  }
});

test('stale assessment badges show only supported previous ratings with an explicit historical tooltip', () => {
  const id = 'change-assessment:stale';
  const rows = [['2026-01-01T10:01:00Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id, text: 'Stale assessment', reference: 'DEMO-change-assessment.md' })]];
  for (const mode of ['lightweight', 'tdd']) for (const phase of ['final-approval', 'complete']) {
    const state = parseState(stateMarkdown({ fields: { phase, status: phase === 'complete' ? 'Complete' : 'In Progress', final_package_version: '1', change_assessment_version: '1', adaptive_version: '1', mode, risk: 'low', mode_source: 'assessed', risk_rationale: 'Initial risk', escalations: '0', implementation_report: 'none' }, rows }));
    const report = { audit_id: id, stale: true, complexity: null, risk: null, completeness: 'unavailable', reason: 'Snapshot changed <scope>',
      last_assessment: { complexity: 'High', risk: 'Medium', completeness: 'partial', timestamp: '2026-01-01T10:00:00Z' } };
    const render = assessment => renderStatus({ state, template: '{{WORKFLOW_HEADER}}', logoBase64: '', assessment });
    const html = render(report);
    assert.match(html, /class="pill assessment-warning"[^>]*>Code complexity: High \(stale\)/);
    assert.match(html, /class="pill assessment-warning"[^>]*>Production risk: Medium \(stale\)/);
    assert.match(html, /Last recorded assessment: 2026-01-01T10:00:00Z\. Completeness: partial/);
    assert.match(html, /earlier snapshot\. Snapshot changed &lt;scope&gt;/);
    assert.doesNotMatch(html, /assessment-high|assessment-medium|<scope>/);
    for (const last_assessment of [undefined, { ...report.last_assessment, risk: null }]) {
      const unknown = render({ ...report, last_assessment });
      assert.match(unknown, /Assessment: Stale/);
      assert.doesNotMatch(unknown, /Code complexity:|Production risk:/);
    }
    const failed = render({ ...report, stale: false, last_assessment: undefined, reason: 'Analyzer failed' });
    assert.match(failed, /Assessment: Unavailable/);
    assert.match(failed, /Analyzer failed/);
    assert.doesNotMatch(failed, /High|Medium|\(stale\)/);
  }
});

test('assessment audit summaries stay concise for current and historical reports', () => {
  for (const suffix of ['change-assessment', 'complexity']) for (const completeness of ['complete', 'partial']) for (const verbose of [false, true]) {
    const rationale = 'Detailed rationale <boundary> with evidence: details; '.repeat(100);
    const reference = `DEMO-${suffix}.md`;
    const text = `Change assessment — Code complexity: Low; Production risk: Medium; completeness: ${completeness}${verbose ? `; rationale: ${rationale}` : ''}`;
    const rows = [['2026-01-01T10:00:00Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id: 'change-assessment:historical', text, reference })]];
    const state = parseState(stateMarkdown({ fields: { phase: 'final-approval', final_package_version: '1' }, rows }));
    const before = JSON.stringify(state);
    // A later report must never replace the ratings of an earlier audit result.
    const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '', assessment: { audit_id: 'change-assessment:later', complexity: 'High', risk: 'High', rationale: 'Later rationale' } });
    assert.match(html, new RegExp(`Code complexity: Low · Production risk: Medium · ${completeness === 'partial' ? 'Partial' : 'Complete'} assessment · <span class="none">Original report unavailable</span>`));
    assert.doesNotMatch(html, /rationale|Detailed|boundary|High/);
    assert.ok(html.length < 500, 'Verbose historical evidence must not expand the audit row.');
    assert.equal(JSON.stringify(state), before, 'Rendering must preserve the saved audit history.');
  }
});

test('partial unknown overall ratings use a caution badge without borrowing individual repo ratings', () => {
  const id = 'change-assessment:partial';
  const state = parseState(stateMarkdown({ fields: { phase: 'final-approval', final_package_version: '1', change_assessment_version: '1' }, rows: [['2026-01-01T10:00:00Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id, text: 'Partial assessment', reference: 'DEMO-complexity.md' })]] }));
  const html = renderStatus({ state, template: '{{WORKFLOW_HEADER}} {{CHANGE_ASSESSMENT}}', logoBase64: '', assessment: { audit_id: id, complexity: null, risk: null, completeness: 'partial', rationale: 'One repository could not be assessed', repos: [{ complexity: 'Low', risk: 'Low' }] } });
  assert.match(html, /class="pill assessment-warning"[^>]*>Assessment: Unavailable/);
  assert.match(html, /Completeness: partial\. One repository could not be assessed/);
  assert.doesNotMatch(html, /Code complexity:|Production risk:|CHANGE_ASSESSMENT/);
});

test('completion without an AC ledger never acquires a verified acceptance label', async (t) => {
  const rows = [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']];
  const current = await renderFixture(t, stateMarkdown({ fields: { status: 'Complete', phase: 'complete', verification_version: '1' }, rows }));
  assert.match(current.html, /Acceptance checks: Not recorded/);
  assert.doesNotMatch(current.html, /of \d+ verified|View verification report/);
  const legacy = await renderFixture(t, stateMarkdown({ fields: { status: 'Complete', phase: 'complete' }, rows }));
  assert.doesNotMatch(legacy.html, /class="acceptance-summary"/);
});

const dashboardSection = (html, name) => html.split(`<section data-dashboard-section="${name}"`)[1]?.split('<section data-dashboard-section=')[0] ?? '';

test('six ordered sections contain activity, feedback, evidence and history in every workflow state', async t => {
  for (const status of ['In Progress', 'Paused', 'Stopped', 'Complete']) {
    const fields = { status, phase: status === 'Complete' ? 'complete' : 'context-check', current_activity: 'Inspecting project context', pause_reason: 'Choose the next action' };
    const { html } = await renderFixture(t, stateMarkdown({ fields, regressions: ['Known unrelated failure'], findings: ['Keep advisory'], rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
      ['2026-01-01T10:02:00Z', 'context-check', fields.phase, status],
    ] }));
    assert.deepEqual([...html.matchAll(/<section data-dashboard-section="([^"]+)"/g)].map(match => match[1]), ['title', 'workflow', 'status', 'repositories', 'artifacts', 'audit']);
    assert.equal((html.match(/class="implementation-status /g) ?? []).length, 1);
    assert.match(dashboardSection(html, 'title'), /workflow-metadata/);
    assert.match(dashboardSection(html, 'repositories'), /Repository locations not recorded/);
    assert.match(dashboardSection(html, 'audit'), /Known unrelated failure/);
    assert.doesNotMatch(dashboardSection(html, 'artifacts'), /Known unrelated failure/);
    if (status === 'Complete') {
      const panel = dashboardSection(html, 'status');
      assert.match(panel, /Implementation complete/);
      assert.match(panel, /data-workflow-feedback-status="collecting"/);
      assert.deepEqual([...panel.matchAll(/<dt>([^<]+)<\/dt>/g)].map(match => match[1]), ['Changed', 'Time', 'Delivery', 'Testing', 'Downloads', 'Attention']);
      assert.doesNotMatch(html, /<section class="feedback-progress"/);
    } else if (status === 'In Progress') assert.match(dashboardSection(html, 'status'), /Inspecting project context/);
    else assert.match(dashboardSection(html, 'status'), /Choose the next action/);
  }
});

test('completion uses final scenario outcomes and distinct criteria while repository delivery remains separate', async () => {
  const state = parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete', verification_version: '1' }, rows: [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
    ['2026-01-01T10:10:00Z', 'final-approval', 'complete', 'Complete'],
  ] }));
  const template = await readFile(new URL('../assets/status-template.html', import.meta.url), 'utf8');
  const html = renderStatus({ state, template, logoBase64: '', summaryDetails: { changed: 'Save <edits> safely.', waitingMs: 60_000 },
    planStatus: { coverage: { scenarios: [{ scenario: 'Save', purpose: 'Progression' }, { scenario: 'Cancel', purpose: 'Regression' }] } },
    verification: { steps: [{ number: 1, checks: [{ subject: 'Save', type: 'automated', result: 'pass' }] }], gate: { result: 'fail' }, acceptance: [
      { criterion: 'AC1', scenario: 'Save', status: 'automated' },
      { criterion: 'AC1', scenario: 'Cancel', status: 'unverified' },
      { criterion: 'AC2', scenario: 'Save', status: 'automated' },
    ] },
    feedback: { status: 'saved', shareReady: true, finalizedAt: '2026-01-01T10:12:00Z' },
    delivery: { status: 'partial', error: 'Push failed for web', repos: [{ name: 'app', commit: 'abc123', pushed: true }, { name: 'web', pushed: false }] },
  });
  const panel = dashboardSection(html, 'status');
  assert.match(panel, /Save &lt;edits&gt; safely/);
  assert.match(panel, /Progression 1\/1 passed; Regression 0\/1 passed, 1 unknown \(recorded scenarios\); 1\/2 acceptance criteria verified/);
  assert.match(panel, /Elapsed time \(includes waits and pauses\): 12m/);
  assert.match(panel, /recorded waiting 1m \(partial coverage\)/);
  assert.match(panel, /Delivery stopped after partial progress/);
  assert.doesNotMatch(panel, /<table>|reruns|1 failed/);
  assert.match(dashboardSection(html, 'repositories'), /Push failed for web/);
  assert.match(dashboardSection(html, 'repositories'), /Not committed/);
  assert.match(panel, /<dt>Delivery<\/dt><dd>[^<]*<a href="DEMO-delivery-plan.md">Delivery plan<\/a>/);
  assert.match(panel, /href="workflow-feedback.md" download>Download feedback file/);
  assert.doesNotMatch(dashboardSection(html, 'artifacts'), /feedback|Sharing is optional/i);
  assert.match(panel, /Regression gate: fail/);
});

test('generated completion reads the outcome and recorded waiting without altering source evidence', async t => {
  const state = stateMarkdown({ fields: { status: 'Complete', phase: 'complete', plan: 'make-it-work/DEMO/DEMO-plan.md' }, rows: [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
    ['2026-01-01T10:04:00Z', 'execute', 'review', 'Checks complete'],
    ['2026-01-01T10:04:00Z', 'review', 'review', noteCell({ kind: 'result', id: 'time-breakdown:execute:1', text: 'Recorded timing', reference: 'time-breakdown-execute-1.json' })],
    ['2026-01-01T10:10:00Z', 'final-approval', 'complete', 'Complete'],
  ] });
  const plan = '# Plan\n\n## What This Changes\n\nKeep the dashboard concise.\n';
  const f = await renderFixture(t, state, plan);
  await writeFile(artifactJoin(f.directory, 'time-breakdown-execute-1.json'), JSON.stringify({ version: 1, pass: 'execute:1', intervals: [
    { category: 'waiting for input', from: '2026-01-01T10:01:00Z', to: '2026-01-01T10:03:00Z' },
  ] }));
  await generateDashboard(artifactJoin(f.directory, 'DEMO-state.md'));
  const panel = dashboardSection(await readFile(f.outputPath, 'utf8'), 'status');
  assert.match(panel, /Keep the dashboard concise/);
  assert.match(panel, /recorded waiting 2m \(partial coverage\)/);
  assert.match(panel, /provisional/);
  assert.equal(await readFile(artifactJoin(f.directory, 'DEMO-plan.md'), 'utf8'), plan);
  assert.equal(await readFile(artifactJoin(f.directory, 'DEMO-state.md'), 'utf8'), state);
});

test('manual completion retains its automated-regression limitation in the short summary', () => {
  const state = parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete', verification_version: '1' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] }));
  const html = renderStatus({ state, template: '{{STATUS_PANEL}} {{COMPLETION_DETAILS}}', logoBase64: '',
    planStatus: { coverage: { scenarios: [{ scenario: 'Observe layout', purpose: 'Progression' }] } },
    verification: { steps: [{ number: 1, checks: [{ subject: 'Observe layout', type: 'manual', result: 'pass' }] }],
      acceptance: [{ criterion: 'AC1', scenario: 'Observe layout', status: 'manual' }], gate: { result: 'manual-accepted' } },
  });
  assert.match(html, /Progression 1\/1 passed/);
  assert.match(html, /1\/1 acceptance criteria verified/);
  assert.match(html, /Manual verification completed; automated regression unavailable/);
  assert.doesNotMatch(html, /automated PASS/);
});

test('completion links to reports and omits the legacy verification details section', () => {
  const state = parseState(stateMarkdown({ fields: { status: 'Complete', phase: 'complete' }, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] }));
  const limitation = 'Review pending for ' + 'some/long/path.js; '.repeat(40);
  const html = renderStatus({ state, template: '{{STATUS_PANEL}}<hr>{{COMPLETION_DETAILS}}', logoBase64: '', summaryDetails: { limitations: [limitation] } });
  assert.ok(html.split('<hr>')[0].includes('…'));
  assert.ok(!html.split('<hr>')[0].includes(limitation));
  assert.equal(html.split('<hr>')[1], '');
  assert.match(html, /href="#artifacts">View reports/);
  assert.doesNotMatch(html, /completion-details|Verification details|Delivery status reflects/);
});

test('renders a fresh run with active Context Check and no timing paragraph', async (t) => {
  const state = stateMarkdown({
    fields: { current_activity: 'Checking project context.' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']],
  });
  const { html } = await renderFixture(t, state);

  assert.match(html, /phase-dot current spinning[^>]+context-check:/);
  assert.match(html, /phase-activity">Checking project context\.<\/p>/);
  assert.match(html, /<meta http-equiv="refresh" content="15">/);
  assert.doesNotMatch(html, /class="session-timing"/);
  assert.match(html, /\(first real timestamp\)/);
  assert.match(html, /future relative to this device/);
  assert.doesNotMatch(html, /Waiting on you:/);
  assert.match(html, /ticket-updates-off[^>]*>Ticket updates: Off<\/span>/);
  assert.doesNotMatch(html, /Known regressions|Decided findings|Unrelated test failures|Review decisions|<p>None<\/p>/);
});

test('hides controller retry markers while preserving outcome text and saved audit evidence', async (t) => {
  const hash = createHash('sha256').update('workflow event').digest('hex');
  const marker = `[workflow-event: review-1; sha256: ${hash}]`;
  const state = stateMarkdown({
    fields: { phase: 'final-sync' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'review', `Artifact checksum sha256: ${hash} [kept for review].`],
      ['2026-01-01T10:01:00Z', 'review', 'final-sync', `Review is <clean>. ${marker} Follow-up preserved.`],
    ],
  });
  const { directory, html } = await renderFixture(t, state);
  assert.doesNotMatch(html, /workflow-event:/);
  assert.match(html, /Review is &lt;clean&gt;\. Follow-up preserved\./);
  assert.ok(html.includes(`Artifact checksum sha256: ${hash} [kept for review].`));
  assert.match(html, /\(\+1m\)/);
  assert.equal(await readFile(artifactJoin(directory, 'DEMO-state.md'), 'utf8'), state);
  assert.ok(parseState(state).audit[1].outcome.includes(marker));
});

test('package build audit links the package without displaying its approval fingerprint', async (t) => {
  const pkg = { version: 1, ticket: 'DEMO' };
  const hash = createHash('sha256').update(JSON.stringify(pkg)).digest('hex');
  const reference = `make-it-work/DEMO/DEMO-final-package.md; sha256:${hash}`;
  const state = stateMarkdown({
    fields: { phase: 'final-approval', final_package_version: '1' },
    rows: [
      ['2026-01-01T10:00:00Z', 'review', 'final-approval', 'Review clean'],
      ['2026-01-01T10:01:00Z', 'final-approval', 'final-approval', `Result: Final approval package built.; evidence: ${reference}`],
      ['2026-01-01T10:02:00Z', 'final-approval', 'final-approval', `Result: Final approval package built.; evidence: ${reference} [audit-note: result; id: final-package:${hash}]`],
    ],
  });
  const { directory, html } = await renderFixture(t, state);
  assert.match(html, /Final package ready\. <span class="none">Original report unavailable<\/span>/);
  await writeFile(artifactJoin(directory, 'DEMO-final-package.md'), '# Final package\n');
  await writeFile(artifactJoin(directory, 'DEMO-final-package.json'), JSON.stringify(pkg));
  await generateDashboard(artifactJoin(directory, 'DEMO-state.md'));
  const linked = await readFile(artifactJoin(directory, 'DEMO-status.html'), 'utf8');
  assert.match(linked, /Final package ready\. <a href="DEMO-final-package\.md.preview.html"[^>]*>View package<\/a>/);
  assert.doesNotMatch(html, new RegExp(hash));
  assert.match(html, /\(\+1m\)/);
  const saved = await readFile(artifactJoin(directory, 'DEMO-state.md'), 'utf8');
  assert.equal(saved, state);
  assert.ok(parseState(saved).audit[1].outcome.includes(reference));
});

test('keeps refinement activity outside the connected timeline and above artifacts', async (t) => {
  const activity = ('Starting refinement — exploring the dashboard income-limit code, then resolving open questions. ' + 'Additional context. '.repeat(20)).trim();
  const { html } = await renderFixture(t, stateMarkdown({
    fields: { phase: 'close-the-gaps', autonomy: 'guided', current_activity: activity },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created'],
      ['2026-01-01T10:00:18Z', 'context-check', 'close-the-gaps', 'Context ready'],
    ],
  }));
  const timeline = html.slice(html.indexOf('<div class="phase-timeline">'), html.indexOf('<p class="timeline-scroll-hint">'));
  assert.doesNotMatch(timeline, /Starting refinement|phase-activity/);
  assert.match(timeline, /phase-dot passed[^>]+>✓<\/div>/);
  assert.match(timeline, /class="line line-green"/);
  assert.match(timeline, /phase-dot current spinning[^>]+close-the-gaps:/);
  assert.match(timeline, /phase-duration">18s<\/div>/);
  assert.match(html, /<section class="current-activity" aria-label="Current activity">\s*<strong>Refinement in progress<\/strong>/);
  assert.ok(html.indexOf('<section class="current-activity"') > html.indexOf('<p class="timeline-scroll-hint">'));
  assert.ok(html.indexOf('<section class="current-activity"') < html.indexOf('<h2>Artifacts</h2>'));
  assert.ok(html.includes(`<p class="phase-activity">${activity}</p>`));
  assert.equal(html.split(activity).length - 1, 1);
  assert.doesNotMatch(html, /activity-details|Activity details/);
  assert.match(html, /alt="InsideOut AI"/);
});

test('shows an honest fallback for active phases without a reported activity', async (t) => {
  for (const phase of ['context-check', 'close-the-gaps', 'plan', 'review', 'final-sync']) {
    const { html } = await renderFixture(t, stateMarkdown({
      fields: { phase, current_activity: 'none', current_activity_updated_at: '2026-01-01T10:00:00Z' },
      rows: [['2026-01-01T10:00:00Z', 'start', phase, 'Checkpoint']],
    }));
    assert.match(html, /<section class="current-activity"/);
    assert.match(html, /is in progress\. No activity details have been reported yet\./);
    assert.doesNotMatch(html, /Last updated:/);
  }
});

test('omits the activity row when paused, stopped, or complete', async (t) => {
  for (const status of ['Paused', 'Stopped', 'Complete']) {
    const phase = status === 'Complete' ? 'complete' : 'context-check';
    const { html } = await renderFixture(t, stateMarkdown({
      fields: { status, phase, current_activity: 'Stale activity.', current_activity_updated_at: '2026-01-01T10:00:00Z' },
      rows: [['2026-01-01T10:00:00Z', 'start', phase, 'Checkpoint']],
    }));
    assert.doesNotMatch(html, /<section class="current-activity"/);
    assert.doesNotMatch(html, /Stale activity\./);
    assert.doesNotMatch(html, /Last updated:/);
  }
});

test('activity timestamps are optional for legacy states and validated when present', async (t) => {
  const { html } = await renderFixture(t, stateMarkdown({
    fields: { current_activity: 'Drafting the plan.' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started']],
  }));
  assert.match(html, /Last updated: unavailable/);
  for (const timestamp of ['', 'yesterday', '2026-02-30T10:00:00Z', '<script>alert(1)</script>']) {
    assert.throws(() => parseState(stateMarkdown({ fields: { current_activity_updated_at: timestamp } })), /current_activity_updated_at/);
  }
});

test('dashboard checkpoint updates activity and its rendered snapshot together', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, stateMarkdown({
    fields: { current_activity: 'none' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']],
  }));

  const before = Date.now();
  const outputPath = await checkpointDashboard(statePath, { activity: 'Inspecting project context.' });
  const after = Date.now();
  const [state, html] = await Promise.all([readFile(statePath, 'utf8'), readFile(outputPath, 'utf8')]);
  assert.match(state, /^current_activity: Inspecting project context\.$/m);
  const timestamp = parseState(state).fields.current_activity_updated_at;
  assert.ok(Date.parse(timestamp) >= before && Date.parse(timestamp) <= after);
  assert.match(html, /phase-activity">Inspecting project context\.<\/p>/);
  assert.ok(html.includes(`Last updated: <time class="ts" datetime="${timestamp}" data-ts="${timestamp}">${timestamp}</time>`));
  assert.equal(parseState(state).audit.at(-1).outcome, 'Activity: Inspecting project context.');
  assert.equal(lastWorkRow(parseState(state).audit).number, 1);

  await checkpointDashboard(statePath, { activity: 'Inspecting project context.' });
  assert.equal(await readFile(statePath, 'utf8'), state);

  await checkpointDashboard(statePath);
  assert.equal(await readFile(statePath, 'utf8'), state);
  assert.equal(await readFile(outputPath, 'utf8'), html);

  await checkpointDashboard(statePath, { activity: 'none' });
  assert.equal(parseState(await readFile(statePath, 'utf8')).fields.current_activity_updated_at, 'none');
  const cleared = await readFile(outputPath, 'utf8');
  assert.match(cleared, /No activity details have been reported yet/);
  assert.match(cleared, /Inspecting project context/);
  assert.doesNotMatch(cleared, /Last updated:|audit-note:/);
});

test('retains a delegated-work description through refresh and decisions until the parent reports its result', async (t) => {
  const { directory, outputPath } = await renderFixture(t, stateMarkdown({
    fields: { phase: 'plan' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'plan', 'Planning started']],
  }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const activity = 'Refreshing the test strategy and test map in a background agent.';
  await checkpointDashboard(statePath, { activity });
  const timestamp = parseState(await readFile(statePath, 'utf8')).fields.current_activity_updated_at;
  await checkpointDecision(statePath, { id: 'waiting-mode', topic: 'Autonomy', choice: 'Keep autopilot', source: 'user', via: 'chat', scope: 'DEMO', resume: 'transparent' });
  await checkpointDashboard(statePath);
  const waiting = await readFile(outputPath, 'utf8');
  assert.ok(waiting.includes(activity));
  assert.ok(waiting.includes(`data-ts="${timestamp}"`));
  assert.equal(parseState(await readFile(statePath, 'utf8')).fields.current_activity_updated_at, timestamp);
  await checkpointDashboard(statePath, { activity: 'The test strategy is ready; drafting the implementation plan.' });
  const finished = await readFile(outputPath, 'utf8');
  assert.match(finished, /The test strategy is ready; drafting the implementation plan\./);
  assert.ok(!finished.includes(`<p class="phase-activity">${activity}</p>`));
  assert.ok(finished.includes(`<td>${activity}`));
});

test('activity audit survives a render failure and identical retry repairs without a duplicate', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, stateMarkdown({
    fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md', current_activity: 'Earlier activity.', current_activity_updated_at: '2026-01-01T10:00:00Z' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'execute', 'Execution started']],
  }));

  await assert.rejects(checkpointDashboard(statePath, { activity: 'Running a step.' }), /Could not read the plan required for timeline progress/);
  const saved = await readFile(statePath, 'utf8');
  assert.equal(parseState(saved).audit.at(-1).outcome, 'Activity: Running a step.');
  await writeFile(artifactJoin(directory, 'DEMO-plan.md'), planMarkdown());
  await checkpointDashboard(statePath, { activity: 'Running a step.' });
  assert.equal(await readFile(statePath, 'utf8'), saved);
});

test('informational results are idempotent, escape text, and never replace resume or approval evidence', async (t) => {
  const { directory, outputPath } = await renderFixture(t, stateMarkdown({
    fields: { phase: 'final-approval', final_package_version: '1' },
    rows: [['2026-01-01T10:00:00Z', 'final-sync', 'final-approval', 'Context synced']],
  }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const before = parseState(await readFile(statePath, 'utf8'));
  const input = { id: 'package-1', text: 'Built <package> | ready', reference: 'file.md \\ & evidence' };
  await checkpointResult(statePath, input);
  const saved = await readFile(statePath, 'utf8');
  await checkpointResult(statePath, input);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await assert.rejects(checkpointResult(statePath, { ...input, text: 'Different result' }), /different result/);
  await assert.rejects(checkpointResult(statePath, { ...input, reference: undefined }), /evidence reference/);
  const state = parseState(saved);
  assert.deepEqual(state.fields, before.fields);
  assert.equal(lastWorkRow(state.audit).number, 1);
  assert.equal(state.audit.at(-1).outcome, 'Result: Built <package> | ready; evidence: file.md \\ & evidence');
  const html = await readFile(outputPath, 'utf8');
  assert.match(html, /Built &lt;package&gt; \| ready/);
  assert.doesNotMatch(html, /audit-note:|package-1/);
});

test('audit results hide evidence hashes while retaining results, references and the original state', async (t) => {
  const { outputPath, directory } = await renderFixture(t, stateMarkdown({
    fields: { phase: 'final-approval', final_package_version: '1' },
    rows: [['2026-01-01T10:00:00Z', 'final-sync', 'final-approval', 'Context synced']],
  }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const hash = createHash('sha256').update('evidence digest').digest('hex');
  for (const [id, text, reference] of [
    ['readiness', 'Testing readiness complete. Baseline: pass.', `readiness.json; sha256:${hash}`],
    ['gate', 'Completion gate: PASS. 1 run; 2 unmapped.', `gate-1; manifest sha256:${hash}; result sha256:${hash}`],
    ['ledger', 'Verification ledger validated. Acceptance: 20 of 21 verified.', `verification.json; SHA-256: ${hash}`],
  ]) await checkpointResult(statePath, { id, text, reference });
  const before = await readFile(statePath, 'utf8');
  await generateDashboard(statePath);
  assert.equal(await readFile(statePath, 'utf8'), before);
  assert.ok(before.includes(hash));
  const html = await readFile(outputPath, 'utf8');
  assert.match(html, /Completion gate: PASS\. 1 run; 2 unmapped/);
  assert.match(html, /Acceptance: 20 of 21 verified/);
  assert.match(html, /readiness\.json|verification\.json/);
  assert.doesNotMatch(html, new RegExp(hash));
  assert.doesNotMatch(html, /manifest sha256|result sha256|SHA-256:/);
});

test('readiness results summarize the baseline and open reports without changing saved audit evidence', async t => {
  for (const prefix of ['', 'miw-']) {
    const report = `make-it-work/DEMO/${prefix}DEMO-testing-readiness.md`;
    const receipt = `make-it-work/DEMO/${prefix}DEMO-readiness-v1.json`;
    const hash = createHash('sha256').update('# Testing readiness\n\nBaseline passed.\n').digest('hex');
    const outcome = `Result: Testing readiness completed before planning. Baselines: app=pass.; evidence: ${receipt}; ${report}; sha256:${hash}`;
    const state = stateMarkdown({ fields: { phase: 'plan' }, rows: [
      ['2026-01-01T10:00:00Z', 'close-the-gaps', 'plan', 'Planning started'],
      ['2026-01-01T10:00:30Z', 'plan', 'plan', outcome],
    ] });
    const f = await renderFixture(t, state);
    await writeFile(artifactJoin(f.directory, `${prefix}DEMO-testing-readiness.md`), '# Testing readiness\n\nBaseline passed.\n');
    await generateDashboard(artifactJoin(f.directory, 'DEMO-state.md'));
    const html = await readFile(f.outputPath, 'utf8');
    assert.match(html, /<strong>Tests before changes passed\.<\/strong>/);
    assert.match(html, /Existing tests passed for app\./);
    assert.doesNotMatch(html, /Selected tests:|Check for existing failures before implementation/);
    assert.ok(html.includes(`href="${prefix}DEMO-testing-readiness.md.preview.html"`));
    assert.match(html, /<td colspan="2" title="Phase unchanged">Plan<\/td>/);
    assert.match(html, /<td>Refinement<\/td><td>Plan<\/td>/);
    assert.doesNotMatch(html, /Technical details|Open readiness record|Baselines:|; evidence:|make-it-work\/DEMO\/|readiness-v1\.json|sha256:/);
    assert.ok(!html.includes(hash));
    assert.equal(await readFile(artifactJoin(f.directory, 'DEMO-state.md'), 'utf8'), state);
  }
});

test('readiness summaries retain each repo failure, unrun baseline and manual policy in historical results', () => {
  const hash = 'a'.repeat(64);
  for (const baselines of ['api=pass, web=fail, jobs=not-run, docs=not-applicable', 'docs=not-applicable']) {
    const outcome = `Result: Testing readiness completed before planning. Baselines: ${baselines}.; evidence: make-it-work/DEMO/DEMO-readiness-v2.json; make-it-work/DEMO/DEMO-testing-readiness-v2.md; sha256:${hash}`;
    const state = parseState(stateMarkdown({ fields: { phase: 'plan', plan_version: '3' }, rows: [
      ['2026-01-01T10:00:00Z', 'plan', 'plan', outcome],
    ] }));
    const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
    assert.match(html, /href="DEMO-testing-readiness-v2.md"[^>]*>View test report/);
    assert.match(html, /Manual verification selected for docs; no automated tests were run\./);
    assert.doesNotMatch(html, /<strong>Tests before changes passed\.<\/strong>/);
    if (baselines.includes('fail')) {
      assert.match(html, /Existing tests passed for api\./);
      assert.match(html, /Existing tests failed for web\./);
      assert.match(html, /Existing tests were not run for jobs\./);
      assert.match(html, /Review the failures or missing checks before planning\./);
      assert.doesNotMatch(html, /Ready to create the implementation plan\./);
    }
  }
});

test('readiness rendering escapes repo names and leaves unknown or unsafe evidence as plain text', () => {
  const hash = 'a'.repeat(64);
  const outcome = (baseline, report = 'make-it-work/DEMO/DEMO-testing-readiness.md') =>
    `Result: Testing readiness completed before planning. Baselines: ${baseline}.; evidence: make-it-work/DEMO/DEMO-readiness-v1.json; ${report}; sha256:${hash}`;
  const outcomes = [outcome('<img src=x>=pass'), outcome('app=unknown'),
    outcome('app=pass', 'https://example.com/report.md'),
    outcome('app=pass', 'make-it-work/DEMO/../OTHER/report.md'),
    outcome('app=pass', 'make-it-work/DEMO/DEMO-testing-readiness-v2.md')];
  const state = parseState(stateMarkdown({ fields: { phase: 'plan' }, rows: outcomes.map((text, i) =>
    [`2026-01-01T10:0${i}:00Z`, 'plan', 'plan', text]) }));
  const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.match(html, /Existing tests passed for &lt;img src=x&gt;\./);
  assert.doesNotMatch(html, /<img|href="https:|href="[^\"]*\.\.\//);
  assert.equal((html.match(/View test report/g) ?? []).length, 1);
  assert.match(html, /app=unknown/);
});

test('completion audit summaries explain commands, skipped runs and unmatched checks without changing evidence', () => {
  const hash = 'a'.repeat(64);
  for (const [result, runs, skipped, unmapped, expected] of [
    ['PASS', 1, 0, 2, 'Completion tests passed. One test command ran; none were skipped. For 2 requested checks, we couldn’t confirm which tests to run.'],
    ['FAIL', 2, 1, 1, 'Completion tests failed. 2 test commands ran; 1 was skipped. For one requested check, we couldn’t confirm which tests to run.'],
    ['NO RESULT', 0, 2, 0, 'Completion tests have no overall result. No test commands ran; 2 were skipped.'],
    ['NO RESULT', 1, 1, 0, 'Completion tests have no overall result. One test command ran; 1 was skipped.'],
    ['PASS', 1, 0, 0, 'Completion tests passed. One test command ran; none were skipped.'],
  ]) {
    const outcome = noteCell({ kind: 'result', id: 'regression:gate-v1-1', text: `Completion gate: ${result}. ${runs} run(s); ${skipped} not run; ${unmapped} unmapped.`,
      reference: `regression gate-v1-1; manifest sha256:${hash}; result sha256:${hash}` });
    const state = parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'context-check', 'context-check', outcome]] }));
    const before = JSON.stringify(state);
    const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
    assert.ok(html.includes(expected), html);
    assert.doesNotMatch(html, /unmapped|run\(s\)|sha256:|gate-v1-1/);
    assert.equal(JSON.stringify(state), before);
  }
});

test('regression audits actual pass, failure and no-result without advancing the workflow', async (t) => {
  const { directory } = await renderFixture(t, stateMarkdown({
    fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md' },
    rows: [['2026-01-01T10:00:00Z', 'plan', 'execute', 'Execution started']],
  }), planMarkdown());
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const originalFields = parseState(await readFile(statePath, 'utf8')).fields;
  for (const [id, code, expected] of [['pass', '', 'PASS'], ['fail', 'process.exit(2)', 'FAIL'], ['missing', null, 'NO RESULT']]) {
    await runRegression({ version: 1, mode: 'tokens', runs: [{ repo: 'app', cwd: directory, scope: 'full', command: code === null ? null : { bin: process.execPath, args: ['-e', code] } }] }, { statePath, auditId: id });
    const state = parseState(await readFile(statePath, 'utf8'));
    assert.ok(state.audit.at(-1).outcome.startsWith(`Result: Completion gate: ${expected}.`));
    const html = await readFile(artifactJoin(directory, 'DEMO-status.html'), 'utf8');
    assert.ok(html.includes(code === null ? 'Completion tests have no overall result. No test commands ran; 1 was skipped.'
      : code ? 'Completion tests failed. One test command ran; none were skipped.' : 'Completion tests passed. One test command ran; none were skipped.'));
    assert.deepEqual(state.fields, originalFields);
    assert.equal(lastWorkRow(state.audit).number, 1);
  }
});

test('result history survives render failure and retry repairs it without another event', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const dashboardPath = artifactJoin(directory, 'DEMO-status.html');
  await writeFile(statePath, stateMarkdown({ fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md' },
    rows: [['2026-01-01T10:00:00Z', 'plan', 'execute', 'Execution started']] }));
  await writeFile(dashboardPath, 'Previous dashboard');
  const result = { id: 'gate-1', text: 'Completion gate: FAIL.', reference: 'gate evidence' };
  await assert.rejects(checkpointResult(statePath, result), /Could not read the plan/);
  const saved = await readFile(statePath, 'utf8');
  assert.equal(parseState(saved).audit.at(-1).note.kind, 'result');
  assert.equal(await readFile(dashboardPath, 'utf8'), 'Previous dashboard');
  await writeFile(artifactJoin(directory, 'DEMO-plan.md'), planMarkdown());
  await checkpointResult(statePath, result);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  assert.match(await readFile(dashboardPath, 'utf8'), /Completion gate: FAIL/);
});

test('regression CLI retains observed evidence when audit rendering fails, without rerunning for repair', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, stateMarkdown({ fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md' },
    rows: [['2026-01-01T10:00:00Z', 'plan', 'execute', 'Execution started']] }));
  await writeFile(artifactJoin(directory, 'DEMO-status.html'), 'Previous dashboard');
  const manifest = artifactJoin(directory, 'gate.json');
  await writeFile(manifest, JSON.stringify({ version: 1, mode: 'full', runs: [{ repo: 'app', cwd: directory, scope: 'full',
    command: { bin: process.execPath, args: ['-e', 'require("node:fs").appendFileSync("gate-ran", "once\\n")'] } }] }));
  assert.throws(() => execFileSync(process.execPath, [path.resolve('scripts/regression.mjs'), 'run', '--input', manifest,
    '--state', statePath, '--audit-id', 'gate-v1'], { stdio: 'pipe' }), (error) => {
    assert.equal(JSON.parse(error.stdout.toString()).overall, 'pass');
    assert.match(error.stderr.toString(), /Could not read the plan/);
    return true;
  });
  const saved = await readFile(statePath, 'utf8');
  assert.equal(parseState(saved).audit.at(-1).note.id, 'regression:gate-v1');
  await writeFile(artifactJoin(directory, 'DEMO-plan.md'), planMarkdown());
  await checkpointDashboard(statePath);
  assert.equal(await readFile(artifactJoin(directory, 'gate-ran'), 'utf8'), 'once\n');
  assert.equal(await readFile(statePath, 'utf8'), saved);
});

test('result notes neither create a legacy dashboard nor inflate feedback review counts', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, stateMarkdown({ fields: { status: 'Complete', phase: 'complete' },
    rows: [['2026-01-01T10:00:00Z', 'final-sync', 'complete', 'Review cycle 1 complete']] }));
  const before = inspectState(await readFile(statePath, 'utf8'));
  const result = await checkpointResult(statePath, { id: 'late-check', text: 'Review cycle 99 evidence checked.', reference: 'file.md' });
  assert.equal(result.dashboard, null);
  const after = inspectState(await readFile(statePath, 'utf8'));
  assert.equal(after.reviewCycles, before.reviewCycles);
  assert.deepEqual(after.events, before.events);
});

test('legacy saved mode IDs display current effective and queued mode names', async (t) => {
  for (const [autonomy, queued, label, queuedLabel] of [
    ['guided', 'autonomous', 'Step-by-step', 'Interactive'],
    ['autonomous', 'guided', 'Interactive', 'Step-by-step'],
    ['autopilot', 'guided', 'Autopilot', 'Step-by-step'],
  ]) {
    const state = stateMarkdown({ fields: { autonomy, queued_autonomy: queued }, rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Run created']] });
    const { html } = await renderFixture(t, state);
    assert.ok(html.includes(`Control: ${label} · ${queuedLabel} queued`));
    const { html: unqueued } = await renderFixture(t, state.replace(`queued_autonomy: ${queued}`, 'queued_autonomy: none'));
    assert.ok(unqueued.includes(`Control: ${label}</span>`));
    assert.match(unqueued, /Step-by-step: pauses/);
    assert.match(unqueued, /Interactive: asks every initial refinement question/);
    assert.equal(parseState(state).fields.autonomy, autonomy);
    assert.equal(parseState(state).fields.queued_autonomy, queued);
  }
});

test('accepts and describes fully autonomous autopilot runs', async (t) => {
  const state = stateMarkdown({
    fields: { autonomy: 'autopilot' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New autopilot run created']],
  });
  const { html } = await renderFixture(t, state);

  assert.match(html, /Control: Autopilot/);
  assert.match(html, /resolves every documented safe default without prompting/);
});
test('queued autonomy is optional for older runs and rejects invalid or completed-run queues', () => {
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Run created']];
  assert.equal(parseState(stateMarkdown({ rows })).fields.queued_autonomy, undefined);
  const fields = { autonomy: 'guided', queued_autonomy: 'autopilot' };
  assert.equal(parseState(stateMarkdown({ rows, fields })).fields.queued_autonomy, 'autopilot');
  assert.throws(() => parseState(stateMarkdown({ rows, fields: { ...fields, queued_autonomy: 'unknown' } })), /Unsupported queued autonomy/);
  assert.throws(() => parseState(stateMarkdown({ rows, fields: { ...fields, phase: 'complete', status: 'Complete' } })), /cannot retain queued autonomy/);
});

test('ticket permission badge is independent of autonomy and shows scoped consent without private payloads', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  let journal = initializePublication({ ticket: 'DEMO', workflow_start: DEFAULT_FIELDS.start_time }, {
    target: { tracker: 'ado', site: 'https://tracker.example.test', issue: 'DEMO <script>alert(1)</script>', url: 'https://tracker.example.test/DEMO' },
    original_description: 'PRIVATE ORIGINAL DESCRIPTION', mode: 'comments', allowed: ['comment'], artifact_comments: true,
    decision: { source: 'user', text: 'Autopilot + update ticket: publish the plan and summaries as comments.' },
  });
  const filename = `DEMO-ticket-publication-${journal.run_id}.json`;
  const journalPath = artifactJoin(directory, filename);
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']];
  const fields = { ticket_publication: `make-it-work/DEMO/${filename}` };
  await writeFile(journalPath, JSON.stringify(journal));
  for (const autonomy of ['autopilot', 'guided']) {
    await writeFile(statePath, stateMarkdown({ fields: { ...fields, autonomy }, rows }));
    const html = await readFile(await generateDashboard(statePath), 'utf8');
    assert.ok(html.includes(`Control: ${autonomy === 'guided' ? 'Step-by-step' : 'Autopilot'}</span>`));
    assert.match(html, /ticket-updates-allowed[^>]*>Ticket updates: Allowed<\/span>/);
    assert.match(html, /at https:\/\/tracker.example.test: comments\./);
    assert.match(html, /Artifact comments are allowed/);
    assert.match(html, /DEMO &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.doesNotMatch(html, /PRIVATE ORIGINAL DESCRIPTION|<script>alert\(1\)<\/script>/);
  }
  journal = updatePublication(journal, 'consent', { mode: 'local', decision: { source: 'user', text: 'Keep all further updates local' } }).journal;
  await writeFile(journalPath, JSON.stringify(journal));
  const revoked = await readFile(await generateDashboard(statePath), 'utf8');
  assert.match(revoked, /ticket-updates-off[^>]*>Ticket updates: Off<\/span>/);
  assert.match(revoked, /Control: Step-by-step<\/span>/);
});

test('Jira ticket link uses the bound journal even with ticket writes off and does not expose the description', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  for (const mode of ['local', 'comments']) {
    const journal = initializePublication({ ticket: 'DEMO', workflow_start: DEFAULT_FIELDS.start_time }, {
      target: { tracker: 'jira', site: 'https://tracker.example.test', issue: 'DEMO <script>label</script>', url: 'https://tracker.example.test/browse/DEMO?view=full&origin=dashboard' },
      original_description: 'PRIVATE TICKET DESCRIPTION', mode,
      decision: { source: 'user', text: 'Use the selected ticket update mode.' },
    });
    const filename = `DEMO-ticket-publication-${journal.run_id}.json`;
    await writeFile(artifactJoin(directory, filename), JSON.stringify(journal));
    const markdown = stateMarkdown({ fields: { ticket_publication: `make-it-work/DEMO/${filename}` },
      rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Run created']] });
    await writeFile(statePath, markdown);
    const html = await readFile(await generateDashboard(statePath), 'utf8');
    assert.match(html, /<p class="workflow-metadata"><span class="plugin-version">[^<]+<\/span> · <a class="jira-ticket" href="https:\/\/tracker\.example\.test\/browse\/DEMO\?view=full&amp;origin=dashboard" target="_blank" rel="noopener noreferrer">DEMO &lt;script&gt;label&lt;\/script&gt;<\/a>/);
    assert.match(html, mode === 'local' ? /Ticket updates: Off/ : /Ticket updates: Allowed/);
    assert.doesNotMatch(html, /Jira ticket:|PRIVATE TICKET DESCRIPTION|<script>label<\/script>/);
    assert.equal(await readFile(statePath, 'utf8'), markdown);
    assert.deepEqual(JSON.parse(await readFile(artifactJoin(directory, filename), 'utf8')), journal);
  }
});

test('ticket link is omitted for local requirements, unknown targets, other trackers and unsafe URLs', () => {
  const state = parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Run created']] }));
  const target = { tracker: 'jira', issue: 'DEMO', url: 'https://tracker.example.test/browse/DEMO' };
  for (const publication of [null, { status: 'off' }, { status: 'unknown', target },
    { status: 'off', target: { ...target, tracker: 'ado' } },
    ...['javascript:alert(1)', 'data:text/html,hello', '/browse/DEMO', 'https://user:secret@tracker.example.test/browse/DEMO'].map(url => ({ status: 'off', target: { ...target, url } }))]) {
    const html = renderStatus({ state, template: '{{WORKFLOW_HEADER}}', logoBase64: '', publication });
    assert.doesNotMatch(html, /class="jira-ticket"|href="(?:javascript:|data:|\/browse\/|https:\/\/user:secret@)/);
    assert.match(html, /<em>DEMO<\/em>/);
  }
});

test('unverifiable referenced permission shows Unknown without preventing dashboard rendering', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const filename = 'DEMO-ticket-publication-fixture.json';
  const journalPath = artifactJoin(directory, filename);
  await writeFile(statePath, stateMarkdown({
    fields: { ticket_publication: `make-it-work/DEMO/${filename}` },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']],
  }));
  const assertUnknown = async () => {
    const html = await readFile(await generateDashboard(statePath), 'utf8');
    assert.match(html, /ticket-updates-unknown[^>]*>Ticket updates: Unknown<\/span>/);
    assert.doesNotMatch(html, />Ticket updates: Allowed</);
    assert.doesNotMatch(html, /class="jira-ticket"/);
  };
  await assertUnknown(); // Missing journal.
  await writeFile(journalPath, '{invalid JSON');
  await assertUnknown();
  const anotherRun = initializePublication({ ticket: 'DEMO', workflow_start: '2026-01-02T10:00:00Z' }, {
    target: { tracker: 'jira', site: 'https://tracker.example.test', issue: 'DEMO', url: 'https://tracker.example.test/DEMO' },
    original_description: null, mode: 'updates', decision: { source: 'user', text: 'Allow updates for another run' },
  });
  anotherRun.run_id = 'fixture';
  await writeFile(journalPath, JSON.stringify(anotherRun));
  await assertUnknown();
  const outside = artifactJoin(path.dirname(directory), 'outside.json');
  await writeFile(outside, JSON.stringify({ ...anotherRun, workflow_start: DEFAULT_FIELDS.start_time }));
  await rm(journalPath);
  await symlink(outside, journalPath);
  await assertUnknown();
});

test('accepts new handoff-enabled runs and legacy runs without the field', () => {
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']];
  assert.equal(parseState(stateMarkdown({ rows })).fields.handoff_version, undefined);
  assert.equal(parseState(stateMarkdown({ fields: { handoff_version: '1' }, rows })).fields.handoff_version, '1');
  assert.throws(() => parseState(stateMarkdown({ fields: { handoff_version: '2' }, rows })), /Unsupported handoff_version/);
  assert.equal(parseState(stateMarkdown({ fields: { verification_version: '1' }, rows })).fields.verification_version, '1');
  assert.throws(() => parseState(stateMarkdown({ fields: { verification_version: '2' }, rows })), /Unsupported verification_version/);
  assert.equal(parseState(stateMarkdown({ fields: { plugin_version: '4.6.0' }, rows })).fields.plugin_version, '4.6.0');
  assert.throws(() => parseState(stateMarkdown({ fields: { plugin_version: 'latest' }, rows })), /Unsupported plugin_version/);
});

test('groups finalization for both legacy and package-enabled runs', async (t) => {
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']];
  const legacy = await renderFixture(t, stateMarkdown({ rows }));
  assert.doesNotMatch(legacy.html, /class="phase-label[^"]*">Final Approval/);
  const current = await renderFixture(t, stateMarkdown({ fields: { final_package_version: '1' }, rows }));
  assert.match(current.html, /class="phase-label[^"]*">Finalizing/);
  assert.equal((current.html.match(/phase-dot not-reached/g) ?? []).length, 5);
  assert.doesNotMatch(current.html, /phase-step optional-step/);
  assert.throws(() => parseState(stateMarkdown({ fields: { phase: 'final-approval' }, rows })), /requires final_package_version/);
});

test('renders pending offline refinement without activating a timeline dot', async (t) => {
  const state = stateMarkdown({
    fields: {
      status: 'Paused',
      phase: 'close-the-gaps',
      pause_reason: 'offline refinement pending',
    },
  });
  const { html } = await renderFixture(t, state);

  assert.equal((html.match(/phase-dot not-reached/g) ?? []).length, 6);
  assert.doesNotMatch(html, /phase-dot current/);
  assert.doesNotMatch(html, /<meta http-equiv="refresh"/);
  assert.match(html, /Waiting on you:<\/strong> offline refinement pending/);
});

test('renders a stopped active phase as failed and static', async (t) => {
  const state = stateMarkdown({
    fields: {
      status: 'Stopped',
      pause_reason: 'context is incomplete',
    },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Context check stopped']],
  });
  const { html } = await renderFixture(t, state);

  assert.match(html, /phase-dot failed[^>]+context-check:[^>]*>✗<\/div>/);
  assert.doesNotMatch(html, /phase-dot current/);
  assert.match(html, /Stopped:<\/strong> context is incomplete/);
  assert.match(html, /status-stopped">Stopped<\/div>/);
});

test('keeps completed stages minimal and retains approval details and fix history in the audit log', async (t) => {
  const approval = 'Spec approved by user (hash ef7df1c); description published to DEMO (spec key, receipt 402444)';
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created'],
    ['2026-01-01T10:01:00Z', 'context-check', 'close-the-gaps', 'Context ready'],
    ['2026-01-01T10:02:00Z', 'close-the-gaps', 'spec-approval', 'Spec ready'],
    ['2026-01-01T10:03:00Z', 'spec-approval', 'plan', approval],
    ['2026-01-01T10:04:00Z', 'plan', 'plan-approval', 'Plan ready'],
    ['2026-01-01T10:05:00Z', 'plan-approval', 'execute', 'Approved as-is'],
    ['2026-01-01T10:06:00Z', 'execute', 'review', 'Execution passed'],
    ['2026-01-01T10:07:00Z', 'review', 'fix-plan', 'Review requested fixes'],
    ['2026-01-01T10:08:00Z', 'fix-plan', 'fix-plan', 'Decision: Fix round 1: added 2 steps covering 1 finding'],
    ['2026-01-01T10:09:00Z', 'fix-plan', 'execute', 'Fix steps ready'],
    ['2026-01-01T10:10:00Z', 'execute', 'review', 'Fix execution passed'],
    ['2026-01-01T10:11:00Z', 'review', 'final-sync', 'Review clean'],
    ['2026-01-01T10:12:00Z', 'final-sync', 'complete', 'Run complete'],
  ];
  const state = stateMarkdown({
    fields: {
      status: 'Complete', phase: 'complete', autonomy: 'guided',
      final_package_version: '1',
      spec: 'make-it-work/DEMO/DEMO-spec.md', plan: 'make-it-work/DEMO/DEMO-plan.md',
      execute_report: 'make-it-work/DEMO/DEMO-execute.md', review: 'clean',
      execution: 'passed', review_cycle: '2', fix_cycle: '1',
      fix_plan_round_steps: '2', pause_reason: 'none',
    },
    rows,
  });
  const { html } = await renderSettledFixture(t, state, planMarkdown('Subagent-Driven', 4, 4));

  assert.equal((html.match(/class="phase-step(?: optional-step)?"/g) ?? []).length, 9);
  assert.equal((html.match(/Review<span class="phase-skill">\(review-the-code\)<\/span>/g) ?? []).length, 2);
  const completedStages = html.slice(html.indexOf('<div class="phase-timeline">'), html.indexOf('<div class="phase-step optional-step">'));
  assert.match(completedStages, /phase-mode">Session feedback saved/);
  assert.doesNotMatch(completedStages, /Spec approved by user|Approved as-is|Step 2 of 2 complete/);
  assert.ok(html.includes(approval));
  assert.match(html, /Fix round 1: added 2 steps covering 1 finding/);
  assert.match(completedStages, /phase-duration">2m<\/div>/);
  assert.match(html, /class="implementation-status complete"/);
  assert.match(html, /<dt>Time<\/dt><dd>Elapsed time \(includes waits and pauses\): 12m\./);
  assert.match(html, /class="phase-step optional-step"[\s\S]*class="phase-dot optional"[^>]+Optional delivery:/);
  assert.match(html, /class="phase-label">Deliver<\/div>[\s\S]*class="phase-mode">Optional<\/div>/);
  assert.doesNotMatch(html, /Optional next step:/);
  assert.match(html, /download>Download feedback file/);
  assert.doesNotMatch(html, /class="feedback-note"|implement-feedback\.md/);
  assert.match(html, /href="DEMO-final-package\.md" title="make-it-work\/DEMO\/DEMO-final-package\.md">Final package<\/a>/);
  assert.doesNotMatch(html, /spec\/plan\/execute\/review\/final package\/state\/dashboard/);
  assert.match(html, /Session timing: from row 1 through feedback finalization spans 12m/);
  assert.match(html, /href="DEMO-review\.md" title="make-it-work\/DEMO\/DEMO-review\.md">Review<\/a>/);
  assert.match(html, /phase-dot passed[^>]+complete:/);
  assert.doesNotMatch(html, /phase-dot current/);
});

test('marks legacy phase durations unavailable and escapes state-derived HTML', async (t) => {
  const state = stateMarkdown({
    fields: {
      phase: 'close-the-gaps', autonomy: 'guided', real_rows_from: '2',
      current_activity: '<script>alert("x")</script>',
    },
    regressions: ['Unsafe <b>markup</b>'],
    findings: ['A & B'],
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Legacy row'],
      ['2026-01-01T10:01:30Z', 'context-check', 'close-the-gaps', 'Contains \\| pipe & <tag>'],
    ],
  });
  const { html } = await renderFixture(t, state);

  assert.match(html, /phase-duration">—<\/div>/);
  assert.match(html, /phase-activity">&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;<\/p>/);
  assert.match(html, /Contains \| pipe &amp; &lt;tag&gt;/);
  assert.match(html, /Unsafe &lt;b&gt;markup&lt;\/b&gt;/);
  assert.match(html, /A &amp; B/);
  assert.match(html, /<h2>Unrelated test failures<\/h2>\s*<ul>/);
  assert.match(html, /<h2>Review decisions<\/h2>\s*<ul>/);
  assert.doesNotMatch(html, /<h2>Known regressions<\/h2>|<h2>Decided findings<\/h2>/);
  assert.match(html, /everything before row 2 happened before any real timestamp was captured/);
});

test('withholds durations when audit timestamps are later than the state checkpoint', async (t) => {
  const state = stateMarkdown({
    fields: { phase: 'review' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
      ['2026-01-01T10:01:00Z', 'context-check', 'execute', 'Execution started'],
      ['2099-01-01T10:00:00Z', 'execute', 'review', 'Execution done'],
    ],
  });
  const { html } = await renderFixture(t, state);

  assert.match(html, /Timing unavailable: audit row 3 is later than the state file/);
  assert.match(html, /timestamp later than state checkpoint/);
  assert.match(html, /phase-duration">—<\/div>/);
  assert.doesNotMatch(html, /Session timing: rows/);
});

test('rejects unsafe artifact paths', async (t) => {
  const markdown = stateMarkdown({
    fields: { spec: 'make-it-work/../secret.md' },
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']],
  });
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, markdown);
  await assert.rejects(generateDashboard(statePath), /must be under make-it-work\/DEMO\//);
});

test('rejects malformed timestamps and ticket filename mismatches', () => {
  const invalidTime = stateMarkdown({
    rows: [['not-a-time', 'start', 'context-check', 'New run created']],
  });
  assert.throws(() => parseState(invalidTime, '/tmp/DEMO-state.md'), /invalid ISO 8601 UTC timestamp/);

  const valid = stateMarkdown({
    rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']],
  });
  assert.throws(() => parseState(valid, '/tmp/OTHER-state.md'), /filename must match its ticket field/);
});

test('renderer failure preserves an existing dashboard', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const outputPath = artifactJoin(directory, 'DEMO-status.html');
  const state = stateMarkdown({
    fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created'],
      ['2026-01-01T10:01:00Z', 'context-check', 'execute', 'Reuse plan'],
    ],
  });
  await writeFile(statePath, state);
  await writeFile(outputPath, 'sentinel');

  await assert.rejects(generateDashboard(statePath), /Could not read the plan required/);
  assert.equal(await readFile(outputPath, 'utf8'), 'sentinel');
});

test('accepts and renders the scoped+full gate', async (t) => {
  const state = stateMarkdown({ fields: { gate: 'scoped+full' }, rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']] });
  assert.equal(parseState(state).fields.gate, 'scoped+full');
  const { html } = await renderFixture(t, state);
  assert.match(html, /DEMO/);
});

function completedState() {
  return stateMarkdown({
    fields: { status: 'Complete', phase: 'complete', autonomy: 'guided', final_package_version: '1', review: 'clean', execution: 'passed' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'final-sync', 'Syncing'],
      ['2026-01-01T10:01:00Z', 'final-sync', 'complete', 'Implementation complete'],
    ],
  });
}

async function deliveryFixture(t, { status, repos = {}, names = ['api'], legacy = false, error = null, readiness = null } = {}) {
  const rendered = await renderFixture(t, completedState());
  const plan = { version: 1, ticket: 'DEMO', repos: names.map((name) => ({ name, provider: 'github', owner: 'example', repo: name })) };
  const progress = { version: 1, plan_sha256: createHash('sha256').update(JSON.stringify(plan)).digest('hex'), repos,
    ...(readiness ? { readiness } : {}),
    ...(!legacy ? { status, error, started_at: '2026-01-01T10:02:00Z', updated_at: '2026-01-01T10:04:00Z',
      ...(['delivered', 'failed', 'partial'].includes(status) ? { completed_at: '2026-01-01T10:04:00Z' } : {}) } : {}) };
  await writeFile(artifactJoin(rendered.directory, 'DEMO-delivery-plan.json'), JSON.stringify(plan));
  await writeFile(artifactJoin(rendered.directory, 'DEMO-delivery-plan.md'), '# Delivery plan\n\nPublish the approved changes.');
  await writeFile(artifactJoin(rendered.directory, 'DEMO-delivery-progress.json'), JSON.stringify(progress));
  const statePath = artifactJoin(rendered.directory, 'DEMO-state.md');
  // Delivery follows the already-saved terminal feedback in these fixtures.
  await writeFeedback(statePath, { sessionReview: { version: 2, status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['Browser behavior unverified'] } });
  const receiptPath = artifactJoin(rendered.directory, 'feedback-finalized.json');
  const receipt = JSON.parse(await readFile(receiptPath, 'utf8'));
  receipt.finalizedAt = '2026-01-01T10:01:00Z';
  await writeFile(receiptPath, JSON.stringify(receipt));
  await generateDashboard(statePath);
  return { ...rendered, statePath, html: await readFile(rendered.outputPath, 'utf8') };
}

const deliveredRepo = (name = 'api') => ({ commit: 'a'.repeat(40), pushed: 'a'.repeat(40), pr: { url: `https://github.com/example/${name}/pull/1`, action: 'created' } });

test('completion links the delivery plan beside its status and omits the internal progress record', async () => {
  const template = await readFile(new URL('../assets/status-template.html', import.meta.url), 'utf8');
  const state = parseState(completedState());
  for (const status of [null, 'not-started', 'offered', 'declined', 'awaiting-approval', 'running', 'partial', 'failed', 'delivered', 'unknown']) {
    const delivery = status ? { status, repos: [] } : null;
    const html = renderStatus({ state, delivery, template, logoBase64: '' });
    const line = dashboardSection(html, 'status').match(/<dt>Delivery<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1];
    assert.ok(line, status);
    if (status && !['not-started', 'offered', 'declined'].includes(status)) {
      assert.match(line, /href="DEMO-delivery-plan.md">Delivery plan<\/a>/, status);
      assert.equal((html.match(/>Delivery plan<\/a>/g) ?? []).length, 1, status);
    } else assert.doesNotMatch(html, />Delivery plan<\/a>|>Progress record<\/a>/, status);
    assert.doesNotMatch(dashboardSection(html, 'artifacts'), /Delivery plan|Progress record/, status);
    assert.doesNotMatch(html, /href="[^"]*delivery-progress\.json|Progress record/, status);
  }
});

test('a pending delivery offer lists local blockers instead of the question, and keeps warnings beside it', async t => {
  const checked_at = '2026-01-01T10:03:00Z';
  const blocker = { repo: 'api', step: 'credentials', reason: 'set valid <TOKEN> outside chat.' };
  const warning = { repo: 'api', step: 'commit hook', reason: 'A pre-commit hook is installed.' };
  const blocked = await deliveryFixture(t, { status: 'offered', readiness: { ready: false, checked_at, blockers: [blocker], warnings: [warning], available_repos: [] } });
  const section = dashboardSection(blocked.html, 'repositories');
  assert.match(section, /aria-label="Delivery blockers"><strong class="pending-title">Delivery is not available yet<\/strong>/);
  assert.match(section, /<strong>api — credentials:<\/strong> set valid &lt;TOKEN&gt; outside chat\./);
  assert.match(section, /Delivery warnings<\/summary><ul><li><strong>api — commit hook:<\/strong> A pre-commit hook is installed\./);
  assert.doesNotMatch(section, /Delivery is waiting for your decision|View question/);
  assert.match(blocked.html, /Delivery is not available yet; see the blockers listed with the repositories/);
  assert.match(blocked.html, /phase-mode">Awaiting choice/, 'a blocked offer is still a pending offer');

  const warned = await deliveryFixture(t, { status: 'offered', readiness: { ready: true, checked_at, blockers: [], warnings: [warning] } });
  assert.match(warned.html, /Delivery is waiting for your decision<\/strong>/);
  assert.match(warned.html, /<strong>api — commit hook:<\/strong>/);
  assert.match(warned.html, /Delivery decision pending/);

  const partial = await deliveryFixture(t, { status: 'offered', names: ['api', 'web'], readiness: { ready: false, checked_at, blockers: [blocker], warnings: [], available_repos: ['web'] } });
  assert.match(partial.html, /Delivery is waiting for your decision<\/strong>/);
  assert.match(partial.html, /Blocked repositories<\/summary><ul><li><strong>api — credentials:<\/strong>/);
  assert.doesNotMatch(partial.html, /Delivery is not available yet/);

  // Readiness is shown for a pending offer only, and malformed records are ignored.
  const failed = await deliveryFixture(t, { status: 'failed', error: 'Stopped.', readiness: { ready: false, checked_at, blockers: [blocker], warnings: [] } });
  assert.doesNotMatch(failed.html, /Delivery is not available yet/);
  const malformed = await deliveryFixture(t, { status: 'offered', readiness: { ready: 'no', blockers: 'none' } });
  assert.match(malformed.html, /Delivery is waiting for your decision<\/strong>/);
});

test('completion keeps polling through delivery choice and approval without reopening implementation', async (t) => {
  const initial = await renderFixture(t, completedState());
  assert.match(initial.html, /<meta http-equiv="refresh"/);
  const awaiting = await deliveryFixture(t, { status: 'awaiting-approval' });
  assert.match(awaiting.html, /phase-mode">Awaiting approval/);
  assert.match(awaiting.html, /<meta http-equiv="refresh"/);
  assert.match(awaiting.html, /phase-dot passed[^>]+complete:/);
  const pending = dashboardSection(awaiting.html, 'repositories');
  assert.match(pending, /class="next-action pending-input" aria-label="Pending input"/);
  assert.match(pending, /<strong class="pending-title">Delivery is waiting for your approval<\/strong>/);
  assert.match(pending, /class="pending-reference" href="DEMO-delivery-plan.md.preview.html"[^>]*>Review delivery plan<\/a>/);
  assert.doesNotMatch(pending, /<h3>Delivery|Publication and merge readiness|Last recorded update/);
  assert.match(dashboardSection(awaiting.html, 'status'), /Implementation complete/);
  const offered = await deliveryFixture(t, { status: 'offered' });
  assert.match(offered.html, /<strong class="pending-title">Delivery is waiting for your decision<\/strong>/);
  assert.match(offered.html, /<summary>View question<\/summary>/);
  assert.doesNotMatch(offered.html, /Review delivery plan/);
  const running = await deliveryFixture(t, { status: 'running', repos: { api: { commit: 'a'.repeat(40) } } });
  assert.match(running.html, /phase-dot current spinning[^>]+Optional delivery: Running/);
  assert.match(running.html, /Not pushed/);
  assert.doesNotMatch(running.html, /Delivery is waiting for your|Review delivery plan/);
  assert.doesNotMatch(running.html, /Changes remain local and uncommitted/);
  assert.equal(withoutFeedbackNotes(await readFile(running.statePath, 'utf8')), completedState());
});

test('delivery identifies the remote repository separately from the checkout name and branch', () => {
  const name = 'meetings-filter-customer-status-hAbhpr';
  const plan = { version: 1, ticket: 'DEMO', repos: [{ name, provider: 'github', owner: 'example', repo: 'meetings', branch: 'feature/customer-status' }] };
  const delivery = summarizeDelivery({ ticket: 'DEMO', plan, progress: { version: 1, status: 'delivered', repos: { [name]: deliveredRepo('meetings') } } });
  const html = renderDeliveryDetails(delivery);
  assert.match(html, /<th>Repository<\/th>/);
  assert.match(html, /<td>example\/meetings<br>Branch: feature\/customer-status<\/td>/);
  assert.doesNotMatch(html, /meetings-filter-customer-status-hAbhpr/);
  assert.equal(delivery.repos[0].name, name, 'checkout identifier remains intact for receipt matching');
});

test('delivered dashboard links the commit and PR from the completion summary and omits the delivery panel', async (t) => {
  const { html, statePath } = await deliveryFixture(t, { status: 'delivered', repos: { api: deliveredRepo() } });
  assert.match(html, /phase-dot passed[^>]+Optional delivery: Delivered/);
  assert.match(html, /Changes committed and pushed; pull requests opened or updated/);
  const deliveryLine = dashboardSection(html, 'status').match(/<dt>Delivery<\/dt><dd>([\s\S]*?)<\/dd>/)?.[1];
  assert.ok(deliveryLine);
  assert.match(deliveryLine, /href="DEMO-delivery-plan.md.preview.html"[^>]*>Delivery plan<\/a>/);
  assert.doesNotMatch(html, /href="[^"]*delivery-progress\.json|Progress record/);
  assert.doesNotMatch(dashboardSection(html, 'artifacts'), /Delivery plan|Progress record/);
  assert.match(deliveryLine, /href="https:\/\/github.com\/example\/api\/commit\/a{40}"[^>]*>example\/api commit<\/a>/);
  assert.match(deliveryLine, /href="https:\/\/github.com\/example\/api\/pull\/1"[^>]*>example\/api PR<\/a>/);
  assert.doesNotMatch(html, /aria-label="Delivery progress"|Last recorded update|Publication and merge readiness/);
  assert.match(html, /Elapsed time \(includes waits and pauses\): 1m\./);
  assert.match(html, /phase-mode">Delivered<\/div>[\s\S]*phase-duration">2m/);
  assert.doesNotMatch(html, /http-equiv="refresh"|Changes remain local and uncommitted/);
  assert.doesNotMatch(html, /Delivery is waiting for your|Review delivery plan/);
  assert.equal(withoutFeedbackNotes(await readFile(statePath, 'utf8')), completedState());
});

test('delivered dashboard only shows observed checks in the panel when there is a delivery issue', () => {
  const state = parseState(completedState());
  const repo = { name: 'api', pr: 'https://github.com/example/api/pull/1', pushed: true };
  const observed_at = '2026-01-01T10:04:00Z';
  const render = (ci, mergeability) => renderStatus({
    state, delivery: { status: 'delivered', repos: [{ ...repo, observations: { post_pr: { observed_at, ci, mergeability } } }] },
    template: '{{STATUS_BANNER}}{{DELIVERY_STATUS}}', logoBase64: '',
  });
  assert.doesNotMatch(render({ status: 'passing' }, { status: 'mergeable' }), /aria-label="Delivery progress"/);
  assert.doesNotMatch(render({ status: 'none reported' }, { status: 'blocked', provider_state: 'DRAFT' }), /aria-label="Delivery progress"/);
  const blocked = render({ status: 'passing' }, { status: 'conflicting' });
  assert.match(blocked, /<h3>Delivery needs attention<\/h3>/);
  assert.match(blocked, /<td>passing<br>Last checked: 2026-01-01T10:04:00Z<\/td><td>conflicting<br>Last checked: 2026-01-01T10:04:00Z<\/td>/);
  assert.doesNotMatch(blocked, /Last recorded update|Publication and merge readiness/);
  assert.match(render({ status: 'failing' }, { status: 'mergeable' }), /aria-label="Delivery progress"/);
});

test('partial multi-repo delivery retains completed results and the failed repo instead of a false complete', async (t) => {
  const { html } = await deliveryFixture(t, { status: 'partial', names: ['api', 'ui'],
    repos: { api: deliveredRepo(), ui: { commit: 'b'.repeat(40), pushed: 'b'.repeat(40) } }, error: 'PR creation failed for ui' });
  assert.match(html, /phase-mode">Partially delivered/);
  assert.match(html, /PR creation failed for ui/);
  assert.match(html, /<td>example\/ui<\/td>[\s\S]*<td>Pushed<\/td><td>Not created/);
  assert.match(html, /href="https:\/\/github.com\/example\/api\/pull\/1"/);
  assert.doesNotMatch(html, /http-equiv="refresh"|Changes remain local and uncommitted/);
  const failed = await deliveryFixture(t, { status: 'failed', error: 'Missing delivery credentials' });
  assert.match(failed.html, /Delivery failed/);
  assert.match(failed.html, /phase-mode">Failed/);
});

test('legacy journals are inferred using every planned repo and invalid records never claim delivery', async (t) => {
  const complete = await deliveryFixture(t, { legacy: true, repos: { api: deliveredRepo() } });
  assert.match(complete.html, /phase-mode">Delivered/);
  const partial = await deliveryFixture(t, { legacy: true, names: ['api', 'ui'], repos: { api: deliveredRepo() } });
  assert.match(partial.html, /phase-mode">Partially delivered/);
  const invalid = await deliveryFixture(t, { status: 'delivered', repos: {} });
  assert.match(invalid.html, /Status unavailable/);
  assert.doesNotMatch(invalid.html, /Changes committed and pushed/);
});

test('declining delivery stops refresh; delivery strings and external links are escaped', async (t) => {
  const declined = await deliveryFixture(t, { status: 'declined' });
  assert.match(declined.html, /phase-mode">Not requested/);
  assert.doesNotMatch(declined.html, /http-equiv="refresh"/);
  assert.doesNotMatch(declined.html, /Delivery is waiting for your|Review delivery plan/);
  const escaped = await deliveryFixture(t, { status: 'partial', names: ['<script>'],
    repos: { '<script>': { commit: 'c'.repeat(40), pr: { id: 3, url: 'javascript:alert(1)' } } }, error: '<img src=x onerror=alert(1)>' });
  assert.match(escaped.html, /&lt;script&gt;/);
  assert.match(escaped.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
  assert.match(escaped.html, /Created \(link unavailable\)/);
  assert.doesNotMatch(escaped.html, /href="javascript:|<img src=x/);
});

const USER_DECISION = {
  id: 'publication-consent-2', topic: 'Ticket publication', source: 'user', via: 'question',
  choice: 'Comments and attachments only', scope: 'DEMO at example.atlassian.net, current run; description excluded',
  reference: 'publication journal, consent revision 2', resume: 'transparent',
};

test('decision checkpoints retain fields, capture host time, and render safely', async (t) => {
  const original = stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run']] });
  const { directory, outputPath } = await renderFixture(t, original);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const input = { ...USER_DECISION, choice: 'Use <script> | C:\\drafts & &#124;', reason: 'Review before sending' };
  const before = Date.now();
  const result = await checkpointDecision(statePath, input);
  const state = parseState(await readFile(statePath, 'utf8'));
  const last = state.audit.at(-1);
  assert.deepEqual(state.fields, parseState(original).fields);
  assert.equal(last.from, 'context-check');
  assert.equal(last.to, 'context-check');
  assert.equal(last.decision.id, input.id);
  assert.ok(last.epoch >= before && last.epoch <= Date.now());
  assert.ok(last.outcome.includes(input.choice));
  assert.ok(last.outcome.includes(input.scope));
  assert.ok(last.outcome.includes('source: user; via: question'));
  assert.equal(result.dashboard, outputPath);
  const html = await readFile(outputPath, 'utf8');
  assert.ok(html.includes('Use &lt;script&gt; | C:\\drafts &amp; &amp;#124;'));
  assert.doesNotMatch(html, /<script> \||decision-id:/);
  assert.ok(html.includes('Review before sending'));
  assert.ok(html.includes(input.scope));
  assert.doesNotMatch(html, /source: user|via: question|reference: publication journal/);
});

test('delivery audit rows hide full and shortened reference hashes while preserving exact approval scope in state', async (t) => {
  const original = stateMarkdown({ fields: { phase: 'complete', status: 'Complete', autonomy: 'autopilot' },
    rows: [['2026-01-01T10:00:00Z', 'final-sync', 'complete', 'Implementation complete.']] });
  const { directory, outputPath } = await renderFixture(t, original);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const hash = createHash('sha256').update('approved delivery plan').digest('hex');
  const preparation = { id: 'delivery-prepare', topic: 'Delivery preparation', choice: 'Prepare delivery', source: 'user', via: 'question',
    scope: 'DEMO completed run, preparation only; exact-plan approval still required', reference: `final package sha256 ${hash.slice(0, 8)}`, resume: 'transparent' };
  const approval = { id: 'delivery-approve', topic: 'Delivery exact-plan approval', choice: 'Deliver this exact plan', source: 'user', via: 'question',
    scope: 'app: commit, push premium-badge-dashboard to origin; create/update PR against main', reference: `delivery plan sha256 ${hash}`, resume: 'transparent' };
  await checkpointDecision(statePath, preparation); await checkpointDecision(statePath, approval);
  const saved = await readFile(statePath, 'utf8');
  const html = await readFile(outputPath, 'utf8');
  assert.ok(html.includes(`Delivery preparation requested — ${preparation.scope}`));
  assert.ok(html.includes(`Delivery approved — ${approval.scope}`));
  assert.doesNotMatch(html, /source:|via:|reference:|sha-?256|decision-id:/i);
  assert.ok(!html.includes(hash)); assert.ok(!html.includes(hash.slice(0, 8)));
  const state = parseState(saved);
  assert.ok(state.audit[1].outcome.includes(preparation.reference));
  assert.ok(state.audit[2].outcome.includes(approval.reference));
  assert.ok(state.audit[2].outcome.includes('source: user; via: question'));
  const rerendered = await generateDashboard(statePath);
  assert.equal(rerendered, outputPath); assert.equal(await readFile(statePath, 'utf8'), saved);
});

test('readable automatic decisions retain their attribution, restrictions and reason', async (t) => {
  const { directory, outputPath } = await renderFixture(t, stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Run created']] }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  for (const source of ['autopilot', 'policy']) await checkpointDecision(statePath, {
    id: `mode-${source}`, topic: 'Execution mode', choice: 'Sequential', source, via: 'policy',
    scope: 'DEMO; implementation only; delivery approval required separately', reason: 'Dependent steps must stay ordered',
  });
  const html = await readFile(outputPath, 'utf8');
  assert.match(html, /Sequential \(Autopilot default\)/); assert.match(html, /Sequential \(Policy default\)/);
  assert.ok(html.includes('DEMO; implementation only; delivery approval required separately'));
  assert.ok(html.includes('Dependent steps must stay ordered'));
  assert.doesNotMatch(html, /source:|via:|scope:|reference:|reason:/);
});

test('decision IDs make retries idempotent and changed decisions append history', async (t) => {
  const { directory } = await renderFixture(t, stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run']] }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await checkpointDecision(statePath, USER_DECISION);
  const saved = await readFile(statePath, 'utf8');
  await checkpointDecision(statePath, USER_DECISION);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await assert.rejects(checkpointDecision(statePath, { ...USER_DECISION, choice: 'Allow description edits' }), /already records a different decision/);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  await checkpointDecision(statePath, { ...USER_DECISION, id: 'publication-consent-3', choice: 'Keep everything local', scope: 'DEMO, current run; no tracker writes', via: 'chat' });
  const state = parseState(await readFile(statePath, 'utf8'));
  assert.equal(state.audit.length, 3);
  assert.ok(state.audit[1].outcome.includes('Comments and attachments only'));
  assert.ok(state.audit[2].outcome.includes('Keep everything local'));
});

test('decision checkpoints do not backfill a missing dashboard or overwrite following sections', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const notes = '\n## Additional notes\n\nUser-authored text.\n';
  await writeFile(statePath, stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run']] }) + notes);
  const result = await checkpointDecision(statePath, USER_DECISION);
  assert.equal(result.dashboard, null);
  assert.ok((await readFile(statePath, 'utf8')).endsWith(notes));
  assert.equal(parseState(await readFile(statePath, 'utf8')).audit.length, 2);
  await assert.rejects(readFile(artifactJoin(directory, 'DEMO-status.html')), { code: 'ENOENT' });
});

test('render failure preserves decision evidence and retry repairs the dashboard once', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const outputPath = artifactJoin(directory, 'DEMO-status.html');
  await writeFile(statePath, stateMarkdown({ fields: { phase: 'execute', plan: 'make-it-work/DEMO/DEMO-plan.md' }, rows: [['2026-01-01T10:00:00Z', 'plan', 'execute', 'Plan accepted']] }));
  await writeFile(outputPath, 'Existing dashboard');
  await assert.rejects(checkpointDecision(statePath, USER_DECISION), /Could not read the plan required for timeline progress/);
  assert.equal(parseState(await readFile(statePath, 'utf8')).audit.length, 2);
  assert.equal(await readFile(outputPath, 'utf8'), 'Existing dashboard');
  await writeFile(artifactJoin(directory, 'DEMO-plan.md'), planMarkdown());
  await checkpointDecision(statePath, USER_DECISION);
  assert.equal(parseState(await readFile(statePath, 'utf8')).audit.length, 2);
  assert.ok((await readFile(outputPath, 'utf8')).includes('Comments and attachments only'));
});

test('resume distinguishes transparent decisions from interrupted in-phase choices and transitions', async (t) => {
  const { directory } = await renderFixture(t, stateMarkdown({ fields: { phase: 'plan' }, rows: [['2026-01-01T10:00:00Z', 'context-check', 'plan', 'Ready to plan']] }));
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await checkpointDecision(statePath, USER_DECISION);
  let state = parseState(await readFile(statePath, 'utf8'));
  assert.equal(lastWorkRow(state.audit).number, 1);
  await checkpointDecision(statePath, { id: 'test-policy-1', topic: 'Verification', source: 'user', via: 'chat', choice: 'Manual', scope: 'DEMO, repo A' });
  await checkpointDecision(statePath, { ...USER_DECISION, id: 'publication-consent-3', choice: 'Keep local' });
  state = parseState(await readFile(statePath, 'utf8'));
  assert.equal(lastWorkRow(state.audit).number, 3);
  assert.equal(lastWorkRow(state.audit).decision.resume, 'in-phase');
  const transition = { from: 'plan', to: 'execute', outcome: 'Decision: Plan approved' };
  const legacy = { from: 'execute', to: 'execute', outcome: 'Decision: Autonomy changed autopilot -> guided' };
  const publication = { ...legacy, outcome: 'Decision: Ticket publication permission revoked' };
  assert.equal(lastWorkRow([transition, legacy, publication]), transition);
  const executionMode = { ...legacy, outcome: 'Decision: Execution mode Inline' };
  assert.equal(lastWorkRow([transition, executionMode, publication]), executionMode);
  assert.equal(lastWorkRow([]), null);
});

test('post-completion delivery decisions preserve implementation timing and feedback counts', async (t) => {
  const original = stateMarkdown({ fields: { status: 'Complete', phase: 'complete' }, rows: [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run'],
    ['2026-01-01T10:05:00Z', 'execute', 'review', 'Review cycle 1'],
    ['2026-01-01T10:10:00Z', 'final-sync', 'complete', 'Complete'],
  ] });
  const { directory, html: before } = await renderSettledFixture(t, original);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await checkpointDecision(statePath, { ...USER_DECISION, id: 'delivery-plan-abc', topic: 'Delivery approval', choice: 'Deliver this exact plan after Review cycle 7', reference: 'delivery plan hash abc' });
  const after = await readFile(artifactJoin(directory, 'DEMO-status.html'), 'utf8');
  assert.equal(after.match(/<p class="session-timing">.*?<\/p>/)[0], before.match(/<p class="session-timing">.*?<\/p>/)[0]);
  assert.ok(after.includes('Elapsed time (includes waits and pauses): 10m.'));
  assert.ok(after.includes('Deliver this exact plan after Review cycle 7'));
  const markdown = await readFile(statePath, 'utf8');
  const state = parseState(markdown);
  assert.deepEqual(state.fields, parseState(original).fields);
  const feedback = inspectState(markdown);
  assert.equal(feedback.reviewCycles, 1);
  assert.equal(feedback.fixRounds, 0);
  assert.equal(feedback.replans, 0);
  assert.equal(lastWorkRow(state.audit).to, 'complete');
});

test('invalid decision inputs cannot alter state or imply a user approval', async (t) => {
  const original = stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run']] });
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, original);
  for (const changes of [{ id: '../other' }, { source: 'user', via: 'policy' }, { source: 'autopilot', via: 'question' }, { choice: 'yes\n| forged row |' }, { source: 'default' }, { resume: 'skip' }, { scope: '' }, { time: '2020-01-01' }]) {
    await assert.rejects(checkpointDecision(statePath, { ...USER_DECISION, ...changes }));
    assert.equal(await readFile(statePath, 'utf8'), original);
  }
  await checkpointDecision(statePath, { ...USER_DECISION, source: 'autopilot', via: 'policy', choice: 'Keep local by default' });
  const state = parseState(await readFile(statePath, 'utf8'));
  assert.ok(state.audit.at(-1).outcome.includes('source: autopilot; via: policy'));
});

test('decision and resume CLI commands handle JSON input files and preserve read-only resume', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  const inputPath = artifactJoin(directory, 'decision input.json');
  await writeFile(statePath, stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run']] }));
  await writeFile(inputPath, JSON.stringify(USER_DECISION));
  const script = fileURLToPath(new URL('./dashboard-checkpoint.mjs', import.meta.url));
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [script, ...args], { encoding: 'utf8' }));
  assert.deepEqual(run('decision', '--state', statePath, '--input', inputPath), { row: 2, dashboard: null });
  const saved = await readFile(statePath, 'utf8');
  assert.equal(run('resume', '--state', statePath).last_work_row.number, 1);
  assert.equal(await readFile(statePath, 'utf8'), saved);
  assert.deepEqual(run('decision', '--state', statePath, '--input', inputPath), { row: 2, dashboard: null });
  assert.equal(await readFile(statePath, 'utf8'), saved);
});

test('post-completion decisions cannot create implementation timing for a legacy run', async (t) => {
  const { directory, html: before } = await renderFixture(t, stateMarkdown({
    fields: { status: 'Complete', phase: 'complete', start_time: 'none', real_rows_from: '3' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Legacy start'],
      ['2026-01-01T10:00:00Z', 'final-sync', 'complete', 'Legacy complete'],
    ],
  }));
  await checkpointDecision(artifactJoin(directory, 'DEMO-state.md'), USER_DECISION);
  const after = await readFile(artifactJoin(directory, 'DEMO-status.html'), 'utf8');
  assert.ok(before.includes('Elapsed: unknown'));
  assert.ok(after.includes('Elapsed: unknown'));
  assert.doesNotMatch(after, /Session timing: rows/);
});

const ADAPTIVE_FIELDS = {
  adaptive_version: '1', risk: 'low', mode: 'lightweight', mode_source: 'assessed',
  risk_rationale: 'Single-file <copy> change', escalations: '0', implementation_report: 'none',
};

function timelineHtml(html) {
  return html.slice(html.indexOf('<div class="phase-timeline">'), html.indexOf('<p class="timeline-scroll-hint">'));
}

function timelineLabels(html) {
  return [...timelineHtml(html).matchAll(/class="phase-label[^"]*">([^<]+)/g)].map((match) => match[1]);
}

test('lightweight run skips Plan and Execute and adds Fix (Lightweight) re-entries', async (t) => {
  const { html } = await renderFixture(t, stateMarkdown({
    fields: {
      ...ADAPTIVE_FIELDS, phase: 'lightweight', autonomy: 'autonomous', spec: 'make-it-work/DEMO/DEMO-spec.md',
      implementation_report: 'make-it-work/DEMO/DEMO-lightweight.md', review: 'fix-required', review_cycle: '1', fix_cycle: '1',
      current_activity: 'Fixing review findings.',
    },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created'],
      ['2026-01-01T10:01:00Z', 'context-check', 'close-the-gaps', 'Context ready'],
      ['2026-01-01T10:02:00Z', 'close-the-gaps', 'lightweight', 'Spec saved; Low risk → Lightweight'],
      ['2026-01-01T10:05:00Z', 'lightweight', 'review', 'Implemented'],
      ['2026-01-01T10:06:00Z', 'review', 'lightweight', 'Review requested fixes'],
    ],
  }));
  const timeline = timelineHtml(html);
  assert.deepEqual(timelineLabels(html), ['Context Check', 'Refinement', 'Plan', 'Execute', 'Implement (Lightweight)', 'Review', 'Fix (Lightweight)', 'Finalizing']);
  assert.equal((timeline.match(/phase-dot skipped" title="[a-z]+: Skipped \(Lightweight\)/g) ?? []).length, 2);
  assert.match(timeline, /phase-dot passed[^>]+lightweight: a fresh subagent implements the approved spec/);
  assert.match(timeline, /phase-dot current spinning[^>]+lightweight: a fresh subagent fixes the review findings/);
  assert.match(timeline, /phase-duration">3m<\/div>[\s\S]*phase-duration">1m<\/div>/);
  assert.match(html, /<strong>Fix \(Lightweight\) in progress<\/strong>/);
  const artifacts = html.slice(html.indexOf('<div class="artifact-grid">'), html.indexOf('<h2>Audit log</h2>'));
  assert.deepEqual([...artifacts.matchAll(/<div class="label">(.*?)<\/div>/g)].map((match) => match[1].replace(/<[^>]+>/g, '')),
    ['Spec', 'Lightweight report', 'Review', 'Final package']);
  assert.doesNotMatch(artifacts, /Skipped/);
  assert.match(artifacts, /href="DEMO-lightweight\.md"[^>]*>Lightweight report<\/a>/);
  assert.doesNotMatch(artifacts.replace(/<[^>]+>/g, ''), /\.md/);
});

test('escalation from review inserts Plan and Execute after the active slot in order', async (t) => {
  const { html } = await renderFixture(t, stateMarkdown({
    fields: {
      ...ADAPTIVE_FIELDS, mode: 'tdd', escalations: '1', phase: 'review', autonomy: 'autonomous',
      plan: 'make-it-work/DEMO/DEMO-plan.md', implementation_report: 'make-it-work/DEMO/DEMO-lightweight.md',
      execute_report: 'make-it-work/DEMO/DEMO-execute.md', execution: 'passed', review_cycle: '1',
    },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created'],
      ['2026-01-01T10:01:00Z', 'context-check', 'close-the-gaps', 'Context ready'],
      ['2026-01-01T10:02:00Z', 'close-the-gaps', 'lightweight', 'Low risk → Lightweight'],
      ['2026-01-01T10:04:00Z', 'lightweight', 'review', 'Implemented'],
      ['2026-01-01T10:05:00Z', 'review', 'plan', `Escalation: review found <auth> changes [workflow-event: escalate-1; sha256: ${'a'.repeat(64)}]`],
      ['2026-01-01T10:07:00Z', 'plan', 'plan-approval', 'Plan ready'],
      ['2026-01-01T10:08:00Z', 'plan-approval', 'execute', 'Plan approved'],
      ['2026-01-01T10:12:00Z', 'execute', 'review', 'Execution passed'],
    ],
  }));
  const timeline = timelineHtml(html);
  assert.deepEqual(timelineLabels(html), ['Context Check', 'Refinement', 'Plan', 'Execute', 'Implement (Lightweight)', 'Review', 'Plan', 'Execute', 'Review', 'Finalizing']);
  assert.equal((timeline.match(/phase-dot skipped/g) ?? []).length, 2);
  assert.match(timeline, /phase-dot passed" title="plan: Escalated: review found &lt;auth&gt; changes — [^"]+">✓[\s\S]*?Escalated to TDD/);
  assert.doesNotMatch(html, /workflow-event:|sha256:/);
  const durations = [...timeline.matchAll(/phase-duration">([^<]+)</g)].map((match) => match[1]);
  assert.deepEqual(durations, ['1m', '1m', '2m', '1m', '3m', '4m']);
  assert.match(timeline, /phase-dot current spinning[^>]+review:/);
  assert.match(html, /Approach: TDD<\/span>.*Initial risk: Low/);
  assert.doesNotMatch(html, /Cycle counters|Review cycles:|Fix cycles:|Replans used:|Escalations:/);
  assert.match(html, /href="DEMO-lightweight\.md"[^>]*>Lightweight report<\/a>/);
  assert.match(html, /href="DEMO-plan\.md"[^>]*>Plan<\/a>/);
  assert.match(html, /href="DEMO-execute\.md"[^>]*>Execute<\/a>/);
});

test('escalation from a stopped lightweight phase keeps baseline Review after the new slots', async (t) => {
  const { html } = await renderFixture(t, stateMarkdown({
    fields: { ...ADAPTIVE_FIELDS, mode: 'tdd', escalations: '1', phase: 'plan', autonomy: 'autonomous' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'close-the-gaps', 'Started'],
      ['2026-01-01T10:02:00Z', 'close-the-gaps', 'lightweight', 'Low risk → Lightweight'],
      ['2026-01-01T10:04:00Z', 'lightweight', 'plan', 'Escalation: implementation touched shared schema'],
    ],
  }));
  assert.deepEqual(timelineLabels(html), ['Context Check', 'Refinement', 'Plan', 'Execute', 'Implement (Lightweight)', 'Plan', 'Review', 'Finalizing']);
  assert.match(timelineHtml(html), /phase-dot current spinning" title="plan: Escalated: implementation touched shared schema/);
});

test('mode pill appears only for adaptive runs and cycle counters stay out of the dashboard', async (t) => {
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']];
  const legacy = await renderFixture(t, stateMarkdown({ rows }));
  assert.doesNotMatch(legacy.html, /mode-pill|Approach: |Escalations|phase-dot skipped|Lightweight report/);
  assert.match(legacy.html, /<div class="label">Plan<\/div><span class="none">Not yet created<\/span>/);
  assert.match(legacy.html, /<div class="label">Execute<\/div><span class="none">Not yet created<\/span>/);
  assert.deepEqual(timelineLabels(legacy.html), ['Context Check', 'Refinement', 'Plan', 'Execute', 'Review', 'Finalizing']);

  const pending = await renderFixture(t, stateMarkdown({ fields: { ...ADAPTIVE_FIELDS, risk: 'none', mode: 'none', mode_source: 'none', risk_rationale: 'none' }, rows }));
  assert.match(pending.html, /Approach: Not yet assessed/);
  assert.doesNotMatch(pending.html, /phase-dot skipped/);

  const lightweight = await renderFixture(t, stateMarkdown({ fields: ADAPTIVE_FIELDS, rows }));
  assert.match(lightweight.html, /class="pill mode-pill mode-lightweight" title="[^"]+">Approach: Lightweight<\/span>/);

  const forced = await renderFixture(t, stateMarkdown({ fields: { ...ADAPTIVE_FIELDS, risk: 'high', mode: 'tdd', mode_source: 'user' }, rows }));
  assert.match(forced.html, />Approach: TDD<\/span>.*Initial risk: High<\/span>/);
  assert.match(forced.html, /Selected by you/);
  assert.match(lightweight.html, /class="pill risk-pill risk-low" title="Single-file &lt;copy&gt; change">Initial risk: Low/);
  assert.doesNotMatch(forced.html, /phase-dot skipped|Skipped \(Lightweight\)/);
  for (const fixture of [legacy, pending, lightweight, forced]) {
    assert.doesNotMatch(fixture.html, /Cycle counters|Review cycles:|Fix cycles:|Replans used:|Escalations:/);
    const saved = parseState(await readFile(artifactJoin(fixture.directory, 'DEMO-state.md'), 'utf8'));
    assert.equal(saved.fields.review_cycle, '0');
    assert.equal(saved.fields.fix_cycle, '0');
    assert.equal(saved.fields.replans_used, '0');
  }
});

test('phase lightweight renders without plan progress', async (t) => {
  const { html } = await renderFixture(t, stateMarkdown({
    fields: { ...ADAPTIVE_FIELDS, phase: 'lightweight', plan: 'none' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'close-the-gaps', 'Started'],
      ['2026-01-01T10:01:00Z', 'close-the-gaps', 'lightweight', 'Low risk → Lightweight'],
    ],
  }));
  assert.match(timelineHtml(html), /phase-dot current spinning[^>]+lightweight:/);
  assert.doesNotMatch(timelineHtml(html), /Step \d+ of/);
});

test('rejects invalid adaptive fields', () => {
  const rows = [['2026-01-01T10:00:00Z', 'start', 'context-check', 'New run created']];
  assert.equal(parseState(stateMarkdown({ fields: ADAPTIVE_FIELDS, rows })).fields.mode, 'lightweight');
  assert.throws(() => parseState(stateMarkdown({ fields: { ...ADAPTIVE_FIELDS, mode: 'fast' }, rows })), /Unsupported mode: fast/);
  assert.throws(() => parseState(stateMarkdown({ fields: { phase: 'lightweight' }, rows })), /Phase lightweight requires adaptive_version: 1/);
  assert.throws(() => parseState(stateMarkdown({ fields: { ...ADAPTIVE_FIELDS, escalations: '2' }, rows })), /"escalations" exceeds its limit of 1/);
  assert.throws(() => parseState(stateMarkdown({ fields: { ...ADAPTIVE_FIELDS, mode: 'tdd', phase: 'lightweight' }, rows })), /Phase lightweight requires mode: lightweight/);
});

test('finalization shows active details, pending approval, pause and stop states', async (t) => {
  for (const [phase, detail] of [['final-sync', 'Updating project docs'], ['final-approval', 'Preparing final review']]) {
    for (const status of ['In Progress', 'Paused', 'Stopped']) {
      const { html } = await renderFixture(t, stateMarkdown({
        fields: { phase, status, final_package_version: '1' },
        rows: [['2026-01-01T10:00:00Z', 'review', phase, 'Ready']],
      }));
      assert.equal(timelineLabels(html).filter((label) => label === 'Finalizing').length, 1);
      assert.match(timelineHtml(html), new RegExp(detail));
      assert.match(timelineHtml(html), new RegExp(status === 'Stopped' ? 'phase-dot failed' : status === 'Paused' ? 'phase-dot current"' : 'phase-dot current spinning'));
      if (status === 'In Progress') assert.match(html, /Finalizing in progress/);
    }
  }
  const state = parseState(stateMarkdown({
    fields: { phase: 'final-approval', status: 'Paused', final_package_version: '1' },
    rows: [['2026-01-01T10:00:00Z', 'final-sync', 'final-approval', 'Ready']],
  }));
  state.pendingInputs = [{ kind: 'approval', phase: 'final-approval', choices: [], blocking: true, question: 'Approve?', requested_at: '2026-01-01T10:00:00Z' }];
  const html = renderStatus({ state, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
  assert.match(html, /Awaiting final approval/);
});

test('completed finalization times the whole attempt and ignores later delivery rows', async (t) => {
  for (const version of [undefined, '1']) {
    const fields = { phase: 'complete', status: 'Complete', ...(version ? { final_package_version: version } : {}) };
    const rows = [
      ['2026-01-01T10:00:00Z', 'review', 'final-sync', 'Clean'],
      ...(version ? [['2026-01-01T10:01:22Z', 'final-sync', 'final-approval', 'Docs updated']] : []),
      ['2026-01-01T10:01:39Z', version ? 'final-approval' : 'final-sync', 'complete', 'Complete'],
      ['2026-01-01T10:05:00Z', 'complete', 'complete', 'Delivery prepared'],
    ];
    const { html } = await renderSettledFixture(t, stateMarkdown({ fields, rows }));
    const timeline = timelineHtml(html);
    assert.equal(timelineLabels(html).filter((label) => label === 'Complete').length, 1);
    assert.match(timeline, /phase-duration">1m 39s/);
    assert.doesNotMatch(timeline, /phase-status status-complete|Final Sync|Final Approval/);
    const state = parseState(stateMarkdown({ fields, rows }));
    const legacy = renderStatus({ state: { ...state, realRowsFrom: 2 }, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
    assert.match(legacy, /phase-duration">—/);
    const invalid = renderStatus({ state, invalidTimestampFrom: 2, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
    assert.match(invalid, /phase-duration">—/);
  }
});

test('final approval feedback retains separate finalization attempts', async (t) => {
  const rows = [
    ['2026-01-01T09:59:00Z', 'start', 'review', 'Review started'],
    ['2026-01-01T10:00:00Z', 'review', 'final-sync', 'Clean'],
    ['2026-01-01T10:01:00Z', 'final-sync', 'final-approval', 'Ready'],
    ['2026-01-01T10:02:00Z', 'final-approval', 'fix-plan', 'Changes requested'],
    ['2026-01-01T10:03:00Z', 'fix-plan', 'execute', 'Fix ready'],
    ['2026-01-01T10:04:00Z', 'execute', 'review', 'Fixed'],
    ['2026-01-01T10:05:00Z', 'review', 'final-sync', 'Clean again'],
    ['2026-01-01T10:06:00Z', 'final-sync', 'final-approval', 'Ready again'],
    ['2026-01-01T10:07:00Z', 'final-approval', 'complete', 'Complete'],
  ];
  const stateText = stateMarkdown({ fields: { phase: 'complete', status: 'Complete', final_package_version: '1' }, rows });
  const state = parseState(stateText);
  const raw = buildTimeline(state);
  const before = JSON.stringify(raw);
  const grouped = groupFinalization(raw);
  assert.equal(JSON.stringify(raw), before);
  assert.equal(grouped.slots.filter((slot) => slot.finalizing).length, 2);
  const { html } = await renderSettledFixture(t, stateText);
  assert.equal(timelineLabels(html).filter((label) => label === 'Finalizing').length, 1);
  assert.equal(timelineLabels(html).filter((label) => label === 'Complete').length, 1);
  const finalSteps = timelineHtml(html).split('<div class="phase-step">').filter((step) => /phase-label">(?:Finalizing|Complete)</.test(step));
  assert.equal(finalSteps.length, 2);
  for (const step of finalSteps) assert.match(step, /phase-duration">2m/);
});

test('missing-strategy completion points to reports without duplicating testing notes', () => {
  const fields = { status: 'Complete', phase: 'complete', testing_summary: JSON.stringify([{ repo: '<api>', strategy: 'missing', verification: 'manual' }]) };
  const state = parseState(stateMarkdown({ fields, rows: [['2026-01-01T10:01:00Z', 'final-approval', 'complete', 'Completed']] }));
  const html = renderStatus({ state, template: '{{STATUS_BANNER}} {{FEEDBACK_PROGRESS}} {{FEEDBACK_NOTE}} {{COMPLETION_DETAILS}}', logoBase64: '', feedback: { status: 'saved', shareReady: true } });
  assert.match(html, /Test strategy missing/);
  assert.match(html, /href="#artifacts">View reports/);
  assert.doesNotMatch(html, /Strategy missing for|Delivery status reflects|Verification details|completion-details/);
  assert.doesNotMatch(html, /class="feedback-progress"|Strategy missing for <api>/);
  assert.equal((html.match(/>Download feedback file<\/a>/g) ?? []).length, 1);
  const unavailable = renderStatus({ state, template: '{{STATUS_BANNER}} {{FEEDBACK_PROGRESS}} {{FEEDBACK_NOTE}}', logoBase64: '', feedback: { status: 'unavailable', reason: 'Could not save <report>' } });
  assert.match(unavailable, /Could not save &lt;report&gt;/);
  assert.doesNotMatch(unavailable, /download>|class="feedback-progress"/);
});

test('a dispatched review with no handoff is reported as lost once and shown as interrupted', async (t) => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, stateMarkdown({
    fields: { phase: 'review', review_scope_version: '1', review_cycle: '1', current_activity: 'An independent agent is reviewing the change', current_activity_updated_at: '2026-01-01T10:07:00Z' },
    rows: [
      ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
      ['2026-01-01T10:06:00Z', 'execute', 'review', 'Execution passed'],
      ['2026-01-01T10:07:00Z', 'review', 'review', 'Activity: An independent agent is reviewing the change [audit-note: activity; id: a1]'],
    ],
  }));
  assert.equal(await lostReview(statePath, parseState(await readFile(statePath, 'utf8'))), null, 'nothing was dispatched yet');
  const stillRunning = await readFile(await generateDashboard(statePath), 'utf8');
  assert.match(stillRunning, /Review in progress/);
  assert.match(stillRunning, /data-stale-since="2026-01-01T10:07:00Z" data-stale-after-hours="3" hidden/);

  await writeFile(artifactJoin(directory, 'DEMO-review-target-1.json'), '{}');
  const lost = await lostReview(statePath, parseState(await readFile(statePath, 'utf8')));
  assert.equal(lost.stage, 'review');
  assert.equal(lost.cycle, 1);
  await recordLostReview(statePath, lost);
  await recordLostReview(statePath, lost);
  const state = parseState(await readFile(statePath, 'utf8'));
  assert.equal(state.audit.filter((row) => row.note?.kind === 'interruption').length, 1);
  assert.equal(state.audit.at(-1).outcome.startsWith('Interrupted: The review agent for cycle 1'), true);
  assert.equal(lastWorkRow(state.audit).number, 2, 'an interruption note is not a closing work row');
  const html = await readFile(await generateDashboard(statePath), 'utf8');
  assert.match(html, /Review interrupted/);
  assert.doesNotMatch(html, /Review in progress/);

  await mkdir(artifactJoin(directory, 'DEMO-handoffs'));
  await writeFile(artifactJoin(directory, 'DEMO-handoffs', 'review-1.json'), JSON.stringify({ stage: 'review', plan_version: 1, review_cycle: 1, status: 'done' }));
  assert.equal(await lostReview(statePath, parseState(await readFile(statePath, 'utf8'))), null, 'a returned handoff means the review was not lost');
});

test('version and optional usage appear in header without changing refresh behavior', () => {
  const state = parseState(stateMarkdown({ fields: { plugin_version: '5.9.0-rc.1' }, rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Start']] }));
  const html = renderStatus({ state, template: '{{WORKFLOW_HEADER}}', logoBase64: '', usageSnapshot: { context_percent: 0, context_capacity: 200000, estimated_cost_usd: 0, captured_at: '2026-01-01T10:00:00Z' } });
  assert.match(html, /Plugin v5.9.0-rc.1/); assert.match(html, /Context: 0% of 200K/); assert.doesNotMatch(html, /Estimated session cost|~\$0.00/);
  const legacy = renderStatus({ state: parseState(stateMarkdown({ rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Start']] })), template: '{{WORKFLOW_HEADER}}', logoBase64: '' });
  assert.match(legacy, /Plugin version: Unknown/);
  assert.doesNotMatch(legacy, /Context:|Estimated session cost:|Captured at| · /);
  for (const { usage, expected } of [
    { usage: { context_percent: null, estimated_cost_usd: null }, expected: '' },
    { usage: { context_percent: null, context_capacity: 200000, estimated_cost_usd: 1.23 }, expected: '' },
    { usage: { context_percent: 25, context_capacity: 200000, estimated_cost_usd: null }, expected: ' · Context: 25% of 200K · Captured at 2026-01-01T10:00:00Z' },
    { usage: { context_percent: 25, context_capacity: null, estimated_cost_usd: null }, expected: ' · Context: 25% · Captured at 2026-01-01T10:00:00Z' },
  ]) {
    const partial = renderStatus({ state, template: '{{WORKFLOW_HEADER}}', logoBase64: '', usageSnapshot: { ...usage, captured_at: '2026-01-01T10:00:00Z' } });
    const metadata = partial.match(/<p class="workflow-metadata">(.*?)<\/p>/s)?.[1];
    assert.equal(metadata, `<span class="plugin-version">Plugin v5.9.0-rc.1</span>${expected}`);
  }
});
test('finalizing and session time include assessment and feedback, freeze at its endpoint, and exclude delivery', () => {
  const state = parseState(stateMarkdown({ fields: { phase: 'complete', status: 'Complete', final_package_version: '1', change_assessment_version: '1' }, rows: [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Start'],
    ['2026-01-01T10:05:00Z', 'review', 'final-sync', 'Sync'],
    ['2026-01-01T10:07:00Z', 'final-sync', 'final-approval', 'Approval'],
    ['2026-01-01T10:07:10Z', 'final-approval', 'final-approval', noteCell({ kind: 'activity', id: 'assessment-start', text: 'Assessing code complexity and production risk' })],
    ['2026-01-01T10:07:50Z', 'final-approval', 'final-approval', noteCell({ kind: 'result', id: 'change-assessment:timing', text: 'Change assessment — Code complexity: Low; Production risk: Low; completeness: complete; rationale: Local change', reference: 'DEMO-complexity.md' })],
    ['2026-01-01T10:08:00Z', 'final-approval', 'complete', 'Done'],
    ['2026-01-01T11:00:00Z', 'complete', 'complete', 'Delivery'],
  ] }));
  const template = '{{PHASE_TIMELINE}} {{SESSION_TIMING}}';
  const collecting = renderStatus({ state, template, logoBase64: '', feedback: { status: 'collecting' }, now: Date.parse('2026-01-01T10:10:00Z') });
  assert.match(collecting, /phase-duration">5m/); assert.match(collecting, /10m of elapsed/);
  assert.match(collecting, /assesses code complexity and production risk/);
  assert.match(collecting, /Its elapsed time includes the assessment/);
  for (const status of ['saved', 'unavailable']) {
    const html = renderStatus({ state, template, logoBase64: '', feedback: { status, finalizedAt: '2026-01-01T10:12:00Z' }, now: Date.parse('2026-01-02T10:00:00Z') });
    assert.match(html, /phase-duration">7m/); assert.match(html, /12m of elapsed/);
  }
});

test('both modes name active assessment inside Finalizing without adding a stage', () => {
  for (const mode of ['lightweight', 'tdd']) {
    const fields = { phase: 'final-approval', final_package_version: '1', change_assessment_version: '1', current_activity: 'Assessing code complexity and production risk', adaptive_version: '1', mode, risk: 'low', mode_source: 'assessed', risk_rationale: 'Initial risk', escalations: '0', implementation_report: 'none' };
    const state = parseState(stateMarkdown({ fields, rows: [
      ['2026-01-01T10:00:00Z', 'review', 'final-sync', 'Review clean'],
      ['2026-01-01T10:01:00Z', 'final-sync', 'final-approval', 'Final sync done'],
      ['2026-01-01T10:01:10Z', 'final-approval', 'final-approval', noteCell({ kind: 'activity', id: 'assessment-start', text: fields.current_activity })],
    ] }));
    const html = renderStatus({ state, template: '<div class="phase-timeline">{{PHASE_TIMELINE}}</div><p class="timeline-scroll-hint"></p>{{CURRENT_ACTIVITY}}', logoBase64: '' });
    assert.equal(timelineLabels(html).filter(label => label === 'Finalizing').length, 1);
    assert.match(html, /phase-mode">Assessing code complexity and production risk<\/div>/);
    assert.match(html, /phase-activity">Assessing code complexity and production risk<\/p>/);
    assert.doesNotMatch(html, /phase-label[^>]*>(?:Code complexity|Production risk|Assessment)</);
    delete state.fields.change_assessment_version;
    const legacy = renderStatus({ state, template: '{{PHASE_TIMELINE}}', logoBase64: '' });
    assert.match(legacy, /Preparing final review/);
    assert.doesNotMatch(legacy, /assesses code complexity|Its elapsed time includes the assessment/);
  }
});

test('Write Tests keeps timing and audit evidence with its report in artifacts', () => {
  const fields = { test_writing_version: '1', test_preparation: 'make-it-work/DEMO/DEMO-plan-tests-1.json', test_preparation_report: 'make-it-work/DEMO/DEMO-plan-tests-1.md', plan_hash: 'revision', phase: 'write-tests', autonomy: 'guided' };
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'plan', 'Draft coverage'],
    ['2026-01-01T10:01:00Z', 'plan', 'plan-approval', 'Awaiting approval'],
    ['2026-01-01T10:02:00Z', 'plan-approval', 'write-tests', 'Approved; dispatching fresh test worker'],
  ];
  rows.push(['2026-01-01T10:02:30Z', 'write-tests', 'write-tests', `Test preparation ready: ${fields.test_preparation_report}`]);
  const template = '{{PHASE_TIMELINE}} {{TEST_PREPARATION}} {{PREPARATION_TILE}} {{AUDIT_ROWS}}';
  const state = parseState(stateMarkdown({ fields, rows }));
  const html = renderStatus({ state, template, logoBase64: '' });
  assert.match(html, /Write Tests/);
  assert.match(html, /write-the-tests/);
  assert.match(html, /implementation has not advanced/);
  assert.match(html, /Tests prepared\. Implementation remains unverified\. <a href="DEMO-plan-tests-1.md"[^>]*>View preparation report<\/a>/);
  assert.equal((html.match(/class="artifact-tile"/g) ?? []).length, 1);
  assert.doesNotMatch(html, /class="test-preparation"|Preparation pending|Expected red confirms/);
  assert.doesNotMatch(html, /Step 0 of|phase-dot failed/);
  assert.match(html, /DEMO-plan-tests-1.md/);
  for (const [preparation, note] of [
    [{ plan_hash: 'old', status: 'ready' }, 'Superseded'],
    [{ plan_hash: 'unavailable', status: 'unavailable' }, 'Preparation evidence unavailable'],
  ]) {
    const changed = renderStatus({ state, preparation, template, logoBase64: '' });
    assert.match(changed, new RegExp(`class="artifact-note">${note}`));
    assert.doesNotMatch(changed, /class="test-preparation"/);
  }
  const approval = renderStatus({ state: parseState(stateMarkdown({ fields: { ...fields, phase: 'plan-approval' }, rows: rows.slice(0, 2) })), template, logoBase64: '' });
  assert.match(approval, /Awaiting plan approval/);
  const legacy = renderStatus({ state: parseState(stateMarkdown({ fields: { phase: 'plan' }, rows: rows.slice(0, 1) })), template, logoBase64: '' });
  assert.doesNotMatch(legacy, /Write Tests|Test Preparation/);
});

test('preparation audit links preserve historical reports and leave unsafe references as text', () => {
  const outcomes = [
    'Test preparation blocked: make-it-work/DEMO/DEMO-plan-tests-1.md',
    'Test preparation not-applicable; make-it-work/DEMO/miw-DEMO-plan-tests-2.md. Implementation remains unverified.',
    'Test preparation ready: https://example.com/DEMO-plan-tests-1.md',
    'Test preparation ready: make-it-work/DEMO/../OTHER-plan-tests-1.md',
    'Test preparation ready: <invalid>',
    'Test preparation ready: make-it-work/DEMO/DEMO-plan-tests-3.md; Test coverage: 5 progression / 1 regression scenarios planned',
    'Test preparation blocked: make-it-work/DEMO/DEMO-plan-tests-4.md; Test coverage: unavailable',
  ];
  const state = parseState(stateMarkdown({ fields: { test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none', phase: 'write-tests' }, rows: outcomes.map((outcome, index) =>
    [`2026-01-01T10:0${index}:00Z`, 'write-tests', 'write-tests', outcome]) }));
  const html = renderStatus({ state, template: '{{AUDIT_ROWS}}', logoBase64: '' });
  assert.equal((html.match(/View preparation report/g) ?? []).length, 4);
  assert.match(html, /Planned coverage: 5 feature \/ 1 regression scenarios planned\. Implementation remains unverified\. <a href="DEMO-plan-tests-3.md"/);
  assert.match(html, /Planned coverage: unavailable\. Implementation remains unverified\. <a href="DEMO-plan-tests-4.md"/);
  assert.match(html, /href="DEMO-plan-tests-1.md"/);
  assert.match(html, /Test preparation not required\. Implementation remains unverified\. <a href="miw-DEMO-plan-tests-2.md"[^>]*>View preparation report<\/a>/);
  assert.doesNotMatch(html, /href="https:|href="[^"]*\.\.\//);
  assert.match(html, /&lt;invalid&gt;/);
});

test('preparation reentries remain separate from fix execution and manual exemption is explicit', () => {
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'plan', 'Plan'],
    ['2026-01-01T10:01:00Z', 'plan', 'write-tests', 'Prepare tests'],
    ['2026-01-01T10:02:00Z', 'write-tests', 'execute', 'Test preparation ready'],
    ['2026-01-01T10:03:00Z', 'execute', 'review', 'Implemented'],
    ['2026-01-01T10:04:00Z', 'review', 'fix-plan', 'Amend coverage'],
    ['2026-01-01T10:05:00Z', 'fix-plan', 'write-tests', 'Prepare fix coverage'],
    ['2026-01-01T10:06:00Z', 'write-tests', 'execute', 'Test preparation not-applicable'],
  ];
  const fields = { phase: 'execute', test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none' };
  const state = parseState(stateMarkdown({ fields, rows }));
  const html = renderStatus({ state, template: '{{PHASE_TIMELINE}}', logoBase64: '', planStatus: { mode: 'Inline', complete: 1, total: 2 } });
  assert.equal((html.match(/class="phase-skill">\(write-the-tests\)/g) ?? []).length, 2);
  assert.match(html, /Not applicable/);
  assert.match(html, /Step 1 of 2 complete/);
});

test('status panel is amber when paused, blue while active and green when complete', async () => {
  const template = await readFile(new URL('../assets/status-template.html', import.meta.url), 'utf8');
  for (const [status, phase, expectedClass] of [
    ['In Progress', 'context-check', ''], ['Paused', 'plan-approval', 'paused'], ['Complete', 'complete', 'complete'],
  ]) {
    const state = parseState(stateMarkdown({ fields: { status, phase, pause_reason: status === 'Paused' ? 'Review the plan' : 'none' },
      rows: [['2026-01-01T10:00:00Z', 'start', phase, 'Checkpoint']] }));
    const html = renderStatus({ state, template, logoBase64: '' });
    assert.ok(html.includes(`class="implementation-status ${expectedClass}"`));
    assert.equal((html.match(/data-dashboard-section="status"/g) ?? []).length, 1);
  }
});

test('compact approval banners show only the waiting status and review action', () => {
  const hash = 'a'.repeat(64);
  for (const [phase, binding, label, filename] of [
    ['spec-approval', { kind: 'artifact', path: 'make-it-work/DEMO/DEMO-spec.md', sha256: hash, strict: true }, 'Review specification', 'DEMO-spec.md'],
    ['plan-approval', { kind: 'artifact', path: 'make-it-work/DEMO/DEMO-plan.md', sha256: hash, strict: true }, 'Review plan', 'DEMO-plan.md'],
    ['final-approval', { kind: 'package', sha256: hash, strict: true }, 'Review final package', 'DEMO-final-package.md'],
  ]) {
    const pending = createPendingInput({ id: 'approval', kind: 'approval', question: 'Approve this document?', choices: [{ id: 'approve', label: 'Approve' }, { id: 'redo', label: 'Request changes' }, { id: 'stop', label: 'Stop' }], binding }, phase, '2026-01-01T10:00:00Z');
    const state = parseState(stateMarkdown({ fields: { phase, status: 'Paused', final_package_version: '1', pending_inputs: JSON.stringify([pending]) }, rows: [['2026-01-01T10:00:00Z', 'start', phase, 'Awaiting approval']] }));
    const html = renderStatus({ state, template: '<section class="implementation-status {{STATUS_CLASS}}">{{STATUS_BANNER}}</section>', logoBase64: '' });
    assert.match(html, /class="implementation-status paused"/);
    assert.ok(html.includes(`href="${filename}">${label}</a>`));
    assert.match(html, /<strong class="pending-title">Implementation is waiting for your input<\/strong>/);
    assert.doesNotMatch(html, /Workflow paused|Approve this document|<li>|data-wait-since|<details/);
    assert.doesNotMatch(html, /SHA-256|Pending since|make-it-work\//);
    assert.ok(!html.includes(hash));
    assert.equal(state.pendingInputs[0].binding.sha256, hash);
  }
});

test('coverage details stay out of the dashboard artifact grid', async () => {
  const state = parseState(stateMarkdown({ fields: { test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none' }, rows: [['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started']] }));
  const options = { state, template: '{{PREPARATION_TILE}}', logoBase64: '', planStatus: { coverage: { progression: 1, regression: 1, scenarios: [{ scenario: '<Cards>', purpose: 'Regression', baseline: 'Pending — no matching pre-change baseline recorded' }] } } };
  const html = renderStatus(options);
  assert.match(html, /Test Preparation/);
  assert.doesNotMatch(html, /test-coverage|progression|regression|Cards|pre-change baseline/);
  const stale = renderStatus({ ...options, preparation: { plan_hash: 'old', current_plan_hash: 'new', entries: [{ scenario: '<Cards>', kind: 'regression', result: 'pass' }] } });
  assert.match(stale, /Superseded/);
  assert.doesNotMatch(stale, /regression: pass/);
});

test('activity CLI diagnoses malformed arguments before touching workflow state', async t => {
  const directory = await workspace(t);
  const statePath = artifactJoin(directory, 'DEMO-state.md');
  await writeFile(statePath, 'deliberately invalid state: parser must reject arguments first\n');
  const before = await readFile(statePath, 'utf8');
  const script = fileURLToPath(new URL('./dashboard-checkpoint.mjs', import.meta.url));
  const prefix = ['activity', '--state', statePath, '--activity', 'Working'];
  for (const [args, message] of [
    [['activity', '--category', 'unclassified', '--state', statePath, '--activity', 'Working'], /expected --state.*--category/],
    [['activity', '--state'], /Missing value for --state/],
    [['activity', '--state', statePath], /expected --activity/],
    [['activity', '--state', statePath, '--activity'], /Missing value for --activity/],
    [[...prefix, '--category'], /Missing value for --category/],
    [[...prefix, '--category', '--planning-activity', 'discovery'], /Missing value for --category/],
    [[...prefix, '--state', statePath], /Duplicate activity option: --state/],
    [[...prefix, '--category', 'unclassified', '--category', 'review'], /Duplicate activity option: --category/],
    [[...prefix, '--unknown', 'value'], /Unknown activity option.*--unknown/],
  ]) {
    assert.throws(() => execFileSync(process.execPath, [script, ...args], { encoding: 'utf8', stdio: 'pipe' }), error => message.test(error.stderr) && /Usage:/.test(error.stderr));
    assert.equal(await readFile(statePath, 'utf8'), before);
  }
});

test('current phase timers cover Lightweight, TDD, review and finalization including waits and stops', () => {
  for (const phase of ['context-check', 'plan', 'write-tests', 'execute', 'lightweight', 'review', 'final-sync', 'final-approval']) {
    for (const status of ['In Progress', 'Paused', 'Stopped']) {
      const state = parseState(stateMarkdown({
        fields: { ...ADAPTIVE_FIELDS, mode: phase === 'lightweight' ? 'lightweight' : 'tdd', phase, status, test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none', final_package_version: '1' },
        rows: [
          ['2026-01-01T10:00:00Z', 'start', phase, 'Started'],
          ['2026-01-01T10:01:00Z', phase, phase, 'Waiting or resumed'],
        ],
      }));
      const options = { state, template: '{{PHASE_TIMELINE}}', logoBase64: '', planStatus: { complete: 0, total: 1, mode: 'Inline' } };
      const html = renderStatus(options);
      assert.equal((html.match(/data-stage-elapsed="/g) ?? []).length, 1, `${phase}: ${status}`);
      assert.match(html, /data-stage-elapsed="60000" data-stage-since="1767261660000">1m<\/div>/);
      const fixed = renderStatus({ ...options, now: Date.parse('2026-01-01T10:02:03Z') });
      assert.match(fixed, /phase-duration">2m 3s<\/div>/);
      assert.doesNotMatch(fixed, /data-stage-elapsed/);
    }
  }
});

test('phase timers with missing, invalid or future timestamps have no live attributes', () => {
  const original = parseState(stateMarkdown({ rows: [
    ['2026-01-01T10:00:00Z', 'start', 'context-check', 'Started'],
    ['2026-01-01T10:01:00Z', 'context-check', 'context-check', 'Checking'],
  ] }));
  const options = { state: original, template: '{{PHASE_TIMELINE}}', logoBase64: '' };
  for (const overrides of [
    { state: { ...original, realRowsFrom: 2 } },
    { invalidTimestampFrom: 2 },
    { state: { ...original, audit: [{ ...original.audit[0], epoch: NaN }] } },
    { now: Date.parse('2026-01-01T09:59:00Z') },
  ]) {
    const html = renderStatus({ ...options, ...overrides });
    assert.match(html, /phase-duration">—<\/div>/);
    assert.doesNotMatch(html, /data-stage-elapsed/);
  }
  assert.doesNotMatch(renderStatus({ ...options, state: { ...original, audit: [] } }), /data-stage-elapsed/);
});

test('a new review round gets its own timer while completed, skipped and terminal phases stay fixed', () => {
  const fields = { ...ADAPTIVE_FIELDS, mode: 'lightweight', phase: 'review', review: 'fix-required', review_cycle: '2', fix_cycle: '1' };
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'lightweight', 'Started'],
    ['2026-01-01T10:02:00Z', 'lightweight', 'review', 'Review'],
    ['2026-01-01T10:03:00Z', 'review', 'lightweight', 'Fix'],
    ['2026-01-01T10:05:00Z', 'lightweight', 'review', 'Review again'],
  ];
  const options = { template: '{{PHASE_TIMELINE}}', logoBase64: '' };
  const html = renderStatus({ ...options, state: parseState(stateMarkdown({ fields, rows })) });
  assert.equal((html.match(/data-stage-elapsed="/g) ?? []).length, 1);
  assert.match(html, /data-stage-since="1767261900000"/);
  assert.deepEqual([...html.matchAll(/phase-duration">([^<]+)</g)].map(match => match[1]), ['2m', '1m', '2m']);
  const complete = renderStatus({ ...options, state: parseState(stateMarkdown({
    fields: { ...fields, phase: 'complete', status: 'Complete' },
    rows: [...rows, ['2026-01-01T10:06:00Z', 'review', 'complete', 'Complete']],
  })) });
  assert.doesNotMatch(complete, /data-stage-elapsed/);
});

test('every active Implement stage uses the shared live timer, including paused and stopped visits', () => {
  for (const phase of ['context-check', 'close-the-gaps', 'plan', 'write-tests', 'execute', 'review', 'fix-plan', 'lightweight', 'final-sync', 'final-approval']) {
    for (const status of ['In Progress', 'Paused', 'Stopped']) {
      const state = parseState(stateMarkdown({
        fields: { ...ADAPTIVE_FIELDS, mode: phase === 'lightweight' ? 'lightweight' : 'tdd', phase, status, test_writing_version: '1', test_preparation: 'none', test_preparation_report: 'none', final_package_version: '1' },
        rows: [
          ['2026-01-01T10:00:00Z', 'start', phase, 'Started'],
          ['2026-01-01T10:02:00Z', phase, phase, 'Checkpoint'],
        ],
      }));
      const args = { state, template: '{{PHASE_TIMELINE}}{{WORKFLOW_TIMESTAMPS}}', logoBase64: '', planStatus: { complete: 0, total: 1, mode: 'Inline' } };
      const html = renderStatus(args);
      assert.equal((html.match(/data-stage-elapsed=/g) ?? []).length, 1, `${phase}: ${status}`);
      assert.match(html, /class="phase-duration" data-stage-elapsed="120000" data-stage-since="1767261720000">2m/);
      assert.ok(html.includes(WORKFLOW_STAGE_TIMERS), 'Generated HTML must install the shared timer');
      assert.equal(renderStatus(args), html, 'Rendering does not bake the wall clock into evidence');
    }
  }
});

test('Finalizing timer spans docs and approval, freezes at finalization, and excludes delivery', () => {
  const rows = [
    ['2026-01-01T10:00:00Z', 'start', 'review', 'Review'],
    ['2026-01-01T10:01:00Z', 'review', 'final-sync', 'Docs'],
    ['2026-01-01T10:02:00Z', 'final-sync', 'final-approval', 'Approval'],
  ];
  const render = (status, feedback = null, cost = null) => renderStatus({
    state: parseState(stateMarkdown({ fields: { phase: status === 'Complete' ? 'complete' : 'final-approval', status, final_package_version: '1' }, rows })),
    feedback, cost, template: '{{PHASE_TIMELINE}}', logoBase64: '',
  });
  const active = render('In Progress');
  assert.match(active, /phase-duration" data-stage-elapsed="60000" data-stage-since="1767261720000">1m/);
  assert.match(active, /phase-duration">1m<\/div>/, 'Completed Review stays fixed');
  rows.push(['2026-01-01T10:03:00Z', 'final-approval', 'complete', 'Done']);
  assert.match(render('Complete', { status: 'collecting' }), /data-stage-elapsed="120000" data-stage-since="1767261780000">2m/);
  assert.match(render('Complete', { status: 'saved', finalizedAt: '2026-01-01T10:04:00Z' }, { status: 'calculating' }), /data-stage-elapsed="120000"/);
  const settled = render('Complete', { status: 'saved', finalizedAt: '2026-01-01T10:04:00Z' });
  assert.doesNotMatch(settled, /data-stage-elapsed/);
  assert.match(settled, /phase-duration">3m/);
  rows.push(['2026-01-02T10:00:00Z', 'complete', 'complete', 'Delivery']);
  assert.equal(render('Complete', { status: 'saved', finalizedAt: '2026-01-01T10:04:00Z' }), settled);
});

test('active timing withholds legacy and invalid timestamps and starts a fresh timer on revisits', () => {
  const state = parseState(stateMarkdown({ fields: { phase: 'review' }, rows: [
    ['2026-01-01T10:00:00Z', 'start', 'review', 'First review'],
    ['2026-01-01T10:01:00Z', 'review', 'fix-plan', 'Fix'],
    ['2026-01-01T10:03:00Z', 'fix-plan', 'review', 'Second review'],
    ['2026-01-01T10:04:00Z', 'review', 'review', 'Checkpoint'],
  ] }));
  const args = { state, template: '{{PHASE_TIMELINE}}', logoBase64: '' };
  const html = renderStatus(args);
  assert.match(html, /data-stage-elapsed="60000" data-stage-since="1767261840000">1m/);
  assert.match(html, /phase-duration">1m<\/div>/, 'First review stays fixed');
  for (const invalid of [renderStatus({ ...args, invalidTimestampFrom: 4 }), renderStatus({ ...args, state: { ...state, realRowsFrom: 4 } })]) {
    assert.doesNotMatch(invalid, /data-stage-elapsed/);
    assert.match(invalid, /phase-duration">—/);
  }
});
