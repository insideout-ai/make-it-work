// Regression tests for the findings of an independent review of the helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mask, maskText } from '../lib/mask.mjs';
import { assertReadOnlySql, assertReadOnlyPipeline, assertAllowedCollection, GuardError } from '../lib/guards.mjs';
import { planMongoQuery } from '../lib/mongo-plan.mjs';
import { createOsClient, OsAuthError } from '../lib/os-client.mjs';
import { collectHits, resolveSearchDate } from '../lib/timeline.mjs';
import { resolveEnv } from '../lib/env.mjs';
import { CONFIG } from './support/config.mjs';

const PROD = resolveEnv('prod', CONFIG).os;
const ok = (body) => ({ status: 200, headers: {}, body: typeof body === 'string' ? body : JSON.stringify(body) });
const client = (responder) => {
  const calls = [];
  const c = createOsClient(PROD, {
    getSecret: () => 'a=1',
    request: async (options, body) => { calls.push({ options, body: body && JSON.parse(body) }); return responder(calls.length); },
  });
  return { c, calls };
};
const hits = (n, offset = 0) => Array.from({ length: n }, (_, i) => ({ _index: 'i', _id: `d${offset + i}`, _source: { timestamp: offset + i } }));

// ---------- C1: the index argument must not be able to reach another endpoint ----------

const BAD_INDICES = [
  'qa-logs-2026-11-18/_delete_by_query?conflicts=proceed&x=',
  'qa-logs-2026-11-18/_doc?x=',
  'qa-logs-2026-11-18/_close',
  '_all', '_cluster', 'a,_all', '../x', 'a b', 'a%2F_doc', 'a?x=1', 'a#b', '', '-x',
];
for (const index of BAD_INDICES) {
  test(`C1 refuses index ${JSON.stringify(index)} before any request`, async () => {
    const { c, calls } = client(() => ok({ hits: { total: { value: 0 }, hits: [] } }));
    await assert.rejects(c.search(index, {}), GuardError);
    await assert.rejects(c.count(index, {}), GuardError);
    await assert.rejects(c.searchAll(index, {}), GuardError);
    assert.equal(calls.length, 0);
  });
}
for (const index of ['qa-logs-2026-11-18', 'prd-logs-*', 'app-logs-2026-11-18,qa-logs-2026-11-18', 'audit-logs']) {
  test(`C1 allows index ${index}`, async () => {
    const { c } = client(() => ok({ hits: { total: { value: 0 }, hits: [] } }));
    await assert.doesNotReject(c.search(index, {}));
  });
}

// ---------- C2: card and secret fields the services really use ----------

const CARD_KEYS = [
  'PAN', 'CVV', 'expirationDate', 'expiration_date', 'expirationMonth', 'expirationYear', 'securityCode',
  'security_code', 'expiryDate', 'card_num', 'CardNumber', 'pinBlock', 'card_cvv', 'track_2_data', 'track_1_Data',
  'track_3_data', 'expiration_date_YYMM', 'icc_system_related_data', 'new_pin_data',
  'extended_primary_account_number', 'raw_data',
];
for (const key of CARD_KEYS) {
  test(`C2 masks key ${key} in objects and in text`, () => {
    assert.equal(mask({ [key]: 'v' })[key], '***');
    assert.equal(maskText(`{ ${key}: 'v' }`), `{ ${key}: '***' }`);
    assert.equal(maskText(`{"${key}":"v"}`), `{"${key}":"***"}`);
  });
}

for (const key of ['secret_key', 'ok_secret_key', 'password', 'mysql_config_mysql_connection_password', 'APIKey', 'Authorization']) {
  test(`C2 masks secret key ${key}`, () => {
    assert.equal(mask({ [key]: 'v' })[key], '***');
    assert.equal(maskText(`{ ${key}: 'v' }`), `{ ${key}: '***' }`);
  });
}

test('C2 identifiers that only resemble card keys survive', () => {
  const src = {
    tracking_number: 't1', company_pin: 'c', payment_expiration_at: '2026-11-25', expected_amount: 5,
    authorization_code: 'A1', span: 3, uid: '26010203040512340001', terminal: '0000001234',
  };
  assert.deepEqual(mask(src), src);
  const text = "{ tracking_number: 't1', payment_expiration_at: '2026', expected_amount: 5, uid: '26010203040512340001' }";
  assert.equal(maskText(text), text);
});

test('C2 track 2 data loses expiry and discretionary data too', () =>
  assert.equal(maskText('track: 4111111111111111=27122010000012300000 end'), 'track: *** end'));

test('C2 JSON nested as an escaped string', () =>
  assert.equal(
    maskText('{"body":"{\\"card\\":{\\"cvv\\":\\"123\\",\\"expiration_month\\":\\"12\\"}}"}'),
    '{"body":"{\\"card\\":{\\"cvv\\":\\"***\\",\\"expiration_month\\":\\"***\\"}}"}',
  ));

test('C2 python repr, form encoding and XML', () => {
  assert.equal(maskText("{'cvv': '123', 'expiration_month': '12', 'amount': 5}"), "{'cvv': '***', 'expiration_month': '***', 'amount': 5}");
  assert.equal(maskText('cvv=123&expiry=1227&amount=5'), 'cvv=***&expiry=***&amount=5');
  assert.equal(maskText('<cvv>123</cvv><amount>5</amount>'), '<cvv>***</cvv><amount>5</amount>');
});

test('C2 a masked key whose value is an object or a list, in text', () => {
  assert.equal(maskText('{"expiration":{"month":"12","year":"27"},"a":1}'), '{"expiration":***,"a":1}');
  assert.equal(maskText('{"cvv":["123"],"a":1}'), '{"cvv":***,"a":1}');
});

test('C2 card numbers written in groups', () => {
  assert.equal(maskText('card 4111 1111 1111 1111 ok'), 'card *** ok');
  assert.equal(maskText('card 4111-1111-1111-1111 ok'), 'card *** ok');
});

test('C2 a card number stored as a number', () => {
  assert.equal(mask({ acct: 4111111111111111 }).acct, '***');
  assert.equal(mask({ timestamp: 1795011440495, amount: 4111 }).timestamp, 1795011440495);
});

test('C2 an API secret key value is masked wherever it appears', () => {
  const key = `sk_${'ab12'.repeat(10)}`;
  assert.equal(maskText(`using ${key} now`), 'using sk_*** now');
  assert.equal(mask({ note: `k=${key}` }).note, 'k=sk_***');
  assert.equal(maskText(`x${'ab12'.repeat(10)} task_0123456789abcdef0123 stays`), `x${'ab12'.repeat(10)} task_0123456789abcdef0123 stays`);
});

// ---------- I1, I2, I9, I10: mongo ----------

test('I1 a projection or sort cannot carry server-side code', () => {
  const base = { collection: 'files', filterRaw: '{}' };
  assert.throws(() => planMongoQuery({ ...base, project: '{"x":{"$function":{"body":"f","args":[],"lang":"js"}}}' }), GuardError);
  assert.throws(() => planMongoQuery({ ...base, project: '{"x":{"$where":"1"}}' }), GuardError);
  assert.throws(() => planMongoQuery({ ...base, sort: '{"x":{"$function":{}}}' }), GuardError);
  assert.throws(() => planMongoQuery({ ...base, sort: '{"x":"up"}' }), GuardError);
});

test('I1 a plain find plan', () => {
  const plan = planMongoQuery({ collection: 'files', filterRaw: '{"type":"SETTLEMENT"}', sort: '{"_id":-1}', project: '{"name":1}', limit: '5' });
  assert.deepEqual(plan, { mode: 'find', collection: 'files', filter: { type: 'SETTLEMENT' }, sort: { _id: -1 }, project: { name: 1 }, limit: 5 });
});

test('I2 --count with --agg is refused instead of counting the whole collection', () =>
  assert.throws(() => planMongoQuery({ collection: 'files', agg: '[{"$match":{"a":1}}]', count: true }), /--count cannot be combined with --agg/));

test('I2 --count uses the filter', () =>
  assert.deepEqual(planMongoQuery({ collection: 'files', filterRaw: '{"a":1}', count: true }), { mode: 'count', collection: 'files', filter: { a: 1 } }));

test('I9 limits are clamped and defaulted', () => {
  assert.equal(planMongoQuery({ collection: 'files' }).limit, 20);
  assert.equal(planMongoQuery({ collection: 'files', limit: '100000' }).limit, 500);
  assert.equal(planMongoQuery({ collection: 'files', limit: '-3' }).limit, 1);
});

test('I10 pipeline stages are an allow-list', () => {
  for (const stage of ['$currentOp', '$changeStream', '$_internalJsEmit', '$listSessions', '$collStats', '$indexStats', '$planCacheStats']) {
    assert.throws(() => assertReadOnlyPipeline([{ [stage]: {} }]), GuardError, stage);
  }
  assert.throws(() => assertReadOnlyPipeline([{ $facet: { a: [{ $currentOp: {} }] } }]), GuardError);
  assert.throws(() => assertReadOnlyPipeline([{ $match: {}, $out: 'x' }]), GuardError);
  assert.doesNotThrow(() => assertReadOnlyPipeline([
    { $match: { a: 1 } }, { $project: { a: 1 } }, { $sort: { a: 1 } }, { $limit: 5 }, { $skip: 1 }, { $unwind: '$a' },
    { $group: { _id: '$a', n: { $sum: 1 } } }, { $count: 'n' }, { $addFields: { b: 1 } }, { $sortByCount: '$a' },
    { $lookup: { from: 'files', localField: 'a', foreignField: 'b', as: 'c' } }, { $facet: { a: [{ $match: {} }] } },
  ]));
});

test('I10 collection names: only plain names, nothing that smells of card data or secrets', () => {
  for (const name of ['card_numbers_v2', 'pci_data_backup', 'system.views', 'system.profile', 'pan_store', 'secrets', 'api_keys', 'a.b', 'a$b', '']) {
    assert.throws(() => assertAllowedCollection(name), GuardError, name);
  }
  assert.throws(() => assertReadOnlyPipeline([{ $unionWith: { $symbol: 'pci_data' } }]), GuardError);
  assert.throws(() => assertReadOnlyPipeline([{ $lookup: { from: { x: 'pci_data' }, as: 'c' } }]), GuardError);
  for (const name of ['settlement_status', 'original_transactions', 'device_status', 'payout_status', 'records']) {
    assert.doesNotThrow(() => assertAllowedCollection(name));
  }
});

test('minor: odd filter keys are not a crash or a false refusal', () => {
  assert.doesNotThrow(() => planMongoQuery({ collection: 'files', filterRaw: '{"constructor":1}' }));
  assert.doesNotThrow(() => planMongoQuery({ collection: 'files', filterRaw: '{"__proto__":1}' }));
});

// ---------- I3, I9: SQL ----------

const SQL_REFUSED = [
  'SELECT `sleep`(25)',
  "SELECT `load_file`('/etc/passwd')",
  "SELECT `get_lock`('x',100)",
  'DESC ANALYZE SELECT 1',
  'DESCRIBE ANALYZE DELETE t1 FROM t1 JOIN t2',
  'DESCRIBE SELECT 1',
  'EXPLAIN FORMAT=JSON DELETE FROM t',
  'SELECT SOURCE_POS_WAIT(1,2)',
  "SELECT WAIT_FOR_EXECUTED_GTID_SET('x')",
  'SELECT MASTER_POS_WAIT(1,2)',
  'SHOW CREATE USER current_user()',
  'SHOW PROCESSLIST',
  'SHOW GRANTS',
  'SHOW VARIABLES',
  'SELECT * FROM mysql.user',
  'SELECT * FROM `mysql`.`user`',
  'SELECT * FROM performance_schema.threads',
  "SELECT '\\' FROM t FOR UPDATE -- '",
  'SELECT * FROM t LIMIT 100000000',
  'SELECT * FROM t LIMIT 0, 5000',
];
for (const bad of SQL_REFUSED) {
  test(`I3 refuses: ${bad}`, () => assert.throws(() => assertReadOnlySql(bad), GuardError));
}

const SQL_ALLOWED = [
  'EXPLAIN FORMAT=JSON SELECT 1',
  'EXPLAIN SELECT * FROM t',
  'DESCRIBE payments',
  'DESC `payments`',
  'SHOW TABLES',
  "SHOW TABLES LIKE 'payment%'",
  'SHOW FULL COLUMNS FROM payments',
  'SHOW INDEX FROM payments',
  'SHOW CREATE TABLE payments',
  "SELECT table_name FROM information_schema.columns WHERE table_schema='app'",
  'SELECT `payment_token` FROM `payments` LIMIT 5',
];
for (const good of SQL_ALLOWED) {
  test(`I3 allows: ${good}`, () => assert.doesNotThrow(() => assertReadOnlySql(good)));
}

test('I9 an inner LIMIT does not stop the outer one being added', () =>
  assert.match(assertReadOnlySql('SELECT * FROM big WHERE id IN (SELECT id FROM x LIMIT 1)'), /\) LIMIT 200$/));

test('I9 a trailing LIMIT up to 1000 is kept as written', () => {
  assert.equal(assertReadOnlySql('SELECT * FROM t LIMIT 1000'), 'SELECT * FROM t LIMIT 1000');
  assert.equal(assertReadOnlySql('SELECT * FROM t LIMIT 10 OFFSET 20'), 'SELECT * FROM t LIMIT 10 OFFSET 20');
});

// ---------- I4, I7: OpenSearch results that look complete but are not ----------

test('I4 fewer lines collected than the store reported is flagged', async () => {
  // page 2 repeats 50 documents of page 1: 950 unique of 1000
  const pages = [hits(900, 0), hits(100, 850)];
  const { c } = client((n) => ok({ hits: { total: { value: 1000 }, hits: pages[n - 1] ?? [] } }));
  const result = await c.searchAll('i', {});
  assert.equal(result.hits.length, 950);
  assert.equal(result.truncated, true);
});

test('I4 exactly max hits with nothing more is not flagged', async () => {
  const { c } = client((n) => ok({ hits: { total: { value: 900 }, hits: n === 1 ? hits(900) : [] } }));
  const result = await c.searchAll('i', {}, { max: 900 });
  assert.equal(result.hits.length, 900);
  assert.equal(result.truncated, false);
});

test('I7 searchAll reports a missing index', async () => {
  const { c } = client(() => ({ status: 404, headers: {}, body: JSON.stringify({ error: { type: 'index_not_found_exception' } }) }));
  assert.equal((await c.searchAll('i', {})).missing, true);
});

test('I7 a gateway error with an HTML body is an error, not "credentials expired"', async () => {
  for (const status of [500, 502, 504]) {
    const { c } = client(() => ({ status, headers: {}, body: '<html>Bad Gateway</html>' }));
    await assert.rejects(c.search('i', {}), (err) => !(err instanceof OsAuthError) && new RegExp(String(status)).test(err.message));
  }
});

test('I7 a 200 body with no hits object is an error, and an embedded 401 is an auth error', async () => {
  const a = client(() => ok({ something: 'else' }));
  await assert.rejects(a.c.search('i', {}), /unexpected response/);
  const b = client(() => ok({ statusCode: 401, error: 'Unauthorized', message: 'Unauthorized' }));
  await assert.rejects(b.c.search('i', {}), OsAuthError);
});

test('I7 a timed out or partly failed search is marked partial', async () => {
  const a = client(() => ok({ timed_out: true, hits: { total: { value: 1 }, hits: hits(1) } }));
  assert.equal((await a.c.search('i', {})).partial, true);
  const b = client(() => ok({ _shards: { total: 5, failed: 2 }, hits: { total: { value: 1 }, hits: hits(1) } }));
  assert.equal((await b.c.search('i', {})).partial, true);
  const d = client(() => ok({ _shards: { total: 5, failed: 0 }, hits: { total: { value: 1 }, hits: hits(1) } }));
  assert.equal((await d.c.search('i', {})).partial, undefined);
});

test('I7 count on a missing index is null, not zero', async () => {
  const { c } = client(() => ({ status: 404, headers: {}, body: JSON.stringify({ error: { type: 'index_not_found_exception' } }) }));
  assert.equal(await c.count('i', {}), null);
});

test('I8 TLS verification is relaxed only for an env that says its log store has a private certificate', async () => {
  const seen = [];
  const request = async (options) => { seen.push(options.rejectUnauthorized); return ok({ hits: { total: { value: 0 }, hits: [] } }); };
  await createOsClient({ ...PROD, allowSelfSigned: true }, { getSecret: () => 'a=1', request }).search('i', {});
  const { allowSelfSigned: _dropped, ...strict } = PROD;
  await createOsClient(strict, { getSecret: () => 'a=1', request }).search('i', {});
  assert.deepEqual(seen, [false, true]);
  assert.throws(() => createOsClient({ ...PROD, host: 'logs.example.com/_all?x=' }), /plain host name/);
});

test('I3 a table the config blocks is refused, however it is written', () => {
  const blocked = { blockedTables: ['api_keys'] };
  for (const sql of ['SELECT secret FROM api_keys', 'SELECT * FROM app.api_keys', 'SELECT * FROM `API_KEYS`', 'DESCRIBE api_keys']) {
    assert.throws(() => assertReadOnlySql(sql, blocked), GuardError, sql);
  }
  assert.doesNotThrow(() => assertReadOnlySql('SELECT * FROM api_keys_audit_summary', blocked));
  assert.doesNotThrow(() => assertReadOnlySql('SELECT * FROM api_keys', { blockedTables: [] }));
});

// ---------- I5, I6: timeline ----------

function store({ seed = {}, lines = {}, direct = {}, missing = [] }) {
  const calls = [];
  return {
    calls,
    async search(index, dsl) {
      calls.push({ fn: 'search', index, dsl });
      if (missing.includes(index)) return { total: 0, hits: [], missing: true };
      const s = seed[index] ?? { total: 0, ops: [] };
      return { total: s.total, hits: [], aggregations: { ops: { buckets: s.ops.map((key) => ({ key })) } } };
    },
    async searchAll(index, dsl, opts) {
      calls.push({ fn: 'searchAll', index, dsl, opts });
      const by_ops = Boolean(dsl.query.bool);
      const found = (by_ops ? lines[index] : direct[index]) ?? [];
      return { total: found.length, hits: found, truncated: false };
    },
  };
}

test('I5 an operation that runs past midnight is fetched from the next day too', async () => {
  const s = store({
    seed: { d1: { total: 3, ops: ['op1'] }, d2: { total: 0, ops: [] } },
    lines: { d1: [{ _id: 'a', timestamp: 1, operation_id: 'op1' }], d2: [{ _id: 'b', timestamp: 2, operation_id: 'op1' }] },
  });
  const result = await collectHits(s, { kind: 'uid', value: '1' }, ['d1', 'd2']);
  assert.deepEqual(result.hits.map((h) => h._id), ['a', 'b']);
  assert.deepEqual(s.calls.filter((c) => c.fn === 'searchAll').map((c) => c.index), ['d1', 'd2']);
});

test('I5 nothing is fetched when no day mentions the id', async () => {
  const s = store({ seed: { d1: { total: 0, ops: [] } } });
  const result = await collectHits(s, { kind: 'uid', value: '1' }, ['d1']);
  assert.equal(s.calls.filter((c) => c.fn === 'searchAll').length, 0);
  assert.deepEqual(result.hits, []);
});

test('I6 lines that mention the id but carry no operation id are still returned', async () => {
  const s = store({ seed: { d1: { total: 37, ops: [] } }, direct: { d1: [{ _id: 'x', timestamp: 5 }, { _id: 'y', timestamp: 6 }] } });
  const result = await collectHits(s, { kind: 'uid', value: '1' }, ['d1']);
  assert.deepEqual(result.hits.map((h) => h._id), ['x', 'y']);
});

test('I7 a partial seed or fetch is carried into the result', async () => {
  const s = store({ seed: { d1: { total: 1, ops: ['op1'] } }, lines: { d1: [{ _id: 'a', timestamp: 1 }] } });
  const original = s.searchAll.bind(s);
  s.searchAll = async (...args) => ({ ...(await original(...args)), partial: true });
  assert.equal((await collectHits(s, { kind: 'uid', value: '1' }, ['d1'])).partial, true);
});

test('minor: an automation uid whose digits are not a date falls back to today instead of crashing', () => {
  const now = new Date('2026-11-18T10:00:00Z');
  assert.deepEqual(resolveSearchDate({ uid_clock: '2099-47-83T12:00:00', now }), { date: '2026-11-18', note: 'uid clock 2099-47-83T12:00:00 is not a real date; searching around today. Pass --date to choose the day.' });
  assert.deepEqual(resolveSearchDate({ uid_clock: '2026-10-18T21:54:54', now }), { date: '2026-10-18', note: null });
  assert.deepEqual(resolveSearchDate({ explicit: '2026-10-01', uid_clock: '2026-10-18T21:54:54', now }), { date: '2026-10-01', note: null });
  assert.deepEqual(resolveSearchDate({ now }), { date: '2026-11-18', note: null });
  assert.throws(() => resolveSearchDate({ explicit: '2026-02-30', now }), /not a real date/);
});

test('C2 a card field nested under an ordinary key, in text', () => {
  assert.equal(maskText("{ card: { cvv: '123', name: 'x' }, amount: 5 }"), "{ card: { cvv: '***', name: 'x' }, amount: 5 }");
  assert.equal(maskText('{"card":{"cvv":"123"},"list":[{"pan":"4"}]}'), '{"card":{"cvv":"***"},"list":[{"pan":"***"}]}');
  assert.equal(maskText("{ outer: { mid: { inner: { cvv: '1' } } } }"), "{ outer: { mid: { inner: { cvv: '***' } } } }");
  assert.equal(maskText("{ note: 'card cvv: 123 used' }"), "{ note: 'card cvv: *** used' }");
});

test('C2 flags and results about a card field are not card data', () => {
  const src = {
    cvv_check: 'pass', payment_cvv_check: 'fail', flag_cvv2: 'NOT_TYPED', must_cvv: 'NOT_REQUIRED',
    maskedCardNumber: '411111******1111', is_cvv_required: true, cvv_result: 'M', expiration_check: 'ok',
  };
  assert.deepEqual(mask(src), src);
  assert.equal(maskText("{ cvv_check: 'pass', must_cvv: 'NOT_REQUIRED' }"), "{ cvv_check: 'pass', must_cvv: 'NOT_REQUIRED' }");
  // ...but the values themselves still are
  assert.equal(mask({ cvv2_number: '0000', cvv: '1', card_cvv: '2' }).cvv2_number, '***');
  // and a secret is never exempted by a suffix
  assert.equal(mask({ secret_key_status: 'x', password_check: 'y' }).secret_key_status, '***');
});
