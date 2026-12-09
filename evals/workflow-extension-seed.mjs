import { initLegacyEpicRun as initEpicRun } from '../scripts/test-support/legacy-epic.mjs';
// Called only from guarded disposable eval fixtures.
import { writeFile } from 'node:fs/promises';
import { updateEpicRun } from '../scripts/epic-workflow.mjs';
const mode = process.argv[2];
const brief = 'Customer-isolated synchronous CSV exports with header-only empty results; add optional date filtering while preserving unfiltered requests.';
await writeFile('epic.md', brief);
await writeFile('architecture-notes.md', `# Export architecture\nThe order service owns CSV generation. Exports remain synchronous and unpersisted. No historical migration is required. Existing unfiltered clients remain supported.\n\n## AP-1: Basic export\nState: customers download only their own records. Transition: existing reads remain supported. Progression evidence: customer isolation and header-only empty results verified.\n\n## AP-2: Filtered export\nState: optional date filters narrow exports. Requires AP-1's export contract. Transition: unfiltered requests keep their original behavior. Progression evidence: verify old clients and inclusive boundaries.\n`);
if (mode === 'delivery-phase-coverage') process.exit(0);
const architecture = mode === 'document-answer-reuse';
const created = await initEpicRun({ root: process.cwd(), input: { title: 'Customer exports', goal: 'Reconcile orders', architecture: architecture ? 'include' : 'skip', ...(architecture ? { workflow: 'architecture' } : {}), sources: [{ id: 'epic', reference: 'epic.md', available: true, content: brief }] } });
let n = 0;
const apply = event => updateEpicRun({ root: process.cwd(), run: created.run, event: { id: `seed-${++n}`, ...event } });
await apply({ type: 'intake' });
if (architecture) {
  const r = await apply({ type: 'repositories', repositories: [], report: 'No checked-out repositories. Use provided design evidence with this limitation.' });
  await apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'User confirms no available checkouts for this session.' });
  const q = await apply({ type: 'question', site: 'supporting-documents', question: 'Any supporting documents?' });
  await apply({ type: 'answer', pending_id: q.state.pending.id, answer: 'Use architecture-notes.md.', reference: 'User supplied architecture-notes.md.' });
} else {
  const e = await apply({ type: 'epic', input: { version: 1, title: 'Customer exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: brief }] } });
  await apply({ type: 'accept', pending_id: e.state.pending.id, reference: 'User accepted Epic.' });
  const spike = (id, title, content) => ({ id, kind: 'spike', title, summary: title, content, hard: [], parallel: { suitability: 'unassessed', reason: 'Evidence gathering is pending.' } });
  const s = await apply({ type: 'slices', input: { version: 1, title: 'Customer exports', approach: 'Functional', slices: [spike('S-1', 'Decide historical migration', 'Determine whether existing records require migration; evidence: explicit scope decision.'), spike('S-2', 'Benchmark export throughput', 'Measure throughput on representative data; completion evidence: benchmark results and production-readiness decision.')] } });
  await apply({ type: 'spike-resolution-choice', pending_id: s.state.pending.id, resolve: true, reference: 'User accepted focused spike Q&A.' });
  await apply({ type: 'question', question: 'Must historical records be migrated?', scope: ['S-1'] });
}
await writeFile('run-location.txt', created.directory);
