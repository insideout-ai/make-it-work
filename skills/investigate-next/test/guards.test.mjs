import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertReadOnlySql, assertReadOnlyPipeline, assertAllowedCollection, GuardError } from '../lib/guards.mjs';

const ALLOWED = [
  'SELECT 1',
  '  select * from t where a=1',
  'SHOW TABLES',
  'DESCRIBE t',
  'DESC t',
  'EXPLAIN SELECT 1',
  'SELECT 1;',
];
for (const ok of ALLOWED) {
  test(`allows: ${ok}`, () => assert.doesNotThrow(() => assertReadOnlySql(ok)));
}

const REFUSED = [
  'DELETE FROM t',
  'UPDATE t SET a=1',
  'INSERT INTO t VALUES (1)',
  'SELECT 1; DELETE FROM t',
  '/* x */ DELETE FROM t',
  '-- x\nDROP TABLE t',
  '# x\nDROP TABLE t',
  "SELECT * FROM t INTO OUTFILE '/tmp/x'",
  "SELECT * FROM t INTO DUMPFILE '/tmp/x'",
  'SELECT * FROM t FOR UPDATE',
  'SELECT * FROM t LOCK IN SHARE MODE',
  'WITH x AS (SELECT 1) DELETE FROM t',
  'EXPLAIN ANALYZE DELETE FROM t',
  'EXPLAIN UPDATE t SET a=1',
  'CALL p()',
  'SET @a=1',
  'SELECT SLEEP(1000)',
  "SELECT LOAD_FILE('/etc/passwd')",
  '',
  '   ',
];
for (const bad of REFUSED) {
  test(`refuses: ${JSON.stringify(bad)}`, () => assert.throws(() => assertReadOnlySql(bad), GuardError));
}

test('appends LIMIT 200 only when absent', () => {
  assert.match(assertReadOnlySql('SELECT * FROM t'), /LIMIT 200$/);
  assert.equal(assertReadOnlySql('SELECT * FROM t LIMIT 5'), 'SELECT * FROM t LIMIT 5');
  assert.equal(assertReadOnlySql('select * from t limit 5, 10'), 'select * from t limit 5, 10');
  assert.equal(assertReadOnlySql('SHOW TABLES'), 'SHOW TABLES');
  assert.equal(assertReadOnlySql('SELECT 1;'), 'SELECT 1 LIMIT 200');
});

test('a word LIMIT inside a string literal does not count as a limit', () =>
  assert.match(assertReadOnlySql("SELECT * FROM t WHERE a = 'no limit 5'"), /LIMIT 200$/));

test('a semicolon inside a string literal is not a second statement', () =>
  assert.doesNotThrow(() => assertReadOnlySql("SELECT * FROM t WHERE a = 'x;y'")));

test('write words inside a string literal or a column name are fine', () => {
  assert.doesNotThrow(() => assertReadOnlySql("SELECT * FROM t WHERE note = 'for update'"));
  assert.doesNotThrow(() => assertReadOnlySql('SELECT updated_at, deleted FROM t'));
});

test('non-string input is refused', () => assert.throws(() => assertReadOnlySql(null), GuardError));

const BAD_PIPELINES = [
  [{ $out: 'c' }],
  [{ $match: {} }, { $merge: { into: 'c' } }],
  [{ $lookup: { from: 'a', pipeline: [{ $out: 'c' }], as: 'x' } }],
  [{ $facet: { f: [{ $merge: 'c' }] } }],
  [{ $unionWith: { coll: 'a', pipeline: [{ $out: 'c' }] } }],
];
for (const bad of BAD_PIPELINES) {
  test(`refuses pipeline ${JSON.stringify(bad)}`, () =>
    assert.throws(() => assertReadOnlyPipeline(bad), GuardError));
}

test('allows a plain pipeline', () =>
  assert.doesNotThrow(() => assertReadOnlyPipeline([{ $match: { a: 1 } }, { $group: { _id: '$a' } }])));

test('a field value "$out" is not a stage', () =>
  assert.doesNotThrow(() => assertReadOnlyPipeline([{ $match: { name: '$out' } }])));

test('a pipeline must be an array', () =>
  assert.throws(() => assertReadOnlyPipeline({ $out: 'c' }), GuardError));

test('server-side javascript is refused', () => {
  assert.throws(() => assertReadOnlyPipeline([{ $match: { $where: 'sleep(1000)' } }]), GuardError);
  assert.throws(
    () => assertReadOnlyPipeline([{ $addFields: { x: { $function: { body: 'f', args: [], lang: 'js' } } } }]),
    GuardError,
  );
});

// Collections that hold card data in the clear are never queried.
for (const name of ['card_numbers', 'card_numbers_view', 'pci_data', 'pci_data_view', 'PCI_DATA']) {
  test(`refuses collection ${name}`, () => assert.throws(() => assertAllowedCollection(name), GuardError));
}
for (const name of ['settlement_status', 'files', 'messages', 'merchant_mapping', 'audits']) {
  test(`allows collection ${name}`, () => assert.doesNotThrow(() => assertAllowedCollection(name)));
}
test('a $lookup into a card-data collection is refused', () => {
  assert.throws(() => assertReadOnlyPipeline([{ $lookup: { from: 'card_numbers', localField: 'uid', foreignField: 'uid', as: 'c' } }]), GuardError);
  assert.throws(() => assertReadOnlyPipeline([{ $unionWith: 'pci_data' }]), GuardError);
  assert.throws(() => assertReadOnlyPipeline([{ $unionWith: { coll: 'pci_data_view' } }]), GuardError);
  assert.throws(() => assertReadOnlyPipeline([{ $graphLookup: { from: 'card_numbers', startWith: '$a', connectFromField: 'a', connectToField: 'b', as: 'c' } }]), GuardError);
});
