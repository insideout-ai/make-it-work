import assert from 'node:assert/strict';
import test from 'node:test';
import { renderImplementations, implementationActive, implementationSummary, renderImplementationStep } from './epic-implementation-view.mjs';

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
test('slice metrics show saved elapsed and partial cost, localizable timestamps and missing values', () => {
  const observation = { elapsed_ms: 119000, checkpoint_at: '2026-12-11T11:58:54.847Z',
    cost: { status: 'partial', usd: 0.42, path: '/tmp/implementation-cost.json' } };
  const state = { slices: [{ id: 'S-1', title: 'Export' }], implementation_orchestration: {
    attempts: [{ slice_id: 'S-1', status: 'Complete', observation }] } };
  const html = renderImplementations(state);
  assert.match(html, /<th>Elapsed<\/th><th>Estimated cost<\/th>/);
  assert.match(html, /1m 59s/);
  assert.match(html, /~\$0\.42 \(partial\)/);
  assert.match(html, /href="\/tmp\/implementation-cost.json">Cost details/);
  assert.match(html, /class="ts" data-ts="2026-12-11T11:58:54.847Z"/);
  observation.elapsed_ms = null; observation.cost = null;
  const missing = renderImplementations(state);
  assert.match(missing, /Unavailable/);
  assert.doesNotMatch(missing, /0s|\$0\.00/);
  observation.cost = { status: 'calculating' };
  assert.match(renderImplementations(state), /Calculating…/);
});

test('batch progress keeps one count summary and puts technical details in a closed disclosure after the table', () => {
  const batch = { status: 'Prepared', reason: 'Waiting for batch approval', slice_ids: ['S-1'], updated_at: '2026-12-11T10:00:00Z',
    checkpoints: {}, shared: { testing: { mode: 'progression-only' }, repos: [{ id: 'repo', branch: 'epic/<branch>', root: '/tmp/epic checkout' }] } };
  const state = { slices: [{ id: 'S-1', title: 'Export' }], implementation_orchestration: { attempts: [], batch } };
  const html = renderImplementations(state);
  const details = html.match(/<details aria-label="Slice Autopilot batch">[\s\S]*?<\/details>/)?.[0];
  assert.ok(details);
  assert.match(details, /<summary>Execution details<\/summary>/);
  assert.doesNotMatch(details, /<details[^>]*\bopen\b/);
  assert.ok(html.indexOf('</table>') < html.indexOf(details));
  assert.match(details, /epic\/&lt;branch&gt;/);
  assert.match(details, /\/tmp\/epic checkout/);
  assert.match(details, /progression-only/);
  assert.match(details, /Last coordinator checkpoint/);
  const visible = html.replace(details, '');
  assert.match(visible, /<strong>Waiting for batch approval<\/strong>/);
  assert.equal((visible.match(/0 of 1 slices implemented/g) ?? []).length, 1);
  assert.doesNotMatch(visible, /Sequential Autopilot|Shared Epic checkouts|coordinator checkpoint|Current slice:|Combined validation|completed ·|remaining/);
  assert.match(visible, /<th>Slice<\/th>/);
});

test('batch actions and blockers remain visible while combined validation appears only when relevant', () => {
  const batch = { status: 'Running', reason: 'Selecting the next eligible slice', shared: { testing: { mode: 'progression-only' }, repos: [] } };
  const state = { slices: [], implementation_orchestration: { attempts: [], batch } };
  const visible = () => renderImplementations(state).replace(/<details[\s\S]*?<\/details>/g, '');
  assert.doesNotMatch(visible(), /Selecting the next eligible slice|batch-action|Combined validation/);
  batch.finalization = { status: 'Pending' };
  assert.doesNotMatch(visible(), /Combined validation/);
  for (const status of ['Prepared', 'Paused', 'Waiting for input']) {
    batch.status = status; batch.reason = 'Approve <checkout>';
    batch.blockers = [{ id: 'S-1', reason: '<Blocked>' }];
    assert.match(visible(), /<strong>Approve &lt;checkout&gt;<\/strong>/);
    assert.match(visible(), /S-1: &lt;Blocked&gt;/);
  }
  batch.status = 'Running'; batch.blockers = []; batch.finalization = { status: 'running' };
  assert.match(visible(), /Combined validation: running/);
  batch.status = 'Complete'; batch.finalization = { status: 'complete', package: '/tmp/combined package.md' };
  assert.match(visible(), /href="\/tmp\/combined%20package.md">Combined Epic package<\/a>/);
  delete batch.shared;
  assert.doesNotMatch(renderImplementations(state), /Shared Epic checkouts|Combined validation/);
  assert.match(renderImplementations(state), /<summary>Execution details<\/summary>/);
});

test('implementation summary covers launch, waits, interruption and partial completion', () => {
  const state = { phase: 'complete', status: 'Complete', slices: [{ id: 'S-1' }, { id: 'S-2' }],
    implementation_orchestration: { attempts: [] } };
  const record = { attempt_id: 'a', slice_id: 'S-1' };
  state.implementation_orchestration.attempts.push(record);
  for (const [saved, expected, tone] of [
    ['Prepared', 'Waiting for launch approval', 'waiting'], ['Launch unconfirmed', 'Launch unconfirmed', 'running'],
    ['Session started', 'Starting session', 'running'], ['In Progress', 'In Progress', 'running'],
    ['Paused', 'Waiting for input', 'waiting'], ['Session exited', 'Session exited', 'attention'],
    ['Stopped', 'Stopped', 'attention'], ['Launch failed', 'Launch failed', 'attention'],
    ['Cancelled', 'Cancelled', 'neutral'], ['Complete', 'Ready for next slice', 'neutral'],
  ]) {
    record.status = saved;
    const summary = implementationSummary(state);
    assert.equal(summary.status, expected, saved); assert.equal(summary.tone, tone, saved);
    assert.equal(summary.completed, saved === 'Complete' ? 1 : 0);
    const circle = renderImplementationStep(state, 5);
    assert.ok(circle.includes(expected));
    assert.equal(circle.includes('aria-current="step"'), summary.active);
    assert.equal(circle.includes('phase-dot failed'), tone === 'attention');
    assert.equal(circle.includes('current paused'), tone === 'waiting');
  }
  record.status = 'In Progress'; record.session_exit = { code: 1 };
  assert.equal(implementationSummary(state).status, 'Session exited');
});

test('latest current attempts drive both the circle and table; revisions never inherit success', () => {
  const state = { phase: 'complete', status: 'Complete', slices: [{ id: 'S-1' }], implementation_orchestration: { attempts: [
    { slice_id: 'retired', status: 'In Progress' }, { slice_id: 'S-1', status: 'Complete' },
    { slice_id: 'S-1', status: 'Paused', observation: { dashboard: '/tmp/child <run>.html' } },
  ] } };
  assert.equal(implementationSummary(state).completed, 0);
  assert.match(renderImplementations(state), /0 of 1 slices implemented/);
  const circle = renderImplementationStep(state, 5);
  assert.match(circle, /Waiting for input/); assert.match(circle, /0\/1 complete/);
  assert.match(circle, /href="\/tmp\/child%20%3Crun%3E.html"/);
  const last = state.implementation_orchestration.attempts.at(-1);
  last.status = 'Complete';
  assert.equal(implementationSummary(state).status, 'Complete');
  assert.match(renderImplementations(state), /1 of 1 slices implemented/);
  last.needs_reconciliation = true;
  assert.equal(implementationSummary(state).status, 'Needs reconciliation');
  assert.match(renderImplementations(state), /0 of 1 slices implemented/);
  state.phase = 'slice'; state.status = 'In Progress';
  assert.equal(implementationSummary(state).active, false);
  assert.equal(implementationSummary(state).status, 'Optional · Not started');
  state.slices = [];
  state.phase = 'complete'; state.status = 'Complete';
  assert.notEqual(implementationSummary(state).status, 'Complete');
});

test('shared execution completes only after checkpoints and combined packaging; publication is independent', () => {
  const batch = { status: 'Running', shared: {}, slice_ids: ['S-1'], checkpoints: { 'S-1': { plan: { attempt_id: 'a' } } } };
  const record = { slice_id: 'S-1', attempt_id: 'a', status: 'Complete' };
  const state = { phase: 'complete', status: 'Complete', slices: [{ id: 'S-1' }], implementation_orchestration: { batch, attempts: [record] } };
  assert.equal(implementationSummary(state).status, 'Finalizing Epic');
  batch.finalization = { status: 'running' };
  assert.equal(implementationSummary(state).status, 'Finalizing Epic');
  batch.finalization.status = 'failed';
  assert.equal(implementationSummary(state).tone, 'attention');
  batch.status = 'Paused';
  assert.equal(implementationSummary(state).status, 'Paused');
  batch.finalization = { status: 'complete', publication: 'Not published' };
  batch.status = 'Complete';
  assert.equal(implementationSummary(state).status, 'Complete');
  batch.checkpoints['S-1'].plan.attempt_id = 'old';
  assert.notEqual(implementationSummary(state).status, 'Complete');
  batch.status = 'Cancelled'; record.status = 'In Progress';
  assert.equal(implementationSummary(state).status, 'In Progress');
  record.status = 'Paused';
  assert.equal(implementationSummary(state).status, 'Waiting for input');
  record.needs_reconciliation = true;
  assert.equal(implementationSummary(state).status, 'Needs reconciliation');
  record.needs_reconciliation = false; record.status = 'Complete';
  assert.equal(implementationSummary(state).status, 'Cancelled');
  batch.status = 'Prepared';
  assert.equal(implementationSummary(state).status, 'Waiting for launch approval');
  batch.status = 'Waiting for input';
  assert.equal(implementationSummary(state).status, 'Waiting for input');
});
