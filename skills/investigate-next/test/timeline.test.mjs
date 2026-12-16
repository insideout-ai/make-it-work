import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG } from './support/config.mjs';
import { indexDates, buildTimeline, collectHits, safeFileName, isNoise, timelineSettings } from '../lib/timeline.mjs';

test('a uid near midnight searches the neighbouring days', () =>
  assert.deepEqual(indexDates('2026-11-01', 1), ['2026-10-31', '2026-11-01', '2026-11-02']));

test('month and year boundaries', () =>
  assert.deepEqual(indexDates('2026-01-01', 1), ['2025-12-31', '2026-01-01', '2026-01-02']));

test('span 0 is the day itself, and a full timestamp is accepted', () =>
  assert.deepEqual(indexDates('2026-10-18T21:54:54', 0), ['2026-10-18']));

test('a bad date is refused', () => assert.throws(() => indexDates('18/10/2026', 1), /YYYY-MM-DD/));

const SETTINGS = timelineSettings(CONFIG);

const HITS = [
  { timestamp: 2000, label: 'payment-service', level: 'error', message: 'X/y - failed', params: { a: 1 }, operation_id: 'op1' },
  { timestamp: 1000, label: 'api-gateway', level: 'info', message: 'A/b - start', params: '{}', operation_id: 'op1' },
  {
    timestamp: 1500, label: 'gateway-connector', level: 'info',
    message: 'P/sendRequest - response=', params: { responseCode: 'D-30' }, operation_id: 'op2',
  },
];

test('header and ordering', () => {
  const t = buildTimeline(HITS, SETTINGS);
  assert.deepEqual(t.header.services, ['api-gateway', 'gateway-connector', 'payment-service']);
  assert.deepEqual(t.header.operations, ['op1', 'op2']);
  assert.equal(t.header.count, 3);
  assert.match(t.header.first_error, /X\/y - failed/);
  assert.equal(t.header.gateway_responses.length, 1);
  assert.match(t.header.gateway_responses[0], /D-30/);
  assert.equal(t.header.truncated, false);
  assert.match(t.lines[0], /^00:00:01\.000  api-gateway  info  A\/b - start/);
  assert.match(t.lines[2], /^00:00:02\.000  payment-service  error  X\/y - failed \| \{"a":1\}$/);
});

test('the input order is left untouched', () => {
  const copy = HITS.map((h) => h.timestamp);
  buildTimeline(HITS);
  assert.deepEqual(HITS.map((h) => h.timestamp), copy);
});

test('params are cut and string params are accepted', () => {
  const t = buildTimeline([{ timestamp: 1, label: 'l', level: 'info', message: 'm', params: 'x'.repeat(1000) }], { paramChars: 50 });
  assert.ok(t.lines[0].length < 120);
  assert.match(t.lines[0], /…$/);
});

test('a line with no params has no separator', () => {
  const t = buildTimeline([{ timestamp: 1, label: 'l', level: 'info', message: 'm' }]);
  assert.equal(t.lines[0], '00:00:00.001  l  info  m');
});

test('missing fields do not break a line', () => {
  const t = buildTimeline([{ timestamp: 1 }]);
  assert.equal(t.lines[0], '00:00:00.001  ?  ?  ');
});

test('truncation is stated in the header', () =>
  assert.equal(buildTimeline([], { truncated: true }).header.truncated, true));

test('no hits is an empty timeline, not a throw', () => {
  const t = buildTimeline([]);
  assert.deepEqual(t.lines, []);
  assert.equal(t.header.count, 0);
  assert.equal(t.header.first_error, null);
});

const CODEC = [
  { timestamp: 1, label: 'network-bridge', level: 'info', message: 'AmountCodec/unpack - start with', params: ['0 099'] },
  { timestamp: 2, label: 'network-bridge', level: 'info', message: 'AmountCodec/unpack - ended with', params: { reference: '99000001' } },
  { timestamp: 3, label: 'network-bridge', level: 'info', message: 'HeaderCodec/pack - start' },
  { timestamp: 4, label: 'network-bridge', level: 'info', message: 'AmountCodec/pack - end - result:', params: ['000000000100'] },
  { timestamp: 5, label: 'network-bridge', level: 'info', message: 'Frame/encode - result: A0019398…' },
  { timestamp: 6, label: 'network-bridge', level: 'error', message: 'SecurityCodec/pack - error', params: {} },
  { timestamp: 7, label: 'network-bridge', level: 'info', message: 'MessageService/processMessage - end' },
];

test('noise lines are hidden on request, parsed values and errors never', () => {
  const t = buildTimeline(CODEC, { hideNoise: true, ...SETTINGS });
  assert.equal(t.header.count, 7);
  assert.equal(t.header.hidden, 4);
  assert.equal(t.lines.length, 3);
  assert.match(t.lines[0], /unpack - ended with.*99000001/);
  assert.match(t.lines[1], /SecurityCodec\/pack - error/);
  assert.match(t.header.first_error, /SecurityCodec/);
});

test('without the option every line is printed', () => {
  const t = buildTimeline(CODEC, SETTINGS);
  assert.equal(t.lines.length, 7);
  assert.equal(t.header.hidden, 0);
});

test('with no configured noise nothing is hidden and no line is a gateway response', () => {
  const t = buildTimeline([...CODEC, ...HITS], { hideNoise: true, ...timelineSettings({}) });
  assert.equal(t.header.hidden, 0);
  assert.deepEqual(t.header.gateway_responses, []);
});

test('an ordinary service line is never noise, and a bad pattern names its config key', () => {
  assert.equal(isNoise({ level: 'info', message: 'PaymentService/createPayment - start' }, SETTINGS.noise), false);
  assert.equal(isNoise({ level: 'info', message: 'HttpClient/request - start' }, SETTINGS.noise), false);
  assert.throws(() => timelineSettings({ timeline: { noise: ['('] } }), /timeline\.noise/);
});

test('file names are safe', () => {
  assert.equal(safeFileName('payment_0123'), 'payment_0123');
  assert.equal(safeFileName('../../etc/passwd'), '.._.._etc_passwd');
  assert.equal(safeFileName('some free text 123'), 'some_free_text_123');
});

// A fake log store: one index per day, canned answers per query kind.
function fakeClient({ seedOps = {}, lines = {}, missing = [], truncatedIndex = null }) {
  const calls = [];
  return {
    calls,
    async search(index, dsl) {
      calls.push({ fn: 'search', index, dsl });
      if (missing.includes(index)) return { total: 0, hits: [], missing: true };
      const buckets = (seedOps[index] ?? []).map((key) => ({ key }));
      return { total: buckets.length, hits: [], aggregations: { ops: { buckets } } };
    },
    async searchAll(index, dsl, opts) {
      calls.push({ fn: 'searchAll', index, dsl, opts });
      return { total: (lines[index] ?? []).length, hits: lines[index] ?? [], truncated: index === truncatedIndex };
    },
  };
}

test('an operation id seeds with a phrase match on operation_id', async () => {
  const client = fakeClient({ seedOps: { 'i-2026-10-18': ['op1'] }, lines: { 'i-2026-10-18': [{ timestamp: 5, operation_id: 'op1' }] } });
  const result = await collectHits(client, { kind: 'operation_id', value: 'op1' }, ['i-2026-10-18']);
  assert.deepEqual(client.calls[0].dsl.query, { match_phrase: { operation_id: 'op1' } });
  assert.equal(result.hits.length, 1);
});

test('any other id seeds with a quoted phrase across all fields', async () => {
  const client = fakeClient({});
  await collectHits(client, { kind: 'uid', value: '26010203040512340001' }, ['i-2026-10-18']);
  assert.deepEqual(client.calls[0].dsl.query, {
    query_string: { query: '"26010203040512340001"', lenient: true },
  });
});

test('quotes and backslashes in free text are escaped', async () => {
  const client = fakeClient({});
  await collectHits(client, { kind: 'text', value: 'a "b" \\c' }, ['i']);
  assert.equal(client.calls[0].dsl.query.query_string.query, '"a \\"b\\" \\\\c"');
});

test('the fetch follows the seed operations and operations they started', async () => {
  const client = fakeClient({ seedOps: { i1: ['op1', 'op2'] }, lines: { i1: [{ timestamp: 1, operation_id: 'op1' }] } });
  await collectHits(client, { kind: 'token', value: 'payment_x' }, ['i1']);
  const fetch = client.calls.find((c) => c.fn === 'searchAll');
  assert.deepEqual(fetch.dsl.query, {
    bool: {
      should: [
        { terms: { 'operation_id.keyword': ['op1', 'op2'] } },
        { terms: { 'source_operation_id.keyword': ['op1', 'op2'] } },
      ],
      minimum_should_match: 1,
    },
  });
});

test('a missing index is skipped and reported', async () => {
  const client = fakeClient({ missing: ['i0'], seedOps: { i1: ['op1'] }, lines: { i1: [{ timestamp: 1, operation_id: 'op1' }] } });
  const result = await collectHits(client, { kind: 'uid', value: '1' }, ['i0', 'i1']);
  assert.deepEqual(result.missing_indices, ['i0']);
  assert.equal(result.hits.length, 1);
});

test('an index with no seed hits is not fetched', async () => {
  const client = fakeClient({ seedOps: { i1: [] } });
  const result = await collectHits(client, { kind: 'uid', value: '1' }, ['i1']);
  assert.equal(client.calls.filter((c) => c.fn === 'searchAll').length, 0);
  assert.deepEqual(result.hits, []);
});

test('hits from several days come back in time order, and the cap is shared', async () => {
  const client = fakeClient({
    seedOps: { i1: ['op1'], i2: ['op1'] },
    lines: { i1: [{ timestamp: 30 }, { timestamp: 10 }], i2: [{ timestamp: 20 }] },
  });
  const result = await collectHits(client, { kind: 'uid', value: '1' }, ['i1', 'i2'], { max: 100 });
  assert.deepEqual(result.hits.map((h) => h.timestamp), [10, 20, 30]);
  const fetches = client.calls.filter((c) => c.fn === 'searchAll');
  assert.equal(fetches[0].opts.max, 100);
  assert.equal(fetches[1].opts.max, 98);
});

test('truncation in any index is reported', async () => {
  const client = fakeClient({ seedOps: { i1: ['op1'] }, lines: { i1: [{ timestamp: 1 }] }, truncatedIndex: 'i1' });
  assert.equal((await collectHits(client, { kind: 'uid', value: '1' }, ['i1'])).truncated, true);
});

test('more seed operations than the limit is reported as truncation', async () => {
  const ops = Array.from({ length: 21 }, (_, i) => `op${i}`);
  const client = fakeClient({ seedOps: { i1: ops }, lines: { i1: [{ timestamp: 1 }] } });
  const result = await collectHits(client, { kind: 'uid', value: '1' }, ['i1'], { maxOps: 20 });
  assert.equal(result.truncated, true);
});

test('several gateway response markers: a line holding any of them is listed', () => {
  const hits = [
    { timestamp: 1, level: 'info', label: 'a', message: 'ConnectorA/send - raw answer', params: '' },
    { timestamp: 2, level: 'info', label: 'b', message: 'ConnectorB/call HasError=false', params: '' },
    { timestamp: 3, level: 'info', label: 'c', message: 'Service/step - start', params: '' },
  ];
  const settings = timelineSettings({ timeline: { gatewayResponseMarker: ['raw answer', 'HasError='] } });
  assert.equal(buildTimeline(hits, settings).header.gateway_responses.length, 2);
  assert.equal(buildTimeline(hits, timelineSettings({ timeline: { gatewayResponseMarker: 'raw answer' } })).header.gateway_responses.length, 1);
  assert.equal(timelineSettings({ timeline: { gatewayResponseMarker: [] } }).gatewayResponseMarker, null);
});
