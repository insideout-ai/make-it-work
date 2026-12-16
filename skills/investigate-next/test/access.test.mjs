import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAccess, formatAccess } from '../lib/access.mjs';
import { resolveEnv } from '../lib/env.mjs';
import { OsAuthError, OsNoCredentialsError } from '../lib/os-client.mjs';
import { NoCredentialsError } from '../lib/cli.mjs';
import { CONFIG } from './support/config.mjs';

const QA = resolveEnv('qa', CONFIG);
const DEV = resolveEnv('dev', CONFIG);
const fine = async () => {};
const fails = (err) => async () => { throw err; };
const deps = (over = {}) => ({ osCount: fine, mongoPing: fine, mysqlPing: fine, ...over });

test('everything reachable', async () =>
  assert.deepEqual(await checkAccess(QA, deps()), { logs: 'ok', mongo: 'ok', mysql: 'ok' }));

test('an env with no log store is n/a and is not called', async () => {
  let called = false;
  const result = await checkAccess(DEV, deps({ osCount: async () => { called = true; } }));
  assert.equal(result.logs, 'n/a');
  assert.equal(called, false);
});

test('no log credentials is missing', async () =>
  assert.equal((await checkAccess(QA, deps({ osCount: fails(new OsNoCredentialsError('x')) }))).logs, 'missing'));

test('rejected log credentials is expired', async () =>
  assert.equal((await checkAccess(QA, deps({ osCount: fails(new OsAuthError('x', 'hint')) }))).logs, 'expired'));

test('no mongo entry is missing', async () =>
  assert.equal((await checkAccess(QA, deps({ mongoPing: fails(new NoCredentialsError('x')) }))).mongo, 'missing'));

test('no mysql entry or user is missing', async () =>
  assert.equal((await checkAccess(QA, deps({ mysqlPing: fails(new NoCredentialsError('x')) }))).mysql, 'missing'));

test('any other failure is error', async () => {
  const result = await checkAccess(QA, deps({
    osCount: fails(new Error('boom')), mongoPing: fails(new Error('boom')), mysqlPing: fails(new Error('boom')),
  }));
  assert.deepEqual(result, { logs: 'error', mongo: 'error', mysql: 'error' });
});

test('one failing source never hides the others', async () => {
  const result = await checkAccess(QA, deps({ mongoPing: fails(new Error('boom')) }));
  assert.deepEqual(result, { logs: 'ok', mongo: 'error', mysql: 'ok' });
});

test('the checks run in parallel', async () => {
  let running = 0;
  let peak = 0;
  const slow = async () => {
    running += 1;
    peak = Math.max(peak, running);
    await new Promise((resolve) => setTimeout(resolve, 20));
    running -= 1;
  };
  await checkAccess(QA, { osCount: slow, mongoPing: slow, mysqlPing: slow });
  assert.equal(peak, 3);
});

test('table format', () => {
  const text = formatAccess([
    { env: 'qa', logs: 'ok', mongo: 'missing', mysql: 'ok' },
    { env: 'prod', logs: 'expired', mongo: 'ok', mysql: 'missing' },
  ]);
  assert.deepEqual(text.split('\n'), [
    'qa    logs: ok · mongo: missing · mysql: ok',
    'prod  logs: expired · mongo: ok · mysql: missing',
  ]);
});
