import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readSecret, parseMysqlSecret } from '../lib/keychain.mjs';

test('returns the trimmed secret and asks for this service and user', () => {
  const calls = [];
  const exec = (cmd, args) => {
    calls.push([cmd, args]);
    return 'secret-value\n';
  };
  assert.equal(readSecret('investigate-mongo-qa', { exec, user: 'dev1' }), 'secret-value');
  assert.deepEqual(calls[0], [
    'security',
    ['find-generic-password', '-s', 'investigate-mongo-qa', '-a', 'dev1', '-w'],
  ]);
});

test('missing entry is null', () => {
  const exec = () => {
    const e = new Error('not found');
    e.status = 44;
    throw e;
  };
  assert.equal(readSecret('investigate-mongo-dev', { exec, user: 'dev1' }), null);
});

test('other failures throw without the secret or the command output', () => {
  const exec = () => {
    const e = new Error('boom SECRET');
    e.status = 1;
    e.stderr = 'SECRET';
    throw e;
  };
  assert.throws(
    () => readSecret('x', { exec, user: 'dev1' }),
    (err) => !/SECRET/.test(err.message) && /x/.test(err.message),
  );
});

test('mysql secret forms', () => {
  assert.deepEqual(parseMysqlSecret('p@ss'), { password: 'p@ss' });
  assert.deepEqual(parseMysqlSecret('{"user":"u","password":"p"}'), { user: 'u', password: 'p' });
});

test('a password that merely looks like JSON stays a password', () =>
  assert.deepEqual(parseMysqlSecret('{not json'), { password: '{not json' }));
