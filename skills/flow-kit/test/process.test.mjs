import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateFlow, renderFlow, expandProcess, toProcess, PROCESS_SCHEMA, HOPS, TEMPLATES, mergeServiceMap } from '../lib/flow.mjs';

const fixture = () => JSON.parse(readFileSync(new URL('./fixtures/process-example.flow.json', import.meta.url), 'utf8'));
const schema2 = () => JSON.parse(readFileSync(new URL('./fixtures/schema2-example.flow.json', import.meta.url), 'utf8'));
const flowOf = (spec, id) => spec.flows.find((flow) => flow.id === id);
const variantOf = (spec, flow_id, id) => flowOf(spec, flow_id).variants.find((variant) => variant.id === id);
const problemsOf = (change) => { const spec = fixture(); change(spec); return validateFlow(spec).join('\n'); };

test('the process example is valid', () => {
  assert.equal(PROCESS_SCHEMA, 3);
  assert.deepEqual(validateFlow(fixture()), []);
});

test('a process needs a title, a summary, a ticket, an env and flows with unique ids', () => {
  assert.match(problemsOf((spec) => { spec.title = ' '; }), /title is required/);
  assert.match(problemsOf((spec) => { delete spec.summary; }), /summary is required/);
  assert.match(problemsOf((spec) => { spec.ticket.key = 'pay-1'; }), /ticket.key/);
  assert.match(problemsOf((spec) => { spec.ticket.type = 'story'; }), /ticket.type must be one of bug, feature/);
  assert.match(problemsOf((spec) => { spec.env = 'sbox'; }), /env must be one of qa, prod/);
  assert.match(problemsOf((spec) => { spec.flows = []; }), /flows needs at least one entry/);
  assert.match(problemsOf((spec) => { spec.flows[1].id = spec.flows[0].id; }), /flow ids must be unique/);
});

test('a flow needs an id, a title, an end and a source', () => {
  assert.match(problemsOf((spec) => { delete flowOf(spec, 'completion').end; }), /flow "completion": end is required/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').title = ''; }), /flow "hold": title is required/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').source = 'guessed'; }), /flow "hold": source must be one of observed, designed/);
});

test('a flow keeps the schema 2 rules for hops, steps and transfers', () => {
  const stepAt = (variant, hop) => variant.steps.find((step) => step.hop === hop);
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').hops.find((hop) => hop.id === 'network').label = 'Network'; }), /flow "hold": hop "network": label must be "Card network"/);
  assert.match(problemsOf((spec) => { delete stepAt(variantOf(spec, 'hold', 'works'), 'network_bridge').evidence; }), /flow "hold": variant "works" hop "network_bridge": needs at least one evidence entry/);
  assert.match(problemsOf((spec) => { stepAt(variantOf(spec, 'completion', 'works'), 'network').status = 'broken'; }), /flow "completion": variant "works" hop "network": status must be one of/);
  assert.match(problemsOf((spec) => { stepAt(variantOf(spec, 'completion', 'fails'), 'network').status = 'fail'; }), /flow "completion": variant "fails": more than one step is "fail"/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'completion').transfers = flowOf(spec, 'completion').transfers.filter((t) => t.to !== 'file_service'); }), /hop "file_service": no declared transfer reaches it/);
});

test('a flow does not need the schema 2 notes, fix_status or effects', () => {
  const problems = validateFlow(fixture()).join('\n');
  assert.doesNotMatch(problems, /state_now|fix_status|effects needs/);
});

test('a variant kind follows the ticket type', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-ticket').kind = 'after'; }), /kind must be one of works, fails, fix/);
  assert.match(problemsOf((spec) => { spec.ticket.type = 'feature'; }), /kind must be one of today, after, alternative/);
});

test('a full variant is observed and lists steps, not changes', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fails').origin = 'claude'; }), /variant "fails": origin must be "observed"/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fails').changes = [{ hop: 'payments', title: 'x' }]; }), /variant "fails": a full variant lists "steps", not "changes"/);
});

test('a proposed variant lists changes from a base of the right kind', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-ticket').steps = variantOf(spec, 'completion', 'fails').steps; }), /lists "changes"/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-ticket').origin = 'observed'; }), /variant "fix-ticket": origin must be one of ticket, claude, user/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-ticket').from = 'nope'; }), /variant "fix-ticket": from must name a works or fails variant in this flow/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-ticket').from = 'fix-c1'; }), /variant "fix-ticket": from must name a works or fails variant in this flow/);
});

test('a proposed variant carries all seven impact lists', () => {
  assert.match(problemsOf((spec) => { delete variantOf(spec, 'completion', 'fix-ticket').impact.risks; }), /variant "fix-ticket": impact.risks must be a list of strings/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-c1').impact.files = [3]; }), /impact.files/);
  assert.match(problemsOf((spec) => { delete variantOf(spec, 'completion', 'fix-c1').impact; }), /variant "fix-c1": impact is required/);
});

test('revises names a proposed variant of the same kind in the same flow', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-c1').revises = 'nope'; }), /variant "fix-c1": revises/);
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-c1').revises = 'fails'; }), /variant "fix-c1": revises/);
  assert.deepEqual(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-c1').revises = 'fix-ticket'; }), '');
});

test('effects are optional, and checked when present', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fails').effects = [{ kind: 'mood', text: 'x', ok: true }]; }), /variant "fails" effect 1: kind must be one of/);
});

test('a full variant may not end on its failure without saying what comes next', () => {
  const problems = problemsOf((spec) => {
    const fails = variantOf(spec, 'completion', 'fails');
    const last = fails.steps.find((step) => step.hop === 'file_service');
    last.status = 'skipped';
    delete last.evidence;
    delete fails.steps.find((step) => step.hop === 'payments').next;
  });
  assert.match(problems, /flow "completion": variant "fails": ends on "payments" \(fail\); say in that step's next what happens after it/);
  assert.deepEqual(problemsOf((spec) => {
    const last = variantOf(spec, 'completion', 'fails').steps.find((step) => step.hop === 'file_service');
    last.status = 'skipped';
    delete last.evidence;
  }), '');
});

test('a hop added by a proposed change is "not reached" in every full variant', () => {
  const spec = fixture();
  const flow = flowOf(spec, 'completion');
  flow.hops.push({ id: 'scheduler', label: 'scheduler', role: 'Retries the capture', side_of: 'payments', added_by: 'fix-c1' });
  variantOf(spec, 'completion', 'fix-c1').changes.push({ hop: 'scheduler', title: 'Retries the refused capture', explain: 'A retry job.' });
  assert.deepEqual(validateFlow(spec), []);
  const expanded = flowOf(expandProcess(spec), 'completion');
  const works = expanded.variants.find((variant) => variant.id === 'works');
  assert.deepEqual(works.steps.find((step) => step.hop === 'scheduler'), { hop: 'scheduler', status: 'skipped', title: 'Not reached', computed: true });
  assert.equal(expanded.variants.find((variant) => variant.id === 'fix-c1').steps.find((step) => step.hop === 'scheduler').status, 'proposed');

  variantOf(spec, 'completion', 'fix-c1').changes.pop();
  assert.match(validateFlow(spec).join('\n'), /hop "scheduler": added_by "fix-c1", but that variant does not change it/);
});

test('expandProcess marks proposed kinds and copies unchanged steps from the base', () => {
  const fix = flowOf(expandProcess(fixture()), 'completion').variants.find((variant) => variant.id === 'fix-ticket');
  assert.equal(fix.proposed, true);
  assert.equal(fix.steps.find((step) => step.hop === 'payments').status, 'proposed');
  assert.equal(fix.steps.find((step) => step.hop === 'network').unchanged, true);
});

test('older specs become a one-flow process', () => {
  const process = expandProcess(schema2());
  assert.equal(process.flows.length, 1);
  assert.equal(process.flows[0].id, 'main');
  assert.equal(process.flows[0].state_now, schema2().state_now);
  assert.equal(process.schema, 2);
  assert.equal(process.summary, schema2().answer);
  assert.equal(toProcess({ title: 'Old', answer: 'a', hops: [] }).schema, 1);
});

test('templates get the shape they ask for', () => {
  assert.match(renderFlow(fixture(), '<title>__TITLE__</title>/*__PROCESS__*/null'), /"flows":\[/);
  const flow_only = renderFlow(fixture(), '/*__FLOW__*/null');
  assert.match(flow_only, /"hops":\[/);
  assert.doesNotMatch(flow_only, /"flows"/);
  assert.match(renderFlow(schema2(), '/*__PROCESS__*/null'), /"flows":\[\{.*"id":"main"/);
  assert.throws(() => renderFlow(fixture(), 'no placeholder'), /no data placeholder/);
});

test('a process value with 12 or more digits in a row is refused', () => {
  assert.match(problemsOf((spec) => { spec.summary = 'request 12345678901234567890123'; }), /12 or more digits/);
});

test('the shipped service list is a generic example; a local list is laid over it and wins', () => {
  const read = (name) => JSON.parse(readFileSync(new URL(`../lib/${name}`, import.meta.url), 'utf8'));
  const hops = read('flow-hops.json');
  const actors = read('flow-actors.json');
  assert.equal(hops.payments, 'payment-service');
  assert.equal(hops.network, 'Card network');
  for (const id of Object.keys(hops)) assert.ok(actors.of[id] in actors.actors, `${id} has no actor`);

  const plain = mergeServiceMap(hops, actors, null, null);
  assert.deepEqual(plain, { hops, actors: actors.actors, actor_of: actors.of });

  const merged = mergeServiceMap(
    hops,
    actors,
    { billing: 'billing-service', payments: 'pay-core' },
    { actors: { platform: 'Example Corp', bank: 'Bank' }, of: { billing: 'platform', issuer: 'bank' } },
  );
  assert.equal(merged.hops.billing, 'billing-service');
  assert.equal(merged.hops.payments, 'pay-core', 'a local label wins');
  assert.equal(merged.hops.vault, 'card-vault', 'the shipped entries stay');
  assert.equal(merged.actors.platform, 'Example Corp');
  assert.equal(merged.actors.merchant, 'Merchant');
  assert.equal(merged.actor_of.billing, 'platform');
  assert.equal(merged.actor_of.issuer, 'bank');
  assert.equal(hops.billing, undefined, 'the shipped list is not changed');
});

test('the diagram template takes the process', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes('/*__PROCESS__*/null'));
  assert.ok(!diagram.includes('/*__FLOW__*/null'));
  // The chat panel exists only when the local server serves the page, and its text is never parsed as markup.
  assert.match(diagram, /location\.protocol === 'http:'/);
  assert.doesNotMatch(diagram, /innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
});

test('the lane and blocks templates still take one flow', () => {
  for (const name of ['lane', 'blocks']) assert.ok(readFileSync(TEMPLATES[name], 'utf8').includes('/*__FLOW__*/null'), name);
});

test('the diagram page renders the process example and every older spec', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.match(renderFlow(fixture(), diagram), /"flows":\[\{"id":"hold"/);
  assert.match(renderFlow(schema2(), diagram), /"flows":\[\{.*"id":"main"/);
});

test('fix pass: variant ids are unique in a flow, and revises never loops', () => {
  assert.match(problemsOf((spec) => { variantOf(spec, 'completion', 'fix-c1').id = 'fix-ticket'; }), /flow "completion": variant ids must be unique/);
  assert.match(problemsOf((spec) => {
    const flow = flowOf(spec, 'completion');
    const c2 = { ...JSON.parse(JSON.stringify(variantOf(spec, 'completion', 'fix-c1'))), id: 'fix-c2', revises: 'fix-c1' };
    flow.variants.push(c2);
    variantOf(spec, 'completion', 'fix-c1').revises = 'fix-c2';
  }), /revises.*loop/);
});

test('fix pass: a transfer that only a proposed change adds needs no evidence', () => {
  const spec = fixture();
  const flow = flowOf(spec, 'completion');
  flow.hops.push({ id: 'wallet', label: 'wallet-service', role: 'Moves the balance', added_by: 'fix-c1' });
  flow.transfers.push({ from: 'payments', to: 'wallet', kind: 'http', label: 'transfer balance' });
  variantOf(spec, 'completion', 'fix-c1').changes.push({ hop: 'wallet', title: 'Balance moved', explain: 'New call.' });
  assert.deepEqual(validateFlow(spec), []);
});

test('fix pass: an unknown hop points at the flow-kit service list', () => {
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').hops[0].id = 'billing'; }), /\.claude\/skills\/flow-kit\/lib\/flow-hops\.json.*flow-hops\.local\.json/);
});

test('fix pass: the page says "not connected" when the event stream drops', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.match(diagram, /events\.onerror = \(\) => \{[^}]*page\.claude = 'not connected'[^}]*renderChat\(\)/);
});

test('redesign: main names a flow, and why is one short line', () => {
  assert.deepEqual(problemsOf((spec) => { spec.main = 'completion'; flowOf(spec, 'hold').why = 'How the amount got held.'; }), '');
  assert.match(problemsOf((spec) => { spec.main = 'nope'; }), /main must name a flow/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').why = ''; }), /flow "hold": why must be one short line/);
  assert.match(problemsOf((spec) => { flowOf(spec, 'hold').why = 'x'.repeat(161); }), /flow "hold": why must be one short line/);
});

test('redesign: the diagram page has fixes, flow checkboxes and an outcome, and no tabs, pickers or related list', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  for (const text of ['Suggested fixes', 'function outcomeDetail', 'function fixesSection', 'function flowToggles', 'function staticLanes']) assert.ok(diagram.includes(text), text);
  // Other flows of the process are switched on next to the main one, never as tabs or a list of their own.
  for (const text of ['function variantBar', 'function picker', 'function tabs', 'function relatedSection', 'Draw it above']) assert.ok(!diagram.includes(text), text);
});

test('redesign: open fixes are drawn in their own box under today, never mixed with it', () => {
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes("'stage fixstage'"), 'a separate stage for the open fixes');
  assert.ok(diagram.includes("'Today'"), 'today is labelled');
});

test('early page: status building carries a short note, and the page says it is not complete', () => {
  assert.deepEqual(problemsOf((spec) => { spec.status = 'building'; spec.building = 'Tracing the check-out in QA logs'; }), '');
  assert.deepEqual(problemsOf((spec) => { spec.status = 'done'; }), '');
  assert.match(problemsOf((spec) => { spec.status = 'wip'; }), /status must be one of building, done/);
  assert.match(problemsOf((spec) => { spec.status = 'building'; spec.building = 'x'.repeat(161); }), /building must be one short line/);
  const diagram = readFileSync(TEMPLATES.diagram, 'utf8');
  assert.ok(diagram.includes("process_data.status === 'building'"));
  assert.ok(diagram.includes('Still building'));
});

test('a process can start from an id instead of a ticket: a subject, read as a possible bug', () => {
  const fromId = (change) => {
    const spec = fixture();
    delete spec.ticket;
    spec.subject = { kind: 'operation_id', id: '…7911' };
    variantOf(spec, 'completion', 'fix-ticket').origin = 'claude';
    change?.(spec);
    return validateFlow(spec).join('\n');
  };
  assert.equal(fromId(), '');
  assert.match(fromId((spec) => { spec.subject.kind = 'phone'; }), /subject.kind must be one of operation_id, uid, arn, token, file, text/);
  assert.match(fromId((spec) => { delete spec.subject.id; }), /subject.id is required/);
  assert.match(fromId((spec) => { delete spec.subject; }), /a ticket or a subject is required/);
  assert.match(fromId((spec) => { variantOf(spec, 'completion', 'fix-ticket').kind = 'after'; }), /kind must be one of works, fails, fix/);
  assert.match(fromId((spec) => { variantOf(spec, 'completion', 'fix-ticket').origin = 'ticket'; }), /origin "ticket" needs a ticket/);
  assert.ok(readFileSync(TEMPLATES.diagram, 'utf8').includes('process_data.subject'));
});
