import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectToLines } from '../lib/message-lines.mjs';

const CLI = fileURLToPath(new URL('../bin/message-lines.mjs', import.meta.url));

// The shape our services log a message in (Node's printed objects, masked by the helpers).
const LOGGED = `[
  [
    ChargeRequest {
      operation_type: null,
      response: ResponseCode { response_code: '00', message: 'APPROVED' },
      original_request: CardAuthorization { primary_account_number: '***', processing_code: undefined, transaction_amount: { amount: 7, amount_without_currency_exponent: '00000******0700' }, sender_info: { kind: 'advice', uid: '26010******1', filler: '000000000000000000' }, transaction_type: 'RECURRING_CHARGE', transmission_date_and_time: 2026-11-18T12:34:39.000Z, tags: [ 'a, b', 'c' ], items: [ { id: 1 }, { id: 2 } ] }
    }
  ]
]`;

test('a logged message becomes its full structure, one line per field, nested by depth', () => {
  const lines = inspectToLines(LOGGED);
  const text = lines.map((line) => `${'  '.repeat(line.depth)}${line.text}`);
  assert.deepEqual(text, [
    'operation_type: null',
    'response:',
    '  response_code: 00',
    '  message: APPROVED',
    'original_request:',
    '  primary_account_number: ***',
    '  transaction_amount:',
    '    amount: 7',
    '    amount_without_currency_exponent: 00000******0700',
    '  sender_info:',
    '    kind: advice',
    '    uid: 26010******1',
    '    filler: ***',
    '  transaction_type: RECURRING_CHARGE',
    '  transmission_date_and_time: 2026-11-18T12:34:39.000Z',
    '  tags: [2]',
    '    - a, b',
    '    - c',
    '  items: [2]',
    '    -',
    '      id: 1',
    '    -',
    '      id: 2',
  ]);
});

test('no line keeps a run of 12 or more digits, and a field never sent is left out', () => {
  const lines = inspectToLines(LOGGED);
  assert.ok(lines.every((line) => !/\d{12,}/.test(line.text)));
  assert.ok(!lines.some((line) => line.text.startsWith('processing_code')));
});

test('a structure too long is cut, and says so', () => {
  const big = `{ ${Array.from({ length: 50 }, (_, i) => `f${i}: ${i}`).join(', ')} }`;
  const lines = inspectToLines(big, { max: 10 });
  assert.equal(lines.length, 11);
  assert.equal(lines.at(-1).text, '… 40 more lines');
});

test('the CLI picks the longest matching log line of a raw timeline file and prints its lines as JSON', () => {
  const dir = mkdtempSync(join(tmpdir(), 'message-lines-'));
  const raw = join(dir, 'raw.json');
  writeFileSync(raw, JSON.stringify([
    { timestamp: 1, label: 'network-bridge', message: 'Parser/parseRequest - request:', params: '[ [] ]' },
    { timestamp: 2, label: 'network-bridge', message: 'Parser/parseRequest - request:', params: LOGGED },
    { timestamp: 3, label: 'payment-service', message: 'other', params: '{ a: 1 }' },
  ]));
  const result = spawnSync('node', [CLI, raw, '--message', 'Parser/parseRequest', '--label', 'network-bridge'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const lines = JSON.parse(result.stdout);
  assert.equal(lines[0].text, 'operation_type: null');
  const none = spawnSync('node', [CLI, raw, '--message', 'NoSuch/thing'], { encoding: 'utf8' });
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no log line/);
});

test('payment, webhook and other tokens are shortened to their last 4 characters', () => {
  const lines = inspectToLines("{ id: 'wh_0123456789abcdef0123456789ab0ded', data: { id: 'payment_0123456789abcdef0123456789ab5548', card: 'card_0123456789abcdef0123456789ab4e56' } }");
  assert.deepEqual(lines.map((line) => line.text), ['id: wh_…0ded', 'data:', 'id: payment_…5548', 'card: card_…4e56']);
});
