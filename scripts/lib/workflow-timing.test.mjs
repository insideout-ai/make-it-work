import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { formatStageDuration, WORKFLOW_STAGE_TIMERS } from './workflow-timing.mjs';
import { EPIC_STAGE_TIMERS } from '../epic-timing.mjs';

const code = WORKFLOW_STAGE_TIMERS.replace(/<\/?script>/g, '');

test('shared stage clock ticks from saved elapsed time, reloads without double counting and recovers from clock skew', () => {
  assert.equal(EPIC_STAGE_TIMERS, WORKFLOW_STAGE_TIMERS);
  let now = 130000, tick;
  const cells = [
    { elapsed: '60000', since: '100000' },
    { elapsed: '0', since: '120000' },
    { elapsed: 'bad', since: '100000' },
  ].map(data => ({ textContent: '', getAttribute: key => key === 'data-stage-elapsed' ? data.elapsed : data.since }));
  const run = () => runInNewContext(code, {
    document: { querySelectorAll: () => cells }, Date: { now: () => now },
    setInterval: (callback, delay) => { assert.equal(delay, 1000); tick = callback; },
  });
  run();
  assert.deepEqual(cells.map(c => c.textContent), ['1m 30s', '10s', 'Elapsed unavailable on this device']);
  now += 1000; tick();
  assert.equal(cells[0].textContent, '1m 31s');
  run(); assert.equal(cells[0].textContent, '1m 31s');
  now = 0; tick(); assert.equal(cells[0].textContent, 'Elapsed unavailable on this device');
  now = 3700000; tick(); assert.equal(cells[0].textContent, '1h 1m');
});

test('completed dashboards install no stage clock and formatting agrees across workflows', () => {
  runInNewContext(code, {
    document: { querySelectorAll: () => [] },
    setInterval: () => assert.fail('Completed stages must stay frozen'),
  });
  for (const [ms, text] of [[0, '0s'], [9000, '9s'], [60000, '1m'], [69999, '1m 9s'], [3660000, '1h 1m']]) {
    assert.equal(formatStageDuration(ms), text);
  }
});
