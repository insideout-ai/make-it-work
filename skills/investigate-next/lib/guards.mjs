// Read-only guards. Every query a helper sends passes one of these first.
// They refuse on doubt: a legitimate read that gets refused costs a rewrite,
// a write that gets through costs data.
//
// These are the first line, not the only one. Behind them: the MySQL session is set
// READ ONLY with a server-side time cap, multi-statements are off, Mongo reads go to a
// secondary, and the OpenSearch client can only build _search and _count requests.

import { loadLocalConfig } from './config.mjs';

export class GuardError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GuardError';
  }
}

// ---------- SQL ----------

const SQL_DEFAULT_LIMIT = 200;
const SQL_MAX_LIMIT = 1000;

const SQL_FORBIDDEN = [
  [/\binto\b/i, 'INTO'],
  [/\bfor\s+(update|share)\b/i, 'a locking clause'],
  [/\block\s+in\s+share\s+mode\b/i, 'a locking clause'],
  [
    /\b(sleep|benchmark|load_file|get_lock|release_lock|release_all_locks|is_free_lock|is_used_lock|source_pos_wait|master_pos_wait|wait_for_executed_gtid_set|wait_until_sql_thread_after_gtids)\s*\(/i,
    'a blocked function',
  ],
  [/\b(mysql|performance_schema|sys)\s*\./i, 'a system schema'],
];

/**
 * Tables no investigation may read (the one that stores API keys, for instance), from
 * config.local.json `sql.blockedTables`. Each is a plain table name.
 */
export function configuredBlockedTables(local = loadLocalConfig()) {
  const tables = local?.sql?.blockedTables ?? [];
  if (!Array.isArray(tables) || !tables.every((name) => typeof name === 'string' && /^[A-Za-z0-9_]+$/.test(name))) {
    throw new GuardError('config.local.json: sql.blockedTables must be a list of plain table names');
  }
  return tables;
}

// SHOW forms that only describe structure.
const SHOW_ALLOWED = /^show\s+(full\s+)?(tables|columns|fields|index|indexes|keys|create\s+table|table\s+status)\b/i;
const DESCRIBE_TABLE = /^(desc|describe)\s+[A-Za-z0-9_.]+(\s+[A-Za-z0-9_%]+)?$/i;
const STATEMENT_WORD = /^(select|analyze|delete|update|insert|replace|table|with|format)$/i;
const EXPLAIN_SELECT = /^explain\s+(format\s*=\s*(json|tree|traditional)\s+)?select\b/i;
const TRAILING_LIMIT = /\blimit\s+(\d+)(?:\s*(,|offset)\s*(\d+))?\s*$/i;

/**
 * Empties string literals and unwraps backtick identifiers, so the checks below see
 * `sleep`(1) as sleep(1) and never see the inside of a string.
 */
function stripLiterals(sql) {
  let out = '';
  let i = 0;
  while (i < sql.length) {
    const ch = sql[i];
    if (ch === "'" || ch === '"') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === ch && sql[j + 1] === ch) j += 2;
        else if (sql[j] === ch) break;
        else j += 1;
      }
      if (j >= sql.length) throw new GuardError('unterminated quote');
      out += ch + ch;
      i = j + 1;
    } else if (ch === '`') {
      const j = sql.indexOf('`', i + 1);
      if (j === -1) throw new GuardError('unterminated quote');
      out += sql.slice(i + 1, j);
      i = j + 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  return out;
}

/**
 * Returns the statement to run: the input without a trailing semicolon, with
 * LIMIT 200 appended to a SELECT that does not end in a limit. Throws GuardError otherwise.
 */
export function assertReadOnlySql(sql, { blockedTables = configuredBlockedTables() } = {}) {
  if (typeof sql !== 'string') throw new GuardError('SQL must be a string');
  let statement = sql.trim();
  // How a backslash inside a string is read depends on the server's sql_mode, and
  // getting it wrong hides the rest of the statement from these checks.
  if (statement.includes('\\')) throw new GuardError('backslashes are not allowed');
  let bare = stripLiterals(statement);

  // Comments are refused outright: MySQL executes the contents of /*! ... */.
  if (/\/\*|--|#/.test(bare)) throw new GuardError('comments are not allowed');

  if (bare.endsWith(';')) {
    bare = bare.slice(0, -1).trimEnd();
    statement = statement.slice(0, -1).trimEnd();
  }
  if (bare === '') throw new GuardError('empty statement');
  if (bare.includes(';')) throw new GuardError('only one statement is allowed');

  const first = bare.split(/\s+/)[0].toUpperCase();
  switch (first) {
    case 'SELECT':
      break;
    case 'SHOW':
      if (!SHOW_ALLOWED.test(bare)) throw new GuardError('only SHOW TABLES / COLUMNS / INDEX / CREATE TABLE / TABLE STATUS are allowed');
      break;
    case 'DESC':
    case 'DESCRIBE':
      // DESCRIBE <statement> is a synonym of EXPLAIN, and DESCRIBE ANALYZE executes it.
      if (!DESCRIBE_TABLE.test(bare) || STATEMENT_WORD.test(bare.split(/\s+/)[1])) {
        throw new GuardError('DESCRIBE is allowed for a table name only');
      }
      break;
    case 'EXPLAIN':
      if (!EXPLAIN_SELECT.test(bare)) throw new GuardError('EXPLAIN is allowed for SELECT only, and never ANALYZE');
      break;
    default:
      throw new GuardError(`only SELECT, SHOW, DESCRIBE and EXPLAIN are allowed (got ${first})`);
  }
  for (const [pattern, label] of SQL_FORBIDDEN) {
    if (pattern.test(bare)) throw new GuardError(`${label} is not allowed`);
  }
  for (const table of blockedTables) {
    if (new RegExp(`\\b${table}\\b`, 'i').test(bare)) throw new GuardError(`the table ${table} is blocked (sql.blockedTables) and is not allowed`);
  }

  if (first !== 'SELECT') return statement;
  const limit = bare.match(TRAILING_LIMIT);
  if (!limit) return `${statement} LIMIT ${SQL_DEFAULT_LIMIT}`;
  // LIMIT a, b returns b rows; LIMIT a [OFFSET b] returns a rows.
  const rows = Number(limit[2] === ',' ? limit[3] : limit[1]);
  if (rows > SQL_MAX_LIMIT) throw new GuardError(`LIMIT may not exceed ${SQL_MAX_LIMIT}`);
  return statement;
}

// ---------- Mongo ----------

const MONGO_FORBIDDEN = new Set(['$out', '$merge', '$where', '$function', '$accumulator']);

// Every stage a read needs. Anything else, including future and internal stages, is refused.
const STAGES_ALLOWED = new Set([
  '$match', '$project', '$sort', '$limit', '$skip', '$group', '$count', '$unwind', '$addFields', '$set',
  '$unset', '$facet', '$sortByCount', '$replaceRoot', '$replaceWith', '$bucket', '$bucketAuto', '$lookup',
  '$graphLookup', '$unionWith', '$sample',
]);

// A plain name with nothing that suggests card data or credentials. A collection that holds
// card data in the clear (and any view of it) is something no investigation needs.
const PLAIN_NAME = /^[A-Za-z0-9_]+$/;
const SENSITIVE_NAME = /card|pci|(^|_)pan(_|$)|secret|password|credential|(^|_)keys?(_|$)/i;

export function assertAllowedCollection(name) {
  if (typeof name !== 'string' || name === '') throw new GuardError('a collection name is required');
  if (!PLAIN_NAME.test(name)) throw new GuardError(`collection name ${JSON.stringify(name)} is not a plain name`);
  if (SENSITIVE_NAME.test(name)) throw new GuardError(`collection ${name} may hold card data or secrets and is never queried`);
}

function assertNoForbiddenOperators(node) {
  if (Array.isArray(node)) {
    node.forEach(assertNoForbiddenOperators);
  } else if (node && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) {
      if (MONGO_FORBIDDEN.has(key)) throw new GuardError(`${key} is not allowed`);
      assertNoForbiddenOperators(value);
    }
  }
}

function assertStage(stage) {
  if (!stage || typeof stage !== 'object' || Array.isArray(stage)) throw new GuardError('a pipeline stage must be an object');
  const keys = Object.keys(stage);
  if (keys.length !== 1) throw new GuardError('a pipeline stage must have exactly one operator');
  const [name] = keys;
  const body = stage[name];
  if (!STAGES_ALLOWED.has(name)) throw new GuardError(`${name} is not an allowed pipeline stage`);

  if (name === '$lookup' || name === '$graphLookup') {
    assertAllowedCollection(body?.from);
    if (body.pipeline !== undefined) assertReadOnlyPipeline(body.pipeline);
  } else if (name === '$unionWith') {
    assertAllowedCollection(typeof body === 'string' ? body : body?.coll);
    if (body?.pipeline !== undefined) assertReadOnlyPipeline(body.pipeline);
  } else if (name === '$facet') {
    if (!body || typeof body !== 'object') throw new GuardError('$facet needs an object');
    Object.values(body).forEach(assertReadOnlyPipeline);
    return;
  }
  assertNoForbiddenOperators(body);
}

/** Only allow-listed stages, no writes, no server-side JavaScript, at any nesting depth. */
export function assertReadOnlyPipeline(pipeline) {
  if (!Array.isArray(pipeline)) throw new GuardError('an aggregation pipeline must be an array');
  pipeline.forEach(assertStage);
}

/** For a find filter or a projection: an object with no forbidden operator anywhere. */
export function assertReadOnlyFilter(filter) {
  if (!filter || typeof filter !== 'object' || Array.isArray(filter)) {
    throw new GuardError('a filter must be an object');
  }
  assertNoForbiddenOperators(filter);
}

/** A sort is field → 1 | -1 and nothing else. */
export function assertPlainSort(sort) {
  if (!sort || typeof sort !== 'object' || Array.isArray(sort)) throw new GuardError('a sort must be an object');
  for (const [field, direction] of Object.entries(sort)) {
    if (direction !== 1 && direction !== -1) throw new GuardError(`sort direction for ${field} must be 1 or -1`);
  }
}

// ---------- OpenSearch ----------

// One or more comma-separated index names or patterns. No path separators, no query
// string, no name starting with "_" (those are API endpoints, e.g. _all, _cluster).
const INDEX_PART = /^[a-z0-9][a-z0-9._*-]*$/;

export function assertIndexName(index) {
  const parts = typeof index === 'string' ? index.split(',') : [''];
  if (!parts.every((part) => INDEX_PART.test(part))) {
    throw new GuardError(`not a plain index name or pattern: ${JSON.stringify(index)}`);
  }
}
