import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { diffLines, expandProcess, TEMPLATES } from '../lib/flow.mjs';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/process-example.flow.json', import.meta.url), 'utf8'));
const diagram = () => readFileSync(TEMPLATES.diagram, 'utf8');

test('diffLines marks what changed, what only this message has, and what it lacks, by field path', () => {
  const base = [
    { depth: 0, text: 'amount: 2' },
    { depth: 0, text: 'card:' },
    { depth: 1, text: 'type: visa_credit_card' },
    { depth: 1, text: 'saved: false' },
    { depth: 0, text: 'entry: phone order' },
  ];
  const other = [
    { depth: 0, text: 'amount: 7' },
    { depth: 0, text: 'card:' },
    { depth: 1, text: 'token: card_…4e56' },
    { depth: 1, text: 'saved: false' },
    { depth: 0, text: 'entry: phone order' },
  ];
  const { lines, count } = diffLines(base, other);
  assert.equal(count, 3);
  assert.deepEqual(lines.map((line) => [line.path, line.mark ?? '', line.was ?? '']), [
    ['amount', 'changed', '2'],
    ['card', '', ''],
    ['card.token', 'added', ''],
    ['card.type', 'removed', ''],
    ['card.saved', '', ''],
    ['entry', '', ''],
  ]);
  assert.equal(lines.find((line) => line.mark === 'removed').text, 'type: visa_credit_card');
});

test('array items are compared by position, and identical messages have no differences', () => {
  const base = [{ depth: 0, text: 'tags: [2]' }, { depth: 1, text: '- a' }, { depth: 1, text: '- b' }];
  assert.equal(diffLines(base, base).count, 0);
  const { lines } = diffLines(base, [{ depth: 0, text: 'tags: [2]' }, { depth: 1, text: '- a' }, { depth: 1, text: '- c' }]);
  assert.deepEqual(lines.map((line) => line.mark ?? ''), ['', '', 'changed']);
});

test("expandProcess compares each request's messages with the first one that worked", () => {
  const flow = expandProcess(fixture()).flows.find((f) => f.id === 'completion');
  const fails = flow.variants.find((v) => v.id === 'fails');
  assert.ok(fails.diffs['network>network_bridge'], 'the message the failing request got is compared');
  assert.ok(fails.diffs['network>network_bridge'].count > 0);
});

test('chat: Enter sends, Shift+Enter starts a new line; the two sides have their own colours', () => {
  const page = diagram();
  assert.match(page, /event\.key === 'Enter' && !event\.shiftKey && !event\.isComposing/);
  assert.match(page, /\.msg\.user \{[^}]*background: var\(--plan-bg\)/);
  assert.match(page, /\.msg\.claude \{[^}]*background: var\(--surface-2\)/);
});

test('chat: when Claude is not connected the page says how to reconnect', () => {
  assert.ok(diagram().includes('function reconnectHint'));
  assert.ok(diagram().includes('--resume'));
});

test('data diffs show on the arrows and lead the step detail', () => {
  const page = diagram();
  assert.ok(page.includes('function diffBadge'));
  assert.ok(page.includes('function diffShape'));
});

test('ids, times and counters differ between any two requests: marked, but not counted as a difference', () => {
  const base = [{ depth: 0, text: 'uid: 10000******7' }, { depth: 0, text: 'rrn: 000001' }, { depth: 0, text: 'transmission_date_and_time: 2026-01-01T10:29:03.000Z' }, { depth: 0, text: 'system_trace_no:' }, { depth: 1, text: 'term_seq: 006' }, { depth: 0, text: 'issuer_code: 06' }];
  const other = [{ depth: 0, text: 'uid: 10000******9' }, { depth: 0, text: 'rrn: 00A002' }, { depth: 0, text: 'transmission_date_and_time: 2026-01-02T12:34:39.000Z' }, { depth: 0, text: 'system_trace_no:' }, { depth: 1, text: 'term_seq: 003' }, { depth: 0, text: 'issuer_code: 78' }];
  const { lines, count } = diffLines(base, other);
  assert.equal(count, 1);
  assert.deepEqual(lines.filter((line) => line.mark === 'changed' && !line.volatile).map((line) => line.path), ['issuer_code']);
  assert.equal(lines.filter((line) => line.volatile).length, 4);
});

test('blank against zero padding is the same value, and approval numbers and fillers are noise', () => {
  const base = [{ depth: 0, text: 'fuel_litres: 00000' }, { depth: 0, text: 'filler: …0000' }, { depth: 0, text: 'authorizations_number:  000111' }, { depth: 0, text: 'origin_auth_num: 1111111' }, { depth: 0, text: 'route: primary' }];
  const other = [{ depth: 0, text: 'fuel_litres:      ' }, { depth: 0, text: 'filler: 0000 ******0000' }, { depth: 0, text: 'authorizations_number: 0002222' }, { depth: 0, text: 'origin_auth_num: 2222222' }, { depth: 0, text: 'route: backup' }];
  const { lines, count } = diffLines(base, other);
  assert.equal(count, 1);
  assert.equal(lines.find((line) => line.path === 'fuel_litres').mark, undefined);
});

test('chat: while the last question waits for its answer, the page shows that Claude is working on it', () => {
  const page = diagram();
  assert.ok(page.includes('function thinkingRow'));
  assert.match(page, /\.msg\.thinking/);
  assert.match(page, /entry\.reply_to === last\.id/);
});

test('each flow has one colour mark, on its lane and on every comparison box under the drawing', () => {
  const page = diagram();
  assert.ok(page.includes('function flowTag'));
  assert.match(page, /\.flowtag\.ok::before/);
  // No comparison box is labelled with plain text any more: each takes its flow's mark.
  assert.ok(!page.includes("el('div', 'who', variant.label)"), 'a comparison box still has a plain label');
  assert.equal((page.match(/flowTag\(variant, 'vlabel'\)/g) || []).length, 2, 'both lane drawings use the mark');
  assert.equal((page.match(/[=(] whoOf\(variant\)|\(whoOf\(variant\)/g) || []).length, 5, 'all five comparison boxes use the mark');
});

test('a click redraws the page without scrolling a long flow back to its start', () => {
  const page = diagram();
  // Every scrolling drawing has a name, so its position survives the redraw: today's, the fixes', each other flow's.
  assert.match(page, /el\('div', 'stage'\);\s*stage\.dataset\.scroll = 'today'/);
  assert.match(page, /fix_stage\.dataset\.scroll = 'fixes'/);
  assert.match(page, /stage\.dataset\.scroll = `flow-\$\{index\}`/);
  const draw = page.slice(page.indexOf('  function draw() {'), page.indexOf("  document.addEventListener('keydown'"));
  assert.ok(draw.indexOf('const scrolled = scrollPositions()') < draw.indexOf('app.replaceChildren('), 'positions are read before the redraw');
  assert.ok(draw.indexOf('restoreScroll(scrolled)') > draw.indexOf('app.replaceChildren('), 'and put back after it');
});
