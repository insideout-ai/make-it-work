import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { computeCost } from './lib/cost-runner.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { zip } from './lib/zip.mjs';
import { readCostArchive } from './lib/cost-archive.mjs';
import { estimateArchive } from './lib/cost-estimate.mjs';
import { BUNDLED_PRICING, parsePricing, loadPricing } from './lib/cost-pricing.mjs';
import { readPhaseBreakdown } from './lib/cost-phases.mjs';

const at = seconds => `2026-11-28T10:00:${String(seconds).padStart(2, '0')}Z`;
const assistant = (id, seconds, usage = {}, extra = {}) => ({ type: 'assistant', timestamp: at(seconds), message: {
  id, model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 100, ...usage }, ...extra,
} });
const user = (seconds, content, toolUseResult) => ({ type: 'user', timestamp: at(seconds), message: { content }, toolUseResult });
function archive(main, children = []) {
  const files = new Map([['miw-main-transcript.jsonl', Buffer.from(main.map(e => JSON.stringify(e)).join('\n'))]]);
  const entries = [{ name: 'miw-main-transcript.jsonl', role: 'main', status: 'captured' }];
  for (const [agentId, events] of children) {
    const name = `miw-agent-${agentId}-transcript.jsonl`;
    files.set(name, Buffer.from(events.map(e => JSON.stringify(e)).join('\n')));
    entries.push({ name, agentId, role: 'agent', status: 'captured' });
  }
  for (const entry of entries) { entry.bytes = files.get(entry.name).length; entry.sha256 = createHash('sha256').update(files.get(entry.name)).digest('hex'); }
  return { files, manifest: { version: 1, capturedAt: at(50), entries } };
}
const estimate = a => estimateArchive(a, { runId: at(5), pricing: BUNDLED_PRICING });

const phaseIntervals = [
  { at: Date.parse(at(5)), phase: 'plan', label: 'Plan' },
  { at: Date.parse(at(20)), phase: 'execute', label: 'Execute' },
  { at: Date.parse(at(30)), phase: 'review', label: 'Review' },
  { at: Date.parse(at(40)), phase: 'finalizing', label: 'Finalizing' },
];
const withPhases = (a, intervals = phaseIntervals) => estimateArchive(a, { runId: at(5), pricing: BUNDLED_PRICING, phaseIntervals: intervals });
const launch = (id, seconds, child) => [assistant(id, seconds, {}, { content: [{ type: 'tool_use', name: 'Agent', id: `call-${id}` }] }),
  user(seconds + 1, [{ type: 'tool_result', tool_use_id: `call-${id}` }], { agentId: child })];

test('phase costs use exact boundaries, combine repeated visits, and reconcile across priced models', () => {
  const a = archive([user(1, '/implement DEMO'), assistant('startup', 2), assistant('plan', 6),
    assistant('execute', 20), assistant('review', 30, {}, { model: 'claude-haiku-4-5-20251001' }),
    assistant('finalize', 40), assistant('second-review', 45),
    assistant('unknown', 46, {}, { model: 'unknown' }), assistant('after-capture', 51)]);
  const result = withPhases(a, [...phaseIntervals, { at: Date.parse(at(45)), phase: 'review', label: 'Review' }]);
  assert.equal(result.usd, estimate(a).usd);
  assert.deepEqual(result.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [
    ['plan', 1], ['execute', 1], ['review', 2], ['finalizing', 1], ['unattributed', 1],
  ]);
  assert.equal(result.skippedRequests, 1);
  assert.ok(readPhaseBreakdown(result));
  assert.ok(Math.abs(result.phaseBreakdown.rows.reduce((sum, row) => sum + row.usd, 0) - result.usd) < 1e-12);
});

test('parallel and nested agents keep their launching phase after phase transitions', () => {
  const result = withPhases(archive([...launch('parent', 6, 'child'), assistant('execute', 20)], [
    ['child', [...launch('nested-parent', 25, 'nested'), assistant('child-work', 35), assistant('parent', 6)]],
    ['nested', [assistant('nested-work', 42)]],
    ['unrelated', [assistant('unrelated', 45)]],
  ]));
  assert.deepEqual(result.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [['plan', 4], ['execute', 1]]);
  assert.ok(readPhaseBreakdown(result));
});

test('conflicting duplicate timestamps and agent launch ownership preserve priced requests as Unattributed', () => {
  const result = withPhases(archive([...launch('first-launch', 6, 'child'), ...launch('second-launch', 21, 'child'),
    assistant('stream', 19), assistant('stream', 22, { output_tokens: 200 })], [
    ['child', [...launch('nested-launch', 25, 'nested')]], ['nested', [assistant('nested-work', 42)]],
  ]));
  assert.deepEqual(result.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [['plan', 1], ['execute', 1], ['unattributed', 3]]);
  assert.equal(result.pricedRequests, 5);
  assert.ok(readPhaseBreakdown(result));
});

test('missing or invalid phase boundaries preserve the estimate, and equal timestamps use the last boundary', () => {
  const a = archive([assistant('request', 20)]);
  for (const intervals of [[], null, [{ at: NaN }], [...phaseIntervals].reverse()]) {
    const result = withPhases(a, intervals);
    assert.equal(result.usd, estimate(a).usd);
    assert.equal(result.phaseBreakdown.rows[0].phase, 'unattributed');
  }
  assert.equal(withPhases(a, [...phaseIntervals.slice(0, 2), { at: Date.parse(at(20)), phase: 'review', label: 'Review' }])
    .phaseBreakdown.rows[0].phase, 'review');
  assert.equal(withPhases(archive([])).phaseBreakdown, undefined);
});

test('cyclic verified agent references cannot recurse or claim a known phase', () => {
  const result = withPhases(archive(launch('root', 6, 'a'), [
    ['a', launch('a-launch', 10, 'b')], ['b', launch('b-launch', 15, 'a')],
  ]));
  assert.deepEqual(result.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [['plan', 1], ['unattributed', 2]]);
  assert.ok(readPhaseBreakdown(result));
});

test('breakdown validation rejects inconsistent optional details and accepts zero-cost priced requests', () => {
  const result = withPhases(archive([assistant('request', 20)]));
  for (const mutate of [
    r => { r.phaseBreakdown.version = 2; },
    r => { r.phaseBreakdown.rows[0].usd += 1; },
    r => { r.phaseBreakdown.rows[0].requests++; },
    r => { r.phaseBreakdown.rows[0].label = ''; },
    r => { r.phaseBreakdown.rows.push({ ...r.phaseBreakdown.rows[0] }); },
    r => { r.models['claude-sonnet-4-6'].usd += 1; },
  ]) {
    const bad = structuredClone(result); mutate(bad); assert.equal(readPhaseBreakdown(bad), null);
  }
  const zero = withPhases(archive([assistant('zero', 20, { input_tokens: 0, output_tokens: 0 })]));
  assert.equal(zero.usd, 0); assert.ok(readPhaseBreakdown(zero));
});

test('prices cached tokens independently and deduplicates streamed output and copied messages', () => {
  const usage = { cache_creation_input_tokens: 500, cache_read_input_tokens: 10000,
    cache_creation: { ephemeral_5m_input_tokens: 200, ephemeral_1h_input_tokens: 300 } };
  const result = estimate(archive([user(0, '/make-it-work:implement DEMO'), assistant('a', 2, { ...usage, output_tokens: 50 }), assistant('a', 3, usage)]));
  assert.equal(result.status, 'partial'); assert.equal(result.pricedRequests, 1);
  assert.ok(Math.abs(result.usd - 0.01005) < 1e-10);
  assert.equal(result.models['claude-sonnet-4-6'].tokens.output, 100);
});

test('filters outside-run commands, follows verified nested children, ignores unrelated archived agents', () => {
  const launch = (id, seconds, child) => [assistant(id, seconds, {}, { content: [{ type: 'tool_use', name: 'Agent', id: `call-${id}` }] }),
    user(seconds + 1, [{ type: 'tool_result', tool_use_id: `call-${id}` }], { agentId: child })];
  const result = estimate(archive([assistant('before', 0), user(1, '/make-it-work:implement DEMO'),
    ...launch('main', 6, 'child'), user(30, '/other-command'), assistant('unrelated', 31),
    user(40, '/make-it-work:implement DEMO'), assistant('resume', 41)], [
    ['child', [...launch('child', 10, 'nested'), assistant('main', 6)]],
    ['nested', [assistant('nested', 13, {}, { model: 'claude-haiku-4-5-20251001' })]],
    ['unrelated', [assistant('outsider', 15)]],
  ]));
  assert.equal(result.pricedRequests, 4); assert.equal(result.models['claude-haiku-4-5'].requests, 1);
  assert.ok(Math.abs(result.usd - 0.015) < 1e-10);
});

const compactMarker = '<command-name>/compact</command-name>\n<command-message>compact</command-message>\n<command-args></command-args>';
for (const [name, main, children, expectedRequests] of [
  ['plain command', [user(1, '/implement DEMO'), assistant('before', 6), user(10, '/compact'), assistant('after', 21)], [], 2],
  ['native marker', [user(1, '/implement DEMO'), assistant('before', 6), user(10, compactMarker), assistant('after', 21)], [], 2],
  ['repeated commands with arguments', [user(1, '/implement DEMO'), assistant('before', 6), user(10, compactMarker),
    user(15, '/compact retain the plan'), assistant('after', 21)], [], 2],
  ['child launched afterward', [user(1, '/implement DEMO'), user(10, compactMarker), ...launch('parent', 21, 'child')],
    [['child', [assistant('child-work', 25)]]], 2],
  ['nested children launched afterward', [user(1, '/implement DEMO'), user(10, compactMarker), ...launch('parent', 21, 'child')],
    [['child', launch('child-parent', 25, 'nested')], ['nested', [assistant('nested-work', 30)]]], 3],
  ['startup invocation retained', [user(1, '/implement DEMO'), assistant('startup', 2), user(3, compactMarker), assistant('run', 6)], [], 2],
  ['unrelated command remains inactive', [user(1, '/implement DEMO'), assistant('before', 6), user(9, '/other-command'),
    user(10, compactMarker), assistant('unrelated', 21)], [], 1],
  ['other ticket remains inactive', [user(1, '/implement DEMO'), assistant('before', 6), user(9, '/implement OTHER'),
    user(10, compactMarker), assistant('other-ticket', 21)], [], 1],
  ['matching invocation resumes attribution', [user(1, '/implement DEMO'), assistant('before', 6), user(9, '/other-command'),
    user(10, compactMarker), assistant('unrelated', 21), user(30, '/implement DEMO'), assistant('resume', 31)], [], 2],
  ['snapshot cutoff retained', [user(1, '/implement DEMO'), user(10, compactMarker), assistant('inside', 21), assistant('outside', 51)], [], 1],
  ['duplicate usage counted once', [user(1, '/implement DEMO'), assistant('same', 6), user(10, compactMarker), assistant('same', 21)], [], 1],
  ['unrelated startup boundary retained', [user(0, '/implement DEMO'), assistant('startup', 1), user(2, '/other-command'),
    user(3, compactMarker), assistant('run', 6)], [], 1],
]) {
  test(`compaction attribution: ${name}`, () => {
    const result = estimateArchive(archive(main, children), { runId: at(5), ticket: 'DEMO', pricing: BUNDLED_PRICING, phaseIntervals });
    assert.equal(result.pricedRequests, expectedRequests);
    assert.ok(Math.abs(result.usd - expectedRequests * 0.0045) < 1e-10);
    assert.equal(result.models['claude-sonnet-4-6'].tokens.input, expectedRequests * 1000);
    assert.equal(result.models['claude-sonnet-4-6'].tokens.output, expectedRequests * 100);
    assert.equal(result.phaseBreakdown.rows.reduce((sum, row) => sum + row.requests, 0), expectedRequests);
    assert.ok(readPhaseBreakdown(result));
    if (children.length) {
      assert.deepEqual(result.phaseBreakdown.rows.map(row => [row.phase, row.requests]), [['execute', expectedRequests]]);
    }
  });
}

test('incomplete data, unsupported pricing and missing children are explicit gaps, never zero-cost success', () => {
  const a = archive([assistant('unknown', 10, {}, { model: 'unknown' }), assistant('bad', 11, { output_tokens: -1 }),
    assistant('fast', 12, { speed: 'fast' }), assistant('missing', 13, {}, { usage: undefined }),
    assistant('child', 14, {}, { content: [{ type: 'tool_use', id: 'c', name: 'Agent' }] }),
    user(15, [{ type: 'tool_result', tool_use_id: 'c' }], { agentId: 'absent' })]);
  const result = estimate(a);
  assert.equal(result.pricedRequests, 1); assert.equal(result.skippedRequests, 3);
  assert.match(result.limitations.join(' '), /missing|unavailable/);
  assert.equal(estimate(archive([assistant('unknown', 10, {}, { model: 'unknown' })])).usd, null);
  assert.equal(estimate(archive([])).status, 'unavailable');
});

test('runtime command markers include startup, other tickets are excluded, and session monetary totals are ignored', () => {
  const a = archive([user(1, '<command-message>make-it-work:implement</command-message>\n<command-name>/make-it-work:implement</command-name>\n<command-args>DEMO</command-args>'),
    assistant('startup', 2), { type: 'result', timestamp: at(6), total_cost_usd: 99999, usage: { input_tokens: 999999 } },
    user(10, '/make-it-work:implement OTHER'), assistant('other-ticket', 11),
    user(20, '/make-it-work:implement DEMO'), assistant('resume', 21)]);
  const result = estimateArchive(a, { runId: at(5), pricing: BUNDLED_PRICING, ticket: 'DEMO' });
  assert.equal(result.pricedRequests, 2); assert.ok(Math.abs(result.usd - 0.009) < 1e-10);
});

test('inference geography, conflicting usage, unknown TTL and legacy long-context tiers', () => {
  const result = estimate(archive([assistant('us', 10, { inference_geo: 'us' }),
    assistant('conflict', 11), assistant('conflict', 12, { input_tokens: 9999 }),
    assistant('ttl', 14, { cache_creation_input_tokens: 100 }),
    assistant('legacy', 15, { input_tokens: 300000 }, { model: 'claude-sonnet-4-5' })]));
  assert.equal(result.pricedRequests, 2);
  assert.ok(Math.abs(result.usd - (0.0045 * 1.1 + 0.004875)) < 1e-10);
  assert.match(result.limitations.join(' '), /5-minute/);
});

test('bounded archive reader validates captured bytes and manifest without filesystem extraction', () => {
  const a = archive([assistant('a', 10)]);
  const packed = zip([...a.files].map(([name, data]) => ({ name, data })).concat({ name: 'miw-manifest.json', data: JSON.stringify(a.manifest) }));
  assert.equal(estimate(readCostArchive(packed)).pricedRequests, 1);
  assert.throws(() => readCostArchive(packed.subarray(0, 40)));
  const badManifest = { ...a.manifest, entries: a.manifest.entries.map(e => ({ ...e, sha256: '0'.repeat(64) })) };
  assert.throws(() => readCostArchive(zip([...a.files].map(([name, data]) => ({ name, data })).concat({ name: 'miw-manifest.json', data: JSON.stringify(badManifest) }))), /checksum/);
});

const documentedTable = `## Model pricing
| Model | Base input tokens | 5m cache writes | 1h cache writes | Cache hits and refreshes | Output tokens |
| :---- | :---- | :---- | :---- | :---- | :---- |
| Claude Sonnet 4.6 | $3 / MTok | $3.75 / MTok | $6 / MTok | $0.30 / MTok | $15 / MTok |
| Claude Opus 4.6 | $5 / MTok | $6.25 / MTok | $10 / MTok | $0.50 / MTok | $25 / MTok |
## Batch processing
| Claude Sonnet 4.6 | $1.5 / MTok | $1.875 / MTok | $3 / MTok | $0.15 / MTok | $7.5 / MTok |`;
test('official pricing parser accepts the documented table only and fallback retains its provenance', async () => {
  const parsed = parsePricing(documentedTable);
  assert.equal(parsed.models['claude-sonnet-4-6'].input, 3);
  assert.throws(() => parsePricing(documentedTable.replace('$3.75', '$999')), /Inconsistent/);
  assert.throws(() => parsePricing(documentedTable.replace('## Model pricing', '## Different table')));
  const live = await loadPricing(async () => new Response(documentedTable));
  assert.equal(live.origin, 'fetched');
  const fallback = await loadPricing(async () => { throw new Error('offline'); });
  assert.equal(fallback.origin, 'bundled'); assert.equal(fallback.verifiedAt, '2026-11-28'); assert.ok(fallback.fallbackReason);
});

test('Epic invocation scope excludes other workflows and other Epic runs while retaining compaction and quoted resume', () => {
  const a = archive([user(1, '/make-it-work:drive-the-epic brief.md'), assistant('startup', 2), assistant('own', 6),
    user(7, '/compact'), assistant('after-compact', 8), user(9, '/implement OTHER'), assistant('other-workflow', 10),
    user(11, '/drive-the-epic other-brief.md'), assistant('other-epic', 12),
    user(13, '/drive-the-epic --resume "./make-it-work/drive-example/"'), assistant('resumed', 14)]);
  const r = estimateArchive(a, { runId: at(5), pricing: BUNDLED_PRICING, workflow: 'drive-the-epic', runReferences: ['make-it-work/drive-example'], phaseIntervals });
  assert.equal(r.pricedRequests, 4); assert.ok(readPhaseBreakdown(r));
});

test('Epic resumed sessions exclude work before the actual matching resume and disclose missing earlier sessions', () => {
  const a = archive([assistant('unrelated-introduction', 10), user(11, '/drive-the-epic --resume other-run'), assistant('wrong-run', 12),
    user(13, '<command-name>/make-it-work:drive-the-epic</command-name>\n<command-args>--resume /workspace/make-it-work/drive-example/miw-state.json</command-args>'), assistant('own-resumed-work', 14)]);
  const r = estimateArchive(a, { runId: at(5), pricing: BUNDLED_PRICING, workflow: 'drive-the-epic', runReferences: ['/workspace/make-it-work/drive-example/miw-state.json'] });
  assert.equal(r.pricedRequests, 1);
  assert.ok(r.limitations.some(s => /Earlier resumed sessions/.test(s)));
});


test('worker progress does not settle the result early and diagnostics survive success and failure', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'cost-diagnostics-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const archivePath = path.join(root, 'session.zip');
  const a = archive([user(1, '/implement DEMO'), assistant('request', 6)]);
  a.manifest.run = { runId: at(5), stateHash: 'test-boundary' };
  await writeFile(archivePath, zip([...a.files].map(([name, data]) => ({ name, data })).concat({ name: 'miw-manifest.json', data: JSON.stringify(a.manifest) })));
  const input = { archivePath, runId: at(5), stateHash: 'test-boundary', pricing: BUNDLED_PRICING };
  const result = await computeCost(input);
  assert.equal(result.status, 'partial');
  assert.equal(result.pricedRequests, 1);
  assert.equal(result.diagnostics.stage, 'estimate');
  for (const stage of ['readArchive', 'validateArchive', 'loadPricing', 'estimate']) {
    assert.ok(Number.isFinite(result.diagnostics.timingsMs[stage]) && result.diagnostics.timingsMs[stage] >= 0);
  }
  assert.ok(result.diagnostics.totalMs >= result.diagnostics.timingsMs.estimate);
  await writeFile(archivePath, 'invalid ZIP');
  const failed = await computeCost(input);
  assert.equal(failed.status, 'unavailable');
  assert.equal(failed.diagnostics.stage, 'validateArchive');
  assert.ok(failed.diagnostics.timingsMs.readArchive >= 0);
  const timedOut = await computeCost(input, 1);
  assert.equal(timedOut.status, 'unavailable');
  assert.match(timedOut.reason, /timed out/);
  assert.equal(typeof timedOut.diagnostics.stage, 'string');
  assert.ok(timedOut.diagnostics.totalMs >= 0);
});
