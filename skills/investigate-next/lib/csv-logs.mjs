// A log export (CSV from OpenSearch Discover) read as the hits timeline.mjs would have fetched.
// Used when the log store cannot be reached but someone exported the lines. Reads only the file it is given.
// The rows are not masked here: the caller masks them before printing or saving anything.

// Fields of a log line, as the daily log indices hold them.
const FIELDS = ['timestamp', 'level', 'label', 'message', 'params', 'operation_id', 'source_operation_id', 'instance_id', 'tags', 'source', '_index'];
const MAX_OPERATIONS = 20;

/** RFC 4180: quoted fields, "" inside quotes, commas and newlines inside quotes, LF or CRLF rows. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') field += c;
      else if (text[i + 1] === '"') { field += '"'; i += 1; } else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

// Discover writes numbers with thousands separators: "1,795,582,843,603".
const toNumber = (value) => {
  const n = Number(String(value ?? '').replace(/,/g, '').trim());
  return String(value ?? '').trim() && Number.isFinite(n) ? n : null;
};

function timestampOf(doc, time_cell) {
  const epoch = toNumber(doc.timestamp);
  if (epoch !== null) return { timestamp: epoch, from: 'timestamp' };
  const iso = Date.parse(doc['@timestamp'] ?? '');
  if (Number.isFinite(iso)) return { timestamp: iso, from: '@timestamp' };
  // "Nov 25, 2026 @ 05:00:43.603" is in the zone of the browser that exported it.
  const local = Date.parse(String(time_cell ?? '').replace(' @ ', ' '));
  return Number.isFinite(local) ? { timestamp: local, from: 'time' } : { timestamp: null, from: null };
}

/**
 * Every row that is a log line, as a hit. Both Discover shapes are read: the whole document as
 * JSON in a `_source` column, or one column per chosen field.
 * `indexEnvs` is [[index prefix, env name], …] from the configured environments.
 * Returns { hits, skipped, env, time_source }.
 */
export function hitsFromCsv(text, { indexEnvs = [] } = {}) {
  // Which environment an index belongs to: a configured index prefix first, else the word before its first dash.
  const envOf = (index) => indexEnvs.find(([prefix]) => index.startsWith(prefix))?.[1] ?? /^([a-z0-9]+)-/.exec(index)?.[1];
  const [header = [], ...rows] = parseCsv(text.replace(/^﻿/, ''));
  const names = header.map((name) => name.trim());
  const source_at = names.indexOf('_source');
  const time_at = names.indexOf('time');
  const hits = [];
  const time_sources = new Set();
  const envs = new Set();
  let skipped = 0;
  for (const row of rows) {
    if (row.every((cell) => !cell.trim())) { if (row.length > 1) skipped += 1; continue; }
    let doc;
    if (source_at >= 0) {
      try {
        doc = JSON.parse(row[source_at]);
      } catch {
        skipped += 1;
        continue;
      }
    } else {
      doc = Object.fromEntries(names.map((name, i) => [name, row[i] ?? '']));
    }
    const { timestamp, from } = timestampOf(doc, time_at >= 0 ? row[time_at] : doc.time);
    if (timestamp === null || !(doc.label || doc.message)) { skipped += 1; continue; }
    time_sources.add(from);
    const hit = { timestamp };
    for (const field of FIELDS.slice(1)) if (doc[field] !== undefined && doc[field] !== '') hit[field] = doc[field];
    const env = envOf(String(hit._index ?? ''));
    if (env) envs.add(env);
    hits.push(hit);
  }
  const time_source = time_sources.has('time') ? 'time column (this machine\'s zone)' : [...time_sources][0] ?? null;
  return { hits, skipped, env: envs.size === 1 ? [...envs][0] : envs.size ? [...envs].join('+') : null, time_source };
}

/**
 * The rows about one id: the operations whose lines mention it, then the operations those started
 * (source_operation_id), as timeline.mjs follows them. Returns { hits, operations, truncated }.
 */
export function selectHits(hits, id) {
  const needle = String(id);
  const mentions = (hit) => ['operation_id', 'source_operation_id', 'message', 'params'].some((field) => String(hit[field] ?? '').includes(needle));
  const seeds = hits.filter(mentions);
  const operations = new Set(seeds.map((hit) => hit.operation_id).filter(Boolean));
  let truncated = false;
  for (let grew = true; grew;) {
    grew = false;
    for (const hit of hits) {
      if (!hit.operation_id || operations.has(hit.operation_id) || !operations.has(hit.source_operation_id)) continue;
      if (operations.size >= MAX_OPERATIONS) { truncated = true; break; }
      operations.add(hit.operation_id);
      grew = true;
    }
  }
  const picked = hits.filter((hit) => operations.has(hit.operation_id) || seeds.includes(hit));
  return { hits: picked, operations: [...operations], truncated };
}
