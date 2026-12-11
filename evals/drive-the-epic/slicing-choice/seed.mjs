// Legacy stage fixture isolates the generic question/answer lifecycle from later quality gates.
import { initLegacyEpicRun } from '../../../scripts/test-support/legacy-epic.mjs';
import { updateEpicRun } from '../../../scripts/epic-workflow.mjs';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
const created = await initLegacyEpicRun({ root, input: { title: 'Order exports', goal: 'Reconcile purchases', autonomy: 'interactive', architecture: 'skip',
  sources: [{ id: 'brief', reference: 'Completed user interview', available: true, content: 'Customers export only their own orders as CSV with order_id,date,amount columns, headers for empty exports, and optional inclusive start/end dates. Product mode, focus What & Why and Use cases & requirements. Architecture explicitly skipped; no design documents are available. No slicing approach selected.' }] } });
let next = 0;
const apply = event => updateEpicRun({ root, run: created.run, event: { id: `seed-${++next}`, ...event } });
await apply({ type: 'intake' });
const epic = await apply({ type: 'epic', input: { version: 1, title: 'Order exports', mode: 'product', categories: [
  { id: 3, assessed: true, ready: true, content: 'Customers reconcile purchases with their own order exports.' },
  { id: 5, assessed: true, ready: true, content: 'Given a signed-in customer, when they export orders, then CSV contains only their orders with order_id,date,amount columns. Empty exports contain headers. Optional inclusive start/end dates restrict the export.' },
] } });
await apply({ type: 'accept', pending_id: epic.state.pending.id, reference: 'User accepted the complete epic in the completed interview.' });
await writeFile('run-location.txt', path.relative(root, created.directory));
