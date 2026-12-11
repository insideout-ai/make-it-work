import { initLegacyEpicRun as initEpicRun } from './test-support/legacy-epic.mjs';
import assert from 'node:assert/strict';
import { artifactJoin } from './lib/artifact-path.mjs';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { DETAIL_SECTIONS, validateDetails, renderDetails, writeDetails } from './epic-details.mjs';
import { HLD_SECTIONS } from './epic-architecture.mjs';
import { updateEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { normalizeEntry } from './decision-log.mjs';

const repositories = [{ name: 'garden-ui', path: '/workspace/garden-ui', available: true, evidence: 'Map component and print stylesheet.' }];
const hld = () => ({ version: 1, title: 'Garden maps', epic_reference: 'Garden brief', repositories,
  sections: Object.fromEntries(HLD_SECTIONS.map(([id]) => [id, { applicable: true, content: 'Use the existing browser map and print stylesheet; no server changes.' }])),
  phases: ['AP-1', 'AP-2'].map((id, i) => ({ id, title: i ? 'Labels' : 'Map export', state: i ? 'Optional labels print.' : 'Print the current map.', changes: 'Extend browser behavior.', contracts: 'Browser component only.', transition: 'Existing map remains usable.', evidence: 'Verify print preview.' })), decisions: [], open_items: [] });
const detail = (extra = {}) => ({ version: 1, title: 'Printable garden map', hld_reference: 'Accepted architecture', repositories: ['garden-ui'], phase_ids: ['AP-1', 'AP-2'],
  sections: Object.fromEntries(DETAIL_SECTIONS.map(id => [id, ['data', 'security', 'operations'].includes(id) ? { applicable: false, reason: 'No change to storage, trust boundaries or deployment.' } : { applicable: true, content: id === 'interfaces' ? 'Fit the garden to the printable area.' : 'Preserve existing map behavior.' }])),
  decisions: [{ id: 'LD-1', topic: 'Print extent', decision: 'Fit the garden to the page.', rationale: 'Avoid losing beds.', status: 'Confirmed', source: 'user', reference: 'User selected fit-to-page.' }],
  open_items: [], documents: [{ id: 'garden-vocabulary', kind: 'glossary', title: 'Garden vocabulary', repository: 'garden-ui', content: '**Bed**: a marked growing area.' }], questions: [], ...extra });
const uncertain = () => {
  const input = detail(); input.sections.interfaces.content += ' Highlight clipped beds (⚠️ LD-2).';
  input.open_items = [{ id: 'LD-2', question: 'How should clipped beds be highlighted?', proposal: 'Show a warning in preview.', blocking: true, phases: ['AP-1'], sections: ['interfaces'] }];
  input.decisions.push({ id: 'LD-2', topic: 'Clipping', decision: 'Propose preview warnings.', rationale: 'Avoid accidental omissions.', status: 'Proposed', source: 'automatic', reference: 'Evidence is incomplete.' });
  return input;
};
const backlog = () => ({ version: 1, title: 'Garden map', slices: [
  ['S-1', 'AP-1', ['interfaces'], []], ['S-2', 'AP-2', ['domain'], []], ['S-3', 'AP-2', ['domain'], ['S-1']], ['S-4', 'AP-1', ['domain'], []],
].map(([id, phase, sections, hard]) => ({ id, title: id, summary: 'Preserve map behavior.', content: 'Given a garden map\nWhen I view it\nThen the established map behavior is preserved. Clipping behavior remains an open design question, outside these criteria.', architecture_phases: [phase], lld_sections: sections, hard,
  reasons: Object.fromEntries(hard.map(id => [id, 'Requires the print preview surface.'])), parallel: { suitability: 'unassessed', reason: 'Shared component changes have not been assessed.' } })) });
async function fixture(t, extra = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-details-')); t.after(() => rm(root, { recursive: true, force: true }));
  const f = await initEpicRun({ root, input: { title: 'Garden map', goal: 'Print the map', architecture: 'include', sources: [{ id: 'brief', reference: 'brief.md', available: true, content: 'Print the garden map in the browser.' }], ...extra } });
  let id = 0;
  return { ...f, root, apply: e => updateEpicRun({ root, run: f.run, event: { id: `d-${++id}`, ...e } }), show: () => inspectEpicRun({ root, run: f.run }) };
}
async function architecture(f) {
  await f.apply({ type: 'intake' });
  let r = await f.apply({ type: 'epic', input: { version: 1, title: 'Garden map', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Print the browser map.' }] } });
  if (r.state.pending) await f.apply({ type: 'accept', pending_id: r.state.pending.id, reference: 'Accepted Epic.' });
  r = await f.apply({ type: 'repositories', repositories, report: 'repository assessment' });
  if (r.state.pending) await f.apply({ type: 'confirm-repositories', pending_id: r.state.pending.id, reference: 'Confirmed scope.' });
  if (r.state.autonomy === 'autopilot') await f.apply({ type: 'supporting-documents', text: 'The HLD and browser stylesheet are available.' });
  else {
    r = await f.apply({ type: 'question', site: 'supporting-documents', question: 'Any additional designs?' });
    await f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Use the supplied architecture.', reference: 'User answer.' });
  }
  r = await f.apply({ type: 'architecture', input: hld() });
  if (r.state.pending) await f.apply({ type: 'accept-architecture', pending_id: r.state.pending.id, reference: 'Accepted HLD.' });
  return f.apply({ type: 'architecture-ready' });
}
async function saveAccepted(f, input = detail()) {
  const r = await f.apply({ type: 'lld', complete: true, input });
  if (r.state.pending) await f.apply({ type: 'accept-lld', pending_id: r.state.pending.id, reference: 'Accepted detailed design with recorded items.' });
  return f.apply({ type: 'lld-ready' });
}

test('frontend details stay stack-specific and versioned sets have working bidirectional links', async t => {
  const f = await fixture(t); const first = await writeDetails(f.directory, detail()); const next = await writeDetails(f.directory, detail());
  assert.notEqual(first.files[0], next.files[0]);
  for (const file of first.files) {
    const content = await readFile(file, 'utf8');
    for (const [, link] of content.matchAll(/\]\(<([^>]+)>\)/g)) await readFile(path.join(f.directory, link));
    assert.doesNotMatch(content, /Outbox|JWT|exchange|CREATE TABLE/);
  }
  assert.match(renderDetails(detail()), /No change to storage/);
  assert.deepEqual((await readdir(f.root)).filter(n => n !== 'make-it-work'), []);
});

test('validator rejects invented confirmations, unmarked uncertainty, invalid ownership and unsafe document IDs', () => {
  const bad = uncertain(); bad.decisions[1].status = 'Confirmed'; assert.throws(() => validateDetails(bad), /Confirmed/);
  const marker = uncertain(); marker.sections.interfaces.content = 'All settled.'; assert.throws(() => validateDetails(marker), /Mark/);
  const unsafe = detail(); unsafe.documents[0].id = '../escape'; assert.throws(() => validateDetails(unsafe), /safe slugs/);
  const ownership = detail({ repositories: ['ui', 'library'] }); delete ownership.documents[0].repository; assert.throws(() => validateDetails(ownership), /ownership/);
  const proposed = uncertain(); proposed.open_items = []; assert.throws(() => validateDetails(proposed), /Unconfirmed/);
  const missing = detail(); delete missing.sections.operations; assert.throws(() => validateDetails(missing), /applicability/); validateDetails(missing, { draft: true });
});

test('interactive choice, partial answers and drafts resume without bypassing full-design review', async t => {
  const f = await fixture(t); let r = await architecture(f); assert.equal(r.state.phase, 'lld-choice');
  await assert.rejects(f.apply({ type: 'answer', pending_id: r.state.pending.id, answer: 'Include', reference: 'chat' }), /matching acceptance/);
  r = await f.apply({ type: 'lld-choice', pending_id: r.state.pending.id, include: true, reference: 'Include details.' });
  const draft = detail({ sections: { scope: { applicable: true, content: 'Browser-only map printing.' } }, questions: [{ id: 'Q1', decision_id: 'LD-1', question: 'Print extent?', status: 'answered', answer: 'Fit to page; clipping deferred.', reference: 'User answer.' }] });
  const event = { id: 'draft-once', type: 'lld', complete: false, input: draft };
  r = await f.apply(event); const files = await readdir(f.directory);
  assert.deepEqual((await f.apply(event)).state, r.state); assert.deepEqual(await readdir(f.directory), files);
  assert.equal(r.state.pending, null); assert.equal((await f.show()).state.lld_input.questions[0].id, 'Q1');
  r = await f.apply({ type: 'question', question: 'Q2 / LD-2: how should clipped beds appear?' }); const saved = r.state.pending;
  await f.apply({ type: 'stop', reason: 'Session ended.' }); r = await f.apply({ type: 'resume' }); assert.deepEqual(r.state.pending, saved);
  await f.apply({ type: 'answer', pending_id: saved.id, answer: 'Defer this.', reference: 'User answer.' });
  await assert.rejects(f.apply({ type: 'lld-ready' }), /complete current/);
  r = await f.apply({ type: 'lld', complete: true, input: uncertain() }); assert.equal(r.state.phase, 'lld-review');
  await assert.rejects(f.apply({ type: 'slices', input: backlog() }), /pending input/);
  await assert.rejects(f.apply({ type: 'accept-lld', pending_id: 'old', reference: 'chat' }), /matching/);
  await f.apply({ type: 'accept-lld', pending_id: r.state.pending.id, reference: 'Accept with open clipping decision.' });
  r = await f.apply({ type: 'lld-ready' }); assert.equal(r.state.phase, 'slice');
  const invalid = backlog(); delete invalid.slices[0].lld_sections; await assert.rejects(f.apply({ type: 'slices', input: invalid }), /sections/);
  r = await f.apply({ type: 'slices', input: backlog() });
  assert.deepEqual(r.state.slices.map(s => s.preparation), ['Needs refinement', 'Prepared', 'Needs refinement', 'Prepared']);
  assert.match(r.state.slices[2].open_items.join(' '), /LD-2/);
  for (const file of [r.state.overview, ...r.state.slices.map(s => s.artifact)]) assert.match(await readFile(path.join(f.directory, file.path), 'utf8'), new RegExp(r.state.lld.path.replaceAll('.', '\\.')));
  assert.deepEqual((await f.show()).problems, []);
  const html = await readFile(artifactJoin(f.directory, 'dashboard.html'), 'utf8'); assert.match(html, /Complete detailed design accepted/); assert.match(html, /design-the-details/); assert.match(html, /garden-vocabulary/);
});

test('new Autopilot includes details, supports automatic decision logging, and retains proposals', async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); let r = await architecture(f); assert.equal(r.state.phase, 'lld');
  const entry = { phase: 'Details', site: 'clipping', kind: 'open_text', chosen: 'Propose preview warnings', rationale: 'Needs user confirmation.' };
  assert.deepEqual(normalizeEntry(entry, 'design-the-details'), entry);
  await f.apply({ type: 'decision', source: 'automatic', stage: 'design-the-details', text: 'Propose warnings.', auto_resolution: entry });
  r = await saveAccepted(f, uncertain()); assert.equal(r.state.phase, 'slice');
  assert.ok(r.state.decisions.some(d => /no human approval/.test(d.text)));
  await assert.rejects(f.apply({ type: 'publication', text: 'Publish', reference: 'chat' }), /local deliverables|stays local/);
  r = await f.apply({ type: 'slices', input: backlog() }); assert.equal(r.state.slices[0].preparation, 'Needs refinement');
  assert.equal(r.state.lld_input.decisions[1].status, 'Proposed');
  assert.ok(!(await readdir(f.directory)).includes('decisions.jsonl'));
});

test('choice skip and explicit flags avoid new waits and conflicting init fails', async t => {
  const f = await fixture(t); let r = await architecture(f); r = await f.apply({ type: 'lld-choice', pending_id: r.state.pending.id, include: false, reference: 'Skip detail.' }); assert.equal(r.state.phase, 'slice');
  const skip = await fixture(t, { lld: 'skip' }); assert.equal((await architecture(skip)).state.phase, 'slice');
  const explicit = await fixture(t, { architecture: undefined, lld: 'include' }); assert.equal(explicit.state.architecture_mode, 'include');
  await assert.rejects(fixture(t, { architecture: 'skip', lld: 'include' }), /LLD inclusion/);
  await assert.rejects(fixture(t, { workflow: 'architecture', lld: 'include' }), /LLD inclusion/);
});

test('legacy run without LLD fields keeps its route until explicit opt-in', async t => {
  const f = await fixture(t); const file = artifactJoin(f.directory, 'state.json');
  const legacy = (await f.show()).state; for (const key of Object.keys(legacy)) if (key.startsWith('lld')) delete legacy[key]; await writeFile(file, JSON.stringify(legacy));
  assert.equal((await architecture(f)).state.phase, 'slice');
  let r = await f.apply({ type: 'slices', input: backlog() }); const ids = r.state.slices.map(s => s.id);
  r = await f.apply({ type: 'revise', scope: 'lld', reason: 'Add detailed design.', reference: 'Explicit request.' }); assert.equal(r.state.phase, 'lld');
  await saveAccepted(f); r = await f.apply({ type: 'slices', input: backlog() }); assert.deepEqual(r.state.slices.map(s => s.id), ids);
});

test('supporting artifact drift blocks progress and explicit revision preserves HLD and old artifacts', async t => {
  const f = await fixture(t, { lld: 'include', autonomy: 'autopilot' }); await architecture(f); await saveAccepted(f); let r = await f.apply({ type: 'slices', input: backlog() });
  const acceptedHld = r.state.architecture_accepted_hash, oldLld = r.state.lld.path;
  await writeFile(path.join(f.directory, r.state.lld_documents[0].path), 'External edit');
  assert.match((await f.show()).problems.join(' '), /Changed artifact/);
  await assert.rejects(f.apply({ type: 'decision', text: 'Continue', source: 'automatic' }), /Changed artifact/);
  r = await f.apply({ type: 'revise', scope: 'lld', reason: 'Reconcile external changes.', reference: 'User request.' });
  assert.equal(r.state.architecture_accepted_hash, acceptedHld); assert.equal(r.state.lld_stale, true);
  r = await saveAccepted(f); assert.notEqual(r.state.lld.path, oldLld); await readFile(path.join(f.directory, oldLld));
  assert.deepEqual((await f.show()).problems, []);
});

for (const scope of ['epic', 'architecture', 'repositories']) test(`${scope} revision invalidates dependent LLD acceptance`, async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); await architecture(f); await saveAccepted(f); await f.apply({ type: 'slices', input: backlog() });
  const r = await f.apply({ type: 'revise', scope, reason: 'Changed upstream design.', reference: 'User request.' });
  assert.equal(r.state.lld_stale, true); assert.equal(r.state.lld_accepted_hash, null); assert.ok(r.state.slices.every(s => s.preparation === 'Needs revision'));
  await assert.rejects(f.apply({ type: 'lld-ready' }), /complete current/);
});

test('slice-only revision retains accepted details and rejects edits to unaffected slices', async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); await architecture(f); await saveAccepted(f); let r = await f.apply({ type: 'slices', input: backlog() }); const hash = r.state.lld_accepted_hash;
  r = await f.apply({ type: 'revise', scope: ['S-2'], reason: 'Clarify labels.', reference: 'User request.' }); assert.equal(r.state.lld_accepted_hash, hash); assert.equal(r.state.phase, 'slice');
  const changed = backlog(); changed.slices[0].content += 'Unrelated change.'; await assert.rejects(f.apply({ type: 'slices', input: changed }), /outside the revision scope/);
  const good = backlog(); good.slices[1].content += '\nAnd labels remain readable.'; await f.apply({ type: 'slices', input: good });
});

test('active spike Q&A returns through reviewed details before re-slicing', async t => {
  const f = await fixture(t, { lld: 'include' }); await architecture(f); await saveAccepted(f); const input = backlog(); input.slices[1].kind = 'spike';
  let r = await f.apply({ type: 'slices', input }); r = await f.apply({ type: 'spike-resolution-choice', pending_id: r.state.pending.id, resolve: true, reference: 'Resolve clipping.' });
  r = await f.apply({ type: 'revise', scope: 'lld', reason: 'Record the spike answer.', reference: 'User answer.' }); assert.equal(r.state.spike_resolution.status, 'active');
  r = await saveAccepted(f); assert.equal(r.state.phase, 'spike-resolution');
  r = await f.apply({ type: 'spike-resolution-complete', text: 'Shared design clarified.', reference: 'Detailed-design answer.' }); assert.equal(r.state.phase, 'slice');
  r = await f.apply({ type: 'slices', input }); assert.equal(r.state.status, 'Complete'); assert.equal(r.state.spike_resolution.status, 'complete');
});

test('backend design can document real persistence and service contracts without borrowing a frontend topology', async t => {
  const f = await fixture(t);
  const input = detail({ repositories: ['weather-api'], documents: [
    { id: 'weather-context', kind: 'context', title: 'Weather API context', repository: 'weather-api', content: 'Owns station readings; does not own station identity.' },
    { id: 'reading-compatibility', kind: 'adr', title: 'Preserve existing reading clients', content: 'LD-1: Keep temperatureC required; make stationLabel optional. Existing clients continue to work.' },
    { id: 'reading-flow', kind: 'diagram', title: 'Reading flow', content: '```mermaid\nflowchart LR\n  Client --> API --> Readings\n```\nThe API validates readings before saving.' },
  ] });
  input.sections.data = { applicable: true, content: 'Existing SQLite readings table: keep station_id and temperature_c, add nullable station_label. Existing rows keep NULL. A migration must preserve historical measurements.' };
  input.sections.interfaces = { applicable: true, content: 'POST /readings requires stationId and temperatureC; stationLabel is optional. Reject missing stationId. Existing clients may omit stationLabel.' };
  input.sections.security = { applicable: true, content: 'Reuse the verified station credential check; adding a label must not change station ownership checks.' };
  input.decisions[0] = { id: 'LD-1', topic: 'Compatibility', decision: 'Make stationLabel optional.', rationale: 'Preserve existing clients.', status: 'Confirmed', source: 'user', reference: 'User accepted the compatibility requirement.' };
  const out = await writeDetails(f.directory, input); const saved = await readFile(out.files[0], 'utf8');
  assert.match(saved, /SQLite/); assert.match(saved, /POST \/readings/); assert.doesNotMatch(saved, /JWT|Outbox|broker|domain \/ application/);
  for (const file of out.files) for (const [, link] of (await readFile(file, 'utf8')).matchAll(/\]\(<([^>]+)>\)/g)) await readFile(path.join(f.directory, link));
});

test('question dependencies survive draft serialization and invalid graphs cannot be saved', () => {
  const input = { ...uncertain(), questions: [
    { id: 'Q1', decision_id: 'LD-1', question: 'Print extent?', status: 'answered', answer: 'Fit page.', reference: 'User answer.' },
    { id: 'Q2', decision_id: 'LD-2', question: 'Label clipping?', status: 'deferred', depends_on: ['Q1'] },
  ] };
  validateDetails(input); assert.deepEqual(JSON.parse(JSON.stringify(input)).questions[1].depends_on, ['Q1']);
  input.questions[0].depends_on = ['Q2']; assert.throws(() => validateDetails(input), /cycle/);
  input.questions[0].depends_on = ['Q3']; assert.throws(() => validateDetails(input), /Unknown question/);
});

test('resolving an LLD blocker removes derived blockers from slices and hard dependents on re-slicing', async t => {
  const f = await fixture(t, { autonomy: 'autopilot' }); await architecture(f); await saveAccepted(f, uncertain());
  let r = await f.apply({ type: 'slices', input: backlog() }); assert.equal(r.state.slices[2].preparation, 'Needs refinement');
  await f.apply({ type: 'revise', scope: 'lld', reason: 'User resolved clipping behavior.', reference: 'User answer.' });
  const settled = detail(); settled.decisions.push({ id: 'LD-2', topic: 'Clipping', decision: 'Use preview warnings.', rationale: 'Expose clipped beds.', status: 'Confirmed', source: 'user', reference: 'User selected warnings.' });
  await saveAccepted(f, settled); r = await f.apply({ type: 'slices', input: backlog() });
  assert.ok(r.state.slices.every(s => s.preparation === 'Prepared'));
  assert.ok(r.state.slices.every(s => !s.open_items.length));
  const missing = detail({ questions: [{ id: 'Q2', decision_id: 'LD-2', question: 'How to handle clipping?', status: 'deferred' }] });
  assert.throws(() => validateDetails(missing), /Unresolved questions/);
});
