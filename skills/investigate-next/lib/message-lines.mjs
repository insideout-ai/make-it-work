// A logged message (Node's printed objects, as our services log them) turned into the structure a flow
// page shows: one line per field, nested by depth. Reads text that the helpers have already masked, masks
// each line again, and shortens any run of 12 or more digits, which a flow page refuses.
import { maskText } from './mask.mjs';

const LONG_DIGITS = /\d{12,}/g;
// A token (payment_, refund_, card_…) keeps its prefix and its last 4 characters, as the pages show ids.
const TOKEN = /\b([a-z]+(?:_[a-z]+)*)_([0-9a-f]{20,})\b/g;

class Reader {
  constructor(text) {
    this.text = text;
    this.at = 0;
  }

  peek() { return this.text[this.at]; }

  space() { while (this.at < this.text.length && /\s/.test(this.text[this.at])) this.at += 1; }

  quoted() {
    const quote = this.text[this.at];
    let out = '';
    this.at += 1;
    while (this.at < this.text.length && this.text[this.at] !== quote) {
      if (this.text[this.at] === '\\') { out += this.text[this.at + 1] ?? ''; this.at += 2; } else { out += this.text[this.at]; this.at += 1; }
    }
    this.at += 1;
    return out;
  }

  // Up to the next , } ] or newline at this level: null, 7, a date, ***, [Function: x]
  bare() {
    const start = this.at;
    let square = 0;
    while (this.at < this.text.length) {
      const c = this.text[this.at];
      if (c === '[') square += 1;
      else if (c === ']') { if (!square) break; square -= 1; } else if (!square && (c === ',' || c === '}' || c === '\n')) break;
      this.at += 1;
    }
    return { type: 'scalar', text: this.text.slice(start, this.at).trim() };
  }

  value() {
    this.space();
    const c = this.peek();
    if (c === '{') return this.object();
    if (c === '[') return /[A-Za-z]/.test(this.text[this.at + 1] ?? '') ? this.bare() : this.array();
    if (c === "'" || c === '"' || c === '`') return { type: 'scalar', text: this.quoted() };
    if (c === '<') { this.at = this.text.indexOf('>', this.at) + 1; return this.value(); }
    // A class name before an object or array: "AuthorizationRequest {", "Map(2) {", "Array(3) ["
    const named = /^[A-Za-z_$][\w$]*(\(\d+\))?\s*(?=[{[])/.exec(this.text.slice(this.at, this.at + 200));
    if (named) { this.at += named[0].length; return this.value(); }
    return this.bare();
  }

  object() {
    this.at += 1;
    const entries = [];
    for (;;) {
      this.space();
      if (this.at >= this.text.length || this.peek() === '}') { this.at += 1; break; }
      const c = this.peek();
      let key;
      if (c === "'" || c === '"') key = this.quoted();
      else {
        const end = this.text.indexOf(':', this.at);
        if (end < 0) { this.at = this.text.length; break; }
        key = this.text.slice(this.at, end).trim();
        this.at = end;
      }
      this.space();
      if (this.peek() === ':') this.at += 1;
      entries.push([key, this.value()]);
      this.space();
      if (this.peek() === ',') this.at += 1;
    }
    return { type: 'object', entries };
  }

  array() {
    this.at += 1;
    const items = [];
    for (;;) {
      this.space();
      if (this.at >= this.text.length || this.peek() === ']') { this.at += 1; break; }
      items.push(this.text.startsWith('...', this.at) ? this.bare() : this.value());
      this.space();
      if (this.peek() === ',') this.at += 1;
    }
    return { type: 'array', items };
  }
}

function emit(node, depth, out, key) {
  const label = key === undefined ? '-' : `${key}:`;
  if (node.type === 'scalar') {
    if (node.text === 'undefined') return;
    out.push({ depth, text: key === undefined ? `- ${node.text}` : `${key}: ${node.text}` });
  } else if (node.type === 'object') {
    if (!node.entries.length) { out.push({ depth, text: `${label} {}` }); return; }
    out.push({ depth, text: label });
    for (const [k, v] of node.entries) emit(v, depth + 1, out, k);
  } else {
    out.push({ depth, text: key === undefined ? `- [${node.items.length}]` : `${key}: [${node.items.length}]` });
    for (const item of node.items) emit(item, depth + 1, out);
  }
}

/** [{ depth, text }] for one logged message; at most `max` lines, then one line saying how many more. */
export function inspectToLines(text, { max = 400 } = {}) {
  let root = typeof text === 'string' ? new Reader(text).value() : fromJson(text);
  // A log line's params are the logger's argument list: unwrap the lists that only hold the message.
  while (root.type === 'array' && root.items.length === 1 && root.items[0].type !== 'scalar') root = root.items[0];
  const out = [];
  if (root.type === 'object') for (const [k, v] of root.entries) emit(v, 0, out, k);
  else if (root.type === 'array') for (const item of root.items) emit(item, 0, out);
  else emit(root, 0, out);
  const lines = out.map((line) => ({
    depth: line.depth,
    text: maskText(line.text).replace(TOKEN, (_, prefix, id) => `${prefix}_…${id.slice(-4)}`).replace(LONG_DIGITS, (run) => `…${run.slice(-4)}`),
  }));
  return lines.length > max ? [...lines.slice(0, max), { depth: 0, text: `… ${lines.length - max} more lines` }] : lines;
}

function fromJson(value) {
  if (Array.isArray(value)) return { type: 'array', items: value.map(fromJson) };
  if (value && typeof value === 'object') return { type: 'object', entries: Object.entries(value).map(([k, v]) => [k, fromJson(v)]) };
  return { type: 'scalar', text: value === undefined ? 'undefined' : String(value) };
}
