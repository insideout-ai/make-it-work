// The known-causes catalog: load and validate catalog.yaml.
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export const CLASSIFICATIONS = [
  'merchant-setup-gap', 'infra', 'product-bug', 'data-or-fixture', 'automation-artifact',
  'external-network', 'external-provider',
];
export const STATUSES = ['open', 'accepted-noise', 'resolved', 'unverified'];
const ENVS = ['qa', 'prod'];
const TEXT_FIELDS = ['root_cause', 'remediation'];
const DATE_FIELDS = ['first_seen', 'last_seen', 'last_verified'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Returns the list of problems with one entry; an empty list means it is valid. */
export function validateEntry(entry) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) return ['entry is not a mapping'];
  const problems = [];
  const oneOf = (field, allowed) => {
    if (!allowed.includes(entry[field])) problems.push(`${field} must be one of ${allowed.join(', ')}`);
  };

  if (typeof entry.fingerprint !== 'string' || entry.fingerprint.split(' | ').length < 3) {
    problems.push('fingerprint must have at least three " | "-separated parts');
  }
  oneOf('env', ENVS);
  oneOf('classification', CLASSIFICATIONS);
  oneOf('status', STATUSES);
  for (const field of TEXT_FIELDS) {
    if (typeof entry[field] !== 'string' || entry[field].trim() === '') problems.push(`${field} is required`);
  }
  for (const field of DATE_FIELDS) {
    if (!DATE.test(String(entry[field] ?? ''))) problems.push(`${field} must be YYYY-MM-DD`);
  }
  return problems;
}

/** Loads and validates the whole file. Throws Error('catalog: <reason>'). */
export function loadCatalog(path) {
  let entries;
  try {
    entries = parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`catalog: ${err.message.split('\n')[0]}`);
  }
  if (entries === null || entries === undefined) return [];
  if (!Array.isArray(entries)) throw new Error('catalog: the top level must be a list of entries');

  const seen = new Set();
  entries.forEach((entry, index) => {
    const problems = validateEntry(entry);
    if (problems.length) throw new Error(`catalog: entry ${index + 1} ${problems.join('; ')}`);
    const key = `${entry.env} ${entry.fingerprint}`;
    if (seen.has(key)) throw new Error(`catalog: entry ${index + 1} is a duplicate of ${entry.fingerprint} (${entry.env})`);
    seen.add(key);
  });
  return entries;
}
