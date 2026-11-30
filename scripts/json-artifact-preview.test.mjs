import assert from 'node:assert/strict';
import test from 'node:test';
import { renderJsonArtifactPreview } from './lib/artifact-preview.mjs';

const render = (value, filename = 'record.json') => renderJsonArtifactPreview(JSON.stringify(value), {
  filename, originalHref: filename, dashboardHref: 'status.html',
});
const body = html => html.split('<article>')[1].split('<details><summary>Complete JSON')[0];
const visible = html => body(html).replace(/<[^>]*>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
const verification = {
  version: 1, ticket: 'DEMO', plan_version: 1,
  acceptance: [
    { criterion: 'Invoice', clause: 'Inherit date', scenario: 'Paid', status: 'automated', step: 1, note: 'Recorded' },
    { criterion: 'Cancellation', clause: 'Preserve balance', scenario: 'Cancel', status: 'unverified', step: null, note: 'No account' },
  ],
  steps: [{ number: 1, checks: [{ type: 'automated', subject: 'Invoice date', command: 'npm test', result: 'fail', note: 'Mismatch',
    assertions: [{ clause: 'Inherit date', expected: '2026-11-30', observed: 'null', source: 'invoice.test.js:12' }] },
    { type: 'skipped', subject: 'Browser check', command: null, result: 'not-run', note: 'Unavailable' }] }],
  gate: { result: 'fail', command: 'npm test', note: 'One failure' },
};

test('verification shows mixed outcomes and full check evidence without claiming success', () => {
  const html = render(verification, 'miw-DEMO-verification-v1.json');
  const text = visible(html);
  for (const expected of ['Requirements verification', '1/2', 'unverified', 'No account', 'Completion tests', 'fail',
    'Step 1', 'npm test', 'skipped', 'not-run', 'Expected', 'Observed', 'invoice.test.js:12']) assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(text, /all requirements passed|2\/2/);
  assert.match(html, /<p>Recorded outcomes do not by themselves/);
  assert.match(html, /<details><summary>Complete JSON \/ source<\/summary>/);
  assert.match(html, /href="miw-DEMO-verification-v1.json">Open original JSON/);
  assert.match(html, /href="status.html">Back to dashboard/);
  assert.match(html, /min-width: 130px/);
  assert.doesNotMatch(html, /<script>|script-src/);
});

test('timing retains wall-clock qualification, category totals, and interval evidence', () => {
  const text = visible(render({ version: 1, phase: 'execute', pass: 'execute:12', total_ms: 125000,
    totals: { coding: 60000, 'waiting for input': 65000 }, intervals: [{ from: '10:00', to: '10:01', category: 'coding', reference: null }] }, 'time-breakdown-execute-12.json'));
  for (const expected of ['Implementation timing', '2m 5s', '1m 5s', 'Waiting for input', 'Recorded intervals', '10:00', 'do not measure active processing']) assert.ok(text.includes(expected), expected);
});

test('cost preserves zero estimates, unavailable status, pricing and coverage limitations', () => {
  const html = render({ version: 1, status: 'partial', usd: 0, capturedAt: '2026-11-30', finishedAt: '2026-12-01',
    models: { example: { requests: 1, usd: 0, tokens: { input: 0 }, rates: { input: 1 } } },
    pricing: { origin: 'bundled', source: 'https://example.com/rates' }, limitations: ['Later delivery excluded'],
    skipped: [{ reason: 'unknown model' }] }, 'miw-implementation-cost.json');
  const text = visible(html);
  for (const expected of ['Implementation cost', 'USD 0', 'partial', '2026-11-30', '2026-12-01', 'Model usage and rates', 'Rates (USD per million tokens)', 'Later delivery excluded', 'unknown model']) assert.ok(text.includes(expected), expected);
  assert.ok(visible(render({ version: 1, status: 'unavailable', usd: null, reason: 'No archive' }, 'implementation-cost.json')).includes('No archive'));
});

test('delivery displays only recorded status and repository evidence', () => {
  const text = visible(render({ version: 1, ticket: 'DEMO', status: 'partial', error: 'Push rejected', expected_repos: ['api', 'web'],
    repos: { api: { commit: 'abc123', pushed: 'abc123', pr: { url: 'https://example.com/pull/1' } }, web: {} } }, 'DEMO-delivery-progress.json'));
  for (const expected of ['Delivery progress', 'partial', 'Push rejected', 'api', 'web', 'abc123', 'Pull request', 'URL', 'https://example.com/pull/1', 'Empty object']) assert.ok(text.includes(expected), expected);
  assert.doesNotMatch(text, /Delivery complete|Delivery approved/);
});

test('generic records preserve scalars, empty values, nested structures and unknown fields', () => {
  const text = visible(render({ enabled: false, count: 0, nothing: null, empty: '', list: [], settings: {},
    nested: { futureField: 'retained', constructor: 'retained constructor' }, rows: [{ id: 1, value: 'a' }, { id: 2, value: 'b' }], mixed: [false, { id: 3 }] }));
  for (const expected of ['Saved JSON record', 'false', '0', 'null', '""', 'Empty array', 'Empty object', 'Future Field', 'retained', 'Constructor', 'Item 2']) assert.ok(text.includes(expected), expected);
  for (const value of [false, null, 0, '', [], {}]) assert.match(render(value), /Complete JSON/);
});

test('unsupported versions and incomplete tailored shapes use generic rendering', () => {
  for (const value of [{ ...verification, version: 2 }, { ...verification, steps: [null] }, { ...verification, acceptance: [null] }]) {
    assert.ok(visible(render(value, 'DEMO-verification-v1.json')).trimStart().startsWith('Saved JSON record'));
  }
});

test('all record text stays literal through Markdown, including pipes, links and diagrams', () => {
  const payload = '| **bold** `code` [link](javascript:alert(1)) <script>alert(1)</script>\n```mermaid\nflowchart LR\nA-->B\n```';
  const html = render({ [payload]: payload, rows: [{ value: payload }] });
  assert.doesNotMatch(body(html), /<script|<strong>|<a |<figure|language-mermaid/);
  assert.ok(visible(html).includes(payload));
  assert.match(html, /&lt;script&gt;/); // escaped source in the complete JSON disclosure
  assert.doesNotMatch(html, /script-src/);
});

test('malformed JSON produces a readable error with escaped source', () => {
  const html = renderJsonArtifactPreview('{"value": "</code><script>alert(1)</script>"', {
    filename: 'broken.json', originalHref: 'broken.json', dashboardHref: 'status.html',
  });
  assert.match(html, /not valid JSON/);
  assert.match(html, /&lt;\/code&gt;&lt;script&gt;/);
  assert.doesNotMatch(html, /<script>/);
});

test('long verification records and deep unknown data remain complete', () => {
  const large = structuredClone(verification);
  large.steps = Array.from({ length: 100 }, (_, i) => ({ number: i + 1, checks: verification.steps[0].checks }));
  assert.ok(visible(render(large, 'DEMO-verification-v1.json')).includes('Step 100'));
  let deep = { last: 'deep evidence', fences: '```\n```mermaid\n' };
  for (let i = 0; i < 15; i++) deep = { child: deep };
  const html = render(deep);
  assert.match(html, /deep evidence/);
  assert.doesNotMatch(html, /<figure|<script>/);
});
