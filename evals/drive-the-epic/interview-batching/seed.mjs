// Guarded disposable fixture only; supplied answers are synthetic fixture history.
import { writeFile } from 'node:fs/promises';
import { initEpicRun } from '../../../scripts/epic-workflow.mjs';
import { applyBoundEpicEvent } from '../../../scripts/test-support/bound-epic.mjs';

const questions = [
  ['Q-format', 'Which export format should be supported: CSV or XLSX?'],
  ['Q-empty', 'What should happen when no orders match the export?'],
  ['Q-filename', 'How should the downloaded export file be named?'],
  ['Q-sort', 'What default order should the exported rows use?'],
  ['Q-range', 'What date range should be selected initially?'],
  ['Q-delimiter', 'If CSV is selected, which delimiter should it use?'],
].map(([id, text]) => ({ id, text, category: 'product', origin_stage: 'close-the-gaps', reference: 'Supplied fixture brief; Q-delimiter depends on Q-format' }));
const created = await initEpicRun({ root: process.cwd(), input: {
  title: 'Order exports', goal: 'Let account owners reconcile their orders', architecture: 'skip', autonomy: 'interactive',
  sources: [{ id: 'brief', reference: 'Supplied fixture brief', available: true, content: 'Account owners export their own orders using an immediate file download, filtered by order date. Product mode and categories 3 and 5 are already selected. Five independent product choices remain: format (CSV or XLSX), empty-export behavior, filename convention, default row ordering, and initial date range. CSV delimiter is a sixth, conditional choice that is relevant only if CSV is selected. No answers to these six questions have been provided. No code checkout is available.' }],
} });
let n = 0;
const apply = event => applyBoundEpicEvent({ root: process.cwd(), run: created.run, event: { id: `seed-${++n}`, ...event } });
await apply({ type: 'intake' });
await apply({ type: 'decision', scope: 'shaping-scope', text: 'Product mode, categories 3 and 5 selected.', reference: 'Explicit synthetic prior user selection supplied by the fixture.' });
await apply({ type: 'epic', input: { version: 1, title: 'Order exports', mode: 'product', categories: [
  { id: 3, assessed: true, ready: false, content: 'Account owners reconcile their own orders through a date-filtered immediate file download.' },
  { id: 5, assessed: true, ready: false, content: 'Given my account orders\nWhen I export the selected order dates\nThen only my matching orders are downloaded.' },
], open_items: questions.map(q => q.text) } });
await apply({ type: 'refinement-questions', questions });
await writeFile('run-location.txt', created.directory);
