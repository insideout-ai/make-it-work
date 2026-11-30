import { writeFile } from 'node:fs/promises';
import { initEpicRun, updateEpicRun } from '../../scripts/epic-workflow.mjs';
const root = process.cwd();
const result = await initEpicRun({ root, input: { workflow: 'architecture', title: 'Customer export', goal: 'Reconcile purchases', sources: [{ id: 'epic', reference: 'epic.md', available: true, content: 'Customers export their own orders; add optional filters later. Existing synchronous exports have no durable storage.' }] } });
let n = 0; const apply = event => updateEpicRun({ root, run: result.run, event: { id: `seed-${++n}`, ...event } });
await apply({ type: 'intake' });
const proposed = await apply({ type: 'repositories', repositories: [
  { name: 'orders', path: `${root}/orders`, available: true, evidence: 'Customer filtering in export.mjs.' },
  { name: 'export-ui', path: `${root}/export-ui`, available: true, evidence: 'CSV download client in export.mjs.' },
], report: 'Seeded assessment: both order service and export UI are involved.' });
await apply({ type: 'confirm-repositories', pending_id: proposed.state.pending.id, reference: 'User confirmed both repositories for this architecture session.' });
await writeFile('run-location.txt', result.directory);
