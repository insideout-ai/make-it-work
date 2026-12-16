import { test } from 'node:test';
import assert from 'node:assert/strict';
import { connectMysql } from '../lib/connect.mjs';
import { resolveEnv } from '../lib/env.mjs';
import { CONFIG, withMysql } from './support/config.mjs';

const QA = resolveEnv('qa', withMysql('qa', { user: 'reader' }));

function fakeMysql() {
  const statements = [];
  let config = null;
  return {
    statements,
    get config() { return config; },
    createConnection: async (given) => {
      config = given;
      return { query: async (sql) => { statements.push(sql); return [[]]; }, end: async () => {} };
    },
  };
}

test('the session refuses writes and caps how long the server may run a query', async () => {
  const fake = fakeMysql();
  await connectMysql(QA, { createConnection: fake.createConnection, getSecret: (service) => (service === 'investigate-mysql-qa' ? 'pw' : null), getAwsSecret: async () => null });
  assert.deepEqual(fake.statements, [
    'SET SESSION TRANSACTION READ ONLY',
    'SET SESSION max_execution_time = 30000',
  ]);
});

test('connects as the configured user, to the env host, with multi-statements off', async () => {
  const fake = fakeMysql();
  await connectMysql(QA, { createConnection: fake.createConnection, getSecret: (service) => (service === 'investigate-mysql-qa' ? 'pw' : null), getAwsSecret: async () => null });
  assert.equal(fake.config.user, 'reader');
  assert.equal(fake.config.password, 'pw');
  assert.equal(fake.config.host, 'mysql.qa.example.internal');
  assert.equal(fake.config.port, 3306);
  assert.equal(fake.config.database, 'app');
  assert.equal(fake.config.multipleStatements, false);
});

test('a user inside the Keychain value wins over the configured one', async () => {
  const fake = fakeMysql();
  await connectMysql(QA, { createConnection: fake.createConnection, getSecret: (service) => (service === 'investigate-mysql-qa' ? '{"user":"k","password":"p"}' : null), getAwsSecret: async () => null });
  assert.equal(fake.config.user, 'k');
});

test('no Keychain entry, no user, or no host is a credentials error and never connects', async () => {
  const fake = fakeMysql();
  const deps = (secret) => ({
    createConnection: fake.createConnection,
    getSecret: (service) => (service.startsWith('investigate-mysql-') ? secret : null),
    getAwsSecret: async () => null,
  });
  await assert.rejects(connectMysql(QA, deps(null)), { name: 'NoCredentialsError', message: /investigate-mysql-qa/ });
  await assert.rejects(connectMysql(resolveEnv('qa', CONFIG), deps('pw')), { name: 'NoCredentialsError', message: /user/ });
  await assert.rejects(connectMysql(resolveEnv('prod', withMysql('prod', { user: 'u' })), deps('pw')), { name: 'NoCredentialsError', message: /host/ });
  assert.equal(fake.config, null);
});
