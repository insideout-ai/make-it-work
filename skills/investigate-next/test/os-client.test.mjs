import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createOsClient, loadAwsCredentials, OsAuthError, OsNoCredentialsError } from '../lib/os-client.mjs';
import { resolveEnv } from '../lib/env.mjs';
import { CONFIG } from './support/config.mjs';

const PROD = resolveEnv('prod', CONFIG).os;
const QA = resolveEnv('qa', CONFIG).os;
const FAKE_AWS = { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'secret', sessionToken: 'token' };

const hitsBody = (hits, total = hits.length) =>
  JSON.stringify({ hits: { total: { value: total }, hits } });
const ok = (body) => ({ status: 200, headers: { 'content-type': 'application/json' }, body });

function recorder(responder) {
  const calls = [];
  const request = async (options, body) => {
    calls.push({ options, body: body ? JSON.parse(body) : null });
    return responder(calls.length, options);
  };
  return { calls, request };
}

const prodClient = (request, secret = 'a=1; b=2') =>
  createOsClient(PROD, { request, getSecret: () => secret });
const qaClient = (request, extra = {}) =>
  createOsClient(QA, { request, getSecret: () => null, getAwsCredentials: async () => FAKE_AWS, ...extra });

test('cookie mode builds the console-proxy request', async () => {
  const { calls, request } = recorder(() => ok(hitsBody([])));
  await prodClient(request).search('prd-logs-2026-10-19', { query: { match_all: {} } });
  const { options } = calls[0];
  assert.equal(options.host, 'logs.prod.example.internal');
  assert.equal(options.method, 'POST');
  assert.equal(options.path, '/_dashboards/api/console/proxy?path=prd-logs-2026-10-19%2F_search&method=POST');
  assert.equal(options.headers.Cookie, 'a=1; b=2');
  assert.equal(options.headers['osd-xsrf'], 'true');
  assert.equal(options.rejectUnauthorized, false);
});

test('sigv4 mode signs for service es', async () => {
  const { calls, request } = recorder(() => ok(hitsBody([])));
  await qaClient(request).search('qa-logs-2026-11-18', { query: { match_all: {} } });
  const { options } = calls[0];
  assert.equal(options.host, 'logs.qa.example.internal');
  assert.equal(options.path, '/qa-logs-2026-11-18/_search');
  assert.match(options.headers.Authorization, /Credential=AKIDEXAMPLE\/\d{8}\/us-east-1\/es\/aws4_request/);
  assert.equal(options.headers['X-Amz-Security-Token'], 'token');
  assert.equal(options.rejectUnauthorized, false);
});

test('search maps hits', async () => {
  const { request } = recorder(() =>
    ok(hitsBody([{ _index: 'i1', _id: 'd1', _source: { a: 1 } }, { _index: 'i1', _id: 'd2', _source: { a: 2 } }], 2)));
  const result = await prodClient(request).search('i1', {});
  assert.deepEqual(result, {
    total: 2,
    hits: [{ a: 1, _index: 'i1', _id: 'd1' }, { a: 2, _index: 'i1', _id: 'd2' }],
  });
});

test('search passes aggregations through', async () => {
  const { request } = recorder(() =>
    ok(JSON.stringify({ hits: { total: { value: 0 }, hits: [] }, aggregations: { ops: { buckets: [{ key: 'x' }] } } })));
  const result = await prodClient(request).search('i1', {});
  assert.deepEqual(result.aggregations, { ops: { buckets: [{ key: 'x' }] } });
});

test('count returns the number', async () => {
  const { calls, request } = recorder(() => ok(JSON.stringify({ count: 42 })));
  assert.equal(await prodClient(request).count('i1', { query: { match_all: {} }, size: 5 }), 42);
  assert.match(calls[0].options.path, /path=i1%2F_count/);
  assert.deepEqual(calls[0].body, { query: { match_all: {} } });
});

for (const status of [401, 403]) {
  test(`${status} is OsAuthError with a refresh hint`, async () => {
    const { request } = recorder(() => ({ status, headers: {}, body: '{"message":"Unauthorized"}' }));
    await assert.rejects(prodClient(request).search('i1', {}), (err) => {
      assert.ok(err instanceof OsAuthError);
      assert.match(err.hint, /investigate-os-prod-cookie/);
      return true;
    });
  });
}

test('an auth rejection carries the reason the server gave', async () => {
  const { request } = recorder(() => ({ status: 403, headers: {}, body: '{"message":"The security token included in the request is invalid"}' }));
  await assert.rejects(qaClient(request).search('i1', {}), /HTTP 403: The security token included in the request is invalid/);
});

test('sigv4 rejection hints at sso login', async () => {
  const { request } = recorder(() => ({ status: 403, headers: {}, body: '{}' }));
  await assert.rejects(qaClient(request).search('i1', {}), (err) => {
    assert.ok(err instanceof OsAuthError);
    assert.match(err.hint, /aws sso login --profile example-qa/);
    return true;
  });
});

test('200 with an HTML body is OsAuthError, not zero hits', async () => {
  const { request } = recorder(() => ({ status: 200, headers: { 'content-type': 'text/html' }, body: '<html>login</html>' }));
  await assert.rejects(prodClient(request).search('i1', {}), OsAuthError);
});

test('302 is OsAuthError', async () => {
  const { request } = recorder(() => ({ status: 302, headers: { location: '/login' }, body: '' }));
  await assert.rejects(prodClient(request).search('i1', {}), OsAuthError);
});

test('missing cookie secret is OsNoCredentialsError', async () => {
  const { request } = recorder(() => ok(hitsBody([])));
  await assert.rejects(prodClient(request, null).search('i1', {}), OsNoCredentialsError);
});

test('qa falls back to the cookie when aws credentials cannot be loaded', async () => {
  const { calls, request } = recorder(() => ok(hitsBody([])));
  const client = qaClient(request, {
    getAwsCredentials: async () => { throw new Error('sso expired'); },
    getSecret: (service) => (service === 'investigate-os-qa-cookie' ? 'c=1' : null),
  });
  await client.search('qa-logs-2026-11-18', {});
  assert.equal(calls[0].options.headers.Cookie, 'c=1');
  assert.match(calls[0].options.path, /^\/_dashboards\/api\/console\/proxy/);
});

test('qa with no aws credentials and no cookie is OsAuthError with the sso hint', async () => {
  const { request } = recorder(() => ok(hitsBody([])));
  const client = qaClient(request, { getAwsCredentials: async () => { throw new Error('sso expired'); } });
  await assert.rejects(client.search('i1', {}), (err) => err instanceof OsAuthError && /aws sso login/.test(err.hint));
});

test('a missing index is zero hits flagged as missing, not an error', async () => {
  const { request } = recorder(() => ({
    status: 404, headers: {}, body: JSON.stringify({ error: { type: 'index_not_found_exception' } }),
  }));
  assert.deepEqual(await prodClient(request).search('prd-logs-1999-01-01', {}), { total: 0, hits: [], missing: true });
});

test('other failures carry the status and never the cookie', async () => {
  const { request } = recorder(() => ({ status: 500, headers: {}, body: '{"error":"boom"}' }));
  await assert.rejects(prodClient(request, 'SECRETCOOKIE').search('i1', {}), (err) =>
    /500/.test(err.message) && !/SECRETCOOKIE/.test(err.message) && !(err instanceof OsAuthError));
});

test('aws credentials come from the SSO session first', async () => {
  const order = [];
  const providers = {
    fromSSO: ({ profile }) => async () => { order.push(`sso:${profile}`); return { accessKeyId: 'SSO' }; },
    fromIni: ({ profile }) => async () => { order.push(`ini:${profile}`); return { accessKeyId: 'INI' }; },
  };
  assert.equal((await loadAwsCredentials('example-qa', providers)).accessKeyId, 'SSO');
  assert.deepEqual(order, ['sso:example-qa']);
});

test('a profile with no SSO session falls back to its static keys', async () => {
  const providers = {
    fromSSO: () => async () => { throw new Error('not an sso profile'); },
    fromIni: () => async () => ({ accessKeyId: 'INI' }),
  };
  assert.equal((await loadAwsCredentials('example-qa', providers)).accessKeyId, 'INI');
});

const page = (n, offset) =>
  Array.from({ length: n }, (_, i) => ({ _index: 'i', _id: `d${offset + i}`, _source: { timestamp: offset + i } }));

test('searchAll pages until a short page', async () => {
  const sizes = [900, 900, 10];
  const { calls, request } = recorder((n) => ok(hitsBody(page(sizes[n - 1], (n - 1) * 900), 1810)));
  const result = await prodClient(request).searchAll('i', { query: { match_all: {} } });
  assert.equal(result.hits.length, 1810);
  assert.equal(result.total, 1810);
  assert.equal(result.truncated, false);
  assert.equal(calls.length, 3);
  assert.deepEqual(calls.map((c) => [c.body.from, c.body.size]), [[0, 900], [900, 900], [1800, 900]]);
  assert.deepEqual(calls[0].body.sort, [{ timestamp: 'asc' }]);
});

test('searchAll stops at max and says so', async () => {
  const { calls, request } = recorder((n) => ok(hitsBody(page(900, (n - 1) * 900), 50000)));
  const result = await prodClient(request).searchAll('i', {}, { max: 1000 });
  assert.equal(result.hits.length, 1000);
  assert.equal(result.truncated, true);
  assert.equal(calls.length, 2);
});

test('searchAll drops a document that two pages both returned', async () => {
  const pages = [page(900, 0), [...page(1, 899), ...page(5, 900)]];
  const { request } = recorder((n) => ok(hitsBody(pages[n - 1], 905)));
  const result = await prodClient(request).searchAll('i', {});
  assert.equal(result.hits.length, 905);
});
