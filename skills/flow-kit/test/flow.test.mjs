import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFlow, renderFlow, expandFlow, FlowSpecError, HOPS, TEMPLATES } from '../lib/flow.mjs';

const evidence = [{ kind: 'log', ref: '12:00:00.000 service', text: 'what the line shows' }];
const spec = () => ({
  title: 'A flow',
  answer: 'What happened and why.',
  source: 'observed',
  hops: [{ id: 'a', label: 'service a' }, { id: 'b', label: 'service b' }],
  variants: [
    { id: 'works', label: 'Worked', steps: [{ hop: 'a', status: 'ok', evidence }, { hop: 'b', status: 'ok', evidence }] },
    { id: 'fails', label: 'Failed', steps: [{ hop: 'a', status: 'diverge', evidence }, { hop: 'b', status: 'fail', evidence }] },
    { id: 'fix', label: 'With the fix', proposed: true, steps: [{ hop: 'a', status: 'ok' }, { hop: 'b', status: 'proposed' }] },
  ],
});

test('a complete spec validates', () => {
  assert.deepEqual(validateFlow(spec()), []);
});

test('an observed step with no evidence is refused', () => {
  const bad = spec();
  delete bad.variants[1].steps[1].evidence;
  assert.match(validateFlow(bad).join('\n'), /variant "fails" hop "b": needs at least one evidence entry/);
});

test('a skipped step and a proposed variant need no evidence', () => {
  const ok = spec();
  ok.variants[1].steps[1] = { hop: 'b', status: 'skipped' };
  assert.deepEqual(validateFlow(ok), []);
});

test('every variant must cover every hop exactly once', () => {
  const missing = spec();
  missing.variants[0].steps.pop();
  assert.match(validateFlow(missing).join('\n'), /variant "works": no step for hop "b"/);
  const unknown = spec();
  unknown.variants[0].steps[1].hop = 'z';
  assert.match(validateFlow(unknown).join('\n'), /unknown hop/);
});

test('a long digit run anywhere in the spec is refused', () => {
  const bad = spec();
  bad.variants[0].steps[0].fields = [{ name: 'uid', value: '12345678901234567890123' }];
  assert.match(validateFlow(bad).join('\n'), /12 or more digits in a row/);
  const fine = spec();
  fine.variants[0].steps[0].fields = [{ name: 'uid', value: '…0123' }];
  assert.deepEqual(validateFlow(fine), []);
});

test('renderFlow embeds the spec and cannot be broken out of', () => {
  const tricky = spec();
  tricky.answer = 'ends the script </script><img src=x onerror=alert(1)>';
  const html = renderFlow(tricky, '<title>__TITLE__</title><script>const FLOW = /*__FLOW__*/null;</script>');
  assert.equal(html.match(/<\/script>/g).length, 1);
  assert.ok(html.includes('\\u003c/script>'));
  assert.ok(html.includes('<title>A flow</title>'));
});

test('renderFlow throws FlowSpecError with every problem listed', () => {
  assert.throws(() => renderFlow({ title: '', hops: [] }, 'x'), (error) => error instanceof FlowSpecError && error.problems.length >= 3);
});

test('the shipped template carries the placeholder and no remote resource', async () => {
  const { readFileSync } = await import('node:fs');
  const template = readFileSync(new URL('../lib/flow-template.html', import.meta.url), 'utf8');
  assert.ok(template.includes('/*__FLOW__*/null'));
  assert.doesNotMatch(template, /https?:\/\//);
  assert.doesNotMatch(template, /innerHTML/);
});

test('a spotlight needs the rule reference, one shape per stage and a result per row', () => {
  const lines = [{ depth: 0, text: 'payment_method: { … }' }];
  const good = spec();
  good.spotlight = {
    stages: ['sent', 'received'],
    check: { label: 'the rule', reads: 'payment_method.type', ref: 'service/file.ts:10' },
    rows: [{ variant: 'fails', shapes: [{ lines }, { lines }], result: { found: false, value: 'nothing to read' } }],
  };
  assert.deepEqual(validateFlow(good), []);

  const bad = spec();
  bad.spotlight = { stages: ['sent', 'received'], check: { label: 'the rule' }, rows: [{ variant: 'nope', shapes: [{ lines }], result: { value: '' } }] };
  const problems = validateFlow(bad).join('\n');
  assert.match(problems, /spotlight\.check\.ref is required/);
  assert.match(problems, /unknown variant/);
  assert.match(problems, /one shape per stage/);
  assert.match(problems, /result needs found/);
});

test('transfers must name known hops, a known kind, a label and evidence', () => {
  const good = spec();
  good.transfers = [{ from: 'a', to: 'b', kind: 'http', label: 'POST /v1/payments', evidence }];
  good.variants[1].transfers = { 'a>b': { changed: true, lines: [{ depth: 0, text: 'payment_method: "id"' }] } };
  assert.deepEqual(validateFlow(good), []);

  const bad = spec();
  bad.transfers = [{ from: 'a', to: 'z', kind: 'carrier-pigeon' }];
  bad.variants[1].transfers = { 'b>a': {} };
  const problems = validateFlow(bad).join('\n');
  assert.match(problems, /transfer "a>z": unknown hop/);
  assert.match(problems, /kind must be one of/);
  assert.match(problems, /label is required/);
  assert.match(problems, /needs at least one evidence entry/);
  assert.match(problems, /transfer "b>a" is not declared/);
});

test('every shipped template renders the same spec and sets no markup from data', async () => {
  const { readFileSync } = await import('node:fs');
  const { TEMPLATES } = await import('../lib/flow.mjs');
  assert.deepEqual(Object.keys(TEMPLATES).sort(), ['blocks', 'diagram', 'lane']);
  for (const path of Object.values(TEMPLATES)) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /innerHTML/);
    const html = renderFlow(spec(), readFileSync(path, 'utf8'));
    assert.ok(html.includes('"title":"A flow"'));
    assert.doesNotMatch(html, /https?:\/\//);
  }
});

// ---- "schema": 2 ----

const example = () => JSON.parse(readFileSync(new URL('./fixtures/schema2-example.flow.json', import.meta.url), 'utf8'));
const problemsOf = (change) => { const flow = example(); change(flow); return validateFlow(flow).join('\n'); };

test('the shipped example is a valid schema 2 spec and renders in every template', () => {
  assert.deepEqual(validateFlow(example()), []);
  for (const path of Object.values(TEMPLATES)) assert.ok(renderFlow(example(), readFileSync(path, 'utf8')).includes('"schema":2'));
});

test('a spec with no schema keeps the rules it was written for', () => {
  assert.deepEqual(validateFlow(spec()), []);
  assert.match(validateFlow({ ...spec(), schema: 1 }).join('\n'), /schema must be 2/);
});

test('schema 2 requires the notes a reader acts on', () => {
  for (const key of ['state_now', 'scope', 'fix', 'workaround', 'not_verified', 'verdict']) {
    assert.match(problemsOf((flow) => { delete flow[key]; }), new RegExp(`${key} is required`));
  }
  assert.match(problemsOf((flow) => { flow.not_verified = []; }), /not_verified is required/);
});

test('schema 2 draws only services from the registry, under their one label', () => {
  assert.equal(HOPS.connector, 'gateway-connector');
  assert.match(problemsOf((flow) => { flow.hops[1].label = 'the connector'; }), /hop "connector": label must be "gateway-connector"/);
  const renamed = problemsOf((flow) => {
    const swap = (id) => (id === 'payments' ? 'billing' : id);
    flow.hops.forEach((hop) => { hop.id = swap(hop.id); });
    flow.transfers.forEach((t) => { t.from = swap(t.from); t.to = swap(t.to); });
    flow.variants.forEach((v) => (v.steps || v.changes).forEach((step) => { step.hop = swap(step.hop); }));
    flow.variants[0].transfers = { 'billing>connector': flow.variants[0].transfers['payments>connector'] };
  });
  assert.match(renamed, /hop "billing": not in \.claude\/skills\/flow-kit\/lib\/flow-hops\.json; .* add this service to flow-hops\.local\.json/);
});

test('schema 2 allows one cause per request; a hop that stopped correctly is rejected', () => {
  assert.match(problemsOf((flow) => { flow.variants[1].steps[3].status = 'fail'; }), /more than one step is "fail"/);
});

test('the fix row is derived: unchanged steps are copied with their evidence', () => {
  const fix = expandFlow(example()).variants[2];
  assert.deepEqual(fix.steps.map((step) => step.status), ['differs', 'proposed', 'ok', 'rejected', 'rejected', 'ok']);
  assert.equal(fix.steps[3].unchanged, true);
  assert.deepEqual(fix.steps[3].evidence, example().variants[1].steps[3].evidence);
  assert.equal(fix.from, 'fails');
  assert.equal(fix.transfers_from, 'fails');
});

test('a fix must change the hop marked as the cause, and lists changes rather than steps', () => {
  const wrong_hop = problemsOf((flow) => { flow.variants[2].changes[0].hop = 'payments'; });
  assert.match(wrong_hop, /the fix leaves hop "connector" as it is, yet "fails" marks that hop "fail"/);
  const authored = problemsOf((flow) => { flow.variants[2].steps = expandFlow(example()).variants[2].steps; });
  assert.match(authored, /lists "changes" \(only the hops the fix changes\), not "steps"/);
  assert.match(problemsOf((flow) => { flow.variants[2].changes = []; }), /changes needs at least one entry/);
  assert.match(problemsOf((flow) => { flow.variants[2].changes[0].hop = 'nowhere'; }), /change "nowhere": unknown hop/);
});

test('an arrow the failing request never sent is sent once the hop it leads to is fixed', () => {
  const flow = example();
  flow.variants[1].steps[3] = { hop: 'payments', status: 'fail', title: 'Refused', evidence: flow.variants[1].steps[3].evidence };
  flow.variants[1].steps[1].status = 'ok';
  flow.variants[1].transfers['connector>payments'] = { sent: false };
  flow.variants[2].changes = [{ hop: 'payments', title: 'Accepted' }];
  assert.deepEqual(expandFlow(flow).variants[2].transfers['connector>payments'], { note: 'Sent once the fix is in.' });
});

test('schema 2 says where the fix stands, from one field', () => {
  assert.match(problemsOf((flow) => { delete flow.fix_status; }), /fix_status\.state must be one of proposed, in_progress, merged, deployed/);
  assert.match(problemsOf((flow) => { flow.fix_status = { state: 'in_progress' }; }), /fix_status\.ticket is required when the state is in_progress/);
  assert.equal(problemsOf((flow) => { flow.fix_status = { state: 'in_progress', ticket: 'PAY-1' }; }), '');
});

test('schema 2 records what each request left outside the path', () => {
  assert.match(problemsOf((flow) => { delete flow.variants[1].effects; }), /variant "fails": effects needs at least one entry/);
  const bad = problemsOf((flow) => { flow.variants[1].effects = [{ kind: 'rumour', text: '', ok: 'maybe' }]; });
  assert.match(bad, /effect 1: kind must be one of alert, webhook, answer, record/);
  assert.match(bad, /effect 1: text is required/);
  assert.match(bad, /effect 1: ok must be true, false, or null/);
  assert.match(bad, /effect 1: needs at least one evidence entry/);
  // The proposed row states what is expected, so it carries no evidence; "not verified" is a valid answer.
  assert.equal(problemsOf((flow) => { flow.variants[2].effects = [{ kind: 'alert', text: 'None', ok: null }]; }), '');
});

test('schema 2 draws only declared transfers, so every hop on the path needs the one that reaches it', () => {
  const cut = problemsOf((flow) => { flow.transfers = flow.transfers.filter((t) => !(t.from === 'payments' && t.to === 'wallet')); });
  assert.match(cut, /hop "wallet": no declared transfer reaches it/);
  // Reached from a hop that is not its neighbour: allowed, and drawn as a jump.
  const jump = problemsOf((flow) => { const t = flow.transfers.find((x) => x.to === 'wallet'); t.from = 'gateway'; });
  assert.equal(jump, '');
  assert.match(problemsOf((flow) => { flow.variants[1].transfers['gateway>connector'].changed = true; }), /changed .* and differs .* cannot both be set/);
});

test('the diagram template knows every status, effect kind and fix state the validator accepts', () => {
  const template = readFileSync(TEMPLATES.diagram, 'utf8');
  for (const word of ['differs', 'diverge', 'rejected', 'skipped', 'proposed', 'alert', 'webhook', 'answer', 'record', 'in_progress', 'merged', 'deployed']) {
    assert.match(template, new RegExp(`\\b${word}:`), `${word} is not mapped in the template`);
  }
});
