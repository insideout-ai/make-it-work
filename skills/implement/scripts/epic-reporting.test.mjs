import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';
import { epicLaunchMetadata, reportEpicProgress } from './epic-reporting.mjs';

const metadata = JSON.stringify({ request: '/missing/epic/launch.json', attempt_id: '11111111-1111-4111-8111-111111111111', session_id: '22222222-2222-4222-8222-222222222222' });
test('standalone phases never dispatch a reporter or consult parent data', async () => {
  for (const phase of ['context-check', 'plan', 'execute', 'review', 'complete']) {
    const result = await reportEpicProgress('/nonexistent/state.md', { phase }, { start: () => assert.fail('standalone reporter dispatch') });
    assert.deepEqual(result, { skipped: true });
  }
  assert.equal(epicLaunchMetadata(), null);
  assert.equal(epicLaunchMetadata('{invalid'), null);
  assert.equal(epicLaunchMetadata({ request: '../outside' }), null);
  assert.equal(epicLaunchMetadata(metadata), metadata);
  assert.equal(epicLaunchMetadata(metadata, 'OTHER'), null, 'inherited launch metadata without a matching ticket cannot link another run');
  assert.equal(epicLaunchMetadata({ ...JSON.parse(metadata), ticket: 'SLICE' }, 'OTHER'), null);
});
test('linked reporting contains dispatch, exit, metadata and warning failures', async () => {
  const fields = { epic_launch: metadata }, warnings = [];
  const options = { warn: value => warnings.push(value) };
  assert.deepEqual(await reportEpicProgress('/missing', fields, { ...options, start: () => { throw new Error('missing executable'); } }), { warning: true });
  assert.deepEqual(await reportEpicProgress('/missing', fields, { ...options, start: () => {
    const child = new EventEmitter(); queueMicrotask(() => child.emit('exit', 1)); return child;
  } }), { warning: true });
  assert.deepEqual(await reportEpicProgress('/missing', fields, { start: () => { throw new Error(); }, warn: () => { throw new Error('broken stderr'); } }), { warning: true });
  assert.deepEqual(await reportEpicProgress('/missing', { epic_launch: '{broken' }, options), { warning: true });
  assert.equal(warnings.length, 3);
});
test('timeout returns promptly and requests graceful cleanup, never a forced lock-owner kill', async () => {
  let signal, detached = false;
  const start = () => Object.assign(new EventEmitter(), { kill: value => { signal = value; }, unref: () => { detached = true; } });
  const before = Date.now();
  assert.deepEqual(await reportEpicProgress('/missing', { epic_launch: metadata }, { start, timeoutMs: 15, warn: () => {} }), { warning: true });
  assert.ok(Date.now() - before < 1000); assert.equal(signal, 'SIGTERM'); assert.equal(detached, true);
});
test('successful reporting passes only the saved state path to the worker', async () => {
  const statePath = '/tmp/path with spaces/state.md';
  const result = await reportEpicProgress(statePath, { epic_launch: metadata }, { start: (_bin, argv, options) => {
    assert.deepEqual(argv.slice(1), ['sync', '--state', statePath]); assert.equal(options.stdio, 'ignore');
    const child = new EventEmitter(); queueMicrotask(() => child.emit('exit', 0)); return child;
  } });
  assert.deepEqual(result, { synced: true });
});
