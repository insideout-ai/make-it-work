import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFlow, expandProcess, actorPath, HOPS, ACTORS, ACTOR_OF, TEMPLATES } from '../lib/flow.mjs';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/process-example.flow.json', import.meta.url), 'utf8'));
const flowOf = (spec, id) => spec.flows.find((flow) => flow.id === id);
const variantOf = (spec, flow_id, id) => flowOf(spec, flow_id).variants.find((variant) => variant.id === id);
const problemsOf = (change) => { const spec = fixture(); change(spec); return validateFlow(spec).join('\n'); };

test('every service has an actor, and our connector code is the platform while an outside gateway is not', () => {
  for (const key of ['customer', 'merchant', 'network', 'gateway', 'issuer', 'platform']) assert.ok(key in ACTORS, key);
  for (const id of Object.keys(HOPS)) assert.ok(ACTOR_OF[id] in ACTORS, `${id} has no actor`);
  for (const id of ['connector', 'network_bridge', 'vault', 'fraud', 'payments']) assert.equal(ACTOR_OF[id], 'platform', id);
  assert.equal(ACTOR_OF.gateway, 'gateway');
  assert.equal(ACTOR_OF.terminal, 'merchant');
  assert.equal(ACTOR_OF.network, 'network');
});

test('a path by actor collapses the services of one actor into one box', () => {
  const flow = flowOf(expandProcess(fixture()), 'completion');
  const { boxes, arrows } = actorPath(flow, flow.variants.find((variant) => variant.id === 'fails'));
  assert.deepEqual(boxes.map((box) => [box.label, box.status]), [['Merchant', 'ok'], ['Terminal', 'ok'], ['Card network', 'ok'], ['Platform', 'fail']]);
  assert.deepEqual(boxes[3].hops, ['network_bridge', 'api_gateway', 'vault', 'payments', 'file_service']);
  assert.equal(arrows.length, 3);
  assert.equal(arrows[2].key, 'network>network_bridge');
  assert.equal(arrows[2].data, '112.00 EUR · stored card · hold 100.00');
});

test('a fix is "proposed" where it changes the platform', () => {
  const flow = flowOf(expandProcess(fixture()), 'completion');
  const fix = actorPath(flow, flow.variants.find((variant) => variant.id === 'fix-ticket'));
  assert.equal(fix.boxes.find((box) => box.label === 'Platform').status, 'proposed');
});

test('the answer goes back actor by actor; a webhook or a file is a later event, with its timing', () => {
  const flow = flowOf(expandProcess(fixture()), 'completion');
  const fails = actorPath(flow, flow.variants.find((variant) => variant.id === 'fails'));
  assert.deepEqual(fails.back.map((item) => item?.data ?? null), ['approved', 'approved', 'approved 00']);
  assert.deepEqual(fails.later.map((item) => [item.from, item.to, item.data, item.when]), [['Card network', 'Platform', 'Settlement file', 'next morning']]);
  assert.ok(fails.arrows[2].lines.length > 0, 'the full structure travels with the arrow');
});

test('expandProcess gives every variant of a process its overview', () => {
  const process = expandProcess(fixture());
  for (const flow of process.flows) for (const variant of flow.variants) assert.ok(Array.isArray(variant.overview?.boxes), `${flow.id}/${variant.id}`);
});

test('transfer data is one short line, shared or per request', () => {
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').transfers.find((t) => t.from === 'network').data = 'x'.repeat(81); }), /flow "hold": transfer "network>network_bridge": data must be one short line/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fails').transfers['network>network_bridge'].data = 'a\nb'; }), /variant "fails" transfer "network>network_bridge": data must be one short line/);
});

test('diagnosis says bug, customer, setup or external, and what to do', () => {
  assert.deepEqual(problemsOf(() => {}), '');
  assert.match(problemsOf((spec) => { spec.diagnosis.cause = 'unknown'; }), /diagnosis.cause must be one of bug, customer, setup, external/);
  assert.match(problemsOf((spec) => { spec.diagnosis.action = ''; }), /diagnosis.action is required/);
});

test('the diagram page has an overview level, a level switch and the why-it-failed card', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  for (const text of ['function overviewLane', "page.view === 'services'", 'Why it failed', 'function causeCard']) assert.ok(diagram.includes(text), text);
});

test('the example starts where the request starts and carries data on every arrow', () => {
  const flow = flowOf(expandProcess(fixture()), 'completion');
  const { boxes, arrows, after } = actorPath(flow, flow.variants.find((variant) => variant.id === 'fails'));
  assert.deepEqual(boxes.map((box) => box.label), ['Merchant', 'Terminal', 'Card network', 'Platform']);
  assert.ok(arrows.every((arrow) => arrow.key && arrow.data && !/POST|message \(/.test(arrow.data)), JSON.stringify(arrows));
  assert.equal(after, undefined);
});

test('the brief is four short lines: process, what, where, why', () => {
  assert.deepEqual(problemsOf(() => {}), '');
  assert.match(problemsOf((spec) => { spec.brief.where = 'x'.repeat(101); }), /brief.where must be one short line/);
  assert.match(problemsOf((spec) => { delete spec.brief.why; }), /brief.why must be one short line/);
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes('function briefCard'));
});

test('a step detail shows the status, the title and only the fields that differ; the rest is behind More', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes("el('details', 'more')"));
  assert.ok(diagram.includes('function differingFields'));
});

test('transfer phase and when are checked', () => {
  assert.match(problemsOf((spec) => { flowOf(spec, 'completion').transfers.find((t) => t.to === 'file_service').phase = 'soon'; }), /phase must be one of request, response, later/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'completion').transfers.find((t) => t.to === 'file_service').when = 'x'.repeat(41); }), /when must be one short line/);
});

test('the brief speaks in actors: a service name of ours is refused there', () => {
  assert.match(problemsOf((spec) => { spec.brief.where = 'payment-service, the over-hold tolerance'; }), /brief.where: name the actor \(.*Platform.*\), not the service "payment-service"/);
  assert.match(problemsOf((spec) => { spec.brief.why = 'api-gateway swaps the hold for a reference'; }), /brief.why: name the actor/);
});

test('the overview page has a response row, later events, a data switch, and actor details without leaving the overview', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  for (const text of ["'oarrow back", 'function actorDetail', 'function laterRows']) assert.ok(diagram.includes(text), text);
  // The data is read where it travelled: in the detail of the arrow clicked, not in blocks of its own.
  for (const text of ["'Show the data'", 'function dataCards']) assert.ok(!diagram.includes(text), text);
  assert.ok(!/page\.view = 'services';\s*const first = actor\.hops/.test(diagram), 'clicking an actor no longer switches level');
});

test('an overview from an older server still draws: missing rows are empty, never an error', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes('{ boxes: [], arrows: [], back: [], later: [], ...variant.overview }'));
});

test('services view: the merchant and its terminal are one block, so every hop carries its actor', () => {
  const flow = flowOf(expandProcess(fixture()), 'completion');
  assert.equal(flow.hops.find((hop) => hop.id === 'terminal').actor, 'merchant');
  assert.equal(flow.hops.find((hop) => hop.id === 'payments').actor, 'platform');
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes('function mergeOutsideHops'));
});

test('suggested fixes are part of the services view only', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes("if (isProcess() && page.view !== 'services') return FLOW.variants.filter((variant) => !variant.proposed);"));
  assert.match(diagram, /: \[buildingBanner\(\), banner\(\), header\(\), causeCard\(\), processHead\(\), \.\.\.shownFlows\(true\), \.\.\.processStages\(stage\), overviewDetail\(\), \.\.\.shownFlows\(false\)\]/);
});

test('a feature has no "why it failed": diagnosis is for bug tickets only', () => {
  assert.match(problemsOf((spec) => { spec.ticket.type = 'feature'; }), /diagnosis is for bug tickets/);
});

test('arrows carry no numbers, and the data in a step detail folds to a few lines with a switch to show all', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(!diagram.includes("el('span', 'onum'"), 'no numbers on the arrows');
  assert.ok(diagram.includes('function foldedShape'));
  assert.ok(diagram.includes('Show all'));
});
