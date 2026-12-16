// What kind of identifier did the user paste?
import { loadLocalConfig } from './config.mjs';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[a-z]+(?:_[a-z]+)*_[0-9a-f]{32}$/;

/**
 * The id formats that belong to one organisation, from config.local.json `ids`:
 *   uid   { digits, clock, parts }  a fixed-width run of digits. With `clock: true` its first 12
 *         digits are YYMMDDhhmmss; `parts` names slices of it as [start, end).
 *   file  a regular expression that a file name matches.
 * Both are optional: without them such an input is searched as text.
 */
export function idFormats(local = loadLocalConfig()) {
  const ids = local?.ids ?? {};
  const formats = { uid: null, file: null };
  if (ids.uid) {
    const { digits, clock = false, parts = {} } = ids.uid;
    if (!Number.isInteger(digits) || digits < 1) throw new Error('config.local.json: ids.uid.digits must be a whole number');
    if (clock && digits < 12) throw new Error('config.local.json: ids.uid with a clock needs at least 12 digits');
    formats.uid = { digits, clock: clock === true, parts, pattern: new RegExp(`^\\d{${digits}}$`) };
  }
  if (ids.file) formats.file = new RegExp(ids.file);
  return formats;
}

/** Returns { kind, value }. Anything unrecognised is searched as text. */
export function detectId(input, formats = idFormats()) {
  const value = String(input ?? '').trim();
  if (value === '') throw new Error('empty id');
  if (UUID.test(value)) return { kind: 'operation_id', value };
  if (formats.uid?.pattern.test(value)) return { kind: 'uid', value };
  if (TOKEN.test(value)) return { kind: 'token', value };
  if (formats.file?.test(value)) return { kind: 'file', value };
  return { kind: 'text', value };
}

/**
 * The parts of a uid, as its configured format names them. `clock` is the sender's own clock:
 * it carries no zone (it may be UTC or local time), so search a day either side of it.
 */
export function decodeUid(uid, formats = idFormats()) {
  const format = formats.uid;
  if (!format) throw new Error('no uid format is configured (ids.uid in config.local.json)');
  if (!format.pattern.test(uid)) throw new Error(`a uid is ${format.digits} digits`);
  const decoded = {};
  if (format.clock) {
    const [yy, mo, dd, hh, mi, ss] = uid.slice(0, 12).match(/\d{2}/g);
    decoded.clock = `20${yy}-${mo}-${dd}T${hh}:${mi}:${ss}`;
  }
  for (const [name, [start, end]] of Object.entries(format.parts)) decoded[name] = uid.slice(start, end);
  return decoded;
}
