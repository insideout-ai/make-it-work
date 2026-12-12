import { applyBoundEpicEvent as updateEpicRun } from './test-support/bound-epic.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm, mkdir, symlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { initEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { captureEpicEvidence } from './epic-evidence.mjs';
import { epicEvidenceBinding, currentEpicEvidence } from './epic-evidence-state.mjs';
import { epicCostIntervals, stageForPhase } from './lib/epic-stages.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { computeCost } from './lib/cost-runner.mjs';
import { BUNDLED_PRICING } from './lib/cost-pricing.mjs';
import { readCostArchive } from './lib/cost-archive.mjs';
import { renderEpicDashboard } from './epic-dashboard.mjs';
import { epicEvidenceHook, epicHookTarget } from './epic-evidence-hook.mjs';
import { withLock } from './lib/artifacts.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const t0 = Date.parse('2026-01-01T00:00:00Z');
const at = seconds => new Date(t0 + seconds * 1000).toISOString();
const epic = () => ({ version: 1, title: 'Exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export own orders.' }] });
const slices = () => ({ version: 1, title: 'Exports', approach: 'Functional', slices: [{ id: 'S-1', title: 'Export orders', kind: 'story', summary: 'Export own orders.', content: 'Given my orders\nWhen I export\nThen I receive only my orders.', hard: [], parallel: { suitability: 'sequential', reason: 'One export path.' } }] });
async function fixture(t, complete = true, extra = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-evidence-')); t.after(() => rm(root, { recursive: true, force: true }));
  const initialized = await initEpicRun({ root, input: { title: 'Exports', goal: 'Reconcile orders', architecture: 'skip', autonomy: 'autopilot', sources: [{ id: 'brief', reference: 'brief.md', content: 'Export own orders.', available: true }], ...extra } });
  let n = 0;
  const f = { ...initialized, root, apply: event => updateEpicRun({ root, run: initialized.run, event: { id: `evidence-test-${++n}`, ...event } }), show: () => inspectEpicRun({ root, run: initialized.run }) };
  if (complete) {
    await f.apply({ type: 'intake' }); await f.apply({ type: 'epic', input: epic() });
    const review = await f.apply({ type: 'epic-refined' });
    if (review.state.pending) await f.apply({ type: 'accept', pending_id: review.state.pending.id, reference: 'Accept refined epic.' });
    await f.apply({ type: 'slices', input: slices() });
    const { state } = await f.show(); state.created_at = at(.2);
    state.history.forEach((row, i) => row.at = at(row.phase === 'complete' ? 4 : Math.min(i + 1, 3.9)));
    await writeFile(artifactJoin(f.directory, 'state.json'), JSON.stringify(state));
  }
  return f;
}
const user = (seconds, content, extra = {}) => ({ type: 'user', timestamp: at(seconds), message: { content }, ...extra });
const assistant = (id, seconds, content = [], extra = {}) => ({ type: 'assistant', timestamp: at(seconds), message: { id, model: 'claude-sonnet-4-5-20250929', usage: { input_tokens: 1000, output_tokens: 100 }, content }, ...extra });
async function transcript(f) {
  const main = path.join(f.root, 'session.jsonl');
  const records = [user(0, '/make-it-work:drive-the-epic brief.md'), assistant('startup', .5), assistant('shape', 1.5),
    assistant('launch', 1.6, [{ type: 'tool_use', name: 'Agent', id: 'launch-call' }]),
    user(1.7, [{ type: 'tool_result', tool_use_id: 'launch-call', content: 'Done' }], { toolUseResult: { agentId: 'child' } }),
    assistant('refine', 2.5), assistant('slice', 3.5), assistant('finalizing', 4.5),
    user(5, '/implement OTHER'), assistant('unrelated', 6), user(7, `/drive-the-epic --resume ${f.run}`), assistant('resumed', 7.5)];
  await writeFile(main, records.map(r => JSON.stringify(r)).join('\n'));
  const agents = path.join(f.root, 'session', 'subagents'); await mkdir(agents, { recursive: true });
  await writeFile(path.join(agents, 'agent-child.jsonl'), JSON.stringify(assistant('child-request', 3.7)));
  return main;
}
const pricedCompute = input => computeCost({ ...input, pricing: BUNDLED_PRICING });
const fakeCost = { status: 'partial', usd: 1.25, pricedRequests: 2, limitations: ['Current session only.'], phaseBreakdown: { version: 1, rows: [{ phase: 'shape', label: 'Shape', usd: 1, requests: 1 }, { phase: 'slice', label: 'Slice', usd: .25, requests: 1 }] } };
const capture = (f, options = {}) => captureEpicEvidence({ root: f.root, run: f.run, ...options });

test('cancelled evidence projection releases its receipt lock without touching the busy state owner', async t => {
  const f = await fixture(t), controller = new AbortController();
  const before = await readFile(artifactJoin(f.directory, 'state.json'), 'utf8');
  await withLock(artifactJoin(f.directory, 'state.json'), async () => {
    const pending = capture(f, { signal: controller.signal, archive: () => assert.fail('cancelled projection must not start capture') });
    await delay(100); controller.abort();
    assert.equal((await pending).status, 'unavailable');
    assert.equal(await readFile(artifactJoin(f.directory, 'state.json.lock'), 'utf8'), String(process.pid));
    assert.equal(await readFile(artifactJoin(f.directory, 'state.json'), 'utf8'), before);
    assert.equal((await readdir(f.directory, { recursive: true })).some(name => name.includes('epic-evidence') && name.endsWith('.lock')), false);
  });
});

test('real archive and worker price the selected Epic session, group phases and retain verified child attribution', async t => {
  const f = await fixture(t); const main = await transcript(f);
  const before = await f.show(); assert.equal(before.next_action.kind, 'capture-session');
  const r = await capture(f, { transcriptPath: main, compute: pricedCompute });
  assert.equal(r.archive.status, 'saved'); assert.equal(r.cost.status, 'partial');
  assert.equal(r.cost.pricedRequests, 8);
  assert.equal(r.cost.diagnostics.stage, 'estimate');
  for (const stage of ['readArchive', 'validateArchive', 'loadPricing', 'estimate']) {
    assert.ok(Number.isFinite(r.cost.diagnostics.timingsMs[stage]));
  }
  const costFile = JSON.parse(await readFile(path.join(f.directory, r.cost.path), 'utf8'));
  assert.deepEqual(costFile.diagnostics, r.cost.diagnostics);
  assert.deepEqual(r.cost.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [['shape', 3], ['refine', 1], ['slice', 1], ['finalizing', 2], ['unattributed', 1]]);
  assert.ok(Math.abs(r.cost.phaseBreakdown.rows.reduce((s, row) => s + row.usd, 0) - r.cost.usd) < 1e-10);
  const bytes = await readFile(path.join(f.directory, r.archive.path)); const saved = readCostArchive(bytes);
  assert.equal(saved.manifest.run.workflow, 'drive-the-epic');
  assert.ok(saved.manifest.entries.some(e => e.role === 'agent' && e.status === 'captured'));
  assert.ok(saved.manifest.entries.some(e => e.role === 'artifact' && e.source.includes('slicing-summary')));
  const after = await f.show(); assert.equal(after.state.status, 'Complete'); assert.equal(after.next_action.kind, 'offer-implementation');
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8');
  assert.match(html, /Local transcript ZIP/); assert.match(html, /Estimated preparation cost/); assert.match(html, /phase-cost/);
  const preview = await readFile(path.join(f.directory, 'previews', `${r.cost.path}.preview.html`), 'utf8'); assert.match(preview, /Epic preparation cost/);
});

test('same-process concurrency and later replay use one archive and saved cost without double counting', async t => {
  const f = await fixture(t); let archives = 0, calculations = 0;
  const options = { archive: async () => { archives++; return { status: 'saved', archivePath: path.join(f.directory, 'reports', 'miw-test.zip') }; }, compute: async () => { calculations++; return fakeCost; } };
  const [a, b] = await Promise.all([capture(f, options), capture(f, options)]);
  assert.equal(a.stateHash, b.stateHash); assert.equal(archives, 1); assert.equal(calculations, 1);
  const replay = await capture(f, { compute: () => { throw new Error('Must not run'); } });
  assert.equal(replay.reused, true); assert.equal(replay.cost.usd, 1.25);
  assert.equal((await f.show()).state.evidence_history.length, 1);
});

test('missing transcript still produces a local evidence ZIP with explicit limitations and unavailable cost', async t => {
  const f = await fixture(t); const r = await capture(f, { compute: pricedCompute });
  assert.equal(r.archive.status, 'saved'); assert.equal(r.cost.status, 'unavailable');
  const saved = readCostArchive(await readFile(path.join(f.directory, r.archive.path)));
  assert.ok(saved.manifest.limitations.some(s => s.includes('No runtime transcript path')));
  assert.equal((await f.show()).state.status, 'Complete');
});

test('archive and pricing failures settle without changing preparation and disabled costing never starts a worker', async t => {
  const f = await fixture(t); let calls = 0;
  const r = await capture(f, { archive: async () => { throw new Error('Disk error'); }, compute: () => { calls++; } });
  assert.equal(r.archive.status, 'unavailable'); assert.equal(r.cost.status, 'unavailable'); assert.equal(calls, 0);
  assert.equal((await capture(f)).reused, true);
  const g = await fixture(t); const disabled = await capture(g, { enabled: false, compute: () => { throw new Error('Disabled'); } });
  assert.equal(disabled.cost.status, 'disabled'); assert.equal(disabled.archive.status, 'saved');
  const h = await fixture(t); const broken = await capture(h, { archive: async ({ outputDirectory }) => ({ status: 'saved', archivePath: path.join(outputDirectory, 'miw-test.zip') }), compute: async () => { throw new Error('Pricing'); } });
  assert.equal(broken.cost.status, 'unavailable'); assert.equal((await h.show()).state.status, 'Complete');
});

test('explicit revised completion retains old evidence but shows the latest estimate without summing', async t => {
  const f = await fixture(t); const first = await capture(f, { enabled: false }); const binding = first.stateHash;
  await f.apply({ type: 'revise', scope: 'slices', reason: 'Clarify exports.', reference: 'Actual revision.' });
  assert.equal((await capture(f)).status, 'not-eligible');
  await f.apply({ type: 'slices', input: slices() });
  const next = await capture(f, { enabled: false }); assert.notEqual(next.stateHash, binding);
  assert.equal((await f.show()).state.evidence_history.length, 2);
  assert.notEqual(next.archive.path, first.archive.path);
  const saved = readCostArchive(await readFile(path.join(f.directory, next.archive.path)));
  assert.ok(saved.manifest.entries.every(e => !e.name.endsWith('.zip') || e.status !== 'captured'));
});

test('drafts, pauses, stops, legacy runs and standalone architecture never auto-capture', async t => {
  const f = await fixture(t, false); assert.equal((await capture(f)).status, 'not-eligible');
  await f.apply({ type: 'stop', reason: 'User stopped.' }); assert.equal((await capture(f)).status, 'not-eligible');
  const g = await fixture(t); const state = (await g.show()).state; delete state.evidence_version;
  await writeFile(artifactJoin(g.directory, 'state.json'), JSON.stringify(state));
  assert.equal((await capture(g)).status, 'not-eligible'); assert.equal((await g.show()).next_action, undefined);
  const h = await fixture(t, false, { workflow: 'architecture', architecture: 'include' }); assert.equal(h.state.evidence_version, undefined);
});

test('publication and informational records preserve the completion binding and do not capture again', async t => {
  const f = await fixture(t, true, { autonomy: 'interactive' }); const r = await capture(f, { enabled: false });
  await f.apply({ type: 'publication', text: 'Publication declined.', reference: 'Actual user declined Jira.' });
  const before = (await f.show()).state;
  assert.equal(epicEvidenceBinding(before).stateHash, r.stateHash);
  assert.equal((await capture(f)).reused, true);
});

test('interrupted receipts settle unavailable without recapture and stale calculation never leaves a permanent spinner', async t => {
  const f = await fixture(t); const binding = epicEvidenceBinding((await f.show()).state);
  const receipt = artifactJoin(f.directory, 'reports', `epic-evidence-r${binding.revision}-${binding.stateHash.slice(0, 16)}.json`);
  const r = { version: 1, ...binding, archive: { status: 'capturing' }, cost: { status: 'calculating', startedAt: at(10) } };
  await writeFile(receipt, JSON.stringify(r));
  const recovered = await capture(f, { archive: () => { throw new Error('No recapture'); } });
  assert.equal(recovered.archive.status, 'unavailable'); assert.equal(recovered.cost.status, 'unavailable');
  const state = (await f.show()).state; state.evidence_history[0].cost = { status: 'calculating', startedAt: at(10) };
  assert.equal(currentEpicEvidence(state).cost.status, 'unavailable');
  assert.doesNotMatch(renderEpicDashboard(state), /Calculating cost/);
});

test('invalid optional phase details do not discard valid totals and session cost is suppressed for new runs', async t => {
  const f = await fixture(t); const r = await capture(f, { archive: async ({ outputDirectory }) => ({ status: 'saved', archivePath: path.join(outputDirectory, 'miw-test.zip') }), compute: async () => ({ ...fakeCost, phaseBreakdown: { version: 1, rows: [] } }) });
  assert.equal(r.cost.usd, 1.25); assert.equal(r.cost.phaseBreakdown, undefined);
  const html = renderEpicDashboard((await f.show()).state, { usageSnapshot: { context_percent: 25, estimated_cost_usd: 999 } });
  assert.match(html, /25%/); assert.doesNotMatch(html, /999\.00|Estimated session cost/);
});

test('phase attribution uses the dashboard grouping and combines revisits without inventing invalid timestamps', () => {
  const state = { refinement_version: 1, history: [{ phase: 'shape', at: at(1) }, { phase: 'product-refinement', at: at(2) }, { phase: 'epic-review', at: at(3) }, { phase: 'slice', at: at(4) }, { phase: 'architecture-followup', at: at(5) }, { phase: 'slice', at: at(6) }] };
  assert.deepEqual(epicCostIntervals(state).map(r => r.phase), ['shape', 'refine', 'slice', 'followup', 'slice']);
  for (const row of state.history) assert.equal(stageForPhase(state, row.phase)[0], epicCostIntervals({ ...state, history: [row] })[0].phase);
  state.history[0].at = 'bad'; assert.deepEqual(epicCostIntervals(state), []);
});

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
function hookEvents(f) {
  return [assistant('controller-call', 1, [{ type: 'tool_use', name: 'Bash', id: 'controller', input: { command: `node '${controller}' show --root '${f.root}' --run '${f.run}'` } }]), user(2, [{ type: 'tool_result', tool_use_id: 'controller', content: JSON.stringify({ directory: f.directory, state: { workflow: 'epic', run: f.run } }) }])];
}
function postToolInput(f, main) {
  const [call, result] = hookEvents(f);
  const block = call.message.content[0];
  return { hook_event_name: 'PostToolUse', transcript_path: main, tool_name: block.name,
    tool_input: block.input, tool_use_id: block.id, tool_response: { stdout: result.message.content[0].content } };
}

test('post-tool capture prices the host transcript before a pathless manual capture can settle', async t => {
  const f = await fixture(t), main = await transcript(f);
  // The transcript intentionally has no controller result yet. The hook must
  // use the host response rather than wait for Stop or transcript flushing.
  const result = await epicEvidenceHook(postToolInput(f, main), {
    capture: options => captureEpicEvidence({ ...options, compute: pricedCompute }),
  });
  assert.match(result.systemMessage, /"capturedTranscripts":2/);
  assert.match(result.systemMessage, /"status":"partial"/);
  const replay = await capture(f, { compute: () => assert.fail('must reuse hook result') });
  assert.equal(replay.reused, true);
  assert.equal(replay.cost.status, 'partial');
  assert.equal((await f.show()).state.evidence_history.length, 1);
});

test('post-tool hook ignores unrelated or failed calls and leaves unfinished preparation uncaptured', async t => {
  const f = await fixture(t, false), main = await transcript(f);
  const input = postToolInput(f, main);
  let calls = 0;
  const capture = async options => { calls++; return captureEpicEvidence(options); };
  assert.deepEqual(await epicEvidenceHook(input, { capture }), {});
  assert.equal(calls, 1);
  assert.equal((await f.show()).state.evidence_history.length, 0);
  for (const changed of [
    { tool_name: 'Read' }, { tool_input: { command: 'echo unrelated' } },
    { tool_response: { ...input.tool_response, interrupted: true } },
    { tool_response: { ...input.tool_response, is_error: true } },
    { tool_response: { ...input.tool_response, exit_code: 1 } },
    { tool_response: { stdout: 'not a controller result' } },
    { transcript_path: undefined },
  ]) assert.deepEqual(await epicEvidenceHook({ ...input, ...changed }, { capture }), {});
  assert.equal(calls, 1);
  const skill = await readFile(new URL('../skills/drive-the-epic/SKILL.md', import.meta.url), 'utf8');
  assert.match(skill.split('  PreToolUse:')[0], /epic-evidence-hook\.mjs/);
});

test('Stop hook resolves only paired real controller results, with explicit fallback for unavailable runtime context', async t => {
  const f = await fixture(t); const events = hookEvents(f);
  assert.equal(epicHookTarget(events).run, f.run);
  assert.equal(epicHookTarget([events[1]]), null);
  assert.equal(epicHookTarget([...events, user(3, '/implement OTHER')]), null);
  assert.equal(epicHookTarget(events.map(e => ({ ...e, isSidechain: true }))), null);
  const main = path.join(f.root, 'hook-session.jsonl'); await writeFile(main, events.map(e => JSON.stringify(e)).join('\n'));
  let called = 0;
  const controller = new AbortController();
  const result = await epicEvidenceHook({ hook_event_name: 'Stop', transcript_path: main }, { signal: controller.signal, capture: async options => { called++; assert.equal(options.transcriptPath, main); assert.equal(options.signal, controller.signal); return { status: 'not-eligible' }; } });
  assert.deepEqual(result, {}); assert.equal(called, 1);
  assert.deepEqual(await epicEvidenceHook({ hook_event_name: 'Stop' }), {});
  assert.deepEqual(await epicEvidenceHook({ hook_event_name: 'PreToolUse', transcript_path: main }), {});
});

test('foreign completion records, symlinks and active cross-process locks cannot overwrite evidence', async t => {
  const f = await fixture(t); const before = await f.show(); const binding = epicEvidenceBinding(before.state);
  await assert.rejects(f.apply({ type: 'evidence', text: 'Foreign record', outcome: { ...binding, stateHash: 'wrong' } }), /does not match/);
  const receipt = artifactJoin(f.directory, 'reports', `epic-evidence-r${binding.revision}-${binding.stateHash.slice(0, 16)}.json`);
  const lock = `${receipt}.lock`; await writeFile(lock, 'another-process');
  let calls = 0; const locked = await capture(f, { archive: () => { calls++; } });
  assert.equal(locked.status, 'unavailable'); assert.equal(calls, 0); assert.equal(await readFile(lock, 'utf8'), 'another-process');
  await rm(lock);
  const outside = path.join(f.root, 'outside.json'); await writeFile(outside, 'private'); await symlink(outside, receipt);
  assert.equal((await capture(f)).status, 'unavailable'); assert.equal(await readFile(outside, 'utf8'), 'private');
});

test('refresh uses only saved outcomes and concurrent revision invalidates old finalization results', async t => {
  const f = await fixture(t); const binding = epicEvidenceBinding((await f.show()).state);
  const html = renderEpicDashboard((await f.show()).state);
  assert.doesNotMatch(html, /Estimated preparation cost|Local transcript ZIP/);
  let release; const barrier = new Promise(resolve => { release = resolve; });
  let started; const ready = new Promise(resolve => { started = resolve; });
  const pending = capture(f, { archive: async () => { started(); await barrier; return { status: 'unavailable', reason: 'No transcript.' }; } });
  await ready;
  await f.apply({ type: 'revise', scope: 'slices', reason: 'New explicit revision.', reference: 'Actual user request.' });
  release(); const r = await pending;
  assert.equal(r.status, 'unavailable');
  const state = (await f.show()).state; assert.equal(state.status, 'In Progress'); assert.equal(currentEpicEvidence(state), null);
  assert.notEqual(epicEvidenceBinding(state)?.stateHash, binding.stateHash);
});

test('an unresponsive cost calculator settles within the bounded finalization budget without blocking completion', async t => {
  const f = await fixture(t);
  let budget;
  const r = await capture(f, { archive: async ({ outputDirectory }) => ({ status: 'saved', archivePath: path.join(outputDirectory, 'miw-test.zip') }), compute: (input, remaining) => { budget = remaining; return new Promise(() => {}); } });
  assert.equal(r.cost.status, 'unavailable'); assert.match(r.cost.reason, /execution limit/);
  assert.ok(budget > 10000 && budget <= 13500);
  assert.equal((await f.show()).state.status, 'Complete');
  assert.equal((await capture(f)).reused, true);
});


test('a cost calculation can finish after the old 8.5-second deadline', async t => {
  const f = await fixture(t);
  const r = await capture(f, {
    archive: async ({ outputDirectory }) => ({ status: 'saved', archivePath: path.join(outputDirectory, 'miw-test.zip') }),
    compute: async () => { await new Promise(resolve => setTimeout(resolve, 9000)); return fakeCost; },
  });
  assert.equal(r.cost.status, 'partial');
  assert.equal(r.cost.usd, fakeCost.usd);
  assert.equal((await f.show()).state.status, 'Complete');
});

test('Epic progress stays calculating past ten seconds and expires at fifteen seconds', async t => {
  const f = await fixture(t); const state = (await f.show()).state;
  const value = { version: 1, ...epicEvidenceBinding(state), archive: { status: 'unavailable' },
    cost: { status: 'calculating', startedAt: new Date(Date.now() - 11000).toISOString() } };
  state.evidence_history = [value];
  assert.equal(currentEpicEvidence(state).cost.status, 'calculating');
  value.cost.startedAt = new Date(Date.now() - 15000).toISOString();
  assert.equal(currentEpicEvidence(state).cost.status, 'unavailable');
});

test('explicit missing-path recovery preserves original evidence and projects a priced current receipt', async t => {
  const f = await fixture(t), first = await capture(f), main = await transcript(f);
  const before = (await f.show()).state;
  const originalZip = await readFile(path.join(f.directory, first.archive.path));
  const originalCost = await readFile(path.join(f.directory, first.cost.path));
  const result = await capture(f, { retryMissingTranscript: true, transcriptPath: main, compute: pricedCompute });
  assert.equal(result.cost.status, 'partial'); assert.equal(result.cost.pricedRequests, 8);
  assert.ok(result.recovery.id); assert.notEqual(result.cost.path, first.cost.path);
  assert.notEqual(result.archive.path, first.archive.path);
  assert.deepEqual(JSON.parse(await readFile(path.join(f.directory, result.recovery.previousReceipt))),
    Object.fromEntries(Object.entries(first).filter(([key]) => key !== 'next_action')));
  assert.deepEqual(await readFile(path.join(f.directory, first.archive.path)), originalZip);
  assert.deepEqual(await readFile(path.join(f.directory, first.cost.path)), originalCost);
  const after = (await f.show()).state;
  assert.equal(after.status, 'Complete'); assert.equal(after.revision, before.revision);
  assert.deepEqual(after.implementation_handoff, before.implementation_handoff);
  assert.equal(after.evidence_history.length, 1);
  assert.deepEqual(currentEpicEvidence(after), Object.fromEntries(Object.entries(result).filter(([key]) => key !== 'next_action')));
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8');
  assert.match(html, /Estimated preparation cost/); assert.ok(html.includes(path.basename(result.cost.path)));
  assert.ok(result.archive.limitations.some(text => text.includes('capture time')));
  const noCapture = () => assert.fail('Recovery must not be repeated');
  for (const retryMissingTranscript of [false, true]) {
    const replay = await capture(f, { retryMissingTranscript, transcriptPath: main, archive: noCapture, compute: noCapture });
    assert.equal(replay.reused, true); assert.equal(replay.recovery.id, result.recovery.id);
  }
});

test('invalid recovery transcripts leave the original receipt and state untouched', async t => {
  const f = await fixture(t), first = await capture(f);
  const receiptPath = artifactJoin(f.directory, 'reports', `epic-evidence-r${first.revision}-${first.stateHash.slice(0, 16)}.json`);
  const original = await readFile(receiptPath), state = await readFile(artifactJoin(f.directory, 'state.json'));
  const bad = path.join(f.root, 'bad.jsonl'), empty = path.join(f.root, 'empty.jsonl'), linked = path.join(f.root, 'linked.jsonl');
  await writeFile(bad, '{broken JSON'); await writeFile(empty, ''); await symlink(bad, linked);
  const folder = path.join(f.root, 'directory.jsonl'); await mkdir(folder);
  for (const transcriptPath of [undefined, path.join(f.root, 'absent.jsonl'), bad, empty, linked, folder]) {
    const result = await capture(f, { retryMissingTranscript: true, transcriptPath, archive: () => assert.fail('Invalid transcript must not be captured') });
    assert.equal(result.status, 'unavailable'); assert.match(result.reason, /Recovery transcript rejected/);
    assert.deepEqual(await readFile(receiptPath), original);
    assert.deepEqual(await readFile(artifactJoin(f.directory, 'state.json')), state);
  }
  assert.equal((await readdir(path.dirname(receiptPath))).some(name => name.includes('before-recovery')), false);
});

test('recovery refuses absent receipts, unrelated failures, priced outcomes and changed completions', async t => {
  for (const kind of ['absent', 'archive-failure', 'priced', 'disabled', 'revised']) {
    const f = await fixture(t), main = await transcript(f);
    if (kind === 'archive-failure') await capture(f, { archive: () => { throw new Error('disk'); } });
    if (kind === 'priced') await capture(f, { transcriptPath: main, compute: pricedCompute });
    if (kind === 'disabled') await capture(f, { enabled: false });
    if (kind === 'revised') {
      await capture(f);
      await f.apply({ type: 'revise', scope: 'slices', reason: 'Clarify exports.', reference: 'Actual revision.' });
      await f.apply({ type: 'slices', input: slices() });
    }
    const before = await readFile(artifactJoin(f.directory, 'state.json'));
    const result = await capture(f, { retryMissingTranscript: true, transcriptPath: main,
      archive: () => assert.fail('Ineligible recovery must not capture') });
    assert.equal(result.status, 'unavailable');
    assert.match(result.reason, /only available/);
    assert.deepEqual(await readFile(artifactJoin(f.directory, 'state.json')), before);
  }
});

test('concurrent recovery calls share one persisted attempt', async t => {
  const f = await fixture(t); await capture(f); const main = await transcript(f);
  let release, started, captures = 0, calculations = 0;
  const barrier = new Promise(resolve => { release = resolve; }), entered = new Promise(resolve => { started = resolve; });
  const { prepareFeedbackArchive } = await import('./feedback-archive.mjs');
  const options = { retryMissingTranscript: true, transcriptPath: main,
    archive: async input => { captures++; started(); await barrier; return prepareFeedbackArchive(input); },
    compute: async () => { calculations++; return fakeCost; } };
  const first = capture(f, options); await entered;
  const second = capture(f, options); release();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a.recovery.id, b.recovery.id); assert.equal(captures, 1); assert.equal(calculations, 1);
  const receiptPath = artifactJoin(f.directory, 'reports', `epic-evidence-r${a.revision}-${a.stateHash.slice(0, 16)}.json`);
  await withLock(receiptPath, async () => {
    // A separate process cannot join the in-process promise and must respect the lock.
    const child = spawnSync(process.execPath, [fileURLToPath(new URL('./epic-evidence.mjs', import.meta.url)),
      '--root', f.root, '--run', f.run, '--transcript', main, '--retry-missing-transcript'], { encoding: 'utf8' });
    assert.equal(child.status, 0); assert.equal(JSON.parse(child.stdout).status, 'unavailable');
    assert.equal(await readFile(`${receiptPath}.lock`, 'utf8'), String(process.pid));
  });
});

test('an interrupted recovery settles without another archive or pricing attempt', async t => {
  const f = await fixture(t); await capture(f); const main = await transcript(f);
  const controller = new AbortController();
  const result = await capture(f, { retryMissingTranscript: true, transcriptPath: main, signal: controller.signal,
    archive: async () => { controller.abort(); throw new Error('Capture interrupted'); } });
  assert.equal(result.status, 'unavailable');
  const replay = await capture(f, { retryMissingTranscript: true, transcriptPath: main,
    archive: () => assert.fail('Interrupted recovery must not capture again'), compute: () => assert.fail('Must not price') });
  assert.equal(replay.reused, true); assert.equal(replay.cost.status, 'unavailable');
  assert.ok(replay.recovery.id); assert.equal((await f.show()).state.status, 'Complete');
});

test('recovery honors disabled pricing and CLI requires an explicit transcript path', async t => {
  const f = await fixture(t); await capture(f); const main = await transcript(f);
  const cli = fileURLToPath(new URL('./epic-evidence.mjs', import.meta.url));
  const flags = [cli, '--root', f.root, '--run', f.run, '--transcript', main, '--retry-missing-transcript'];
  const child = spawnSync(process.execPath, flags, { encoding: 'utf8', env: { ...process.env, MIW_ESTIMATE_COST: '0' } });
  assert.equal(child.status, 0, child.stderr);
  const result = JSON.parse(child.stdout);
  assert.equal(result.cost.status, 'disabled'); assert.ok(result.archive.capturedTranscripts > 0);
  const replay = spawnSync(process.execPath, flags, { encoding: 'utf8' });
  assert.equal(replay.status, 0, replay.stderr); assert.equal(JSON.parse(replay.stdout).reused, true);
  assert.equal(JSON.parse(replay.stdout).recovery.id, result.recovery.id);
  for (const flags of [['--retry-missing-transcript'], ['--retry-missing-transcript', '--retry-missing-transcript']]) {
    const child = spawnSync(process.execPath, [cli, '--root', f.root, '--run', f.run, ...flags], { encoding: 'utf8' });
    assert.equal(child.status, 1); assert.match(child.stderr, /requires --transcript|Duplicate/);
  }
});
