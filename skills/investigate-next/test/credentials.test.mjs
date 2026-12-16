import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveMongoUri, resolveMysqlLogin } from '../lib/credentials.mjs';
import { resolveEnv } from '../lib/env.mjs';
import { CONFIG, withMysql } from './support/config.mjs';

const QA = resolveEnv('qa', withMysql('qa', { user: 'me' }));
const QA_NO_USER = resolveEnv('qa', CONFIG);
const PROD = resolveEnv('prod', CONFIG);
const SHARED = 'example-shared-config';

const e2e = (config) => Buffer.from(JSON.stringify(config)).toString('base64');
const E2E_QA = e2e({
  qa: {
    secret_key: 'sk_never_used_here',
    db: {
      mysql: { host: 'h.example.internal', port: 3307, user: 'e2e_user', database: 'app', password: 'e2e pw' },
      mongo: { srv: 'cluster.example.net', user: 'e2e_mongo', database: 'app_docs', password: 'p@ss/word' },
    },
  },
});

/** Fake sources: `keychain` maps service → value; `aws` maps secret id → object. */
function sources({ keychain = {}, aws = {} } = {}) {
  const asked = { keychain: [], aws: [] };
  return {
    asked,
    getSecret: (service) => { asked.keychain.push(service); return keychain[service] ?? null; },
    getAwsSecret: async (id, profile) => { asked.aws.push(`${id}@${profile}`); return aws[id] ?? null; },
  };
}

// ---------- Mongo ----------

test('mongo: the dedicated Keychain entry wins and nothing else is asked', async () => {
  const s = sources({ keychain: { 'investigate-mongo-qa': 'mongodb+srv://a:b@own/', 'example-shared-config': E2E_QA } });
  assert.deepEqual(await resolveMongoUri(QA, s), { uri: 'mongodb+srv://a:b@own/', source: 'keychain investigate-mongo-qa' });
  assert.deepEqual(s.asked, { keychain: ['investigate-mongo-qa'], aws: [] });
});

test('mongo: next is the shared config item, with the password url-encoded', async () => {
  const s = sources({ keychain: { 'example-shared-config': E2E_QA } });
  assert.deepEqual(await resolveMongoUri(QA, s), {
    uri: 'mongodb+srv://e2e_mongo:p%40ss%2Fword@cluster.example.net/',
    source: 'keychain example-shared-config',
  });
  assert.deepEqual(s.asked.aws, []);
});

test('mongo: last, where the env has a fallback, is Secrets Manager with the configured user and cluster', async () => {
  const s = sources({ aws: { 'qa/bridge-service': { mongodb_password: 's3cr3t&x' } } });
  assert.deepEqual(await resolveMongoUri(QA, s), {
    uri: 'mongodb+srv://app_reader:s3cr3t%26x@qa-cluster.example.net/',
    source: 'secrets manager qa/bridge-service',
  });
  assert.deepEqual(s.asked.aws, ['qa/bridge-service@example-qa']);
});

test('mongo: nothing anywhere is a credentials error that names what was tried, and no secret', async () => {
  const s = sources({ aws: { 'qa/bridge-service': { other: 'TOPSECRET' } } });
  await assert.rejects(resolveMongoUri(QA, s), (err) =>
    err.name === 'NoCredentialsError'
    && /investigate-mongo-qa/.test(err.message) && /example-shared-config/.test(err.message)
    && /qa\/bridge-service/.test(err.message) && !/TOPSECRET/.test(err.message));
});

test('mongo: prod never falls back to the qa block or to Secrets Manager', async () => {
  const s = sources({ keychain: { 'example-shared-config': E2E_QA }, aws: { 'qa/bridge-service': { mongodb_password: 'x' } } });
  await assert.rejects(resolveMongoUri(PROD, s), { name: 'NoCredentialsError' });
  assert.deepEqual(s.asked.aws, []);
});

test('mongo: a shared config that is not valid base64 JSON is skipped, not fatal', async () => {
  const s = sources({ keychain: { 'example-shared-config': '%%%not-base64%%%' }, aws: { 'qa/bridge-service': { mongodb_password: 'x' } } });
  assert.equal((await resolveMongoUri(QA, s)).source, 'secrets manager qa/bridge-service');
});

test('mongo: a shared mongo block with a missing part is skipped', async () => {
  const partial = e2e({ qa: { db: { mongo: { srv: 'c.example.net', user: 'u' } } } });
  const s = sources({ keychain: { 'example-shared-config': partial } });
  await assert.rejects(resolveMongoUri(QA, s), { name: 'NoCredentialsError' });
});

// ---------- MySQL ----------

test('mysql: the dedicated Keychain entry plus the configured user wins', async () => {
  const s = sources({ keychain: { 'investigate-mysql-qa': 'pw', 'example-shared-config': E2E_QA } });
  assert.deepEqual(await resolveMysqlLogin(QA, s), {
    host: 'mysql.qa.example.internal', port: 3306, database: 'app', user: 'me', password: 'pw',
    source: 'keychain investigate-mysql-qa',
  });
  assert.deepEqual(s.asked.aws, []);
});

test('mysql: a Keychain password with no user anywhere moves on to the next source', async () => {
  const s = sources({ keychain: { 'investigate-mysql-qa': 'pw', 'example-shared-config': E2E_QA } });
  const login = await resolveMysqlLogin(QA_NO_USER, s);
  assert.equal(login.source, 'keychain example-shared-config');
  assert.equal(login.user, 'e2e_user');
});

test('mysql: the shared config item supplies host, port, user and password', async () => {
  const s = sources({ keychain: { 'example-shared-config': E2E_QA } });
  assert.deepEqual(await resolveMysqlLogin(QA_NO_USER, s), {
    host: 'h.example.internal', port: 3307, database: 'app', user: 'e2e_user', password: 'e2e pw',
    source: 'keychain example-shared-config',
  });
});

// A service's own secret is scoped to that service's tables, so it is deliberately not a source.
test('mysql: Secrets Manager is never asked, even when it would answer', async () => {
  const s = sources({ aws: { 'qa/file-service': { mysql_user: 'app_user', mysql_connection_password: 'app pw' } } });
  await assert.rejects(resolveMysqlLogin(QA_NO_USER, s), { name: 'NoCredentialsError' });
  assert.deepEqual(s.asked.aws, []);
});

test('mysql: nothing anywhere names every source tried and says a user is needed when that was the gap', async () => {
  const s = sources({ keychain: { 'investigate-mysql-qa': 'SECRETPW' } });
  await assert.rejects(resolveMysqlLogin(QA_NO_USER, s), (err) =>
    err.name === 'NoCredentialsError' && /investigate-mysql-qa/.test(err.message) && /user/.test(err.message)
    && /example-shared-config/.test(err.message) && !/SECRETPW/.test(err.message));
});

test('mysql: prod with a password and user but no host is a credentials error about the host', async () => {
  const env = resolveEnv('prod', withMysql('prod', { user: 'u' }));
  const s = sources({ keychain: { 'investigate-mysql-prod': 'pw' } });
  await assert.rejects(resolveMysqlLogin(env, s), { name: 'NoCredentialsError', message: /host/ });
  assert.deepEqual(s.asked.aws, []);
});

test('without a shared config item that source is not asked at all', async () => {
  const local = structuredClone(CONFIG);
  delete local.sharedKeychainConfig;
  const s = sources();
  await assert.rejects(resolveMysqlLogin(resolveEnv('qa', local), s), { name: 'NoCredentialsError' });
  assert.deepEqual(s.asked.keychain, ['investigate-mysql-qa']);
});
