import { applyBoundEpicEvent as updateEpicRun } from './test-support/bound-epic.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { HLD_SECTIONS } from './epic-architecture.mjs';
import { DETAIL_SECTIONS } from './epic-details.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const epic = () => ({ version: 1, title: 'Exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export own orders.' }] });
const slice = (id, hard = []) => ({ id, title: `Export ${id}`, kind: 'story', summary: 'Export own orders.', content: 'Given my orders\nWhen I export\nThen I receive my orders.', hard, recommended: [], reasons: Object.fromEntries(hard.map(id => [id, 'Uses its export.'])), parallel: { suitability: 'sequential', reason: 'Shared export path.' } });
const backlog = () => ({ version: 1, title: 'Exports', goal: 'Reconcile orders', approach: 'Functional', rationale: 'Independent outcomes.', slices: [slice('S-1'), slice('S-2', ['S-1']), slice('S-3')] });
const question = (id = 'Q-1', category = 'product', slice_ids = ['S-1']) => ({ id, category, text: id === 'Q-1' ? 'Which export format?' : 'How do exports stream?', origin_stage: 'slice-the-epic', reference: 'Epic export behavior', slice_ids, ...(category === 'architecture' ? { design_scope: 'hld' } : {}) });
async function fixture(t, autonomy = 'interactive', extra = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'epic-refinement-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const created = await initEpicRun({ root, input: { title: 'Exports', goal: 'Reconcile orders', architecture: 'skip', autonomy, sources: [{ id: 'brief', reference: 'brief.md', available: true, content: 'Export own orders.' }], ...extra } });
  let n = 0;
  return { ...created, root, apply: event => updateEpicRun({ root, run: created.run, event: { id: `event-${++n}`, ...event } }), show: () => inspectEpicRun({ root, run: created.run }) };
}
async function preparedEpic(f) {
  await f.apply({ type: 'intake' });
  await f.apply({ type: 'epic', input: epic() });
  const r = await f.apply({ type: 'epic-refined' });
  if (r.state.pending) await f.apply({ type: 'accept', pending_id: r.state.pending.id, reference: 'Accepted refined epic in chat.' });
}
async function draft(f, questions = [question(), question('Q-2', 'architecture')]) {
  const input = backlog(); input.questions = questions;
  return f.apply({ type: 'slices', input });
}
const outcome = (q, disposition = 'resolved') => ({ type: 'refinement-result', question_id: q, disposition, text: disposition === 'resolved' ? 'Resolved from supplied evidence.' : 'Decision explicitly deferred.', reference: 'Actual chat answer or design evidence', source: 'policy' });
const complete = product => ({ type: product ? 'followup-product-complete' : 'followup-architecture-complete', text: 'Reviewed all applicable questions.', reference: 'Recorded questions and evidence.' });
async function enterFollowup(f, questions) {
  const r = await draft(f, questions);
  return f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'Review now in chat.' });
}

test('new runs refine the saved epic before approval; no-change completion reuses its artifact', async t => {
  const f = await fixture(t); assert.equal(f.state.refinement_version, 1);
  await f.apply({ type: 'intake' });
  const r = await f.apply({ type: 'epic', input: epic() });
  assert.equal(r.state.phase, 'product-refinement'); assert.equal(r.state.pending, null);
  await assert.rejects(f.apply({ type: 'accept', reference: 'Bypass' }), /matching/);
  await assert.rejects(f.apply({ type: 'slices', input: backlog() }), /accepted epic/);
  const reviewed = await f.apply({ type: 'epic-refined' });
  assert.equal(reviewed.state.pending.kind, 'epic-review');
  assert.deepEqual(reviewed.state.epic, r.state.epic);
});

test('initial product questions must be answered or deferred and the refined epic preserves prior versions', async t => {
  const f = await fixture(t); await f.apply({ type: 'intake' });
  const original = epic(); original.open_items = ['Which export format?'];
  const r = await f.apply({ type: 'epic', input: original });
  await f.apply({ type: 'refinement-questions', questions: [question()] });
  await assert.rejects(f.apply({ type: 'epic-refined' }), /defer pending/);
  await f.apply(outcome('Q-1'));
  await assert.rejects(f.apply({ type: 'epic-refined' }), /Remove resolved question Q-1/);
  const revised = await f.apply({ type: 'epic-refined', input: epic() });
  assert.notEqual(revised.state.epic.path, r.state.epic.path);
  assert.match(await readFile(artifactJoin(f.directory, r.state.epic.path), 'utf8'), /Which export format/);
  assert.equal(revised.state.questions[0].resolution.source, 'policy');
});

test('initial explicit deferrals survive review without manufacturing readiness', async t => {
  const f = await fixture(t); await f.apply({ type: 'intake' });
  const input = epic(); input.open_items = ['Which export format?'];
  await f.apply({ type: 'epic', input });
  await f.apply({ type: 'refinement-questions', questions: [question()] });
  await f.apply({ ...outcome('Q-1', 'deferred'), source: 'user' });
  const r = await f.apply({ type: 'epic-refined' });
  await f.apply({ type: 'accept', pending_id: r.state.pending.id, reference: 'Accepted with deferred question.' });
  const saved = await draft(f, [question()]);
  assert.equal(saved.state.status, 'Complete');
  assert.equal(saved.state.questions[0].status, 'deferred');
  assert.equal(saved.state.slices[0].preparation, 'Needs refinement');
});

test('all open items require classification, including duplicate representations and inline-gap annotations', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const input = backlog(); input.slices[0].open_items = ['Which export format?'];
  await assert.rejects(f.apply({ type: 'slices', input }), /Classify unresolved/);
  input.questions = [{ ...question(), covers: ['CSV or Excel?'] }];
  input.slices[0].open_items.push('CSV or Excel?');
  const r = await f.apply({ type: 'slices', input });
  assert.equal(r.state.questions.length, 1);
  assert.equal(r.state.phase, 'followup-review');
});

test('mixed open items cannot retain an answered clause through unresolved technical coverage', async t => {
  const f = await fixture(t); await f.apply({ type: 'intake' });
  const mixed = 'Confirm the invoice amount basis and choose its record source.';
  const technical = 'Which records supply issued invoices?';
  const missingDate = 'How should an invoiced session without an issue date appear?';
  const input = epic(); input.categories[0].ready = false; input.categories[0].open_items = [mixed, missingDate];
  const original = await f.apply({ type: 'epic', input });
  const originalBytes = await readFile(artifactJoin(f.directory, original.state.epic.path), 'utf8');
  const amount = { ...question('Q-amount'), text: 'Which amount basis should invoices use?', covers: [mixed], slice_ids: [] };
  const source = { ...question('Q-source', 'architecture'), text: technical, covers: [mixed], slice_ids: [] };
  const missing = { ...question('Q-missing'), text: missingDate, slice_ids: [] };
  await f.apply({ type: 'refinement-questions', questions: [amount, source] });
  await f.apply({ ...outcome(amount.id), source: 'user', text: 'Use session_price for both paid and unpaid portions.' });
  const before = await f.show();
  await assert.rejects(f.apply({ type: 'epic-refined' }), /Remove resolved question Q-amount/);
  assert.deepEqual((await f.show()).state, before.state, 'rejection leaves the draft and question outcomes intact');

  const reconciled = epic();
  reconciled.categories[0].content += ' Invoice portions use session_price.';
  reconciled.categories[0].ready = false;
  reconciled.categories[0].open_items = [technical, missingDate];
  await f.apply({ type: 'refinement-questions', questions: [{ ...source, covers: [technical] }, missing] });
  await assert.rejects(f.apply({ type: 'epic-refined', input: reconciled }), /defer pending product question Q-missing/);
  const pending = await f.apply({ type: 'question', question_id: missing.id, question: missingDate, options: ['Exclude and warn', 'Defer'] });
  await f.apply({ type: 'answer', pending_id: pending.state.pending.id, answer: 'Exclude and warn.', reference: 'Actual user answer.' });
  await f.apply({ ...outcome(missing.id), source: 'user', text: 'Exclude sessions missing an issue date and show a warning.', reference: 'Actual user answer.' });
  reconciled.categories[0].content += ' Exclude sessions missing an issue date and show a warning.';
  reconciled.categories[0].open_items = [technical];
  const currentContent = reconciled.categories[0].content;
  reconciled.categories[0].content += '\n\n> Open item: ' + mixed;
  await assert.rejects(f.apply({ type: 'epic-refined', input: reconciled }), /Remove resolved question Q-amount/);
  reconciled.categories[0].content = currentContent;
  const reviewed = await f.apply({ type: 'epic-refined', input: reconciled });
  assert.equal(reviewed.state.phase, 'epic-review');
  assert.deepEqual(reviewed.state.open_items, [technical]);
  const markdown = await readFile(artifactJoin(f.directory, reviewed.state.epic.path), 'utf8');
  assert.match(markdown, /Invoice portions use session_price/);
  assert.match(markdown, /Exclude sessions missing an issue date and show a warning/);
  assert.doesNotMatch(markdown, /Confirm the invoice amount basis/);
  assert.match(markdown, /\[ \] What & Why/);
  assert.equal(await readFile(artifactJoin(f.directory, original.state.epic.path), 'utf8'), originalBytes);
  assert.equal(reviewed.state.questions.find(q => q.id === source.id).status, 'open');
});

test('inline open items require reconciliation even without structured lists; fenced examples do not', async t => {
  const f = await fixture(t); await f.apply({ type: 'intake' });
  const input = epic();
  input.categories[0].content += '\n\n```markdown\n> Open item: This is a literal example.\n```\n\n> Open item: Which export format?';
  const shaped = await f.apply({ type: 'epic', input });
  assert.deepEqual(shaped.state.open_items, ['Which export format?']);
  await assert.rejects(f.apply({ type: 'epic-refined' }), /Classify unresolved item/);
  await f.apply({ type: 'refinement-questions', questions: [question()] });
  await f.apply(outcome('Q-1'));
  await assert.rejects(f.apply({ type: 'epic-refined' }), /Remove resolved question Q-1/);
  input.categories[0].content = input.categories[0].content.replace('\n\n> Open item: Which export format?', '\n\nExport format: CSV.');
  const reviewed = await f.apply({ type: 'epic-refined', input });
  assert.equal(reviewed.state.phase, 'epic-review');
  assert.deepEqual(reviewed.state.open_items, []);
});

test('interactive refinement and follow-up require user deferral, not a research or policy label', async t => {
  for (const followup of [false, true]) {
    const f = await fixture(t);
    if (followup) { await preparedEpic(f); await enterFollowup(f, [question()]); }
    else { await f.apply({ type: 'intake' }); await f.apply({ type: 'epic', input: epic() }); await f.apply({ type: 'refinement-questions', questions: [question()] }); }
    const finish = followup ? complete(true) : { type: 'epic-refined' };
    for (const [disposition, source] of [['deferred', 'policy'], ['deferred', 'automatic'], ['research', 'policy'], ['research', 'user']]) {
      await f.apply({ ...outcome('Q-1', disposition), source });
      await assert.rejects(f.apply(finish), /not user deferral/);
    }
    await f.apply({ ...outcome('Q-1', 'deferred'), source: 'user' });
    const done = await f.apply(finish);
    assert.equal(done.state.phase, followup ? 'architecture-followup' : 'epic-review');
    assert.equal(done.state.questions[0].status, 'deferred');
  }
});

test('mixed questions run product first, preserve pending input on reload and finish only after re-slicing', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const offered = await draft(f);
  assert.match(offered.state.pending.question, /1 product questions, 1 architecture questions/);
  await assert.rejects(f.apply({ type: 'publication', text: 'Publish', reference: 'chat' }), /local deliverables/);
  await assert.rejects(f.apply({ type: 'followup-choice', pending_id: 'wrong', review: true, reference: 'chat' }), /matching/);
  await f.apply({ type: 'followup-choice', pending_id: offered.state.pending.id, review: true, reference: 'Review in chat.' });
  await assert.rejects(f.apply(outcome('Q-2')), /product questions before/);
  const waiting = await f.apply({ type: 'question', question_id: 'Q-1', question: 'Which format?', options: ['CSV', 'Excel', 'Defer'] });
  assert.deepEqual((await f.show()).state.pending, waiting.state.pending);
  await assert.rejects(f.apply(outcome('Q-1')), /pending input/);
  await f.apply({ type: 'answer', pending_id: waiting.state.pending.id, answer: 'CSV', reference: 'User selected CSV.' });
  await f.apply(outcome('Q-1'));
  assert.equal((await f.apply(complete(true))).state.phase, 'architecture-followup');
  await f.apply(outcome('Q-2', 'research'));
  assert.equal((await f.apply(complete(false))).state.phase, 'slice');
  const done = await draft(f);
  assert.equal(done.state.followup.status, 'complete'); assert.equal(done.state.status, 'Complete');
  assert.equal(done.state.questions[0].status, 'resolved'); assert.equal(done.state.questions[1].status, 'research');
  assert.equal(done.state.slices[0].preparation, 'Needs refinement');
  assert.equal(done.state.slices[1].preparation, 'Needs refinement');
  assert.equal(done.state.slices[2].preparation, 'Prepared');
  assert.equal((await f.show()).problems.length, 0);
});

test('declining follow-up records explicit deferrals in regenerated summary and slice artifacts', async t => {
  const f = await fixture(t); await preparedEpic(f); const r = await draft(f);
  const done = await f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: false, reference: 'Keep these questions open.' });
  assert.equal(done.state.followup.status, 'declined'); assert.equal(done.state.status, 'Complete');
  const overview = await readFile(artifactJoin(f.directory, done.state.overview.path), 'utf8');
  assert.match(overview, /Product questions/); assert.match(overview, /Architecture questions/);
  assert.match(overview, /\(deferred\)/); assert.match(overview, /Epic export behavior/);
  const story = await readFile(artifactJoin(f.directory, done.state.slices[0].artifact.path), 'utf8');
  assert.match(story, /Q-1/); assert.match(story, /\(deferred\)/);
  assert.equal((await f.show()).problems.length, 0);
});

test('changed epic returns to the active product round through refinement and consolidated review', async t => {
  const f = await fixture(t); await preparedEpic(f); await enterFollowup(f, [question()]);
  await f.apply(outcome('Q-1'));
  await f.apply({ type: 'revise', scope: 'epic', reason: 'Record the chosen export format.', reference: 'User selected CSV.' });
  const updated = epic(); updated.categories[0].content += ' Use CSV.';
  await f.apply({ type: 'epic', input: updated });
  const review = await f.apply({ type: 'epic-refined' });
  assert.equal(review.state.pending.kind, 'epic-review');
  const accepted = await f.apply({ type: 'accept', pending_id: review.state.pending.id, reference: 'Accept revised epic.' });
  assert.equal(accepted.state.phase, 'product-followup');
  assert.equal(accepted.state.followup.status, 'active');
  await f.apply(complete(true)); await f.apply(complete(false));
  const done = await draft(f, [question()]); assert.equal(done.state.status, 'Complete');
});

test('architecture-only questions and synthetic spike uncertainties use the combined offer', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const input = backlog(); input.slices[0].kind = 'spike';
  const r = await f.apply({ type: 'slices', input });
  assert.equal(r.state.pending.kind, 'followup-review');
  assert.equal(r.state.questions[0].id, 'Q-spike-S-1');
  await f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'Review it.' });
  await f.apply(complete(true));
  await f.apply(outcome('Q-spike-S-1', 'research'));
  await f.apply(complete(false));
  assert.equal((await f.apply({ type: 'slices', input })).state.status, 'Complete');
});

test('new material questions after re-slicing get an explicit offer instead of restarting interviews', async t => {
  const f = await fixture(t); await preparedEpic(f); await enterFollowup(f, [question()]);
  await f.apply(outcome('Q-1')); await f.apply(complete(true)); await f.apply(complete(false));
  const r = await draft(f, [question(), question('Q-2', 'architecture')]);
  assert.equal(r.state.phase, 'followup-review');
  assert.deepEqual(r.state.followup.question_ids, ['Q-2']);
});

test('Autopilot analyzes without live waits or automatic confirmation and remains local', async t => {
  const f = await fixture(t, 'autopilot'); await f.apply({ type: 'intake' });
  await f.apply({ type: 'epic', input: epic() });
  await f.apply({ type: 'refinement-questions', questions: [question()] });
  await assert.rejects(f.apply({ ...outcome('Q-1'), source: 'automatic' }), /Automatic proposals/);
  await f.apply({ ...outcome('Q-1', 'deferred'), source: 'automatic' });
  await f.apply({ type: 'epic-refined' });
  const r = await draft(f, [question(), question('Q-2', 'architecture')]);
  assert.equal(r.state.status, 'Complete'); assert.equal(r.state.pending, null);
  assert.ok(r.state.decisions.every(d => d.source !== 'user'));
  await assert.rejects(f.apply({ type: 'publication', text: 'Publish', reference: 'chat' }), /stays local/);
});

test('question identity, scope and event idempotency are validated before writes', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const event = { id: 'draft-once', type: 'slices', input: { ...backlog(), questions: [question()] } };
  const a = await f.apply(event); const b = await f.apply(event);
  assert.deepEqual(a.state, b.state);
  await assert.rejects(f.apply({ ...event, input: backlog() }), /different content/);
  await f.apply({ type: 'followup-choice', pending_id: a.state.pending.id, review: true, reference: 'Review.' });
  await assert.rejects(f.apply({ type: 'refinement-questions', questions: [{ ...question(), category: 'architecture', design_scope: 'hld' }] }), /identity/);
  await f.apply({ ...outcome('Q-1', 'deferred'), source: 'user' }); await f.apply(complete(true)); await f.apply(complete(false));
  await assert.rejects(draft(f, [question('Q-new', 'architecture', ['S-99'])]), /current slices/);
});

test('technical discovery can return to the product round without losing the technical queue', async t => {
  const f = await fixture(t); await preparedEpic(f); await enterFollowup(f, [question('Q-2', 'architecture')]);
  await f.apply(complete(true));
  await f.apply({ type: 'refinement-questions', questions: [question()] });
  await assert.rejects(f.apply(complete(false)), /remaining questions/);
  await f.apply({ type: 'followup-return-product', text: 'Retention policy must precede storage selection.' });
  await f.apply({ ...outcome('Q-1', 'deferred'), source: 'user' });
  await f.apply(complete(true));
  await f.apply(outcome('Q-2', 'research')); await f.apply(complete(false));
  const r = await draft(f, [question(), question('Q-2', 'architecture')]);
  assert.equal(r.state.status, 'Complete');
  assert.deepEqual(new Set(r.state.followup.question_ids), new Set(['Q-1', 'Q-2']));
});

test('stop/resume and dashboard recovery preserve the actual pending follow-up question', async t => {
  const f = await fixture(t); await preparedEpic(f); await enterFollowup(f, [question()]);
  const q = await f.apply({ type: 'question', question_id: 'Q-1', question: 'Choose format.', options: ['CSV', 'Defer'] });
  await f.apply({ type: 'stop', reason: 'Session interrupted.' });
  const resumed = await f.apply({ type: 'resume' });
  assert.deepEqual(resumed.state.pending, q.state.pending);
  assert.equal(resumed.state.followup.round, 'product');
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8');
  assert.match(html, /Choose format/); assert.match(html, /<li>S-1: Which export format\?<\/li>/);
  assert.doesNotMatch(html, /Preparation complete\./);
});

const hld = () => ({ version: 1, title: 'Export design', epic_reference: 'Export epic', repositories: [], sections: Object.fromEntries(HLD_SECTIONS.map(([id]) => [id, { applicable: true, content: 'Use the existing export path; preserve current behavior.' }])), phases: [{ id: 'AP-1', title: 'Export', state: 'Customers export their orders.', changes: 'Add exports.', contracts: 'Existing order boundary.', transition: 'Old reads remain supported.', evidence: 'Verify isolation.' }], open_items: [], decisions: [] });
const lld = () => ({ version: 1, title: 'Export details', hld_reference: 'Accepted export design', repositories: [], phase_ids: ['AP-1'], sections: Object.fromEntries(DETAIL_SECTIONS.map(id => [id, { applicable: true, content: 'Keep the established export contract.' }])), decisions: [], open_items: [], documents: [], questions: [] });
async function acceptDesign(f) {
  let r = await f.apply({ type: 'architecture', input: hld() });
  await f.apply({ type: 'accept-architecture', pending_id: r.state.pending.id, reference: 'Accept architecture.' });
  r = await f.apply({ type: 'architecture-ready' });
  if (r.state.phase === 'lld') {
    r = await f.apply({ type: 'lld', complete: true, input: lld() });
    await f.apply({ type: 'accept-lld', pending_id: r.state.pending.id, reference: 'Accept details.' });
    r = await f.apply({ type: 'lld-ready' });
  }
  return r;
}

test('HLD and LLD revision reviews retain the active technical round and prevent premature re-slicing', async t => {
  const f = await fixture(t, 'interactive', { architecture: 'include', lld: 'include' });
  await preparedEpic(f);
  let r = await f.apply({ type: 'repositories', repositories: [], report: 'No code available; supplied documents only.' });
  await f.apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'Accept available scope.' });
  r = await f.apply({ type: 'question', site: 'supporting-documents', question: 'Supporting documents?' });
  await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Use supplied design.', reference: 'User context.' });
  await acceptDesign(f);
  const input = backlog(); for (const s of input.slices) { s.architecture_phases = ['AP-1']; s.lld_sections = ['interfaces']; }
  const q = { ...question('Q-2', 'architecture'), design_scope: 'lld', sections: ['interfaces'] }; input.questions = [q];
  r = await f.apply({ type: 'slices', input });
  await f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'Review technical gap.' });
  await f.apply(complete(true)); await f.apply(outcome('Q-2'));
  await f.apply({ type: 'revise', scope: 'architecture', reason: 'Clarify export boundary.', reference: 'Technical decision.' });
  r = await f.apply({ type: 'architecture', input: hld() });
  await assert.rejects(f.apply(complete(false)), /pending input/);
  await f.apply({ type: 'accept-architecture', pending_id: r.state.pending.id, reference: 'Accept updated HLD.' });
  r = await f.apply({ type: 'architecture-ready' }); assert.equal(r.state.phase, 'lld');
  r = await f.apply({ type: 'lld', complete: true, input: lld() });
  await f.apply({ type: 'accept-lld', pending_id: r.state.pending.id, reference: 'Accept current details.' });
  r = await f.apply({ type: 'lld-ready' }); assert.equal(r.state.phase, 'architecture-followup');
  await f.apply({ type: 'revise', scope: 'lld', reason: 'Update interface details.', reference: 'Recorded design decision.' });
  r = await f.apply({ type: 'lld', complete: true, input: lld() });
  await f.apply({ type: 'accept-lld', pending_id: r.state.pending.id, reference: 'Accept changed LLD.' });
  r = await f.apply({ type: 'lld-ready' }); assert.equal(r.state.phase, 'architecture-followup');
  await f.apply(complete(false));
  r = await f.apply({ type: 'slices', input });
  assert.equal(r.state.status, 'Complete'); assert.equal(r.state.followup.status, 'complete');
  assert.equal((await f.show()).problems.length, 0);
});

test('product revisions in designed epics reuse confirmed repository context before returning to the round', async t => {
  const f = await fixture(t, 'interactive', { architecture: 'include', lld: 'skip' });
  await preparedEpic(f);
  let r = await f.apply({ type: 'repositories', repositories: [], report: 'Supplied design context only.' });
  await f.apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'Confirmed available scope.' });
  r = await f.apply({ type: 'question', site: 'supporting-documents', question: 'Supporting documents?' });
  await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Use supplied context.', reference: 'User answer.' });
  await acceptDesign(f);
  const input = backlog(); input.questions = [question()]; for (const s of input.slices) s.architecture_phases = ['AP-1'];
  r = await f.apply({ type: 'slices', input });
  await f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'Review product detail.' });
  await f.apply(outcome('Q-1'));
  r = await f.apply({ type: 'revise', scope: 'epic', reason: 'Record export format.', reference: 'Actual product answer.' });
  assert.equal(r.state.phase, 'shape');
  const updated = epic(); updated.categories[0].content += ' CSV only.';
  await f.apply({ type: 'epic', input: updated }); r = await f.apply({ type: 'epic-refined' });
  r = await f.apply({ type: 'accept', pending_id: r.state.pending.id, reference: 'Accept revised epic.' });
  assert.equal(r.state.phase, 'architecture'); assert.equal(r.state.architecture_supporting_complete, true);
  r = await acceptDesign(f); assert.equal(r.state.phase, 'product-followup');
  await f.apply(complete(true)); await f.apply(complete(false));
  assert.equal((await f.apply({ type: 'slices', input })).state.status, 'Complete');
});

test('epic-wide unknowns stay explicit in every affected slice and input cannot fabricate resolution provenance', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const supplied = { ...question('Q-global', 'product', []), status: 'resolved', resolution: { source: 'user', text: 'Invented answer', reference: 'Invented approval' } };
  const r = await draft(f, [supplied]);
  assert.equal(r.state.questions[0].status, 'open'); assert.equal(r.state.questions[0].resolution, undefined);
  assert.ok(r.state.slices.every(s => s.preparation === 'Needs refinement' && s.open_items.includes(supplied.text)));
  const story = await readFile(artifactJoin(f.directory, r.state.slices[2].artifact.path), 'utf8');
  assert.match(story, /Q-global/); assert.doesNotMatch(story, /Invented answer/);
});

test('normal design can resolve a tracked technical question without repeating it after slicing', async t => {
  const f = await fixture(t, 'interactive', { architecture: 'include', lld: 'skip' }); await preparedEpic(f);
  let r = await f.apply({ type: 'repositories', repositories: [], report: 'Supplied documents only.' });
  await f.apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'Confirmed available scope.' });
  r = await f.apply({ type: 'question', site: 'supporting-documents', question: 'Any more documents?' });
  await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Use existing context.', reference: 'User answer.' });
  const q = question('Q-normal', 'architecture');
  await f.apply({ type: 'refinement-questions', questions: [q] });
  r = await f.apply({ type: 'question', question_id: q.id, question: q.text });
  await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Use the existing streaming path.', reference: 'Actual technical answer.' });
  await f.apply({ ...outcome(q.id), source: 'user', reference: 'Actual technical answer.' });
  await acceptDesign(f);
  const input = backlog(); input.questions = [q]; for (const s of input.slices) s.architecture_phases = ['AP-1'];
  r = await f.apply({ type: 'slices', input });
  assert.equal(r.state.status, 'Complete'); assert.equal(r.state.followup, null);
  assert.equal(r.state.questions[0].status, 'resolved');
});

test('resolved spikes require explicit retirement or a new remaining uncertainty', async t => {
  const f = await fixture(t); await preparedEpic(f);
  const input = backlog(); input.slices[0].kind = 'spike';
  let r = await f.apply({ type: 'slices', input });
  await f.apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'Resolve this spike.' });
  await f.apply(complete(true)); await f.apply(outcome('Q-spike-S-1')); await f.apply(complete(false));
  await assert.rejects(f.apply({ type: 'slices', input }), /Retire resolved spike/);
  await f.apply({ type: 'retire', slice_id: 'S-1', reason: 'Recorded evidence settles this decision.', reference: 'Actual resolution evidence.' });
  input.slices.shift(); input.slices[0].hard = []; input.slices[0].reasons = {};
  r = await f.apply({ type: 'slices', input });
  assert.equal(r.state.status, 'Complete'); assert.deepEqual(r.state.retired.map(s => s.id), ['S-1']);
  assert.equal(r.state.questions[0].status, 'resolved');
});
