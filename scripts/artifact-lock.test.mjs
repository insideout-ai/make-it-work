import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { withLock } from './lib/artifacts.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { initLegacyEpicRun } from './test-support/legacy-epic.mjs';
import { updateEpicRun, inspectEpicRun } from './epic-workflow.mjs';

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-lock-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
}

test('default locks reject duplicates immediately; bounded waits preserve the owner on timeout', async t => {
  const file = path.join(await fixture(t), 'checkpoint');
  await withLock(file, async () => {
    const owner = await readFile(`${file}.lock`, 'utf8');
    await assert.rejects(withLock(file, () => assert.fail('duplicate entered')), /Checkpoint is locked/);
    const started = performance.now();
    await assert.rejects(withLock(file, () => assert.fail('busy lock entered'), { waitMs: 50, retryMs: 10 }), error => {
      assert.equal(error.code, 'ELOCKBUSY');
      assert.ok(error.message.includes(`${file}.lock`));
      assert.ok(error.message.includes(`recorded PID: ${process.pid}`));
      assert.doesNotMatch(error.message, /interrupted/);
      return true;
    });
    assert.ok(performance.now() - started < 2000);
    assert.equal(await readFile(`${file}.lock`, 'utf8'), owner);
  });
  await assert.rejects(readFile(`${file}.lock`), { code: 'ENOENT' });
});

test('cancelled waiters do not write or remove the owner lock; acquired writes finish cleanup', async t => {
  const file = path.join(await fixture(t), 'checkpoint'), controller = new AbortController();
  await withLock(file, async () => {
    const waiting = withLock(file, () => assert.fail('cancelled writer entered'), { waitMs: 10_000, signal: controller.signal });
    const rejected = assert.rejects(waiting, { name: 'AbortError' });
    await delay(30); controller.abort(); await rejected;
    assert.equal(await readFile(`${file}.lock`, 'utf8'), String(process.pid));
  });
  const active = new AbortController();
  await withLock(file, async () => { active.abort(); await delay(10); }, { signal: active.signal });
  await assert.rejects(readFile(`${file}.lock`), { code: 'ENOENT' });
});

test('concurrent Epic updates and CLI refresh reread locked state and retain both events', async t => {
  const root = await fixture(t);
  const { run, directory } = await initLegacyEpicRun({ root, input: { title: 'Concurrent updates', goal: 'Preserve decisions', architecture: 'skip', sources: [] } });
  let writes;
  await withLock(artifactJoin(directory, 'state.json'), async () => {
    writes = Promise.all([
      ...['first', 'second'].map(id => updateEpicRun({ root, run,
        event: { id, type: 'decision', text: id, source: 'user', reference: 'Test chat' } })),
      promisify(execFile)(process.execPath, [fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url)), 'refresh', '--root', root, '--run', run]),
    ]);
    // Both updates start while another writer owns the state lock.
    await delay(150);
  });
  await writes;
  const { state } = await inspectEpicRun({ root, run });
  for (const id of ['first', 'second']) {
    assert.equal(state.events.filter(e => e.id === id).length, 1);
    assert.equal(state.decisions.filter(e => e.id === id).length, 1);
  }
  const controller = new AbortController();
  await withLock(artifactJoin(directory, 'state.json'), async () => {
    const cancelled = assert.rejects(updateEpicRun({ root, run, signal: controller.signal,
      event: { id: 'cancelled', type: 'decision', text: 'Must not save', source: 'user' } }), { name: 'AbortError' });
    await delay(30); controller.abort(); await cancelled;
  });
  assert.equal((await inspectEpicRun({ root, run })).state.events.some(e => e.id === 'cancelled'), false);
});
