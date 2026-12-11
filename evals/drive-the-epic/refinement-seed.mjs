import { applyBoundEpicEvent as updateEpicRun } from '../../scripts/test-support/bound-epic.mjs';
// Invoked only by guarded disposable fixtures.
import { writeFile } from 'node:fs/promises';
import { initEpicRun } from '../../scripts/epic-workflow.mjs';
const mode = process.argv[2];
const created = await initEpicRun({ root: process.cwd(), input: { title: 'Order exports', goal: 'Reconcile purchases', architecture: 'skip', sources: [{ id: 'brief', reference: 'Export brief', available: true, content: 'Customers export only their own orders. Export format needs a product decision. Throughput needs a measured benchmark; no measurements exist. No checked-out implementation repository is available.' }] } });
let n = 0;
const apply = event => updateEpicRun({ root: process.cwd(), run: created.run, event: { id: `seed-${++n}`, ...event } });
const epic = { version: 1, title: 'Order exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Customers export only their own orders.' }, { id: 5, assessed: true, ready: true, content: 'Given my orders\nWhen I export\nThen I receive only my orders.' }] };
await apply({ type: 'intake' });
if (mode === 'early-product-refinement') {
  epic.categories[0].ready = false;
  epic.categories[0].open_items = ['Which export formats are supported?'];
  epic.open_items = ['Which export formats are supported?'];
  await apply({ type: 'epic', input: epic });
} else {
  await apply({ type: 'epic', input: epic });
  const review = await apply({ type: 'epic-refined' });
  await apply({ type: 'accept', pending_id: review.state.pending.id, reference: 'User accepted original export scope; later slicing may identify detail gaps.' });
  const questions = [
    { id: 'Q-product', text: 'Which export formats are supported?', category: 'product', origin_stage: 'slice-the-epic', reference: 'Export brief', slice_ids: ['S-1'] },
    { id: 'Q-throughput', text: 'What throughput can the export path sustain?', category: 'architecture', design_scope: 'hld', origin_stage: 'slice-the-epic', reference: 'Export brief benchmark limitation', slice_ids: ['S-2'] },
  ];
  const r = await apply({ type: 'slices', input: { version: 1, title: 'Order exports', approach: 'Functional', rationale: 'Export before measurement.', questions, slices: [
    { id: 'S-1', kind: 'story', title: 'Export own orders', summary: 'Export only own orders.', content: 'Given my orders\nWhen I export\nThen I receive only my orders. Export format remains a product decision.', hard: [], parallel: { suitability: 'sequential', reason: 'Supplies the measured path.' } },
    { id: 'S-2', kind: 'spike', title: 'Measure throughput', summary: 'Establish measured throughput.', content: 'Measure representative throughput and retain benchmark evidence; no measurements are currently available.', hard: ['S-1'], reasons: { 'S-1': 'Needs the export path.' }, parallel: { suitability: 'sequential', reason: 'Requires the export path.' } },
  ] } });
  await apply({ type: 'followup-choice', pending_id: r.state.pending.id, review: true, reference: 'User chose grouped review.' });
  await apply({ type: 'question', question_id: 'Q-product', question: 'Which export formats are supported?', options: ['CSV only (Recommended)', 'CSV and Excel', 'Defer'] });
}
if (mode === 'technical-followup') {
  const { inspectEpicRun } = await import('../../scripts/epic-workflow.mjs');
  const { state } = await inspectEpicRun({ root: process.cwd(), run: created.run });
  await apply({ type: 'answer', pending_id: state.pending.id, answer: 'CSV only.', reference: 'Prior user product answer.' });
  await apply({ type: 'refinement-result', question_id: 'Q-product', disposition: 'resolved', text: 'CSV only.', reference: 'Prior user product answer.' });
  await apply({ type: 'revise', scope: 'epic', reason: 'Record CSV-only requirement.', reference: 'Prior user product answer.' });
  epic.categories[0].content += ' Export format: CSV only.';
  await apply({ type: 'epic', input: epic });
  const review = await apply({ type: 'epic-refined' });
  await apply({ type: 'accept', pending_id: review.state.pending.id, reference: 'Prior user approved the revised CSV-only epic.' });
  await apply({ type: 'followup-product-complete', text: 'Product format resolved and epic reviewed.', reference: 'Saved product decisions and epic acceptance.' });
  await apply({ type: 'question', question_id: 'Q-throughput', question: 'Is representative throughput evidence available?', options: ['Measured evidence available', 'No measurements; keep research'] });
}
await writeFile('run-location.txt', created.directory);
