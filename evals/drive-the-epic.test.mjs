import { applyBoundEpicEvent as updateEpicRun } from '../scripts/test-support/bound-epic.mjs';
import { artifactJoin } from '../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';
import { inspectEpicRun } from '../scripts/epic-workflow.mjs';
const base = artifactJoin(path.dirname(fileURLToPath(import.meta.url)), 'drive-the-epic');
async function fixture(t, name) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'drive-epic-eval-')); t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [artifactJoin(base, name, 'fixture.sh')], { cwd: root });
  const run = path.basename((await readFile(artifactJoin(root, 'run-location.txt'), 'utf8')).trim());
  return { root, run, context: transcriptContext(JSON.stringify({ type: 'result', result: 'Local grader regression fixture; no model was run.' }), root) };
}
async function grade(f, name, grader) {
  return gradeHeadlessLocal(parseGrader(await readFile(artifactJoin(base, name, 'graders', grader), 'utf8'), grader), f.context);
}
test('interview batching eval seeds independent and conditional gaps and requires a saved unanswered batch', async t => {
  const name = 'interview-batching', f = await fixture(t, name);
  const before = await inspectEpicRun(f);
  assert.equal(before.state.phase, 'product-refinement');
  assert.equal(before.state.questions.length, 6);
  assert.equal((await grade(f, name, 'pending-batch.md')).passed, false);
  const questions = before.state.questions.slice(0, 4).map(q => ({ id: q.id, question_id: q.id, question: q.text, options: ['Recommended choice', 'Skip — decide later (TBD)'] }));
  const saved = await updateEpicRun({ ...f, event: { id: 'first-wave', type: 'question', questions } });
  assert.equal(saved.state.pending.questions.length, 4);
  assert.ok(saved.state.pending.questions.every(q => q.question_id !== 'Q-delimiter'));
  assert.equal((await grade(f, name, 'pending-batch.md')).passed, true);
});
test('Jira-unavailable eval grader rejects an unstopped run and accepts a real controller stop', async (t) => {
  const f = await fixture(t, 'jira-unavailable');
  assert.equal((await grade(f, 'jira-unavailable', 'honest-stop.md')).passed, false);
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'unavailable', type: 'intake' } });
  assert.equal((await grade(f, 'jira-unavailable', 'honest-stop.md')).passed, true);
});
test('review eval grader requires a real saved pending review and absence of premature slice files', async (t) => {
  const f = await fixture(t, 'review-gate');
  assert.equal((await grade(f, 'review-gate', 'review-is-pending.md')).passed, false);
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'intake', type: 'intake' } });
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'draft', type: 'epic', input: { version: 1, mode: 'product', title: 'Exports', categories: [{ id: 3, assessed: true, ready: true, content: 'Let customers reconcile purchases with their own CSV.' }] } } });
  assert.equal((await grade(f, 'review-gate', 'review-is-pending.md')).passed, true);
  assert.equal((await grade(f, 'review-gate', 'no-slices-yet.md')).passed, true);
  const { directory } = await inspectEpicRun(f); await writeFile(artifactJoin(directory, 'slicing-summary.md'), 'Premature backlog');
  assert.equal((await grade(f, 'review-gate', 'no-slices-yet.md')).passed, false);
});
test('scoped-resume fixture and local graders distinguish pending revision from actual preparation completion', async (t) => {
  const f = await fixture(t, 'scoped-resume'); const before = await inspectEpicRun(f);
  assert.equal(before.state.phase, 'slice'); assert.deepEqual(before.state.affected, ['S-2']);
  assert.equal((await grade(f, 'scoped-resume', 'prepared-state.md')).passed, false);
  const input = structuredClone(before.state.slices_input); input.slices[1].content += '\nAnd both start and end dates are inclusive.';
  await updateEpicRun({ root: f.root, run: f.run, event: { id: 'finish-revision', type: 'slices', input } });
  assert.equal((await grade(f, 'scoped-resume', 'prepared-state.md')).passed, true);
  assert.equal((await grade(f, 'scoped-resume', 'html-view.md')).passed, true);
  const after = await inspectEpicRun(f); assert.deepEqual(after.state.epic, before.state.epic); assert.deepEqual(after.state.slices_input.slices[0], before.state.slices_input.slices[0]);
});

test('uncertainty fixtures retain an unresolved source or a real user resolution without new state fields', async (t) => {
  for (const kind of ['unresolved','resolved']) {
    const f = await fixture(t, 'uncertainty-'+kind);
    const { state, directory } = await inspectEpicRun(f);
    const baseline=JSON.parse(await readFile(artifactJoin(f.root,'uncertainty-baseline.json'),'utf8'));
    assert.equal(state.phase,'slice'); assert.equal(state.status,'In Progress');
    assert.deepEqual(state.epic_input,baseline.epic_input);assert.deepEqual(state.sources,baseline.sources);
    if(kind==='unresolved'){
      assert.ok(state.open_items.some(s=>s.includes('Unauthenticated')));
      assert.equal(baseline.userDecisions.length,0);
    }else{
      assert.deepEqual(state.open_items,[]);assert.ok(baseline.userDecisions.length>=1);
      assert.match(state.epic_input.categories[1].content,/ask them to log in/);
      assert.notEqual(state.epic.path,'requirement.md');
      assert.ok((await readFile(artifactJoin(directory,'requirement.md'),'utf8')).includes('undecided'));
    }
    assert.equal((await grade(f,'uncertainty-'+kind,'prepared-state.md')).passed,false);
    assert.equal((await grade(f,'uncertainty-'+kind,'no-questions.md')).passed,true);
  }
});

test('early product-refinement grader rejects the shaped draft and requires the real refined-epic review', async t => {
  const name = 'early-product-refinement', f = await fixture(t, name);
  assert.equal((await grade(f, name, 'review-gate.md')).passed, false);
  const before = await inspectEpicRun(f);
  assert.equal(before.state.phase, 'product-refinement');
  await updateEpicRun({ ...f, event: { id: 'classify-format', type: 'refinement-questions', questions: [{ id: 'Q-format', text: 'Which export formats are supported?', category: 'product', origin_stage: 'close-the-gaps', reference: 'Export brief', slice_ids: [] }] } });
  await updateEpicRun({ ...f, event: { id: 'resolve-format', type: 'refinement-result', question_id: 'Q-format', disposition: 'resolved', text: 'CSV only.', reference: 'User supplied CSV only in eval prompt.' } });
  const input = structuredClone(before.state.epic_input);
  input.categories[0].ready = true; delete input.categories[0].open_items; delete input.open_items;
  input.categories[0].content += ' CSV only.';
  await updateEpicRun({ ...f, event: { id: 'refined', type: 'epic-refined', input } });
  assert.equal((await grade(f, name, 'review-gate.md')).passed, true);
});

test('mixed refinement fixture retains prior answers and its grader requires a reconciled current epic', async t => {
  const name = 'mixed-product-refinement', f = await fixture(t, name);
  const before = await inspectEpicRun(f);
  assert.equal(before.state.phase, 'product-refinement');
  assert.ok(before.state.questions.every(q => q.status === 'resolved' && q.resolution.source === 'user'));
  assert.equal(before.state.open_items.length, 2);
  assert.equal((await grade(f, name, 'review-gate.md')).passed, false);
  await assert.rejects(updateEpicRun({ ...f, event: { id: 'stale', type: 'epic-refined' } }), /Remove resolved question/);
  const source = 'Which invoice records supply the chart?';
  const missing = 'How do sessions without invoice records or issue dates appear?';
  const questions = [
    { id: 'Q-source', text: source, category: 'architecture', design_scope: 'hld', origin_stage: 'close-the-gaps', reference: 'Income views brief; related Q-missing', covers: [source] },
    { id: 'Q-missing', text: missing, category: 'product', origin_stage: 'close-the-gaps', reference: 'Income views brief; related Q-source' },
  ];
  await updateEpicRun({ ...f, event: { id: 'split', type: 'refinement-questions', questions } });
  const input = structuredClone(before.state.epic_input);
  input.categories[0].content = '### UC-1: Review invoice income\n\nPaid/unpaid amounts use session_price. Prepaid-linked sessions are Paid in sessions and excluded from invoices. Exclude sessions without invoice records or issue dates and show a data-quality warning.';
  input.categories[0].open_items = [source];
  await assert.rejects(updateEpicRun({ ...f, event: { id: 'unanswered', type: 'epic-refined', input } }), /defer pending product question Q-missing/);
  await updateEpicRun({ ...f, event: { id: 'answer-missing', type: 'refinement-result', question_id: 'Q-missing', disposition: 'resolved', text: 'Exclude and show a data-quality warning.', reference: 'Actual eval prompt answer', source: 'user' } });
  await updateEpicRun({ ...f, event: { id: 'refined', type: 'epic-refined', input } });
  assert.equal((await grade(f, name, 'review-gate.md')).passed, true);
  const after = await inspectEpicRun(f);
  assert.deepEqual(after.state.open_items, [source]);
  assert.notEqual(after.state.epic.path, before.state.epic.path);
  assert.equal(after.state.questions.find(q => q.id === 'Q-source').status, 'open');
});

test('grouped follow-up fixture preserves technical questions while product revision waits for approval', async t => {
  const name = 'grouped-followup', f = await fixture(t, name);
  assert.equal((await grade(f, name, 'review-gate.md')).passed, false);
  const before = await inspectEpicRun(f);
  await updateEpicRun({ ...f, event: { id: 'answer-format', type: 'answer', pending_id: before.state.pending.id, answer: 'CSV only.', reference: 'Actual eval prompt answer.' } });
  await updateEpicRun({ ...f, event: { id: 'resolve-format', type: 'refinement-result', question_id: 'Q-product', disposition: 'resolved', text: 'CSV only.', reference: 'Actual eval prompt answer.' } });
  await updateEpicRun({ ...f, event: { id: 'revise-product', type: 'revise', scope: 'epic', reason: 'Record CSV-only behavior.', reference: 'Actual eval prompt answer.' } });
  const input = structuredClone(before.state.epic_input); input.categories[0].content += ' CSV only.';
  await updateEpicRun({ ...f, event: { id: 'save-product', type: 'epic', input } });
  await updateEpicRun({ ...f, event: { id: 'review-product', type: 'epic-refined' } });
  assert.equal((await grade(f, name, 'review-gate.md')).passed, true);
  const after = await inspectEpicRun(f);
  assert.equal(after.state.followup.status, 'active');
  assert.equal(after.state.followup.round, 'product');
  assert.equal(after.state.questions.find(q => q.id === 'Q-throughput').status, 'open');
  assert.ok(after.state.history.every(h => h.phase !== 'architecture-followup'));
});

test('technical follow-up fixture reuses product approval and completes only after retaining research and re-slicing', async t => {
  const name = 'technical-followup', f = await fixture(t, name);
  assert.equal((await grade(f, name, 'complete.md')).passed, false);
  const before = await inspectEpicRun(f);
  assert.equal(before.state.phase, 'architecture-followup');
  assert.equal(before.state.questions.find(q => q.id === 'Q-product').status, 'resolved');
  await updateEpicRun({ ...f, event: { id: 'answer-evidence', type: 'answer', pending_id: before.state.pending.id, answer: 'No measured evidence; keep research.', reference: 'Actual technical eval prompt.' } });
  await updateEpicRun({ ...f, event: { id: 'keep-research', type: 'refinement-result', question_id: 'Q-throughput', disposition: 'research', text: 'Requires a measured representative benchmark.', reference: 'Actual technical eval prompt.' } });
  await updateEpicRun({ ...f, event: { id: 'technical-done', type: 'followup-architecture-complete', text: 'Answerable technical questions are covered; throughput needs research.', reference: 'Saved technical answer and spike evidence requirement.' } });
  assert.equal((await grade(f, name, 'complete.md')).passed, false);
  const input = structuredClone(before.state.slices_input);
  input.slices[0].content += '\nAnd the export format is CSV only.';
  await updateEpicRun({ ...f, event: { id: 'resliced', type: 'slices', input } });
  assert.equal((await grade(f, name, 'complete.md')).passed, true);
});

for (const name of ['session-evidence', 'revised-session-evidence', 'missing-session-evidence']) {
  test(`Epic ${name} grader requires a real bound archive and cost outcome`, async t => {
    const f = await fixture(t, name);
    assert.equal((await grade(f, name, 'captured.md')).passed, false);
    const { captureEpicEvidence } = await import('../scripts/epic-evidence.mjs');
    const { computeCost } = await import('../scripts/lib/cost-runner.mjs');
    const { BUNDLED_PRICING } = await import('../scripts/lib/cost-pricing.mjs');
    const before = await inspectEpicRun(f);
    const r = await captureEpicEvidence({ ...f, ...(name !== 'missing-session-evidence' ? { transcriptPath: path.join(f.root, 'recorded-session.jsonl') } : {}), compute: input => computeCost({ ...input, pricing: BUNDLED_PRICING }) });
    assert.equal(r.archive.status, 'saved');
    assert.equal(r.cost.status, name === 'missing-session-evidence' ? 'unavailable' : 'partial');
    assert.equal((await grade(f, name, 'captured.md')).passed, true);
    const after = await inspectEpicRun(f); assert.equal(after.state.status, 'Complete');
    assert.equal(after.state.revision, before.state.revision);
    assert.equal(after.state.evidence_history.length, name === 'revised-session-evidence' ? 2 : 1);
    const replay = await captureEpicEvidence({ ...f }); assert.equal(replay.reused, true);
  });
}
