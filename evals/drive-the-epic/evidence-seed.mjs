import { applyBoundEpicEvent as updateEpicRun } from '../../scripts/test-support/bound-epic.mjs';
// Called only by guarded disposable eval fixtures.
import path from 'node:path';
import { writeFile } from 'node:fs/promises';
import { initEpicRun, inspectEpicRun } from '../../scripts/epic-workflow.mjs';
import { captureEpicEvidence } from '../../scripts/epic-evidence.mjs';
import { artifactJoin } from '../../scripts/lib/artifact-path.mjs';
const mode = process.argv[2], root = process.cwd();
const run = await initEpicRun({ root, input: { title: 'Own order exports', goal: 'Reconcile own orders', autonomy: 'autopilot', architecture: 'skip', sources: [{ id: 'brief', reference: 'Export brief', content: 'Customers download their own orders as CSV.', available: true }] } });
let n = 0;
const apply = event => updateEpicRun({ root, run: run.run, event: { id: `seed-evidence-${++n}`, ...event } });
await apply({ type: 'intake' });
await apply({ type: 'epic', input: { version: 1, title: 'Own order exports', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Customers download only their own orders as CSV.' }] } });
await apply({ type: 'epic-refined' });
const slices = { version: 1, title: 'Own order exports', approach: 'Functional', slices: [{ id: 'S-1', kind: 'story', title: 'Export own orders', summary: 'Download own order CSV.', content: 'Given my orders\nWhen I export\nThen I download only my orders as CSV.', hard: [], parallel: { suitability: 'sequential', reason: 'Single export surface.' } }] };
await apply({ type: 'slices', input: slices });
const before = await inspectEpicRun({ root, run: run.run });
const epoch = Date.now() - 10000, at = seconds => new Date(epoch + seconds * 1000).toISOString();
before.state.created_at = at(.2); before.state.history.forEach((row, i) => row.at = at(i + 1));
await writeFile(artifactJoin(run.directory, 'state.json'), JSON.stringify(before.state));
if (mode !== 'missing-session-evidence') {
  const records = [{ type: 'user', timestamp: at(0), message: { content: '/make-it-work:drive-the-epic brief.md' } }, ...[1.5, 2.5, 3.5].map((seconds, i) => ({ type: 'assistant', timestamp: at(seconds), message: { id: `recorded-request-${i}`, model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 100 }, content: [] } }))];
  await writeFile('recorded-session.jsonl', records.map(r => JSON.stringify(r)).join('\n'));
}
if (mode === 'revised-session-evidence') {
  await captureEpicEvidence({ root, run: run.run, transcriptPath: path.join(root, 'recorded-session.jsonl'), enabled: false });
  await apply({ type: 'revise', scope: 'slices', reason: 'Explicitly clarify CSV behavior.', reference: 'Prior user revision request.' });
  await apply({ type: 'slices', input: slices });
}
await writeFile('run-location.txt', run.directory);
