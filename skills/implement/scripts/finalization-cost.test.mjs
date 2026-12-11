import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { finalizeCost, costWarning } from './finalization-cost.mjs';
import { parseState } from './render-status.mjs';
import { finalizeFeedback } from './feedback-finalization.mjs';
import { feedbackStateHash } from './feedback-handoff.mjs';
import { recordFeedbackArchive } from './feedback-progress.mjs';
import { writeFeedback } from './write-feedback.mjs';
import { readCostArchive } from '../../../scripts/lib/cost-archive.mjs';

async function fixture(t, { finalized = true, archive = true } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw final cost '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(root, 'make-it-work', 'DEMO');
  await mkdir(dir, { recursive: true });
  const statePath = path.join(dir, 'DEMO-state.md');
  const source = (await readFile(new URL('../../../evals/implement/feedback-idempotent/fixture/fixture-artifacts/DEMO-state.md', import.meta.url), 'utf8'))
    .replace('status: In Progress', 'status: Complete').replace('phase: final-sync', 'phase: complete') +
    '\n| 7 | 2026-01-03T10:06:00Z | final-sync | complete | Complete |\n';
  await writeFile(statePath, source);
  const state = parseState(source, statePath);
  const binding = { runId: state.fields.start_time, stateHash: feedbackStateHash(state.fields, state.audit) };
  const finish = (status = 'saved') => finalizeFeedback(statePath, { ...binding, status, kind: 'legacy-minimal' }, { refresh: false });
  const collect = () => recordFeedbackArchive(statePath, binding, { status: 'unavailable', reason: 'FIXTURE' });
  if (finalized) await finish();
  if (archive) await collect();
  return { root, dir, statePath, state, binding, finish, collect };
}

test('early calls defer until both receipt and archive outcome exist; real CLI saves once', async t => {
  const f = await fixture(t, { finalized: false, archive: false });
  const before = parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields;
  assert.equal((await finalizeCost(f.statePath)).status, 'not-finalized');
  await f.finish();
  assert.equal((await finalizeCost(f.statePath)).status, 'not-ready');
  await assert.rejects(readFile(path.join(f.dir, 'implementation-cost.json')), { code: 'ENOENT' });
  await f.collect();
  const result = await finalizeCost(f.statePath);
  assert.equal(result.status, 'unavailable');
  assert.ok(result.resultPath);
  const bytes = await readFile(result.resultPath, 'utf8');
  const reused = await finalizeCost(f.statePath, { run: () => assert.fail('Saved outcomes must not launch a CLI') });
  assert.equal(reused.status, 'unavailable');
  assert.equal(await readFile(result.resultPath, 'utf8'), bytes);
  assert.deepEqual(parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields, before);
});

test('unavailable finalized feedback can settle cost without an archive', async t => {
  const f = await fixture(t, { finalized: false, archive: false });
  await f.finish('unavailable');
  assert.equal((await finalizeCost(f.statePath)).status, 'unavailable');
  assert.equal(JSON.parse(await readFile(path.join(f.dir, 'implementation-cost.json'), 'utf8')).status, 'unavailable');
});

test('legacy writer collects the archive before its automatic cost attempt', async t => {
  const f = await fixture(t, { finalized: false, archive: false });
  const result = await writeFeedback(f.statePath, { sessionReview: {
    status: 'pending', context: ['Available conversation reviewed'], findings: [], userInput: [], limitations: ['No runtime supplied'],
  } });
  assert.equal(result.archive.status, 'saved');
  assert.equal(result.cost.status, 'unavailable');
  assert.ok(result.cost.resultPath);
  const archive = readCostArchive(await readFile(result.archive.archivePath));
  assert.ok(!archive.manifest.entries.some(entry => entry.name.includes('implementation-cost')), 'cost artifacts must be created after the archive snapshot');
});

test('opt-out and ineligible workflow never invoke accounting or add notes', async t => {
  const f = await fixture(t);
  const before = await readFile(f.statePath, 'utf8');
  const prior = process.env.MIW_ESTIMATE_COST;
  process.env.MIW_ESTIMATE_COST = '0';
  try {
    assert.equal((await finalizeCost(f.statePath, { run: () => assert.fail('disabled') })).status, 'disabled');
  } finally {
    if (prior === undefined) delete process.env.MIW_ESTIMATE_COST; else process.env.MIW_ESTIMATE_COST = prior;
  }
  assert.equal(await readFile(f.statePath, 'utf8'), before);
  await writeFile(f.statePath, before.replace('status: Complete', 'status: Paused'));
  assert.equal((await finalizeCost(f.statePath, { run: () => assert.fail('ineligible') })).status, 'not-eligible');
});

test('orphan lock yields a durable warning and no later automatic retry or lock removal', async t => {
  const f = await fixture(t);
  const lock = path.join(f.dir, 'implementation-cost.json.lock');
  await writeFile(lock, '');
  const result = await finalizeCost(f.statePath);
  assert.equal(result.status, 'unavailable');
  assert.match(costWarning(result), /no saved cost result/i);
  assert.equal(await readFile(lock, 'utf8'), '');
  assert.equal((await finalizeCost(f.statePath, { run: () => assert.fail('failed attempt is not retried') })).status, 'unavailable');
  await assert.rejects(readFile(path.join(f.dir, 'implementation-cost.json')), { code: 'ENOENT' });
});

test('concurrent finalization calls share one invocation and preserve a running calculation', async t => {
  const f = await fixture(t);
  let calls = 0, release;
  const gate = new Promise(resolve => { release = resolve; });
  const run = async () => { calls++; await gate; return { status: 'calculating' }; };
  const first = finalizeCost(f.statePath, { run });
  const second = finalizeCost(f.statePath, { run });
  release();
  assert.equal((await first).status, 'calculating');
  assert.equal((await second).status, 'calculating');
  assert.equal(calls, 1);
  const startedAt = new Date().toISOString();
  const value = { version: 1, ...f.binding, status: 'calculating', startedAt };
  const file = path.join(f.dir, 'implementation-cost.json');
  await writeFile(file, JSON.stringify(value));
  assert.equal((await finalizeCost(f.statePath, { run: () => assert.fail('active owner') })).status, 'calculating');
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), value);
});

test('launch errors and diagnostic-write failures never throw or change completion', async t => {
  const f = await fixture(t);
  const result = await finalizeCost(f.statePath, { run: () => { throw new Error('spawn failed'); } });
  assert.equal(result.status, 'unavailable');
  assert.equal(parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields.status, 'Complete');
  const missing = await finalizeCost(path.join(f.root, 'absent.md'));
  assert.equal(missing.status, 'unavailable');
  const other = await fixture(t);
  const original = await readFile(other.statePath, 'utf8');
  const failedPersistence = await finalizeCost(other.statePath, { run: async () => {
    // Simulate storage becoming unavailable after preflight, including the
    // fallback audit write. The adapter must still return an honest warning.
    await rm(other.statePath);
    throw new Error('Storage unavailable');
  } });
  assert.equal(failedPersistence.status, 'unavailable');
  assert.match(costWarning(failedPersistence), /no saved cost result/i);
  await writeFile(other.statePath, original);
  assert.deepEqual(parseState(await readFile(other.statePath, 'utf8'), other.statePath).fields, other.state.fields);
});

test('the actual CLI subprocess is killed at its bound, and later finalization does not retry it', async t => {
  const f = await fixture(t);
  const preload = path.join(f.root, 'hang.mjs');
  await writeFile(preload, 'await new Promise(() => setInterval(() => {}, 1000));\n');
  const prior = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `--import=${pathToFileURL(preload).href}`;
  const start = Date.now();
  try {
    assert.equal((await finalizeCost(f.statePath)).status, 'unavailable');
  } finally {
    if (prior === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = prior;
  }
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 15000 && elapsed < 19000, 'bounded child must use the fifteen-second limit and then stop');
  assert.equal((await finalizeCost(f.statePath, { run: () => assert.fail('timeout is not retried') })).status, 'unavailable');
});

test('an already-offered delivery remains outside automatic accounting', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.dir, 'DEMO-delivery-progress.json'), JSON.stringify({ version: 1, ticket: 'DEMO', status: 'offered', repos: {} }));
  assert.equal((await finalizeCost(f.statePath)).status, 'skipped');
  await assert.rejects(readFile(path.join(f.dir, 'implementation-cost.json')), { code: 'ENOENT' });
});
