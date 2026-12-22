import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadCatalog, validateEntry } from '../lib/catalog.mjs';

const EXAMPLE = fileURLToPath(new URL('../catalog.example.yaml', import.meta.url));
// The machine's own catalog: ignored by git, absent in a fresh checkout.
const LOCAL = fileURLToPath(new URL('../catalog.yaml', import.meta.url));

const valid = (over = {}) => ({
  fingerprint: 'svc | Class/method | some-error | disc',
  env: 'qa',
  classification: 'infra',
  root_cause: 'why',
  remediation: 'what to do',
  status: 'open',
  first_seen: '2026-10-01',
  last_seen: '2026-10-02',
  last_verified: '2026-10-03',
  ...over,
});

function writeTemp(text) {
  const path = join(mkdtempSync(join(tmpdir(), 'catalog-')), 'catalog.yaml');
  writeFileSync(path, text);
  return path;
}

test('a valid entry has no problems', () => assert.deepEqual(validateEntry(valid()), []));

for (const field of ['fingerprint', 'env', 'classification', 'root_cause', 'remediation', 'status', 'first_seen', 'last_seen', 'last_verified']) {
  test(`missing ${field} is reported by name`, () => {
    const entry = valid();
    delete entry[field];
    assert.ok(validateEntry(entry).some((problem) => problem.includes(field)));
  });
}

test('env must be qa or prod', () =>
  assert.ok(validateEntry(valid({ env: 'dev' })).some((p) => p.includes('env'))));

test('classification must be a known category', () => {
  assert.ok(validateEntry(valid({ classification: 'bug' })).some((p) => p.includes('classification')));
  for (const ok of ['merchant-setup-gap', 'infra', 'product-bug', 'data-or-fixture', 'automation-artifact', 'external-network', 'external-provider']) {
    assert.deepEqual(validateEntry(valid({ classification: ok })), []);
  }
});

test('status must be a known status', () => {
  assert.ok(validateEntry(valid({ status: 'closed' })).some((p) => p.includes('status')));
  for (const ok of ['open', 'accepted-noise', 'resolved', 'unverified']) {
    assert.deepEqual(validateEntry(valid({ status: ok })), []);
  }
});

test('a fingerprint needs at least three parts', () =>
  assert.ok(validateEntry(valid({ fingerprint: 'svc | error' })).some((p) => p.includes('fingerprint'))));

test('dates must be YYYY-MM-DD', () =>
  assert.ok(validateEntry(valid({ last_seen: '02/10/2026' })).some((p) => p.includes('last_seen'))));

test('an entry that is not an object is reported', () =>
  assert.ok(validateEntry('nope').length > 0));

test('loads a valid file', () => {
  const path = writeTemp('- fingerprint: "a | b | c"\n  env: qa\n  classification: infra\n  root_cause: r\n  remediation: m\n  status: open\n  first_seen: 2026-10-01\n  last_seen: 2026-10-01\n  last_verified: 2026-10-01\n');
  assert.equal(loadCatalog(path).length, 1);
});

test('an empty file is an empty catalog', () => assert.deepEqual(loadCatalog(writeTemp('')), []));

test('malformed YAML throws a catalog error', () =>
  assert.throws(() => loadCatalog(writeTemp('- fingerprint: "a | b | c\n  env: [')), /^Error: catalog: /));

test('a bad entry throws and names it', () =>
  assert.throws(() => loadCatalog(writeTemp('- fingerprint: "a | b | c"\n  env: qa\n')), /^Error: catalog: entry 1 .*classification/));

test('a top level that is not a list throws', () =>
  assert.throws(() => loadCatalog(writeTemp('fingerprint: x\n')), /^Error: catalog: /));

test('the same fingerprint twice in one env is refused, in two envs is fine', () => {
  const entry = (env) => `- fingerprint: "a | b | c"\n  env: ${env}\n  classification: infra\n  root_cause: r\n  remediation: m\n  status: open\n  first_seen: 2026-10-01\n  last_seen: 2026-10-01\n  last_verified: 2026-10-01\n`;
  assert.throws(() => loadCatalog(writeTemp(entry('qa') + entry('qa'))), /^Error: catalog: .*duplicate/);
  assert.equal(loadCatalog(writeTemp(entry('qa') + entry('prod'))).length, 2);
});

test('a missing file throws a catalog error', () =>
  assert.throws(() => loadCatalog('/nonexistent/catalog.yaml'), /^Error: catalog: /));

test('the example catalog loads, every entry has a verify check, and it holds no card-like numbers or secrets', () => {
  const entries = loadCatalog(EXAMPLE);
  assert.ok(entries.length >= 2 && entries.length <= 5, `expected a handful of invented entries, got ${entries.length}`);
  for (const entry of entries) assert.ok(entry.verify?.tool && entry.verify?.expect, `${entry.fingerprint}: no verify check`);
  const text = readFileSync(EXAMPLE, 'utf8');
  assert.equal(/(?<!\d)\d{13,19}(?!\d)/.test(text), false, 'a 13-19 digit run');
  assert.equal(/\b[a-z]{1,3}k_[0-9a-fA-F]{8,}|mongodb(\+srv)?:\/\/|security_authentication/.test(text), false, 'a key or secret');
});

test('this machine\'s own catalog, when there is one, is valid', { skip: !existsSync(LOCAL) }, () => {
  assert.ok(Array.isArray(loadCatalog(LOCAL)));
});
