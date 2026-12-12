import { artifactJoin } from './lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { renderApproachPreview, renderSlices, sliceGraph, writeSlices } from './slices.mjs';
const approaches = () => ({ title: 'Save drafts', options: [
  { label: 'Workflow', fit: 'Deliver the create and resume journey in order.',
    tradeoff: 'Feedback on resuming comes after persistence.', examples: ['Create a draft', 'Resume a saved draft'], recommended: true },
  { label: 'Technical risk first', fit: 'Prove recovery before expanding editing.',
    tradeoff: 'Defers the full editing journey.', examples: ['Recover a draft after a crash', 'Edit and resave a draft'] },
] });
const data = () => ({ version: 1, title: 'Save drafts', goal: 'Users can save drafts.', slices: [
  { id: 'S-1', title: 'Create draft', summary: 'Save a draft', content: 'As a writer, I want to save.\n\nGiven a draft\nWhen saved\nThen it persists.', hard: [], recommended: [] },
  { id: 'S-2', title: 'Resume draft', summary: 'Continue a saved draft', content: 'As a writer, I want to resume.\n\nGiven a saved draft\nWhen opened\nThen its content appears.', hard: ['S-1'], recommended: [], reasons: { 'S-1': 'Supplies the persisted draft.' } },
  { id: 'S-3', title: 'Independent feedback', summary: 'Collect feedback', content: 'Technical objective: collect explicit feedback evidence.', hard: [], recommended: [] },
], mvp: ['S-2'] });
test('graph derives parallel waves and MVP prerequisite closure without treating recommendations as blockers', () => {
  const graph = sliceGraph(data()); assert.deepEqual(graph.feasible, [['S-1', 'S-3'], ['S-2']]); assert.deepEqual(graph.mvp_closure, ['S-1', 'S-2']);
});
test('rejects impossible dependency graphs, missing reasons and invalid implementation stages', () => {
  const cycle = data(); cycle.slices[0].hard = ['S-2']; cycle.slices[0].reasons = { 'S-2': 'Cycle' };
  assert.throws(() => sliceGraph(cycle), /cycle/);
  const missing = data(); missing.slices[1].hard = ['S-99']; assert.throws(() => sliceGraph(missing), /unknown/);
  const reason = data(); delete reason.slices[1].reasons; assert.throws(() => sliceGraph(reason), /Reason/);
  assert.throws(() => sliceGraph({ ...data(), stages: [['S-2', 'S-3'], ['S-1']] }), /earlier stage/);
});
test('recommended flow cannot schedule a preferred predecessor later, without changing hard feasibility', () => {
  const input = data();
  input.slices[2].recommended = ['S-2'];
  input.slices[2].reasons = { 'S-2': 'Align feedback with the resume experience.' };
  assert.throws(() => sliceGraph(input), /preferred predecessor/);
  const graph = sliceGraph({ ...input, stages: [['S-1'], ['S-2', 'S-3']] });
  assert.deepEqual(graph.feasible, [['S-1', 'S-3'], ['S-2']]);
  assert.deepEqual(graph.stages, [['S-1'], ['S-2', 'S-3']]);
  assert.deepEqual(graph.mvp_closure, ['S-1', 'S-2']);
});
test('index, diagram and per-slice links derive from the same edges', () => {
  const output = renderSlices(data(), 'slices-demo');
  assert.match(output.files['slices-demo.md'], /S1 --> S2/);
  assert.doesNotMatch(output.files['slices-demo.md'], /\| Predecessor \| Successor/);
  const second = output.files['slices-demo-S-2-resume-draft.md']; assert.match(second, /\[S-1\]\(slices-demo-S-1-create-draft.md\)/);
  assert.match(output.summary, /S-3/);
});

test('a single saved brief retains context, contracts, unknowns and direct relationships in both directions', async t => {
  const dir = await mkdtemp(artifactJoin(os.tmpdir(), 'slice-brief-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const input = data();
  input.slices.push({ id: 'S-4', title: 'Audit recovery', summary: 'Audit recovered drafts', content: 'Verify recovery audit evidence.',
    hard: ['S-1', 'S-2'], recommended: [], reasons: { 'S-1': 'Consumes the immutable draft ID.', 'S-2': 'Consumes the recovered draft ID and version.' } });
  input.slices[1].content += '\n\n## Scope\n\nResume owned drafts; exclude deleted drafts.\n\n## Applicable design\n\nGET /drafts/{id} returns {id, version, content}; preserve old IDs.';
  input.slices[1].recommended = ['S-3'];
  input.slices[1].reasons['S-3'] = 'Prefer recovery feedback before expanding resume.';
  input.slices[1].external = ['Recovery environment supplies restart simulation.'];
  input.slices[1].open_items = ['Retention duration remains undecided; do not promise a duration.'];
  input.slices[1].preparation = 'Needs refinement';
  const output = await writeSlices(dir, input, { compact: true, grouped: true });
  const brief = await readFile(artifactJoin(dir, output.slice_files['S-2']), 'utf8');
  const overview = await readFile(artifactJoin(dir, output.overview), 'utf8');
  for (const text of [input.goal, input.slices[1].summary, 'Resume owned drafts; exclude deleted drafts.',
    'GET /drafts/{id} returns {id, version, content}; preserve old IDs.', input.slices[1].external[0],
    input.slices[1].open_items[0], 'Needs refinement', ...Object.values(input.slices[1].reasons), input.slices[3].reasons['S-2']]) {
    assert.ok(brief.includes(text), text); assert.ok(overview.includes(text), text);
  }
  assert.match(brief, /## Hard prerequisites\n\n- \[S-1\].*— Create draft: Supplies the persisted draft\./);
  assert.match(brief, /## Required by\n\n- \[S-4\].*— Audit recovery: Consumes the recovered draft ID and version\./);
  assert.match(brief, /## Recommended after\n\nSequencing advice only; not a blocker\.[\s\S]*\[S-3\].*Independent feedback/);
  assert.match(brief, /## Recommended before\n\nNone/);
  const feedback = await readFile(artifactJoin(dir, output.slice_files['S-3']), 'utf8');
  assert.match(feedback, /## Recommended before\n\nSequencing advice only; not a blocker\.[\s\S]*\[S-2\].*Resume draft/);
  assert.match(feedback, /## Required by\n\nNone/);
  assert.deepEqual(output.graph.feasible, [['S-1', 'S-3'], ['S-2'], ['S-4']]);
});

test('legacy briefs stay readable and reverse relationships contain no inferred transitive edges', () => {
  const input = data(); delete input.goal;
  input.slices[2].hard = ['S-2']; input.slices[2].reasons = { 'S-2': 'Consumes resumed content.' };
  const output = renderSlices(input, 'legacy');
  const first = output.files[output.slice_files['S-1']];
  assert.match(first, /\*\*Epic:\*\* Save drafts/);
  assert.doesNotMatch(first, /\*\*Goal:\*\*|undefined/);
  assert.match(first, /## Required by\n\n- \[S-2\].*Resume draft/);
  assert.doesNotMatch(first, /\[S-3\]/);
  for (const section of ['Hard prerequisites', 'Recommended after', 'Recommended before']) assert.ok(first.includes(`## ${section}\n\nNone`));
});
test('writing a second set uses one collision-free prefix and preserves every earlier file', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'slices-write-')); t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'Reader #check');
  const first = await writeSlices(directory, data()); const bytes = await readFile(first.files[0], 'utf8');
  assert.ok(first.chat_summary.startsWith(first.summary + '\n\nRecommended starting slice: S-1.'));
  const overviewLink = first.chat_summary.match(/\[Saved overview\]\(<([^>]+)>\)/)?.[1];
  assert.ok(overviewLink, 'the complete chat summary includes a clickable overview');
  assert.equal(await readFile(decodeURIComponent(overviewLink), 'utf8'), bytes);
  assert.equal(first.saved_files_verified, true);
  const second = await writeSlices(directory, data()); assert.notEqual(first.prefix, second.prefix); assert.equal(second.files.length, 4);
  assert.equal(await readFile(first.files[0], 'utf8'), bytes);
  for (const file of second.files) assert.match(path.basename(file), new RegExp(`^${second.prefix}`));
});

test('approach preview includes every fit, tradeoff and example with one recommendation', () => {
  const input = approaches(), text = renderApproachPreview(input);
  assert.equal((text.match(/\(Recommended\)/g) ?? []).length, 1);
  for (const option of input.options) for (const value of [option.label, option.fit, option.tradeoff, ...option.examples]) assert.ok(text.includes(value));
  const third = approaches(); third.options.push({ ...third.options[1], label: 'Functional' });
  assert.doesNotThrow(() => renderApproachPreview(third));
});

test('approach preview rejects incomplete candidates and ambiguous recommendations', () => {
  for (const mutate of [
    (v) => { v.options.pop(); },
    (v) => { v.options.push(...v.options); },
    (v) => { delete v.options[0].fit; },
    (v) => { v.options[0].tradeoff = ''; },
    (v) => { v.options[0].examples = ['One title']; },
    (v) => { v.options[0].examples = ['Same title', 'Same title']; },
    (v) => { v.options[1].label = v.options[0].label; },
    (v) => { v.options[0].recommended = false; },
    (v) => { v.options[1].recommended = true; },
    (v) => { v.options[1].recommended = 'yes'; },
    (v) => { v.options[1].label = 'Risk (Recommended)'; },
  ]) {
    const input = approaches(); mutate(input);
    assert.throws(() => renderApproachPreview(input));
  }
});
test('compact slice sets have bounded ID-based names, valid links, and coherent revision suffixes', async (t) => {
  const dir = await mkdtemp(artifactJoin(os.tmpdir(), 'slice-compact-')); t.after(() => rm(dir, { recursive: true, force: true }));
  const input = data(); input.title = 'An epic whose full title should never repeat in every slice filename';
  input.slices[0].title = 'Create a saved draft that retains all information after a browser restart'; input.slices[0].short_title = 'save-draft';
  const first = await writeSlices(dir, input, { compact: true });
  assert.equal(first.overview, 'slicing-summary.md'); assert.equal(first.slice_files['S-1'], 'S-1-save-draft.md');
  const original = await readFile(artifactJoin(dir, first.overview), 'utf8');
  const second = await writeSlices(dir, input, { compact: true });
  assert.equal(second.overview, 'slicing-summary-v2.md'); assert.equal(second.slice_files['S-1'], 'S-1-save-draft-v2.md');
  assert.equal(await readFile(artifactJoin(dir, first.overview), 'utf8'), original);
  for (const result of [first, second]) for (const file of result.files) {
    const body = await readFile(file, 'utf8'); assert.ok(path.basename(file).length < 65);
    for (const match of body.matchAll(/\]\(([^)]+\.md)\)/g)) await readFile(artifactJoin(dir, match[1]));
  }
  const sliceBody = await readFile(artifactJoin(dir, second.slice_files['S-1']), 'utf8'); assert.ok(sliceBody.includes(input.slices[0].title));
});

test('phase coverage and constraints derive from assignments without adding dependency barriers', () => {
  const input = data(); input.architecture = { reference: 'design.md', phase_ids: ['AP-1', 'AP-2'], phases: [
    { id: 'AP-1', title: 'Drafts', state: 'Drafts can be saved', transition: 'Existing writers keep working', evidence: 'Verify saved drafts' },
    { id: 'AP-2', title: 'Recovery', state: 'Drafts survive restart', transition: 'Old drafts open', evidence: 'Verify restart recovery', depends_on: ['AP-1'] },
  ] };
  input.slices.forEach(s => { s.architecture_phases = ['AP-1']; });
  const rendered = renderSlices(input, 'phase-test');
  assert.match(rendered.files[rendered.overview], /Uncovered — resolve before handoff/);
  assert.deepEqual(rendered.graph.edges, sliceGraph(data()).edges);
  input.slices[1].architecture_phases = ['AP-2'];
  const covered = renderSlices(input, 'phase-test');
  assert.doesNotMatch(covered.files[covered.overview], /Uncovered/);
  const overview = covered.files[covered.overview];
  assert.match(overview, /S1\["S-1: Create draft — phases: AP-1"\]/);
  assert.match(overview, /S2\["S-2: Resume draft — phases: AP-2"\]/);
  assert.match(overview, /Delivery phases: AP-1: Drafts\./);
  assert.match(overview, /Delivery phases: AP-2: Recovery\./);
  assert.deepEqual(covered.graph.feasible, sliceGraph(data()).feasible);
  assert.deepEqual(covered.graph.edges, sliceGraph(data()).edges);
  const story = covered.files[covered.slice_files['S-2']];
  assert.match(story, /Old drafts open/); assert.match(story, /Phase prerequisites: AP-1/);
  assert.match(story, /Verify restart recovery/);
  input.architecture.phases[1].id = 'AP-99';
  assert.throws(() => sliceGraph(input), /phase details must match/);
});
test('phase labels preserve cross-phase preparation and legacy phase-ID-only inputs', () => {
  const input = data();
  input.architecture = { reference: '[Design](design.md)', phase_ids: ['AP-1', 'AP-2'] };
  input.slices[0].architecture_phases = ['AP-1'];
  input.slices[1].architecture_phases = ['AP-1', 'AP-2'];
  input.slices[2].architecture_phases = ['AP-2'];
  const rendered = renderSlices(input, 'phase-preparation');
  const overview = rendered.files[rendered.overview];
  assert.match(overview, /Delivery phases: AP-1; AP-2\./);
  assert.match(overview, /S2\["S-2: Resume draft — phases: AP-1, AP-2"\]/);
  assert.deepEqual(rendered.graph.stages, sliceGraph(data()).stages);
  assert.deepEqual(rendered.graph.edges, sliceGraph(data()).edges);
  const plain = renderSlices(data(), 'plain').files['plain.md'];
  assert.doesNotMatch(plain, /Delivery phases:| — phases:/);
});
test('optional classification validates explicit kinds while legacy sets stay valid', () => {
  const input = data(); assert.doesNotThrow(() => sliceGraph(input));
  input.slices[0].kind = 'spike'; assert.doesNotThrow(() => sliceGraph(input));
  input.slices[0].kind = 'research-ish'; assert.throws(() => sliceGraph(input), /kind/);
});

test('overview explicitly reports absent parallel work and recommended sequencing for a linear chain', () => {
  const input = data();
  input.slices[2].hard = ['S-2']; input.slices[2].reasons = { 'S-2': 'Feedback uses resumed content.' };
  const overview = renderSlices(input, 'linear').files['linear.md'];
  assert.match(overview, /No parallel implementation wave is available under the declared hard prerequisites/);
  assert.match(overview, /No recommended sequencing relationships identified/);
  assert.match(overview, /Proposed first useful release \(MVP\):.*S-1.*S-2/);
});

test('parallel candidates retain their safety qualification and a full-epic MVP requires a rendered rationale', () => {
  const input = data(); input.mvp = ['S-2', 'S-3'];
  assert.throws(() => sliceGraph(input), /full-epic MVP needs a rationale/);
  input.mvp_rationale = 'The first usable review workflow needs draft creation, resume and feedback together; a partial workflow cannot complete a review.';
  const overview = renderSlices(input, 'parallel').files['parallel.md'];
  assert.match(overview, /Considering hard dependencies only,.*S-1.*S-3/);
  assert.match(overview, /not a recommendation to run them in parallel/);
  assert.ok(overview.includes(input.mvp_rationale));
  const recommendation = data(); recommendation.slices[2].recommended = ['S-1']; recommendation.slices[2].reasons = { 'S-1': 'Prefer creation feedback first.' };
  assert.doesNotMatch(renderSlices(recommendation, 'preferred').files['preferred.md'], /No recommended sequencing relationships identified/);
});

test('overview embeds complete stories, tasks and evidence with working internal navigation', async () => {
  const { renderArtifactPreview } = await import('./lib/artifact-preview.mjs');
  const input = data();
  input.slices[0].content += '\n\n## Criteria\n\nKeep [policy][policy].\n\n```markdown\n# Example heading stays literal\n```\n\n[policy]: https://example.com/policy';
  input.slices[0].preparation = 'Needs refinement';
  input.slices[0].open_items = ['Confirm draft retention period.'];
  input.slices[0].parallel = { suitability: 'unassessed', reason: 'No shared-code assessment yet.' };
  input.slices[2].kind = 'spike';
  input.slices[2].content = 'Time-box: one day.\n\nProduce recovery measurements and a go/no-go decision.';
  const rendered = renderSlices(input, 'complete');
  const md = rendered.files[rendered.overview];
  const html = renderArtifactPreview(md, { filename: rendered.overview, originalHref: rendered.overview, dashboardHref: 'dashboard.html' });
  for (const slice of input.slices) {
    const individual = rendered.files[rendered.slice_files[slice.id]];
    // Every substantive paragraph survives in both versions; headings are rebased
    // for the overview, while fenced examples and reference definitions survive.
    for (const paragraph of slice.content.split('\n\n').filter(p => !p.startsWith('## '))) {
      assert.ok(md.includes(paragraph), paragraph);
      assert.ok(individual.includes(paragraph), paragraph);
    }
    assert.ok(md.includes(`### ${slice.id}\n`));
    assert.ok(html.includes(`id="${slice.id.toLowerCase()}"`));
    assert.ok(individual.includes(`${rendered.overview}#${slice.id.toLowerCase()}`));
  }
  assert.match(md, /\| Readiness \|/);
  assert.match(md, /\| \[S-1\]\(#s-1\).*Needs refinement/);
  assert.match(md, /#### Criteria/);
  assert.match(html, /href="https:\/\/example.com\/policy"/);
  assert.equal((md.match(/Back to slice index/g) ?? []).length, input.slices.length);
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const [, anchor] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(ids.has(anchor), `Missing anchor ${anchor}`);
  // Chat links remain useful outside an HTML document.
  assert.match(rendered.summary, /\[S-1\]\(complete-S-1-create-draft.md\)/);
  assert.doesNotMatch(rendered.summary, /\]\(#/);
});

test('implementation steps explain outcomes, blockers, preferred order and assessed concurrency separately', () => {
  const input = data();
  input.stages = [['S-1'], ['S-3'], ['S-2']];
  input.slices[2].recommended = ['S-1'];
  input.slices[2].reasons = { 'S-1': 'Collect creation feedback first.' };
  input.slices.forEach(s => { s.parallel = { suitability: 'sequential', reason: 'These changes share the editor module.' }; });
  input.slices[1].external = ['Access to the recovery test environment'];
  input.slices[1].open_items = ['Which saved draft formats need migration?'];
  input.slices[1].preparation = 'Needs refinement';
  const rendered = renderSlices(input, 'flow');
  const overview = rendered.files[rendered.overview];
  const flow = overview.slice(overview.indexOf('## Recommended implementation flow'), overview.indexOf('## Open questions') >= 0 ? overview.indexOf('## Open questions') : overview.indexOf('## Full slice backlog'));
  const rows = flow.split('\n').filter(line => line.startsWith('| **Step '));
  assert.equal(rows.length, input.stages.length);
  const second = rows[1];
  assert.ok(second.includes(input.slices[2].summary));
  assert.match(second, /No hard slice prerequisites/);
  assert.match(second, /recommended only.*Collect creation feedback first/);
  assert.match(second, /sequential.*share the editor module/);
  assert.doesNotMatch(second, /Proposed group:/);
  assert.match(flow, /Complete \[S-1\]\(#s-1\)/);
  assert.ok(flow.includes(input.slices[1].external[0]));
  assert.match(flow, /Review \[S-2\]\(#s-2\): Needs refinement \(1 open question\)/);
  assert.ok(overview.slice(overview.indexOf('## Full slice backlog')).includes(input.slices[1].open_items[0]));
  assert.ok(!flow.includes(input.slices[1].open_items[0]), 'full questions remain in the slice details');
  assert.ok(flow.indexOf('Proposed first useful release') > flow.indexOf('| **Step 3**'));
  assert.match(flow, /not a recommendation to run them in parallel/);
  assert.doesNotMatch(flow, /Proceed after its hard prerequisites|May proceed together/);
});

test('parallel groups are proposed explicitly and missing assessments remain unassessed', () => {
  const input = data(); input.parallel_groups = [['S-1', 'S-3']];
  input.slices[0].parallel = { suitability: 'candidate', reason: 'Isolated module with an agreed contract.' };
  input.slices[2].parallel = { suitability: 'candidate', reason: 'Separate feedback module.' };
  let output = renderSlices(input, 'parallel-explained');
  assert.match(output.files[output.overview], /Proposed group: \[S-1\]\(#s-1\), \[S-3\]\(#s-3\)/);
  input.stages = [['S-1'], ['S-2'], ['S-3']];
  output = renderSlices(input, 'cross-step-parallel');
  const table = output.files[output.overview].split('## Recommended implementation flow')[1].split('### Dependency-only')[0];
  assert.equal((table.match(/Proposed group:/g) ?? []).length, 2, 'both affected rows retain the cross-step group');
  assert.match(table, /spans steps, after each member’s prerequisites/);
  assert.doesNotMatch(output.files[output.overview], /## Preparation and parallel suitability|### Proposed parallel groups/);
  delete input.stages; delete input.parallel_groups; delete input.slices[0].parallel;
  output = renderSlices(input, 'unassessed');
  assert.match(output.files[output.overview], /S-1\]\(#s-1\): Concurrent implementation has not been assessed/);
  assert.doesNotMatch(output.files[output.overview], /Proposed group:/);
});

test('dependency arrows stay unlabeled while the flow table and briefs retain full reasons', () => {
  const input = data();
  const reason = 'Requires "saved" drafts | checks <state> & recovery. This deliberately long explanation must remain complete in the implementation flow and slice brief.';
  input.slices[1].reasons['S-1'] = reason;
  input.slices[2].recommended = ['S-1']; input.slices[2].reasons = { 'S-1': 'Prefer creation feedback first.' };
  let output = renderSlices(input, 'reasons');
  const overview = output.files[output.overview];
  const diagram = overview.match(/```mermaid\n([\s\S]*?)```/)[1];
  assert.match(diagram, /S1 --> S2/);
  assert.match(diagram, /S1 -\.-> S3/);
  assert.doesNotMatch(diagram, /\||Requires|Prefer creation feedback/);
  assert.match(overview, /Solid arrows: hard prerequisites\. Dashed arrows: recommended sequence\./);
  const flow = overview.split('## Recommended implementation flow')[1].split('### Dependency-only')[0];
  assert.ok(flow.includes(reason.replaceAll('|', '\\|')));
  assert.ok(flow.includes(input.slices[2].reasons['S-1']));
  assert.ok(output.files[output.slice_files['S-2']].includes(reason));
  assert.ok(output.files[output.slice_files['S-3']].includes(input.slices[2].reasons['S-1']));
  assert.doesNotMatch(output.files[output.overview], /\| Predecessor \| Successor/);
  input.slices.forEach(s => { s.hard = []; s.recommended = []; });
  output = renderSlices(input, 'no-edges');
  const independent = output.files[output.overview];
  assert.match(independent, /No inter-slice dependencies identified/);
  for (const s of input.slices) assert.ok(independent.includes(`["${s.id}: ${s.title}"]`));
});
