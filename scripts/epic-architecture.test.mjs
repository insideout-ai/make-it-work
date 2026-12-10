import { initLegacyEpicRun as initEpicRun } from './test-support/legacy-epic.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, mkdir, writeFile, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { HLD_SECTIONS, validateArchitecture, renderArchitecture, writeArchitecture, linkArchitecture } from './epic-architecture.mjs';
import { applyBoundEpicEvent as updateEpicRun } from './test-support/bound-epic.mjs';
import { initEpicRun as initCurrentEpicRun, inspectEpicRun, evolve } from './epic-workflow.mjs';
import { renderSlices } from './slices.mjs';

const repos = () => [{ name: 'orders', path: '/workspace/orders', available: true, evidence: 'Order controller and export contract.' }];
const design = (repositories = repos()) => ({ version: 1, title: 'Order export', epic_reference: 'APP-1', repositories,
  sections: Object.fromEntries(HLD_SECTIONS.map(([id]) => [id, { applicable: true, content: id === 'overview' ? 'The existing order service owns exports.\n\n```mermaid\nflowchart LR\n  UI --> Orders\n```' : 'Existing orders remain isolated by customer; preserve compatibility.' }])),
  phases: [{ id: 'AP-1', title: 'Basic export', state: 'Customers export their own orders.', changes: 'Order service exposes export while UI offers download.', contracts: 'Orders and UI share the CSV contract.', transition: 'Existing order reads remain supported.', evidence: 'Verify customer isolation and CSV contract.' },
    { id: 'AP-2', title: 'Filtered export', state: 'Customers can filter their exports.', changes: 'Filter requests reach order queries.', contracts: 'Optional filter parameters extend the CSV operation.', transition: 'Requests without filters keep their behavior.', depends_on: ['AP-1'], evidence: 'Verify old clients and inclusive filter boundaries.' }],
  open_items: [{ id: 'AQ-1', question: 'Verify retention of filtered exports.', blocking: true, phases: ['AP-2'] }],
  decisions: [{ topic: 'Export location', decision: 'Keep exports in the order service.', rationale: 'Order data already lives there.', status: 'Confirmed', source: 'user', reference: 'Architect selected the existing service.' }] });
const technicalQuestions = input => (input.open_items ?? []).map(item => ({ id: item.id, text: item.question, category: 'architecture', design_scope: 'hld', origin_stage: 'architect-the-epic', reference: 'Retention evidence is not yet verified.' }));
const saveDesign = (input = design()) => ({ type: 'architecture', input, questions: technicalQuestions(input) });
const epic = () => ({ version: 1, title: 'Order export', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Customers reconcile their own orders.' }] });
const slice = (id, phase, hard = []) => ({ id, title: id, summary: 'Export orders', content: 'Given my own orders\nWhen I export\nThen I receive my orders.', architecture_phases: [phase], hard, reasons: Object.fromEntries(hard.map(id => [id, 'Needs the export operation.'])), parallel: { suitability: 'unassessed', reason: 'Not assessed for concurrent implementation.' } });
const slices = () => ({ version: 1, title: 'Order export', slices: [slice('S-1', 'AP-1'), slice('S-2', 'AP-2', ['S-1']), slice('S-3', 'AP-1', ['S-2']), slice('S-4', 'AP-1')] });
async function fixture(t, extra = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-architecture-test-')); t.after(() => rm(root, { recursive: true, force: true }));
  const { refinement, ...input } = extra;
  const initial = await (refinement ? initCurrentEpicRun : initEpicRun)({ root, input: { title: 'Order export', goal: 'Reconcile orders', lld: 'skip', sources: [{ id: 'brief', reference: 'APP-1', available: true, content: 'Export only my orders.' }], ...input } });
  let next = 0;
  return { ...initial, root, apply: event => updateEpicRun({ root, run: initial.run, event: { id: `a-${++next}`, ...event } }), show: () => inspectEpicRun({ root, run: initial.run }) };
}
async function start(f) {
  await f.apply({ type: 'intake' });
  if (f.state.workflow !== 'architecture') {
    let r = await f.apply({ type: 'epic', input: epic() });
    if (r.state.phase === 'product-refinement') r = await f.apply({ type: 'epic-refined' });
    if (r.state.autonomy === 'interactive') r = await f.apply({ type: 'accept', pending_id: r.state.pending.id, reference: 'Accepted the full Epic.' });
    if (r.state.phase === 'architecture-choice') await f.apply({ type: 'architecture-choice', pending_id: r.state.pending.id, include: true, reference: 'Include design.' });
  }
}
async function discover(f, repositories = repos()) {
  const r = await f.apply({ type: 'repositories', repositories, report: 'Repository assessment with evidence.' });
  if (r.state.autonomy === 'interactive') await f.apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'Continue with this repository set.' });
}
async function documents(f) {
  if (f.state.autonomy === 'autopilot') await f.apply({ type: 'supporting-documents', text: 'Use the supplied brief; no further documents supplied.' });
  else { const r = await f.apply({ type: 'question', site: 'supporting-documents', question: 'Any supporting documents? The brief is already available.' });
    await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Proceed with the brief.', reference: 'Architect answer.' }); }
}
async function accepted(f, input = design()) {
  await start(f); await discover(f, input.repositories); await documents(f);
  const r = await f.apply(saveDesign(input));
  if (r.state.autonomy === 'interactive') await f.apply({ type: 'accept-architecture', pending_id: r.state.pending.id, reference: 'Accept design with the recorded retention uncertainty.' });
  return f.show();
}

test('renders twelve HLD sections, intact diagrams, viable states and scoped uncertainty without inventing approval', () => {
  const input = design(); input.sections.migration = { applicable: false, reason: 'No persistent data transition.' };
  const output = renderArchitecture(input);
  assert.equal((output.match(/^## \d+\./gm) ?? []).length, 12);
  assert.match(output, /```mermaid\nflowchart LR/); assert.match(output, /### Delivery Phases/);
  assert.match(output, /AP-2: Filtered export/); assert.match(output, /Blocking; phases: AP-2/);
  assert.match(output, /Not applicable: No persistent data transition/); assert.doesNotMatch(output, /Status:\*\* Approved/);
});
test('rejects missing applicability reasons, invented decision provenance and invalid phase relationships', () => {
  for (const mutate of [d => { delete d.sections.nfrs; }, d => { d.sections.nfrs = { applicable: false }; }, d => { d.decisions[0].source = 'automatic'; }, d => { d.phases[0].depends_on = ['AP-2']; }, d => { d.open_items[0].phases = []; }, d => { d.repositories.push(d.repositories[0]); }]) {
    const d = design(); mutate(d); assert.throws(() => validateArchitecture(d));
  }
});
test('writer preserves existing revisions and cannot follow a colliding symlink', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-arch-writer-')); t.after(() => rm(root, { recursive: true, force: true }));
  const target = path.join(root, 'original'); await writeFile(target, 'Preserved'); await symlink(target, path.join(root, 'epic-architecture.md'));
  const one = await writeArchitecture(root, design()); const two = await writeArchitecture(root, design());
  assert.notEqual(one.files[0], two.files[0]); assert.equal(await readFile(target, 'utf8'), 'Preserved');
});
test('requires repository confirmation, allows additions and removals, and resumes the revised pending set', async t => {
  const f = await fixture(t); await start(f);
  const initial = await f.apply({ type: 'repositories', repositories: repos(), report: 'Single evidence report.' });
  await assert.rejects(f.apply(saveDesign()), /pending input/);
  await assert.rejects(f.apply({ type: 'answer', pending_id: initial.state.pending.id, answer: 'yes', reference: 'chat' }), /matching acceptance/);
  const adjusted = [...repos(), { name: 'ui', path: '/workspace/ui', available: false, evidence: 'User added UI; checkout unavailable.' }];
  const changed = await f.apply({ type: 'repositories', repositories: adjusted, report: 'Single evidence report.' });
  assert.notEqual(changed.state.pending.id, initial.state.pending.id);
  await assert.rejects(f.apply({ type: 'confirm-repositories', pending_id: initial.state.pending.id, reference: 'old answer' }), /matching repository/);
  await f.apply({ type: 'stop', reason: 'Interrupted' }); const resumed = await f.apply({ type: 'resume' });
  assert.deepEqual(resumed.state.repositories, adjusted); assert.equal(resumed.state.pending.id, changed.state.pending.id);
  const removed = await f.apply({ type: 'repositories', repositories: adjusted.slice(1), report: 'Single evidence report.' });
  await f.apply({ type: 'confirm-repositories', pending_id: removed.state.pending.id, reference: 'Confirm UI only.' });
  await assert.rejects(f.apply({ type: 'question', question: 'Which database?' }), /first architecture interview/);
  await documents(f);
  await assert.rejects(f.apply(saveDesign()), /confirmed set/);
  assert.equal((await f.show()).state.repositories.length, 1);
});
test('full architecture review gates slicing, acceptance survives restart, and phase blockers remain scoped', async t => {
  const f = await fixture(t); await start(f); await discover(f); await documents(f);
  const r = await f.apply(saveDesign());
  assert.equal(r.state.pending.kind, 'architecture-review');
  await assert.rejects(f.apply({ type: 'architecture-ready' }), /pending input/);
  await f.apply({ type: 'accept-architecture', pending_id: r.state.pending.id, reference: 'Accept.' });
  await f.apply({ type: 'architecture-ready' });
  const bad = slices(); bad.slices[0].architecture_phases = ['AP-99'];
  await assert.rejects(f.apply({ type: 'slices', input: bad }), /known architecture phases/);
  const complete = await f.apply({ type: 'slices', input: slices() });
  assert.deepEqual(complete.state.slices.map(s => s.preparation), ['Prepared', 'Needs refinement', 'Needs refinement', 'Prepared']);
  assert.match(await readFile(artifactJoin(f.directory, complete.state.slices[1].artifact.path), 'utf8'), /AQ-1: Verify retention/);
  const independent = await readFile(artifactJoin(f.directory, complete.state.slices[3].artifact.path), 'utf8');
  assert.match(independent, /Architecture context/); assert.doesNotMatch(independent, /AQ-1/);
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8'); assert.match(html, /Architecture/);
  assert.deepEqual((await f.show()).problems, []);
});
test('default Autopilot includes architecture, carries proposals, and rejects every remote publication path', async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); const result = await accepted(f);
  assert.equal(result.state.phase, 'architecture-publication');
  assert.equal(result.state.decisions.some(d => d.text.includes('Automatically selected')), true);
  for (const event of [{ type: 'architecture-publication', outcome: 'intent', text: 'Publish', reference: 'Automatic' }, { type: 'epic-link', url: 'https://example.com/design', reference: 'Automatic' }, { type: 'publication', text: 'Publish', reference: 'Automatic' }]) await assert.rejects(f.apply(event));
  await f.apply({ type: 'architecture-ready' }); const r = await f.apply({ type: 'slices', input: slices() });
  assert.equal(r.state.status, 'Complete'); assert.deepEqual(r.state.publication, []);
});
test('standalone greenfield design can use no known repositories and completes without generating a backlog', async t => {
  const f = await fixture(t, { workflow: 'architecture', autonomy: 'autopilot' }); const input = design([]); input.phases = [input.phases[0]]; input.open_items = [];
  await accepted(f, input); const r = await f.apply({ type: 'architecture-ready' });
  assert.equal(r.state.status, 'Complete'); assert.equal(r.state.epic, null); assert.equal(r.state.slices.length, 0);
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8');
  assert.match(html, /Architecture saved/); assert.match(html, /architect-the-epic status/);
  assert.match(html, /Use slice-the-epic with this architecture/); assert.doesNotMatch(html, /Requirements need attention/);
});
test('publication requires consent, preserves partial outcomes, and adds a link without invalidating semantic acceptance', async t => {
  const f = await fixture(t); const r = await accepted(f); const old = r.state.epic;
  await assert.rejects(f.apply({ type: 'architecture-publication', outcome: 'published', url: 'https://example.com/design', text: 'Created', reference: 'tool' }), /consent/);
  await f.apply({ type: 'architecture-publication', outcome: 'intent', text: 'User chose space Architecture; create page and link APP-1.', reference: 'Publish there and link APP-1.' });
  await f.apply({ type: 'architecture-publication', outcome: 'uncertain', text: 'Response lost; verify destination before retry.', reference: 'Connector timeout.' });
  await assert.rejects(f.apply({ type: 'epic-link', url: 'https://example.com/design', reference: 'tool' }), /verified published/);
  await f.apply({ type: 'architecture-publication', outcome: 'published', url: 'https://example.com/design', text: 'Found the created page and verified content.', reference: 'Readback result.' });
  await f.apply({ type: 'architecture-publication', outcome: 'link-failed', text: 'Jira unavailable; remote link pending.', reference: 'Jira lookup failed.' });
  await assert.rejects(f.apply({ type: 'architecture-publication', outcome: 'intent', text: 'Create again', reference: 'retry' }), /Reconcile/);
  const linked = await f.apply({ type: 'epic-link', url: 'https://example.com/design', reference: 'Original publication consent.' });
  const newBody = await readFile(artifactJoin(f.directory, linked.state.epic.path), 'utf8');
  assert.notEqual(linked.state.epic.path, old.path); assert.equal(linked.state.epic_accepted_hash, linked.state.epic.hash);
  assert.deepEqual(linked.state.epic_input, r.state.epic_input); assert.match(newBody, /https:\/\/example.com\/design/);
  assert.equal((await f.apply({ type: 'epic-link', url: 'https://example.com/design', reference: 'No duplicate.' })).state.epic.path, linked.state.epic.path);
  await f.apply({ type: 'architecture-ready' }); await f.apply({ type: 'slices', input: slices() });
  assert.match(await readFile(artifactJoin(f.directory, old.path), 'utf8'), /Customers reconcile/);
});
test('architecture edits invalidate review; repository revisions reopen confirmation and preserve earlier artifacts', async t => {
  const f = await fixture(t); const before = await accepted(f); const old = before.state.architecture;
  await writeFile(artifactJoin(f.directory, old.path), 'Unreviewed content');
  await assert.rejects(f.apply({ type: 'architecture-ready' }), /Changed artifact/);
  await f.apply({ type: 'revise', scope: 'repositories', reason: 'Reconcile repository scope and document.', reference: 'User revision.' });
  assert.equal((await f.show()).state.phase, 'architecture-repos'); await discover(f); await documents(f);
  const next = await f.apply(saveDesign());
  assert.notEqual(next.state.architecture.path, old.path); assert.equal(next.state.pending.kind, 'architecture-review');
  assert.equal(await readFile(artifactJoin(f.directory, old.path), 'utf8'), 'Unreviewed content');
});
test('architecture checkpoint replay repairs a failed dashboard without duplicate documents or decisions', async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); await start(f); await discover(f); await documents(f);
  const dashboard = artifactJoin(f.directory, 'dashboard.html'); await rm(dashboard); await mkdir(dashboard);
  const event = { id: 'save-exactly-once', ...saveDesign() };
  await assert.rejects(f.apply(event), /Not a regular file/);
  const saved = await f.show(); const files = await readdir(f.directory);
  await rm(dashboard, { recursive: true }); const replay = await f.apply(event);
  assert.equal(replay.state.history.length, saved.state.history.length); assert.equal(replay.state.architecture.path, saved.state.architecture.path);
  assert.deepEqual((await readdir(f.directory)).sort(), files.sort());
});
test('legacy saved runs do not acquire architecture on resume, but users can explicitly add it', async t => {
  const f = await fixture(t); const stateFile = artifactJoin(f.directory, 'state.json');
  const state = (await f.show()).state; delete state.architecture_mode; await writeFile(stateFile, JSON.stringify(state));
  await f.apply({ type: 'intake' }); const draft = await f.apply({ type: 'epic', input: epic() });
  const accepted = await f.apply({ type: 'accept', pending_id: draft.state.pending.id, reference: 'Accept.' }); assert.equal(accepted.state.phase, 'slice');
  const added = await f.apply({ type: 'revise', scope: 'architecture', reason: 'Add design now.', reference: 'User requested architecture.' });
  assert.equal(added.state.phase, 'architecture-repos');
});
test('interactive optional stage supports explicit skipping and does not show it as reviewed', async t => {
  const f = await fixture(t); await f.apply({ type: 'intake' }); const draft = await f.apply({ type: 'epic', input: epic() });
  const choice = await f.apply({ type: 'accept', pending_id: draft.state.pending.id, reference: 'Accept.' });
  assert.equal(choice.state.pending.kind, 'architecture-choice');
  const skipped = await f.apply({ type: 'architecture-choice', pending_id: choice.state.pending.id, include: false, reference: 'Skip architecture.' });
  assert.equal(skipped.state.phase, 'slice'); assert.match(await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8'), /Skipped/);
});
test('managed description links are idempotent, replaceable and preserve unrelated content', () => {
  const original = '# Existing Epic\n\nKeep this paragraph.\n';
  const linked = linkArchitecture(original, 'https://example.com/a'); assert.equal(linkArchitecture(linked, 'https://example.com/a'), linked);
  const changed = linkArchitecture(linked, 'https://example.com/b'); assert.match(changed, /Keep this paragraph/); assert.doesNotMatch(changed, /example.com\/a/);
  assert.equal(linkArchitecture(original + '\nAlready linked https://example.com/a', 'https://example.com/a'), original + '\nAlready linked https://example.com/a');
  assert.throws(() => linkArchitecture(original, 'javascript:alert(1)')); assert.throws(() => linkArchitecture(original + '<!-- miw:architecture -->', 'https://example.com/a'));
});
test('standalone slice rendering keeps architecture references and rejects unknown phases', () => {
  const input = { ...slices(), architecture: { reference: '[Architecture](<design.md>)', phase_ids: ['AP-1', 'AP-2'] } };
  const result = renderSlices(input, 'slices'); assert.match(result.files[result.overview], /## Architecture/);
  assert.match(result.files[result.slice_files['S-2']], /Delivery phases: AP-2/);
  input.slices[0].architecture_phases = ['AP-99']; assert.throws(() => renderSlices(input, 'slices'), /known architecture phases/);
});


test('a failed publication may be retried only after explicit reconciliation and authorization', async t => {
  const f = await fixture(t); await accepted(f);
  await f.apply({ type: 'architecture-publication', outcome: 'intent', text: 'Create the page and link the Epic.', reference: 'User chose publication.' });
  await f.apply({ type: 'architecture-publication', outcome: 'failed', text: 'Connector rejected before creating a page.', reference: 'Verified connector rejection.' });
  await assert.rejects(f.apply({ type: 'architecture-publication', outcome: 'intent', text: 'Try again.', reference: 'Automatic retry.' }), /Reconcile/);
  const retry = await f.apply({ type: 'architecture-publication', outcome: 'intent', retry_after_reconciliation: true, text: 'Verified the destination has no created page; retry the original operation.', reference: 'User explicitly authorized retry after reconciliation.' });
  assert.equal(retry.state.architecture_publication.outcome, 'intent');
  assert.equal(retry.state.publication.length, 3);
  assert.equal(retry.state.decisions.at(-2).source, 'policy');
});


test('overview cannot duplicate renderer-owned headings, while fenced examples remain valid', () => {
  const input = design(); input.sections.overview.content += '\n### Delivery Phases\nAP-1 is described here too.';
  assert.throws(() => renderArchitecture(input), /renderer supplies/);
  input.sections.overview.content = 'Current architecture remains unchanged.\n```markdown\n### Delivery Phases\n```';
  assert.doesNotThrow(() => renderArchitecture(input));
  const rendered = renderArchitecture(design());
  assert.equal((rendered.match(/^### Delivery Phases$/gm) ?? []).length, 1);
  assert.match(rendered, /Check progression evidence and unresolved constraints/);
  assert.doesNotMatch(rendered, /These are viable system states/);
});

test('active spike interview survives architecture revision and requires reviewed design before re-slicing', async t => {
  const f = await fixture(t); await accepted(f); await f.apply({ type: 'architecture-ready' });
  const b = slices(); b.slices[0].kind = 'spike';
  const draft = await f.apply({ type: 'slices', input: b });
  await f.apply({ type: 'spike-resolution-choice', pending_id: draft.state.pending.id, resolve: true, reference: 'Resolve spike' });
  const revision = await f.apply({ type: 'revise', scope: 'architecture', reason: 'Spike answer changes export contract', reference: 'Architect answer' });
  assert.equal(revision.state.phase, 'architecture'); assert.equal(revision.state.spike_resolution.status, 'active');
  assert.equal(revision.state.architecture_supporting_complete, true);
  const d = design(); d.open_items = []; d.phases[0].contracts = 'Verified versioned CSV contract';
  const saved = await f.apply(saveDesign(d));
  await assert.rejects(f.apply({ type: 'spike-resolution-complete', text: 'done', reference: 'chat' }), /pending input/);
  await f.apply({ type: 'accept-architecture', pending_id: saved.state.pending.id, reference: 'Accept updated design' });
  const ready = await f.apply({ type: 'architecture-ready' }); assert.equal(ready.state.phase, 'spike-resolution');
  await f.apply({ type: 'spike-resolution-complete', text: 'Contract settled, retention verified.', reference: 'Reviewed design' });
  await f.apply({ type: 'retire', slice_id: 'S-1', reason: 'Contract resolved', reference: 'Reviewed design' });
  b.slices.shift(); b.slices[0].hard = []; b.slices[0].reasons = {};
  const final = await f.apply({ type: 'slices', input: b });
  assert.equal(final.state.status, 'Complete'); assert.equal(final.state.spike_resolution.status, 'complete');
  const overview = await readFile(path.join(f.directory, final.state.overview.path), 'utf8');
  assert.match(overview, /Delivery phase coverage/); assert.match(overview, /Customers can filter/);
  assert.ok(!final.state.slices.some(s => s.open_items.length));
  const story = await readFile(path.join(f.directory, final.state.slices[0].artifact.path), 'utf8');
  assert.match(story, /Progression evidence/); assert.match(story, /Requests without filters/);
});

test('architecture handoff rejects an uncovered delivery state without inventing slice dependencies', async t => {
  const f = await fixture(t); await accepted(f); await f.apply({ type: 'architecture-ready' });
  const b = slices(); b.slices.forEach(s => { s.architecture_phases = ['AP-1']; });
  await assert.rejects(f.apply({ type: 'slices', input: b }), /Uncovered architecture phase AP-2/);
  assert.equal((await f.show()).state.phase, 'slice');
});

const productQuestion = () => ({ id: 'OI-customers', text: 'Should internal customers be excluded from the charts?', category: 'product', origin_stage: 'architect-the-epic', reference: 'Product documentation conflicts with current chart behavior.' });
function productDesign() {
  const input = design();
  input.open_items.push({ id: 'OI-customers', question: productQuestion().text, blocking: false, phases: ['AP-1', 'AP-2'] });
  return input;
}
const productOutcome = (disposition, source = 'user') => ({ type: 'refinement-result', question_id: productQuestion().id, disposition, source, text: disposition === 'resolved' ? 'Exclude internal customers as the product policy requires.' : 'Leave the internal-customer decision unresolved.', reference: source === 'user' ? 'User explicitly chose Defer in the saved question.' : 'Product policy reference or automatic recommendation.' });

test('non-blocking product items cannot bypass architecture Q&A through missing classification or supplied status', async t => {
  const f = await fixture(t); await start(f); await discover(f); await documents(f);
  const input = productDesign();
  await assert.rejects(f.apply({ type: 'architecture', input }), /Classify unresolved item/);
  await assert.rejects(f.apply({ type: 'architecture', input, questions: [...technicalQuestions(design()), { ...productQuestion(), status: 'deferred', resolution: { source: 'user' } }] }), /explicitly defer product question/);
  assert.equal((await f.show()).state.phase, 'architecture');
  assert.equal((await readdir(f.directory)).some(file => /epic-architecture.*\.md$/.test(file)), false);
});

test('explicit product deferral survives question stop/resume and permits review with technical uncertainty', async t => {
  for (const inputMode of [{ workflow: 'epic' }, { workflow: 'architecture' }, { refinement: true }]) {
    const f = await fixture(t, inputMode); await start(f); await discover(f); await documents(f);
    const input = productDesign();
    await f.apply({ type: 'refinement-questions', questions: [...technicalQuestions(design()), productQuestion()] });
    const q = await f.apply({ type: 'question', question_id: productQuestion().id, question: productQuestion().text, options: ['Exclude internal customers (Recommended)', 'Include them', 'Defer'] });
    await f.apply({ type: 'stop', reason: 'Resume the decision later.' });
    assert.deepEqual((await f.apply({ type: 'resume' })).state.pending, q.state.pending);
    await f.apply({ type: 'answer', pending_id: q.state.pending.id, answer: 'Defer', reference: 'User selected Defer.' });
    await f.apply(productOutcome('deferred'));
    const saved = await f.apply({ type: 'architecture', input });
    const markdown = await readFile(artifactJoin(f.directory, saved.state.architecture.path), 'utf8');
    assert.match(markdown, /Product question — deferred[\s\S]*Source: user; User explicitly chose Defer/);
    const accepted = await f.apply({ type: 'accept-architecture', pending_id: saved.state.pending.id, reference: 'Accept the design with the explicit product deferral and scoped technical blocker.' });
    assert.equal(accepted.state.phase, 'architecture-publication');
    assert.equal(accepted.state.questions.find(q => q.id === 'AQ-1').status, 'open');
    assert.equal((await f.show()).state.questions.find(q => q.id === productQuestion().id).resolution.source, 'user');
  }
});

test('research and non-user product deferrals cannot substitute for an interactive answer', async t => {
  const f = await fixture(t); await start(f); await discover(f); await documents(f);
  const input = productDesign();
  await f.apply({ type: 'refinement-questions', questions: [...technicalQuestions(design()), productQuestion()] });
  for (const [disposition, source] of [['deferred', 'automatic'], ['deferred', 'policy'], ['research', 'policy'], ['research', 'user']]) {
    await f.apply(productOutcome(disposition, source));
    await assert.rejects(f.apply({ type: 'architecture', input }), /explicitly defer product question/);
  }
  await assert.rejects(f.apply(productOutcome('resolved', 'automatic')), /Automatic proposals/);
});

test('evidence-backed product answers are reused without a question and stale open items must be reconciled', async t => {
  const f = await fixture(t, { workflow: 'architecture' }); await start(f); await discover(f); await documents(f);
  await f.apply({ type: 'refinement-questions', questions: [...technicalQuestions(design()), productQuestion()] });
  await f.apply(productOutcome('resolved', 'policy'));
  await assert.rejects(f.apply({ type: 'architecture', input: productDesign() }), /Remove resolved question OI-customers/);
  const saved = await f.apply({ type: 'architecture', input: design() });
  await f.apply({ type: 'accept-architecture', pending_id: saved.state.pending.id, reference: 'Accept the design using the cited policy.' });
  assert.equal((await f.show()).state.questions.find(q => q.id === productQuestion().id).status, 'resolved');
});

test('pending architecture acceptance rechecks older drafts instead of treating acceptance as blanket deferral', async t => {
  const f = await fixture(t); await start(f); await discover(f); await documents(f);
  const saved = await f.apply(saveDesign());
  const event = { id: 'accept-older-draft', type: 'accept-architecture', pending_id: saved.state.pending.id, reference: 'Accept with open items.' };
  const older = structuredClone(saved.state); older.architecture_input = productDesign();
  assert.throws(() => evolve(older, event), /Classify unresolved item/);
  older.questions.push({ ...productQuestion(), status: 'open' });
  assert.throws(() => evolve(older, event), /explicitly defer product question/);
  assert.equal(older.pending.id, saved.state.pending.id);
});

test('Autopilot retains unanswered product questions with automatic provenance and no live review', async t => {
  const f = await fixture(t, { workflow: 'architecture', autonomy: 'autopilot' });
  await start(f); await discover(f); await documents(f);
  await f.apply({ type: 'refinement-questions', questions: [...technicalQuestions(design()), productQuestion()] });
  await f.apply(productOutcome('deferred', 'automatic'));
  const saved = await f.apply({ type: 'architecture', input: productDesign() });
  assert.equal(saved.state.phase, 'architecture-publication'); assert.equal(saved.state.pending, null);
  assert.equal(saved.state.questions.find(q => q.id === productQuestion().id).resolution.source, 'automatic');
  assert.match(await readFile(artifactJoin(f.directory, saved.state.architecture.path), 'utf8'), /Product question — deferred[\s\S]*Source: automatic/);
  assert.match(saved.state.decisions.at(-1).text, /no human design approval/);
});
