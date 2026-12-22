import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveEnv, envNames } from '../lib/env.mjs';
import { CONFIG, withMysql } from './support/config.mjs';

test('qa', () => {
  const e = resolveEnv('qa', CONFIG);
  assert.deepEqual(e.os, {
    host: 'logs.qa.example.internal',
    auth: 'sigv4',
    cookieService: 'investigate-os-qa-cookie',
    indexPrefix: 'qa-logs-',
    awsProfile: 'example-qa',
    region: 'us-east-1',
    allowSelfSigned: true,
  });
  assert.equal(e.mongo.service, 'investigate-mongo-qa');
  assert.equal(e.mongo.db, 'app_docs');
  assert.equal(e.mongo.fallback.secretId, 'qa/bridge-service');
  assert.deepEqual(e.mysql, {
    service: 'investigate-mysql-qa',
    host: 'mysql.qa.example.internal',
    port: 3306,
    database: 'app',
    user: null,
  });
  assert.equal(e.shared, 'example-shared-config');
});

test('prod', () => {
  const e = resolveEnv('prod', CONFIG);
  assert.equal(e.name, 'prod');
  assert.equal(e.os.host, 'logs.prod.example.internal');
  assert.equal(e.os.auth, 'cookie');
  assert.equal(e.os.cookieService, 'investigate-os-prod-cookie');
  assert.equal(e.os.indexPrefix, 'prd-logs-');
  assert.equal(e.mongo.service, 'investigate-mongo-prod');
  assert.equal(e.mongo.fallback, null);
  assert.equal(e.mysql.service, 'investigate-mysql-prod');
  assert.equal(e.mysql.host, null);
});

test('an env without a log store has none', () => assert.equal(resolveEnv('dev', CONFIG).os, null));

test('the config can name its own Keychain items', () => {
  const local = structuredClone(CONFIG);
  local.envs.qa.os.cookieService = 'my-cookie';
  local.envs.qa.mongo.service = 'my-mongo';
  local.envs.qa.mysql.service = 'my-mysql';
  const e = resolveEnv('qa', local);
  assert.deepEqual([e.os.cookieService, e.mongo.service, e.mysql.service], ['my-cookie', 'my-mongo', 'my-mysql']);
});

test('local config supplies the mysql user', () =>
  assert.equal(resolveEnv('qa', withMysql('qa', { user: 'someone' })).mysql.user, 'someone'));

test('env var beats local config', () => {
  const before = process.env.INVESTIGATE_MYSQL_QA_USER;
  process.env.INVESTIGATE_MYSQL_QA_USER = 'x';
  try {
    assert.equal(resolveEnv('qa', withMysql('qa', { user: 'someone' })).mysql.user, 'x');
  } finally {
    if (before === undefined) delete process.env.INVESTIGATE_MYSQL_QA_USER;
    else process.env.INVESTIGATE_MYSQL_QA_USER = before;
  }
});

test('the env names are the ones the config defines', () => {
  assert.deepEqual(envNames(CONFIG), ['qa', 'prod', 'dev']);
  assert.deepEqual(envNames({}), []);
});

test('unknown env', () =>
  assert.throws(() => resolveEnv('stage', CONFIG), /Unknown env "stage" \(use qa\|prod\|dev\)/));

test('with no config no environment exists, and the error says how to add one', () =>
  assert.throws(() => resolveEnv('qa', {}), /No environment is configured: copy config\.local\.example\.json/));

test('a log store needs a plain host, a known auth and an index prefix', () => {
  const broken = (change) => { const local = structuredClone(CONFIG); change(local.envs.qa.os); return local; };
  assert.throws(() => resolveEnv('qa', broken((os) => { os.host = 'https://x/y'; })), /plain host name/);
  assert.throws(() => resolveEnv('qa', broken((os) => { os.auth = 'basic'; })), /auth must be one of/);
  assert.throws(() => resolveEnv('qa', broken((os) => { delete os.indexPrefix; })), /indexPrefix/);
  assert.throws(() => resolveEnv('qa', broken((os) => { delete os.awsProfile; })), /awsProfile and region/);
});
