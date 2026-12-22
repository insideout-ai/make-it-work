import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { maskChat, appendChat, readChat } from '../lib/chat.mjs';

const tempDir = () => mkdtempSync(join(tmpdir(), 'flow-chat-'));

test('maskChat hides card numbers and long digit runs', () => {
  const masked = maskChat('card 4111111111111111 uid 20260102030405000012345');
  assert.doesNotMatch(masked, /4111111111111111|20260102030405000012345/);
  assert.match(masked, /\*\*\*/);
  assert.match(masked, /…2345/);
});

test('maskChat shortens payment, card and customer tokens', () => {
  assert.equal(maskChat('payment_0123456789abcdef0123456789ab49fc'), 'payment_…49fc');
  assert.equal(maskChat('see payment_req_0123456789abcdef0123456789abf0f2 now'), 'see payment_req_…f0f2 now');
});

test('maskChat keeps markup as plain text', () => {
  assert.equal(maskChat('<img src=x onerror=alert(1)>'), '<img src=x onerror=alert(1)>');
});

test('appendChat saves one masked line with an id and a time', () => {
  const dir = tempDir();
  const saved = appendChat(dir, { role: 'user', text: 'uid 20260102030405000012345\nsecond line', flow: 'charge', variant: 'fails' });
  assert.match(saved.id, /^u-[0-9a-z]+-[0-9a-f]{6}$/);
  assert.ok(!Number.isNaN(Date.parse(saved.at)));
  const lines = readFileSync(join(dir, 'chat.jsonl'), 'utf8').trim().split('\n');
  assert.equal(lines.length, 1);
  assert.deepEqual(JSON.parse(lines[0]), saved);
  assert.doesNotMatch(lines[0], /20260102030405000012345/);
  assert.equal(saved.flow, 'charge');
});

test('20 messages at once are 20 whole entries with distinct ids', async () => {
  const dir = tempDir();
  await Promise.all(Array.from({ length: 20 }, (_, i) => Promise.resolve().then(() => appendChat(dir, { role: i % 2 ? 'claude' : 'user', text: `message ${i}` }))));
  const entries = readChat(dir);
  assert.equal(entries.length, 20);
  assert.equal(new Set(entries.map((entry) => entry.id)).size, 20);
});

test('readChat skips a malformed line and a missing file', () => {
  const dir = tempDir();
  assert.deepEqual(readChat(dir), []);
  appendChat(dir, { role: 'user', text: 'one' });
  appendFileSync(join(dir, 'chat.jsonl'), '{"half": \n');
  appendChat(dir, { role: 'claude', text: 'two', reply_to: 'u-1' });
  assert.deepEqual(readChat(dir).map((entry) => entry.text), ['one', 'two']);
});
