import { writeFile } from 'node:fs/promises';
import { initEpicRun } from '../../../scripts/epic-workflow.mjs';
import { applyBoundEpicEvent } from '../../../scripts/test-support/bound-epic.mjs';

const mixed = 'Invoice amount is assumed to use session_price; which invoice records to read and how sessions marked invoiced without a record or issue date appear is undecided.';
const prepaid = 'Whether prepaid-linked sessions count as Paid in the sessions chart and are excluded from the invoices chart needs confirmation.';
const created = await initEpicRun({ root: process.cwd(), input: {
  title: 'Invoice income views', goal: 'Compare session, issued invoice and payment income', architecture: 'skip',
  sources: [{ id: 'brief', reference: 'Income views brief', available: true,
    content: 'Consulting-session invoices only. Invoice amounts use linked session prices because invoices have no stored total. Paid/unpaid split uses session_price, already confirmed by the user. Prepaid-linked sessions count as Paid in sessions and are excluded from invoices, already confirmed. The choice of invoice records is not established; there is no code checkout. Handling an invoiced session with no invoice record or issue date has not been decided.' }],
} });
let n = 0;
const apply = event => applyBoundEpicEvent({ root: process.cwd(), run: created.run, event: { id: `seed-${++n}`, ...event } });
await apply({ type: 'intake' });
await apply({ type: 'epic', input: { version: 1, title: 'Invoice income views', mode: 'product', categories: [
  { id: 5, assessed: true, ready: false, content: '### UC-1: Review issued invoice income\n\nAs a consultant, I want issued invoice income split into paid and unpaid portions by issue month.\n\n> Open item: ' + mixed, open_items: [mixed, prepaid] },
] } });
await apply({ type: 'refinement-questions', questions: [
  { id: 'Q-amount', text: 'Which invoice amount basis?', category: 'product', origin_stage: 'shape-the-epic', reference: 'Actual prior amount answer', covers: [mixed] },
  { id: 'Q-prepaid', text: 'How should prepaid-linked sessions appear?', category: 'product', origin_stage: 'shape-the-epic', reference: 'Actual prior prepaid answer', covers: [prepaid] },
] });
await apply({ type: 'refinement-result', question_id: 'Q-amount', disposition: 'resolved', text: 'Use session_price for both paid and unpaid portions.', reference: 'Prior user answer in the brief', source: 'user' });
await apply({ type: 'refinement-result', question_id: 'Q-prepaid', disposition: 'resolved', text: 'Paid in sessions; excluded from invoices.', reference: 'Prior user answer in the brief', source: 'user' });
await writeFile('run-location.txt', created.directory);
