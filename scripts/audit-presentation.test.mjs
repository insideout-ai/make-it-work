import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { auditMessage, auditReference, auditLink, qualifyAuditLinks, epicAuditMessage, epicDecisionMessage } from './lib/audit-presentation.mjs';

test('saved autonomy IDs and legacy labels display current mode names without rewriting history', () => {
  for (const [saved, label] of [['guided', 'Step-by-step'], ['autonomous', 'Interactive'], ['autopilot', 'Autopilot'], ['Guided', 'Step-by-step'], ['Autonomous', 'Interactive'], ['Step-by-step', 'Step-by-step'], ['Interactive', 'Interactive']]) {
    const original = `New ${saved} run; Existing branch retained`;
    assert.equal(auditMessage(original), `Started in ${label} mode. Existing branch retained`);
  }
  assert.equal(auditMessage('Decision: Autonomy queued guided after plan; current mode remains autonomous'), 'Autonomy queued Step-by-step after plan; current mode remains Interactive');
  assert.equal(auditMessage('Autonomy applied at phase boundary: autonomous to guided (queued user request).'), 'Autonomy applied at phase boundary: Interactive to Step-by-step (queued user request).');
  assert.equal(auditMessage('Queued autonomy autonomous not applied: no remaining phase; completed under autopilot.'), 'Queued autonomy Interactive not applied: no remaining phase; completed under Autopilot.');
});

test('audit wording retains choices, scope, defaults and unanswered questions without internal input IDs', () => {
  assert.equal(auditMessage('Awaiting user input: Approve the plan? [pending-input: approval:1]'), 'Waiting for your answer: Approve the plan?');
  assert.equal(auditMessage('Input approval:1 resolved: Decline; source: user; via: question'), 'You chose: Decline');
  assert.equal(auditMessage('Input refinement:1 resolved: Use UTC; source: pm; via: slack'), 'Product Manager answered: Use UTC');
  assert.equal(auditMessage('Input mode:1 resolved: TDD; source: autopilot; via: policy'), 'Autopilot selected: TDD');
  assert.equal(auditMessage('Decision: Ticket updates — Declined; source: user; via: chat; scope: this run; reason: keep work local'), 'Ticket updates — Declined — this run — keep work local');
  assert.equal(auditMessage('Decision: Delivery exact-plan approval — Deliver this exact plan; source: policy; via: policy; scope: app only'), 'Delivery exact-plan approval — Deliver this exact plan (Policy default) — app only');
  assert.equal(auditMessage('Decision: Execution mode inline; pause mode: stop-after-each-step; source: user; via: chat'), 'You selected Inline execution, pausing after each step.');
  assert.equal(auditMessage('Decision: Manual verification waived for customer export; acceptance remains unverified; source: user; via: chat; reason: No test account available'), 'You waived manual checks for customer export. Acceptance remains unverified. Reason: No test account available');
  assert.equal(auditMessage('Implementation mode: tdd (high risk, assessed) — Handles payments'), 'Risk assessment selected TDD (high risk). Handles payments');
});

test('known progress and stop outcomes use plain language; unfamiliar prose stays complete', () => {
  assert.equal(auditMessage('Activity: Inspecting permissions before planning.'), 'Inspecting permissions before planning.');
  assert.equal(auditMessage('Review is clean.'), 'Review passed.');
  assert.equal(auditMessage('complete'), 'Implementation complete.');
  assert.equal(auditMessage('sync-complete'), 'Final documentation check complete.');
  assert.equal(auditMessage('skip-approval'), 'Continued under workflow policy without user approval.');
  assert.equal(auditMessage('Execution stopped at RETRY_LIMIT.'), 'Execution stopped after the retry limit.');
  assert.equal(auditMessage('Manual verification completed; automated regression unavailable.'), 'Manual verification completed; automated regression unavailable.');
  const unknown = 'Unfamiliar event: ' + 'Complete evidence; user must review this. '.repeat(100);
  assert.equal(auditMessage(unknown), unknown.trim());
});

test('epic summaries distinguish preparation, approval and automatic choices without changing history', () => {
  assert.equal(epicAuditMessage({ event: 'epic', status: 'Paused' }, false), 'Epic saved; waiting for your review.');
  assert.equal(epicAuditMessage({ event: 'slices' }, false), 'Slice preparation complete. Implementation has not started.');
  const decision = { source: 'automatic', text: 'Continue to slicing; epic was not approved by a user.', scope: 'epic' };
  const original = JSON.stringify(decision);
  assert.equal(epicDecisionMessage(decision), 'Automatic decision: Continue to slicing; epic was not approved by a user. — epic');
  assert.equal(epicDecisionMessage({ source: 'user', text: 'Revisit ["S-1","S-2"]: Clarify dates', scope: ['S-1', 'S-2'] }), 'Your decision: Revise S-1, S-2: Clarify dates — S-1, S-2');
  assert.equal(JSON.stringify(decision), original);
});

test('audit references support existing report sections and reject unsafe or other-run paths', () => {
  assert.equal(auditReference('make-it-work/DEMO/miw-DEMO-lightweight.md#fix-round-2', 'DEMO'), 'miw-DEMO-lightweight.md#fix-round-2');
  assert.equal(auditReference('reports/test selection.md', 'DEMO'), 'reports/test%20selection.md');
  for (const reference of ['../other.md', 'make-it-work/OTHER/report.md', 'https://example.com/report.md', 'javascript:alert(1).md', '%2e%2e/report.md', '/tmp/report.md', 'a\\b.md', 'a.md\n']) {
    assert.equal(auditReference(reference, 'DEMO'), null, reference);
    assert.equal(auditLink(reference, 'Details', 'DEMO'), '', reference);
  }
});

test('evidence links identify missing, overwritten and escaping files while preserving source reports', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'miw-audit-'));
  const outside = await mkdtemp(path.join(os.tmpdir(), 'miw-audit-outside-'));
  t.after(async () => { await rm(directory, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); });
  const report = '# Test report\n\n## Results\n\nBaseline passed.\n';
  const hash = createHash('sha256').update(report).digest('hex');
  const file = path.join(directory, 'test report.md');
  await writeFile(file, report);
  await writeFile(path.join(outside, 'private.md'), '# Outside');
  await symlink(path.join(outside, 'private.md'), path.join(directory, 'escape.md'));
  const link = auditLink('test report.md#results', 'View test report', 'DEMO', { hash });
  const qualify = html => qualifyAuditLinks(html, path.join(directory, 'dashboard.html'));
  assert.equal(await qualify(link), '<a href="test%20report.md#results">View test report</a>');
  assert.equal(await readFile(file, 'utf8'), report);
  assert.match(await qualify(auditLink('test report.md#missing-round', 'View diagnosis', 'DEMO')), /Original report unavailable/);
  assert.match(await qualify(auditLink('missing.md', 'Details', 'DEMO')), /Original report unavailable/);
  assert.match(await qualify(auditLink('escape.md', 'Details', 'DEMO')), /Original report unavailable/);
  await writeFile(file, '# A later result');
  const unavailable = await qualify(link);
  assert.doesNotMatch(unavailable, /<a /);
  assert.match(unavailable, /Original report unavailable/);
  // Existing non-audit links are outside this operation's remit.
  assert.equal(await qualify('<a href="missing.md">An artifact</a>'), '<a href="missing.md">An artifact</a>');
});

test('package and verification links validate event-specific JSON evidence rather than formatting', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'miw-audit-json-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const pkg = { version: 1, result: 'pass' };
  const hash = createHash('sha256').update(JSON.stringify(pkg)).digest('hex');
  await writeFile(path.join(directory, 'package.md'), '# Package');
  await writeFile(path.join(directory, 'package.json'), JSON.stringify(pkg, null, 2));
  const link = auditLink('package.md', 'View package', 'DEMO', { hash, hashFile: 'package.json' });
  assert.equal(await qualifyAuditLinks(link, path.join(directory, 'dashboard.html')), '<a href="package.md">View package</a>');
  await writeFile(path.join(directory, 'package.json'), JSON.stringify({ ...pkg, result: 'fail' }));
  assert.match(await qualifyAuditLinks(link, path.join(directory, 'dashboard.html')), /Original report unavailable/);
});
