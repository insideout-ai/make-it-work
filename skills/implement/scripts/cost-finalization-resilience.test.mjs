import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, rm, lstat, symlink } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { finalizeCost } from './finalization-cost.mjs';
import { calculateImplementationCost, readImplementationCost, settleInterruptedCost } from './implementation-cost-core.mjs';
import { captureSession } from './capture-session.mjs';
import { parseState } from './render-status.mjs';
import { finalizeFeedback } from './feedback-finalization.mjs';
import { feedbackStateHash } from './feedback-handoff.mjs';
import { recordFeedbackArchive } from './feedback-progress.mjs';

const name = title => `cost finalization resilience: ${title}`;
async function fixture(t, finalized = true) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cost-resilience-'));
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
  if (finalized) {
    await finalizeFeedback(statePath, { ...binding, status: 'saved', kind: 'capture' }, { refresh: false });
    await recordFeedbackArchive(statePath, binding, { status: 'saved', archivePath: path.join(dir, 'miw-session-debug.zip') }, { captureOnly: true });
  }
  return { root, dir, statePath, state, binding, file: path.join(dir, 'implementation-cost.json') };
}
async function deadPid() {
  const child = spawn(process.execPath, ['-e', '']);
  await once(child, 'exit');
  return child.pid;
}
async function seed(f, { pid, token = randomUUID(), status = 'calculating', age = 20000 } = {}) {
  const startedAt = new Date(Date.now() - age).toISOString();
  const value = { version: 1, ...f.binding, status, startedAt, attemptToken: token, ownerPid: pid,
    ...(status === 'partial' ? { usd: 0.12 } : {}) };
  await writeFile(f.file, JSON.stringify(value));
  await writeFile(`${f.file}.lock`, JSON.stringify({ version: 1, pid, token, createdAt: startedAt, ...f.binding }));
  return value;
}

test(name('hook allowance exceeds capture plus the full calculator budget'), async () => {
  const skill = await readFile(new URL('../SKILL.md', import.meta.url), 'utf8');
  assert.deepEqual([...skill.split('---')[1].matchAll(/timeout: (\d+)/g)].map(m => Number(m[1])), [60, 60, 60]);
});

test(name('slow capture saves evidence before accounting and refreshes once afterward'), async t => {
  const f = await fixture(t, false);
  let captured = false, refreshes = 0;
  const result = await captureSession(f.statePath, {
    archive: async () => { captured = true; return { status: 'saved', archivePath: path.join(f.dir, 'miw-session-debug.zip') }; },
    cost: async (file, options) => {
      assert.ok(captured);
      assert.equal(options.refresh, false);
      assert.equal(JSON.parse(await readFile(path.join(f.dir, 'feedback-finalized.json'))).status, 'saved');
      return calculateImplementationCost(file, { compute: async (_input, budget) => {
        assert.ok(budget > 10000 && budget <= 13500);
        return { status: 'partial', usd: 0.12 };
      } });
    },
    refreshDashboard: async () => { refreshes++; assert.equal(JSON.parse(await readFile(f.file)).status, 'partial'); return { dashboardUpdated: true }; },
  });
  assert.equal(result.cost.status, 'partial');
  assert.equal(refreshes, 1);
  assert.deepEqual(parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields, f.state.fields);
});

test(name('setup uses the launcher deadline and never starts a worker after exhaustion'), async t => {
  const f = await fixture(t);
  const result = await calculateImplementationCost(f.statePath, { deadline: Date.now() + 1000,
    compute: () => assert.fail('Exhausted setup must not launch a worker') });
  assert.equal(result.status, 'unavailable');
  assert.match(result.reason, /setup exhausted/);
  assert.equal(result.diagnostics.stage, 'setup');
  assert.equal(JSON.parse(await readFile(f.file)).status, 'unavailable');
  await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
});

test(name('a pending or failing dashboard cannot change the persisted estimate'), async t => {
  for (const fails of [false, true]) {
    const f = await fixture(t);
    let release, entered;
    const gate = new Promise(resolve => { release = resolve; });
    const rendering = new Promise(resolve => { entered = resolve; });
    const pending = finalizeCost(f.statePath, {
      run: file => calculateImplementationCost(file, { compute: async () => ({ status: 'partial', usd: 0.12 }) }),
      refreshDashboard: async () => { entered(); await gate; if (fails) throw new Error('Rendering failed'); return { dashboardUpdated: true }; },
    });
    await rendering;
    const saved = await readFile(f.file, 'utf8');
    assert.equal(JSON.parse(saved).status, 'partial');
    await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
    release();
    const result = await pending;
    assert.equal(result.status, 'partial');
    assert.equal(result.dashboardUpdated, !fails);
    assert.equal(await readFile(f.file, 'utf8'), saved);
  }
});

test(name('dead interrupted owner is settled once without recalculation'), async t => {
  const f = await fixture(t);
  await seed(f, { pid: await deadPid() });
  const delivery = path.join(f.dir, 'DEMO-delivery-progress.json');
  const approval = path.join(f.dir, 'approved-package.json');
  await writeFile(delivery, '{"version":1,"ticket":"DEMO","status":"offered","repos":{}}');
  await writeFile(approval, '{"approved":true}');
  const before = parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields;
  assert.equal((await readImplementationCost(f.statePath, f.state)).status, 'unavailable');
  assert.equal(JSON.parse(await readFile(f.file)).status, 'calculating');
  const result = await finalizeCost(f.statePath, { refresh: false, run: () => assert.fail('No automatic retry') });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.diagnostics.stage, 'interrupted-owner');
  assert.equal(JSON.parse(await readFile(f.file)).status, 'unavailable');
  await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
  const saved = await readFile(f.file, 'utf8');
  await finalizeCost(f.statePath, { refresh: false, run: () => assert.fail('No retry after settlement') });
  assert.equal(await readFile(f.file, 'utf8'), saved);
  assert.deepEqual(parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields, before);
  assert.equal(await readFile(delivery, 'utf8'), '{"version":1,"ticket":"DEMO","status":"offered","repos":{}}');
  assert.equal(await readFile(approval, 'utf8'), '{"approved":true}');
});

test(name('live owners foreign attempts and legacy locks remain untouched'), async t => {
  for (const mode of ['live', 'foreign', 'legacy', 'no-lock-live', 'symlink']) {
    const f = await fixture(t);
    await seed(f, { pid: mode === 'live' || mode === 'no-lock-live' ? process.pid : await deadPid() });
    if (mode === 'legacy') await writeFile(`${f.file}.lock`, '');
    if (mode === 'symlink') {
      await rm(`${f.file}.lock`);
      const target = path.join(f.dir, 'foreign-lock');
      await writeFile(target, 'foreign');
      await symlink(target, `${f.file}.lock`);
    }
    if (mode === 'no-lock-live') await rm(`${f.file}.lock`);
    const saved = await readFile(f.file, 'utf8');
    const lock = mode === 'no-lock-live' ? null : await readFile(`${f.file}.lock`, 'utf8');
    assert.equal(await settleInterruptedCost(f.statePath, mode === 'foreign' ? { attemptToken: randomUUID(), expectedBinding: f.binding } : {}), null);
    if (mode === 'legacy' || mode === 'live' || mode === 'symlink') {
      const replay = await finalizeCost(f.statePath, { refresh: false, run: () => assert.fail('Ownership is unresolved') });
      assert.match(replay.recoveryWarning, /ownership could not be verified/);
    }
    if (mode === 'symlink') assert.ok((await lstat(`${f.file}.lock`)).isSymbolicLink());
    assert.equal(await readFile(f.file, 'utf8'), saved);
    if (lock !== null) assert.equal(await readFile(`${f.file}.lock`, 'utf8'), lock);
  }
});

test(name('matching cleanup preserves completed results and rejects changed run bindings'), async t => {
  const f = await fixture(t);
  const value = await seed(f, { pid: await deadPid(), status: 'partial' });
  const bytes = await readFile(f.file, 'utf8');
  assert.equal(await settleInterruptedCost(f.statePath, { attemptToken: value.attemptToken, expectedBinding: { ...f.binding, stateHash: 'different' } }), null);
  assert.equal((await settleInterruptedCost(f.statePath, { attemptToken: value.attemptToken, expectedBinding: f.binding })).usd, 0.12);
  assert.equal(await readFile(f.file, 'utf8'), bytes);
  await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
});

test(name('repeated capture reuses the saved receipt even while capture remains locked'), async t => {
  const f = await fixture(t);
  const lock = `${f.statePath}.capture.lock`;
  await writeFile(lock, String(process.pid));
  const result = await captureSession(f.statePath, { archive: () => assert.fail('No recapture'), cost: () => assert.fail('No new cost pass') });
  assert.equal(result.reused, true);
  assert.equal(result.status, 'saved');
  assert.equal(await readFile(lock, 'utf8'), String(process.pid));
});

test(name('actual child termination recovers before save and preserves results saved before a stall'), { timeout: 22000 }, async t => {
  const preloadRoot = await fixture(t);
  const preload = path.join(preloadRoot.root, 'stall.mjs');
  await writeFile(preload, `
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const execution = JSON.parse(process.env.MIW_COST_EXECUTION);
const dir = path.dirname(process.argv[3]);
const mode = (await readFile(path.join(dir, 'mode'), 'utf8')).trim();
if (mode !== 'before-lock') {
  const value = { version: 1, ...execution.expectedBinding, status: mode === 'after-save' ? 'partial' : 'calculating',
    startedAt: execution.startedAt, attemptToken: execution.attemptToken, ownerPid: process.pid,
    ...(mode === 'after-save' ? { usd: 0.12 } : {}) };
  await writeFile(path.join(dir, 'implementation-cost.json.lock'), JSON.stringify({ version: 1,
    ...execution.expectedBinding, pid: process.pid, token: execution.attemptToken, createdAt: execution.startedAt }));
  await writeFile(path.join(dir, 'implementation-cost.json'), JSON.stringify(value));
}
await new Promise(() => setInterval(() => {}, 1000));
`);
  const cases = await Promise.all(['before-lock', 'before-save', 'after-save'].map(async mode => {
    const f = await fixture(t); await writeFile(path.join(f.dir, 'mode'), mode); return { f, mode };
  }));
  const prior = process.env.NODE_OPTIONS;
  process.env.NODE_OPTIONS = `--import=${pathToFileURL(preload).href}`;
  try {
    await Promise.all(cases.map(async ({ f, mode }) => {
      const result = await finalizeCost(f.statePath, { refresh: false });
      assert.equal(result.status, mode === 'after-save' ? 'partial' : 'unavailable');
      if (mode !== 'after-save') assert.match(result.reason, /fifteen-second/);
      else assert.equal(result.usd, 0.12);
      const saved = await readFile(f.file, 'utf8');
      assert.equal(JSON.parse(saved).status, result.status);
      await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
      await finalizeCost(f.statePath, { refresh: false, run: () => assert.fail('No automatic retry') });
      assert.equal(await readFile(f.file, 'utf8'), saved);
    }));
  } finally {
    if (prior === undefined) delete process.env.NODE_OPTIONS; else process.env.NODE_OPTIONS = prior;
  }
});

test(name('elapsed setup reduces the remaining worker allowance'), async t => {
  const f = await fixture(t);
  const result = await calculateImplementationCost(f.statePath, { deadline: Date.now() + 3500,
    startedAt: new Date(Date.now() - 11500).toISOString(),
    compute: async (_input, budget) => {
      assert.ok(budget > 0 && budget <= 2000);
      return { status: 'partial', usd: 0.12 };
    } });
  assert.equal(result.status, 'partial');
  assert.ok(result.diagnostics.setupMs >= 11500);
});

test(name('dead ownership before the initial snapshot settles without a new attempt'), async t => {
  const f = await fixture(t);
  await seed(f, { pid: await deadPid() });
  await rm(f.file);
  const result = await finalizeCost(f.statePath, { refresh: false, run: () => assert.fail('Interrupted owner must not be replaced by a new calculation') });
  assert.equal(result.status, 'unavailable');
  assert.equal(result.diagnostics.stage, 'interrupted-owner');
  assert.equal(JSON.parse(await readFile(f.file)).status, 'unavailable');
  await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
});

test(name('simultaneous completion requests share one attempt and reuse without rendering again'), async t => {
  const f = await fixture(t);
  let release, entered, calls = 0, refreshes = 0;
  const gate = new Promise(resolve => { release = resolve; });
  const calculating = new Promise(resolve => { entered = resolve; });
  const options = {
    run: file => { calls++; return calculateImplementationCost(file, { compute: async () => {
      entered(); await gate; return { status: 'partial', usd: 0.12 };
    } }); },
    refreshDashboard: async () => { refreshes++; return { dashboardUpdated: true }; },
  };
  const first = finalizeCost(f.statePath, options);
  await calculating;
  const second = finalizeCost(f.statePath, options);
  const owner = await readFile(`${f.file}.lock`, 'utf8');
  assert.equal(await settleInterruptedCost(f.statePath), null);
  assert.equal(await readFile(`${f.file}.lock`, 'utf8'), owner);
  release();
  const results = await Promise.all([first, second]);
  assert.equal(calls, 1);
  assert.equal(refreshes, 1);
  assert.ok(results.every(result => result.usd === 0.12));
  const saved = await readFile(f.file, 'utf8');
  await finalizeCost(f.statePath, { run: () => assert.fail('Must reuse'), refreshDashboard: () => assert.fail('No redundant rendering') });
  assert.equal(await readFile(f.file, 'utf8'), saved);
});

test(name('real CLI accepts launcher ownership and persists without rendering in the child'), async t => {
  const f = await fixture(t);
  // A missing fixture archive fails before pricing/network access, exercising
  // the actual CLI, its execution context and terminal persistence.
  const result = await finalizeCost(f.statePath, { refresh: false });
  assert.equal(result.status, 'unavailable');
  assert.ok(result.resultPath);
  const saved = JSON.parse(await readFile(f.file));
  assert.equal(saved.status, 'unavailable');
  assert.match(saved.attemptToken, /^[a-f0-9-]{36}$/);
  assert.ok(saved.diagnostics.setupMs >= 0);
  assert.equal(saved.diagnostics.stage, 'readArchive');
  await assert.rejects(lstat(path.join(f.dir, 'DEMO-status.html')), { code: 'ENOENT' });
  await assert.rejects(lstat(`${f.file}.lock`), { code: 'ENOENT' });
});


test(name('capture rendering errors preserve both saved outcomes'), async t => {
  const f = await fixture(t, false);
  const result = await captureSession(f.statePath, {
    archive: async () => ({ status: 'saved', archivePath: path.join(f.dir, 'miw-session-debug.zip') }),
    cost: file => calculateImplementationCost(file, { compute: async () => ({ status: 'partial', usd: 0.12 }) }),
    refreshDashboard: () => { throw new Error('Rendering failed'); },
  });
  assert.equal(result.status, 'saved');
  assert.equal(result.cost.status, 'partial');
  assert.equal(result.dashboardUpdated, false);
  assert.equal(JSON.parse(await readFile(f.file)).status, 'partial');
  assert.equal(JSON.parse(await readFile(path.join(f.dir, 'feedback-finalized.json'))).status, 'saved');
});
