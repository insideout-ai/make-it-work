// The chat between a flow page and the Claude session: one JSON line per message in chat.jsonl.
// Text is masked before it is saved, so the file never holds a card number, a full uid or a full token.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { maskText } from './mask.mjs';

export const CHAT_FILE = 'chat.jsonl';
// A token: a lower-case prefix (payment_, refund_, payment_req_…) and 32 hex characters.
const TOKEN = /\b([a-z]+(?:_[a-z]+)*)_[0-9a-f]{32}\b/g;
const LONG_DIGIT_RUN = /\d{12,}/g;

export function maskChat(text) {
  // Tokens first: a 32-character hex id can hold a long run of digits that would otherwise be cut mid-token.
  return maskText(String(text ?? ''))
    .replace(TOKEN, (token, prefix) => `${prefix}_…${token.slice(-4)}`)
    .replace(LONG_DIGIT_RUN, (run) => `…${run.slice(-4)}`);
}

/** One write of one line, so two messages saved at once never interleave. */
export function appendChat(dir, entry) {
  const saved = {
    ...entry,
    id: `${entry.role[0]}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`,
    at: new Date().toISOString(),
    text: maskChat(entry.text),
  };
  appendFileSync(join(dir, CHAT_FILE), `${JSON.stringify(saved)}\n`);
  return saved;
}

export function readChat(dir) {
  const path = join(dir, CHAT_FILE);
  if (!existsSync(path)) return [];
  const entries = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try {
      const entry = JSON.parse(line);
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) entries.push(entry);
    } catch {
      // A line cut short by a crash is skipped; the rest of the chat still reads.
    }
  }
  return entries;
}
