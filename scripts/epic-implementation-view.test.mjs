import assert from 'node:assert/strict';
import test from 'node:test';
import { renderImplementations, implementationActive } from './epic-implementation-view.mjs';

test('implementation view escapes content and keeps completion, delivery, history and freshness separate', () => {
  const old = { attempt_id: 'old', slice_id: 'S-1', status: 'Stopped' };
  const current = { attempt_id: 'new', slice_id: 'S-1', status: 'Paused', created_at: '2026-12-11T10:00:00Z',
    observation: { phase: 'plan-approval', waiting: '<approve>', checkpoint_at: '2026-12-11T10:01:00Z', dashboard: '/tmp/work tree/miw-status.html', delivery: { status: 'not-started' } } };
  const state = { slices: [{ id: 'S-1', title: 'Export <orders>' }, { id: 'S-2', title: 'Filter' }], implementation_orchestration: { version: 1, attempts: [old, current] } };
  const html = renderImplementations(state);
  assert.match(html, /0 of 2 slices implemented/); assert.match(html, /1 waiting for input/);
  assert.match(html, /&lt;approve&gt;/); assert.match(html, /Export &lt;orders&gt;/);
  assert.match(html, /work%20tree/); assert.match(html, /data-implementation-updated/);
  assert.match(html, /No recent update — current session state unknown/);
  assert.match(html, /Earlier \/ retired attempts/); assert.match(html, /not-started/);
  assert.equal(implementationActive(state), true);
  current.status = 'Complete'; current.needs_reconciliation = true;
  assert.match(renderImplementations(state), /0 of 2 slices implemented/);
  assert.match(renderImplementations(state), /Needs reconciliation/);
  assert.equal(implementationActive(state), false);
  current.needs_reconciliation = false;
  assert.match(renderImplementations(state), /1 of 2 slices implemented/);
});
test('unlinked dashboards remain unchanged and launched sessions do not imply completed work', () => {
  assert.equal(renderImplementations({}), ''); assert.equal(implementationActive({}), false);
  const state = { slices: [{ id: 'S-1', title: 'Export' }], implementation_orchestration: { attempts: [{ attempt_id: 'id', slice_id: 'S-1', status: 'Launch unconfirmed' }] } };
  assert.equal(implementationActive(state), true);
  assert.match(renderImplementations(state), /Launch unconfirmed/);
  assert.match(renderImplementations(state), /0 of 1 slices implemented/);
});
