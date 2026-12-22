import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCsv, hitsFromCsv, selectHits } from '../lib/csv-logs.mjs';
import { configFile } from './support/config.mjs';

const CLI = fileURLToPath(new URL('../bin/csv-timeline.mjs', import.meta.url));
const UID = '26010203040512340001';

// A Discover export: "time" in the browser's zone, the whole document as JSON in "_source".
const csvCell = (value) => `"${String(value).replace(/"/g, '""')}"`;
function discoverExport(docs) {
  const rows = docs.map((doc) => [csvCell('Nov 25, 2026 @ 05:00:43.603'), csvCell(JSON.stringify({ _id: '1795582843603439360.0', _type: ' - ', _score: '', _index: 'qa-logs-2026-11-25', ...doc }))].join(','));
  return ['"time","_source"', ...rows].join('\n');
}
const DOCS = [
  { label: 'payment-service', level: 'error', message: 'PaymentService/createPayment - error', params: "[ { error_code: 'ERROR_CREATE_PAYMENT_UNSUPPORTED_TYPE' } ]", operation_id: 'op-pay', source_operation_id: 'op-bridge', timestamp: '1,795,582,843,603' },
  { label: 'network-bridge', level: 'info', message: 'MessageService/processMessage - start', params: `[ { uid: '${UID}', card: { number: '4111111111111111' } } ]`, operation_id: 'op-bridge', source_operation_id: '', timestamp: '1,795,582,843,500' },
  { label: 'api-gateway', level: 'info', message: 'forward to payments', params: '[ "card 4111 1111 1111 1111" ]', operation_id: 'op-bridge', source_operation_id: '', timestamp: '1,795,582,843,550' },
  { label: 'wallet-service', level: 'info', message: 'unrelated', params: '', operation_id: 'op-other', source_operation_id: '', timestamp: '1,795,582,843,700' },
];

function file(text, name = 'export.csv') {
  const path = join(mkdtempSync(join(tmpdir(), 'csv-logs-')), name);
  writeFileSync(path, text);
  return path;
}
const CONFIG_FILE = configFile();
const run = (...args) => spawnSync('node', [CLI, ...args], { encoding: 'utf8', env: { ...process.env, INVESTIGATE_CONFIG: CONFIG_FILE } });

test('parseCsv reads quotes, doubled quotes, commas and newlines inside a field, and CRLF', () => {
  assert.deepEqual(parseCsv('a,"b ""q"", c"\r\n"line1\nline2",x\n'), [['a', 'b "q", c'], ['line1\nline2', 'x']]);
});

test('a Discover export becomes hits with a numeric UTC timestamp and its env', () => {
  const { hits, env, skipped, time_source } = hitsFromCsv(discoverExport(DOCS));
  assert.equal(hits.length, 4);
  assert.equal(skipped, 0);
  assert.equal(env, 'qa');
  assert.equal(time_source, 'timestamp');
  assert.equal(hits[0].timestamp, 1795582843603);
  assert.equal(hits[0]._id, undefined);
  assert.equal(hits[0].label, 'payment-service');
});

test('an export of chosen columns is read too, and a row that is not a log line is skipped', () => {
  const text = 'timestamp,label,level,message,operation_id\n"1,795,582,843,603",payment-service,info,hello,op-1\n,,,,\n';
  const { hits, skipped } = hitsFromCsv(text);
  assert.deepEqual(hits.map((hit) => [hit.timestamp, hit.label, hit.message]), [[1795582843603, 'payment-service', 'hello']]);
  assert.equal(skipped, 1);
});

test('without a timestamp field the time column is read and said to be local', () => {
  const { hits, time_source } = hitsFromCsv('time,label,message\n"Nov 25, 2026 @ 05:00:43.603",payment-service,hello\n');
  assert.equal(time_source, 'time column (this machine\'s zone)');
  assert.ok(Number.isFinite(hits[0].timestamp));
});

test('an index is matched to its env by the configured prefix, which need not be the env name', () => {
  const text = discoverExport(DOCS).replaceAll('qa-logs-2026-11-25', 'prd-logs-2026-11-25');
  assert.equal(hitsFromCsv(text).env, 'prd');
  assert.equal(hitsFromCsv(text, { indexEnvs: [['prd-logs-', 'prod']] }).env, 'prod');
});

test('selecting an id keeps its operations and the operations they started, nothing else', () => {
  const { hits } = hitsFromCsv(discoverExport(DOCS));
  const picked = selectHits(hits, UID);
  assert.deepEqual(picked.hits.map((hit) => hit.label).sort(), ['api-gateway', 'network-bridge', 'payment-service']);
  assert.deepEqual(picked.operations.sort(), ['op-bridge', 'op-pay']);
  assert.equal(selectHits(hits, 'nothing-like-this').hits.length, 0);
});

test('the CLI prints a masked timeline in timeline.mjs format', () => {
  const result = run(file(discoverExport(DOCS)), UID);
  assert.equal(result.status, 0, result.stderr);
  const out = result.stdout;
  assert.match(out, new RegExp(`^TIMELINE csv export\\.csv id ${UID}$`, 'm'));
  assert.match(out, /^env \(from _index\): qa$/m);
  assert.match(out, /^lines: 3 /m);
  assert.match(out, /^services: network-bridge, api-gateway, payment-service$/m);
  assert.match(out, /^first error: .*payment-service  error  PaymentService\/createPayment/m);
  assert.match(out, /^note: an export holds only the rows/m);
  assert.match(out, /^raw: .*\.json$/m);
  assert.doesNotMatch(out, /4111111111111111|4111 1111 1111 1111|wallet-service/);
});

test('the CLI refuses an export from another env than the one asked for', () => {
  const result = run(file(discoverExport(DOCS)), UID, '--env', 'prod');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /export is from qa.*not prod/);
});

test('the CLI says so when no row mentions the id, and fails on a missing file', () => {
  const none = run(file(discoverExport(DOCS)), 'nothing-like-this');
  assert.equal(none.status, 0);
  assert.match(none.stdout, /no rows mention nothing-like-this/);
  assert.equal(run('/no/such/export.csv').status, 1);
});
