import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redact, exitCodeFor, NoCredentialsError } from '../lib/cli.mjs';
import { GuardError } from '../lib/guards.mjs';

test('redacts a mongo connection string inside an error message', () => {
  const out = redact('failed to connect to mongodb+srv://user:pa55@cluster.example.net/db?x=1 after 3 tries');
  assert.equal(out, 'failed to connect to mongodb://*** after 3 tries');
});

test('redacts cookie values', () =>
  assert.equal(
    redact('sent Cookie: security_authentication=abc123; security_authentication_saml1=def456'),
    'sent Cookie: security_authentication=***; security_authentication_saml1=***',
  ));

test('redacts user:password@ in any url', () =>
  assert.equal(redact('mysql://bob:hunter2@host:3306/app'), 'mysql://***@host:3306/app'));

test('leaves ordinary text alone', () => assert.equal(redact('no hits for uid 123'), 'no hits for uid 123'));

test('exit codes', () => {
  assert.equal(exitCodeFor(new Error('x')), 1);
  assert.equal(exitCodeFor(new NoCredentialsError('no investigate-mongo-qa in Keychain')), 2);
  assert.equal(exitCodeFor(Object.assign(new Error('expired'), { name: 'OsAuthError' })), 3);
  assert.equal(exitCodeFor(Object.assign(new Error('none'), { name: 'OsNoCredentialsError' })), 2);
  assert.equal(exitCodeFor(new GuardError('nope')), 4);
});
