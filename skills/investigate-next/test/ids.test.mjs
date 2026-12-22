import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectId, decodeUid, idFormats } from '../lib/ids.mjs';
import { CONFIG } from './support/config.mjs';

// The invented format of the test config: 20 digits = YYMMDDhhmmss + 4-digit terminal + 4-digit sequence.
const FORMATS = idFormats(CONFIG);
const NONE = idFormats({});
const UID = '26010203040512340001';

test('uid decode follows the configured format', () =>
  assert.deepEqual(decodeUid(UID, FORMATS), {
    clock: '2026-01-02T03:04:05',
    terminal: '1234',
    seq: '0001',
  }));

test('uid decode refuses anything that is not the configured number of digits', () => {
  assert.throws(() => decodeUid(UID.slice(1), FORMATS), /20 digits/);
  assert.throws(() => decodeUid(`${UID.slice(1)}x`, FORMATS), /20 digits/);
});

test('a uid format without a clock decodes only its parts', () => {
  const formats = idFormats({ ids: { uid: { digits: 6, parts: { branch: [0, 2], seq: [2, 6] } } } });
  assert.deepEqual(decodeUid('120034', formats), { branch: '12', seq: '0034' });
});

test('kinds', () => {
  assert.equal(detectId('5b72987e-1c2d-4e3f-8a9b-0c1d2e3f4a5b', FORMATS).kind, 'operation_id');
  assert.equal(detectId('5B72987E-1C2D-4E3F-8A9B-0C1D2E3F4A5B', FORMATS).kind, 'operation_id');
  assert.equal(detectId(UID, FORMATS).kind, 'uid');
  assert.equal(detectId('payment_0123456789abcdef0123456789abcdef', FORMATS).kind, 'token');
  assert.equal(detectId('refund_0123456789abcdef0123456789abcdef', FORMATS).kind, 'token');
  assert.equal(detectId('payment_req_0123456789abcdef0123456789abcdef', FORMATS).kind, 'token');
  assert.equal(detectId('SETTLE01.20260102.030405.A', FORMATS).kind, 'file');
  assert.equal(detectId('some free text 123', FORMATS).kind, 'text');
  assert.equal(detectId(UID.slice(1), FORMATS).kind, 'text');
});

test('without configured formats a digit run or a file name is searched as text', () => {
  assert.equal(detectId(UID, NONE).kind, 'text');
  assert.equal(detectId('SETTLE01.20260102.030405.A', NONE).kind, 'text');
  assert.equal(detectId('5b72987e-1c2d-4e3f-8a9b-0c1d2e3f4a5b', NONE).kind, 'operation_id');
  assert.throws(() => decodeUid(UID, NONE), /no uid format is configured/);
});

test('a broken uid format is refused with its config key', () => {
  assert.throws(() => idFormats({ ids: { uid: { digits: 'many' } } }), /ids\.uid\.digits/);
  assert.throws(() => idFormats({ ids: { uid: { digits: 8, clock: true } } }), /at least 12 digits/);
});

test('surrounding whitespace is dropped', () =>
  assert.equal(detectId(`  ${UID} `, FORMATS).value, UID));

test('empty input is refused', () => {
  assert.throws(() => detectId('   ', FORMATS), /empty/);
  assert.throws(() => detectId(undefined, FORMATS), /empty/);
});
