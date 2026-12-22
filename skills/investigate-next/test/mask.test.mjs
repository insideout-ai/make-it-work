import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mask, maskText, MASKED_KEYS } from '../lib/mask.mjs';

// Spec section 5.4, verbatim.
const SPEC_KEYS = [
  'pan', 'card_number', 'cardNumber', 'track2', 'track2_data', 'cvv', 'cvv2', 'cvv2_number', 'cvc',
  'cavv', 'cavv_ucaf', 'cryptogram', 'expiration', 'expiration_month', 'expiration_year', 'expMonth',
  'expYear', 'expiry', 'pin', 'pin_block', 'icc_data',
];

test('masks card keys at any depth, keeps the rest', () => {
  const out = mask({ a: { pan: '4111111111111111', cvv2: '123', expiration_month: '12' }, uid: '2610' });
  assert.deepEqual(out, { a: { pan: '***', cvv2: '***', expiration_month: '***' }, uid: '2610' });
});

test('masks inside arrays', () =>
  assert.deepEqual(mask([{ cvv: 1 }, { ok: 2 }]), [{ cvv: '***' }, { ok: 2 }]));

test('number only under card-like parents', () => {
  assert.equal(mask({ card: { number: '4111' } }).card.number, '***');
  assert.equal(mask({ fields: { number: '4111' } }).fields.number, '***');
  assert.equal(mask({ payment_method: { number: '4111' } }).payment_method.number, '***');
  assert.equal(mask({ invoice: { number: '77' } }).invoice.number, '77');
});

test('identifiers the playbooks need survive', () => {
  const src = {
    company_number: '1', retailer_number: '2', comp_retailer_number: '3', file_number: '4',
    serial_number: '5', holder_id: '6', id_number: '7',
  };
  assert.deepEqual(mask(src), src);
});

test('does not mutate the input', () => {
  const s = { pan: '1', nested: { cvv: '2' } };
  mask(s);
  assert.deepEqual(s, { pan: '1', nested: { cvv: '2' } });
});

test('null, numbers and booleans pass through', () =>
  assert.deepEqual(mask({ a: null, b: 5, c: false }), { a: null, b: 5, c: false }));

test('params as a JSON string (QA)', () =>
  assert.equal(maskText('{"cvv":"123","uid":"9"}'), '{"cvv":"***","uid":"9"}'));

test('params as util.inspect text (QA)', () =>
  assert.equal(
    maskText("{ track2: '4111=2512', manpik: 'Revolut', cvv2_number: 123 }"),
    "{ track2: '***', manpik: 'Revolut', cvv2_number: *** }",
  ));

test('a longer key that ends with a masked key is left alone in text', () =>
  assert.equal(maskText("{ company_pin: '12', mypan: '5' }"), "{ company_pin: '12', mypan: '5' }"));

test('strings inside objects are masked too', () =>
  assert.equal(mask({ params: '{"pan":"4111"}' }).params, '{"pan":"***"}'));

test('a card number in free text is masked even with no key', () => {
  assert.equal(maskText('charged card 4111111111111111 ok'), 'charged card *** ok');
  assert.equal(mask({ message: 'pan=5555555555554444' }).message, 'pan=***');
});

test('long digit runs that are not card numbers survive', () => {
  // a long uid (20 digits), a terminal (10), a 16-digit run that fails the Luhn check
  const text = 'uid 26010203040512340001 terminal 0000001234 ref 1234567890123456';
  assert.equal(maskText(text), text);
});

test('every key in the spec list is covered', () => {
  for (const key of SPEC_KEYS) {
    assert.ok(MASKED_KEYS.includes(key), `${key} missing from MASKED_KEYS`);
    assert.equal(mask({ [key]: 'v' })[key], '***', `${key} as object key`);
    assert.equal(maskText(`{"${key}":"v"}`), `{"${key}":"***"}`, `${key} in JSON text`);
    assert.equal(maskText(`{ ${key}: 'v' }`), `{ ${key}: '***' }`, `${key} in inspect text`);
  }
});

test('audit and file card fields are masked', () => {
  assert.equal(mask({ data: { primary_account_number: '4111110000000000' } }).data.primary_account_number, '***');
  assert.equal(mask({ rest_data: { card_no: '411111******0000' } }).rest_data.card_no, '***');
  assert.equal(maskText("{ primary_account_number: '4111', card_no: '1' }"), "{ primary_account_number: '***', card_no: '***' }");
});

test('request-signing values are masked: signature, salt, access key', () => {
  const masked = maskText("headers: { signature: 'ZGM1MDhkMzFh', salt: 'C9e1dSTHQ', access_key: 'ak_1', timestamp: 1795075445 }");
  assert.doesNotMatch(masked, /ZGM1MDhkMzFh|C9e1dSTHQ|ak_1/);
  assert.match(masked, /timestamp: 1795075445/);
});
