import assert from 'node:assert/strict';
import { mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { initEpicRun, inspectEpicRun } from '../scripts/epic-workflow.mjs';
import { applyBoundEpicEvent } from '../scripts/test-support/bound-epic.mjs';
import { artifactJoin } from '../scripts/lib/artifact-path.mjs';
import { gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';
import { selectSuite } from './suite-policy.mjs';
import { validateEvalTree } from './validate.mjs';

const base = new URL('./drive-the-epic/refinement-autopilot/', import.meta.url);
test('completion grader rejects downstream invitations in the final response', async () => {
  const grader = parseGrader(await readFile(new URL('graders/completion-message.md', base), 'utf8'), 'completion-message');
  const completed = 'Refinement complete. [Requirement](requirement.md) · [Dashboard](dashboard.html). Open items: KPI thresholds deferred.';
  const grade = message => gradeHeadlessLocal(grader, transcriptContext(JSON.stringify({ type: 'result', result: message }), os.tmpdir()));
  assert.equal((await grade(completed)).passed, true);
  for (const invitation of [
    'To continue into downstream preparation, with the same run and without replaying refinement, run: /make-it-work:drive-the-epic --resume "/saved/run"',
    'Resume this run to continue with design and slicing.',
    'Would you like to continue?',
  ]) assert.equal((await grade(`${completed}\n${invitation}`)).passed, false, invitation);
});

test('smoke uses refinement; full Epic preparation remains available in extended', async () => {
  const { cases, suites, errors } = await validateEvalTree();
  assert.deepEqual(errors, []);
  const pick = tier => selectSuite({ cases, suites, tier }).filter(c => c.skill === 'drive-the-epic').map(c => c.name);
  assert.deepEqual(pick('smoke'), ['drive-the-epic-refinement-autopilot']);
  assert.ok(pick('extended').includes('drive-the-epic-autopilot'));
  assert.ok(suites.headless.includes('drive-the-epic-refinement-autopilot'));
});

test('refinement graders require a real saved boundary and stable dashboard, not completion claims', async t => {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'miw-epic-refinement-smoke-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const created = await initEpicRun({ root, input: { title: 'Order CSV', goal: 'Export own orders', autonomy: 'autopilot', preparation_scope: 'refinement',
    sources: [{ id: 'brief', reference: 'chat', available: true, content: 'Export only own orders as CSV; empty exports contain headers.' }] } });
  const context = transcriptContext(JSON.stringify({ type: 'result', result: 'Refinement complete; this claim alone is insufficient.' }), root);
  const grade = async name => gradeHeadlessLocal(parseGrader(await readFile(new URL(`graders/${name}.md`, base), 'utf8'), name), context);
  assert.equal((await grade('refinement-state')).passed, false, 'initial state cannot satisfy completion');
  assert.equal((await grade('html-view')).passed, false);
  let id = 0;
  const apply = event => applyBoundEpicEvent({ root, run: created.run, event: { id: `event-${++id}`, ...event } });
  await apply({ type: 'decision', scope: 'preparation', source: 'user', text: 'Refinement only', reference: 'Explicit --stop-after close-the-gaps' });
  await apply({ type: 'intake' });
  await apply({ type: 'epic', input: { version: 1, title: 'Order CSV', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export own orders. Empty CSV contains headers.' }] } });
  const boundary = await apply({ type: 'epic-refined' });
  assert.equal(boundary.next_action.kind, 'refinement-complete');
  assert.equal((await grade('refinement-state')).passed, true);
  assert.equal((await grade('html-view')).passed, true);
  // Fixture-only simulated review drives the real controller; no live model adherence is claimed.
  const stateFile = artifactJoin(created.directory, 'state.json');
  for (const change of [{ status: 'Stopped' }, { preparation_scope: 'full' }, { architecture: {} }, { lld: {} }, { slices: [{ id: 'S-1' }] }, { overview: 'unexpected.md' }, { pending: null }]) {
    await writeFile(stateFile, JSON.stringify({ ...boundary.state, ...change }, null, 2) + '\n');
    assert.equal((await grade('refinement-state')).passed, false, JSON.stringify(change));
  }
  await writeFile(stateFile, JSON.stringify(boundary.state, null, 2) + '\n');
  const htmlFile = artifactJoin(created.directory, 'dashboard.html');
  const html = await readFile(htmlFile, 'utf8');
  for (const broken of [
    html.replace('<h2>Audit log</h2>', ''),
    html.replace(/\.md\.preview\.html/g, '.md'),
    html + '<meta http-equiv="refresh" content="15">',
    html.replace('Refinement complete.', 'Preparation complete.'),
    html.replace('Open decisions remain visible below.', 'Resume this run to continue with design and slicing.'),
    html + '<p>Resume after refinement to extend the run to full preparation.</p>',
    html + '<p>Resume drive-the-epic after refinement to extend this run to full preparation.</p>',
    html + '<p>/make-it-work:drive-the-epic --resume /saved/run</p>',
  ]) {
    await writeFile(htmlFile, broken);
    assert.equal((await grade('html-view')).passed, false);
  }
  await writeFile(htmlFile, html);
  assert.equal((await inspectEpicRun({ root, run: created.run })).state.pending.kind, 'refinement-boundary');
});
