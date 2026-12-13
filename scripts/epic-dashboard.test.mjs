import assert from 'node:assert/strict';
import test from 'node:test';
import { renderEpicDashboard } from './epic-dashboard.mjs';
const state = (overrides = {}) => ({
  title: 'Customer exports', goal: 'Reconcile purchases', run: 'drive-customer-exports', autonomy: 'interactive',
  phase: 'shape', status: 'In Progress', revision: 1, created_at: '2026-01-01T10:00:00Z', updated_at: '2026-01-01T10:01:00Z',
  pending: null, stop_reason: null, epic: null, overview: null, slices: [], graph: null, parallel_groups: [],
  sources: [], open_items: [], decisions: [], history: [], publication: [], ...overrides,
});
const timeline = (html) => html.match(/<ol class="phase-timeline"[\s\S]*?<\/ol>/)[0];
const steps = (html) => [...timeline(html).matchAll(/<li class="phase-step[^"]*"[^>]*>[\s\S]*?<\/li>/g)].map(([step]) => step);
const label = (step) => step.match(/class="phase-label[^"]*">(?:<a[^>]*>)?([^<]+)/)[1];
const stage = (html, name) => steps(html).find(step => label(step) === name);
const withDesign = { architecture_mode: 'include', lld_mode: 'include' };
test('refinement path marks downstream phases outside the run from intake through its endpoint', () => {
  for (const phase of ['intake', 'shape', 'product-refinement', 'epic-review']) {
    const boundary = phase === 'epic-review';
    const html = renderEpicDashboard(state({ ...withDesign, workflow: 'epic', preparation_scope: 'refinement', refinement_version: 1,
      phase, status: boundary ? 'Paused' : 'In Progress', pending: boundary ? { kind: 'refinement-boundary' } : null }));
    assert.match(html, /class="pill scope-pill">Path: Refinement only/);
    assert.match(html, /This run: shape-the-epic → close-the-gaps/);
    for (const name of ['Architecture', 'Detailed design', 'Slice', 'Prepared', 'Implement slices']) {
      const step = stage(html, name);
      assert.match(step, /class="phase-step outside-scope"/);
      assert.match(step, />Outside this run<\/span>/);
      assert.doesNotMatch(step, /Pending|Skipped|✓|aria-current|phase-dot (?:passed|current)|phase-duration|phase-cost/);
    }
    assert.doesNotMatch(stage(html, 'Shape') + stage(html, 'Refine'), /outside-scope|Outside this run/);
    if (boundary) {
      assert.match(stage(html, 'Refine'), /phase-dot passed/);
      assert.doesNotMatch(timeline(html), /aria-current/);
    } else assert.equal((timeline(html).match(/aria-current/g) ?? []).length, 1);
  }
});
test('full preparation and legacy dashboards retain their normal future phases', () => {
  for (const preparation_scope of [undefined, 'full']) {
    const html = renderEpicDashboard(state({ ...withDesign, workflow: 'epic', refinement_version: 1, preparation_scope }));
    assert.doesNotMatch(html, /Path: Refinement only|class="phase-step outside-scope"|class="scope-note"/);
    assert.match(stage(html, 'Architecture'), />Pending<\/span>/);
    assert.match(stage(html, 'Slice'), />Pending<\/span>/);
  }
});
const timedState = (overrides = {}) => state({ workflow: 'epic', timing_version: 1, refinement_version: 1,
  phase: 'slice', updated_at: '2026-01-01T10:05:00Z', architecture_mode: 'skip', lld_mode: 'skip',
  history: [
    { event: 'intake', at: '2026-01-01T10:01:00Z', phase: 'shape', status: 'In Progress' },
    { event: 'accept', at: '2026-01-01T10:03:00Z', phase: 'slice', status: 'In Progress' },
  ], ...overrides });
test('stage durations show completed elapsed and a live current timer; pending and skipped stages stay blank', () => {
  const html = renderEpicDashboard(timedState());
  assert.match(stage(html, 'Intake'), /class="phase-duration"[^>]*><span>1m<\/span>/);
  assert.match(stage(html, 'Shape'), /class="phase-duration"[^>]*><span>2m<\/span>/);
  assert.match(stage(html, 'Slice'), /data-stage-elapsed="120000" data-stage-since="1767261900000">2m/);
  assert.match(stage(html, 'Slice'), /title="Elapsed time includes recorded waits and stops/);
  for (const name of ['Refine', 'Architecture', 'Detailed design', 'Prepared']) assert.doesNotMatch(stage(html, name), /phase-duration/);
  assert.equal((timeline(html).match(/data-stage-elapsed=/g) ?? []).length, 1);
  assert.doesNotMatch(timeline(renderEpicDashboard(state())), /phase-duration/);
});
test('paused and stopped stages retain live elapsed, while completion freezes all stages', () => {
  for (const status of ['Paused', 'Stopped', 'Complete']) {
    const complete = status === 'Complete';
    const value = timedState({ status, phase: complete ? 'complete' : 'slice' });
    value.history.push({ event: complete ? 'slices' : 'question', at: value.updated_at, phase: value.phase, status });
    const html = renderEpicDashboard(value);
    assert.match(stage(html, 'Slice'), /class="phase-duration"/);
    assert.equal(timeline(html).includes('data-stage-elapsed='), !complete);
    assert.doesNotMatch(stage(html, 'Prepared'), /phase-duration/);
  }
});
test('revisited stages show cumulative time and all rounds without timing skipped or future stages', () => {
  const value = timedState({ phase: 'shape', updated_at: '2026-01-01T10:06:00Z' });
  value.history.push({ event: 'revise', at: '2026-01-01T10:05:00Z', phase: 'shape', status: 'In Progress' });
  const html = renderEpicDashboard(value);
  assert.match(stage(html, 'Shape'), /data-stage-elapsed="180000"[\s\S]*>3m<\/span><small class="duration-rounds">all rounds/);
  assert.doesNotMatch(stage(html, 'Slice'), /phase-duration/);
  value.history[1].at = 'invalid';
  assert.doesNotMatch(timeline(renderEpicDashboard(value)), /phase-duration/);
});
test('dashboard refreshes active and paused runs but leaves completed and stopped results stable', () => {
  for (const status of ['In Progress', 'Paused', 'Stopped', 'Complete']) {
    const html = renderEpicDashboard(state({ status, phase: status === 'Complete' ? 'complete' : 'shape' }));
    assert.equal(html.includes('<meta http-equiv="refresh" content="15">'), ['In Progress', 'Paused'].includes(status));
    assert.doesNotMatch(html, /This dashboard tracks preparation|Read the status for current activity/);
    assert.doesNotMatch(html, /Activity history showing recorded steps and decisions|Reply to requests for input in the workflow conversation/);
    assert.match(html, /<h2>Artifacts<\/h2>/);
    const architecture = renderEpicDashboard(state({ workflow: 'architecture', status }));
    assert.doesNotMatch(architecture, /This dashboard tracks preparation|Read the status for current activity/);
  }
});
test('epic review keeps the saved question and choices in collapsed details without an active spinner', () => {
  const html = renderEpicDashboard(state({ status: 'Paused', phase: 'epic-review', pending: {
    question: 'Accept <this> epic?\nReview its requirements.', options: [{ label: 'Accept', description: 'Continue to slicing' }, 'Revise'],
  } }));
  assert.match(html, /Epic preparation is waiting for your input/); assert.match(html, /Accept &lt;this&gt; epic\?\nReview/);
  assert.match(html, /<details class="pending-details"><summary>View question<\/summary>/);
  assert.doesNotMatch(html, /<details[^>]*\bopen\b/);
  assert.match(html, /Accept: Continue to slicing/); assert.match(html, /phase-dot current paused/);
  assert.doesNotMatch(timeline(html), /current spinning/); assert.doesNotMatch(html, /<div class="complete"/);
});
test('skipped design and spike steps use the implement workflow gray circles instead of completion marks', () => {
  for (const overrides of [
    { architecture_mode: 'skip', lld_mode: 'skip', phase: 'slice' },
    { architecture_mode: 'include', lld_mode: 'skip', phase: 'slice' },
    { architecture_mode: 'skip', lld_mode: 'skip', phase: 'complete', status: 'Complete' },
    { phase: 'complete', status: 'Complete', spike_resolution: { status: 'declined' } },
  ]) {
    const html = renderEpicDashboard(state(overrides));
    const rendered = steps(html);
    const skipped = rendered.filter(step => step.includes('>Skipped</span>'));
    assert.equal(skipped.length, overrides.architecture_mode === 'skip' ? 2 : 1);
    for (const step of skipped) {
      assert.match(step, /class="phase-dot skipped" aria-hidden="true"><\/span>/);
      assert.match(step, /class="phase-status muted">Skipped<\/span>/);
      assert.doesNotMatch(step, /line-green|phase-dot passed|status-complete|✓/);
    }
    assert.ok(rendered.some(step => step.includes('phase-dot passed') && step.includes('✓')));
  }
});
test('early autopilot and revisions leave later stages pending even with previously accepted documents', () => {
  const html = renderEpicDashboard(state({ ...withDesign, autonomy: 'autopilot', revision: 2,
    lld: { path: 'lld.md', hash: 'old' }, lld_accepted_hash: 'old', lld_stale: true }));
  assert.match(stage(html, 'Shape'), /current spinning/);
  for (const name of ['Architecture', 'Detailed design', 'Slice']) assert.match(stage(html, name), />Pending<\/span>/);
  assert.doesNotMatch(timeline(html), /Automatic continuation/);
  assert.match(timeline(html), /Prepared<\/span>\s*<span class="phase-status ">Pending/);
  assert.match(timeline(html), /aria-current="step"/);
});
test('legacy runs retain preparation stages and keep the parent active throughout every underlying checkpoint', () => {
  const groups = [
    ['Intake', ['intake']], ['Shape', ['shape', 'epic-review']],
    ['Architecture', ['architecture-choice', 'architecture-repos', 'architecture', 'architecture-review', 'architecture-publication']],
    ['Detailed design', ['lld-choice', 'lld', 'lld-review']], ['Slice', ['slice']],
  ];
  for (const [name, phases] of groups) for (const phase of phases) for (const status of ['In Progress', 'Paused', 'Stopped']) {
    const html = renderEpicDashboard(state({ ...withDesign, phase, status }));
    assert.deepEqual(steps(html).map(label), [...groups.map(([name]) => name), 'Prepared', 'Implement slices']);
    assert.equal((timeline(html).match(/aria-current="step"/g) ?? []).length, 1);
    assert.match(stage(html, name), /aria-current="step"/);
    assert.match(stage(html, name), new RegExp(`>${status}</span>`));
    assert.match(stage(html, name), status === 'Stopped' ? /phase-dot failed/ : status === 'Paused' ? /current paused/ : /current spinning/);
    assert.doesNotMatch(stage(html, name), /phase-dot passed|✓/);
    for (const [prior] of groups.slice(0, groups.findIndex(([group]) => group === name))) assert.match(stage(html, prior), /phase-dot passed/);
    for (const [later] of groups.slice(groups.findIndex(([group]) => group === name) + 1)) assert.match(stage(html, later), />Pending<\/span>/);
  }
  const complete = renderEpicDashboard(state({ ...withDesign, phase: 'complete', status: 'Complete' }));
  assert.equal(steps(complete).filter(step => step.includes('phase-dot passed')).length, 6);
  assert.doesNotMatch(timeline(complete), /aria-current|Pending/);
});
test('automatic reviews stay in their parent stage and detailed activities and audit names remain visible', () => {
  for (const [phase, name, detail] of [
    ['epic-review', 'Shape', 'Epic review'], ['architecture-review', 'Architecture', 'Design review'], ['lld-review', 'Detailed design', 'Detail review'],
  ]) {
    const html = renderEpicDashboard(state({ ...withDesign, phase, autonomy: 'autopilot', history: [
      { at: '2026-01-01T10:00:00Z', phase, event: 'decision', status: 'In Progress', detail: 'Continue automatically' },
    ] }));
    assert.match(stage(html, name), /current spinning/);
    assert.match(stage(html, name), />In Progress · Automatic continuation<\/span>/);
    assert.ok(html.includes(`Current activity: ${detail}.`));
    assert.ok(html.includes(`<td>${name}</td>`));
    assert.ok(html.includes(`Activity: ${detail}`));
  }
  const accepted = renderEpicDashboard(state({ ...withDesign, phase: 'lld', lld: { path: 'lld.md', hash: 'accepted' }, lld_accepted_hash: 'accepted' }));
  assert.match(stage(accepted, 'Detailed design'), /current spinning/);
  assert.match(stage(accepted, 'Slice'), />Pending<\/span>/);
});
test('spike choice and Q&A share one optional stage including re-slicing and declined resolution', () => {
  for (const [resolution, phase, status, expected] of [
    ['offered', 'spike-review', 'Paused', 'Paused'], ['active', 'spike-resolution', 'In Progress', 'In Progress'],
    ['reslicing', 'slice', 'In Progress', 'Complete'], ['complete', 'complete', 'Complete', 'Complete'],
    ['declined', 'complete', 'Complete', 'Skipped'],
  ]) {
    const html = renderEpicDashboard(state({ ...withDesign, phase, status, spike_resolution: { status: resolution } }));
    assert.deepEqual(steps(html).map(label), ['Intake', 'Shape', 'Architecture', 'Detailed design', 'Slice', 'Resolve spikes', 'Prepared', 'Implement slices']);
    assert.ok(stage(html, 'Resolve spikes').includes(`>${expected}</span>`));
    if (resolution === 'offered' || resolution === 'active') assert.match(stage(html, 'Resolve spikes'), /aria-current="step"/);
    if (resolution === 'reslicing') {
      assert.match(stage(html, 'Slice'), /aria-current="step"/);
      assert.match(stage(html, 'Resolve spikes'), /phase-dot passed/);
      assert.match(stage(html, 'Prepared'), />Pending<\/span>/);
    }
  }
});
test('legacy and standalone architecture runs retain only their applicable stages', () => {
  const legacy = renderEpicDashboard(state());
  assert.deepEqual(steps(legacy).map(label), ['Intake', 'Shape', 'Slice', 'Prepared', 'Implement slices']);
  for (const phase of ['architecture-repos', 'architecture', 'architecture-review', 'architecture-publication']) {
    const html = renderEpicDashboard(state({ ...withDesign, workflow: 'architecture', phase }));
    assert.deepEqual(steps(html).map(label), ['Intake', 'Architecture', 'Prepared']);
    assert.match(stage(html, 'Architecture'), /aria-current="step"/);
  }
});
test('completion is preparation only, surfaces unresolved slices, and retains a separate future phase', () => {
  const slice = { id: 'S-1', title: 'Export', summary: 'Download own orders', preparation: 'Needs refinement', open_items: ['Timezone TBD'],
    parallel: { suitability: 'unassessed', reason: 'Awaiting code context' }, implementation: { status: 'Not started' } };
  const html = renderEpicDashboard(state({ phase: 'complete', status: 'Complete', slices: [slice] }));
  assert.match(html, /<div class="complete"[^>]*><strong>Preparation complete/);
  assert.match(html, /1 need refinement before implementation/); assert.match(html, /Implementation has not started/);
  assert.match(html, /Future phase/); assert.match(html, /<li>S-1: Timezone TBD<\/li>/); assert.doesNotMatch(html, /current spinning/);
});
test('preparation summary and pending input stay directly below the timeline throughout slice execution', () => {
  const slice = { id: 'S-1', title: 'Export', preparation: 'Prepared', open_items: [], external: [] };
  for (const status of [null, 'Prepared', 'In Progress', 'Paused', 'Complete']) {
    for (const waiting of [false, true]) {
      const html = renderEpicDashboard(state({ phase: 'complete', status: 'Complete', slices: [slice],
        pending: waiting ? { question: 'Continue this Epic?', options: ['Continue', 'Not now'] } : null,
        ...(status ? { implementation_orchestration: { version: 1, attempts: [{ attempt_id: 'attempt-1', slice_id: 'S-1', status }] } } : {}),
      }));
      const hint = html.indexOf('<p class="timeline-scroll-hint">');
      const afterHint = html.slice(html.indexOf('</p>', hint) + 4).trimStart();
      assert.ok(afterHint.startsWith('<div class="complete"'), `${status ?? 'Not started'}: preparation summary follows the timeline`);
      const summary = html.indexOf('<div class="complete"');
      const pending = html.indexOf('<section class="next-action pending-input"');
      const implementation = html.indexOf('<section aria-label="Slice implementation progress"');
      if (waiting) {
        assert.ok(summary < pending, 'the question follows the preparation summary');
        assert.match(html, /Epic workflow is waiting for your input/);
      } else assert.equal(pending, -1);
      if (status) {
        assert.ok(summary < implementation && implementation < html.indexOf('<h2>Artifacts'));
        if (waiting) assert.ok(pending < implementation, 'the question stays above slice progress');
        assert.match(html, /See implementation progress below\./);
        assert.doesNotMatch(html, /See implementation progress above/);
      } else {
        assert.ok(summary < implementation && implementation < html.indexOf('<h2>Artifacts'));
        assert.match(html, /id="slice-implementation"/);
        assert.match(html, /Implementation has not started/);
      }
    }
  }
});
test('readiness summary shows actual open items before artifacts and omits empty sections', () => {
  const html = renderEpicDashboard(state({ open_items: ['Confirm <retention>'], slice_open_items: ['Confirm <retention>'],
    architecture_input: { open_items: [{ question: 'Choose storage' }] },
    questions: [{ text: 'Schedule research', status: 'research' }, { text: 'Answered question', status: 'resolved' }],
    lld_mode: 'include', lld_input: { open_items: [{ question: 'Choose retry policy' }] },
    slices: [{ id: 'S-1', open_items: ['Confirm timezone'], external: ['Provision bucket'] }] }));
  const summary = html.match(/<details class="readiness-summary">([\s\S]*?)<\/details>/)[1];
  assert.match(summary, /<summary>Open decisions and prerequisites \(6\)<\/summary>/);
  assert.match(summary, /Suggested answers are recommendations, not confirmed decisions/);
  for (const item of ['Confirm &lt;retention&gt;', 'Choose storage', 'Schedule research', 'Choose retry policy', 'S-1: Confirm timezone', 'S-1 prerequisite: Provision bucket']) {
    assert.ok(summary.includes(`<li>${item}</li>`));
  }
  assert.equal((summary.match(/Confirm &lt;retention&gt;/g) ?? []).length, 1);
  assert.doesNotMatch(summary, /Answered question/);
  assert.ok(html.indexOf('<details class="readiness-summary">') < html.indexOf('<h2>Artifacts'));
  assert.doesNotMatch(html, /Open items and blockers|open items or prerequisites|product questions;/);
  for (const autonomy of ['interactive', 'autopilot']) {
    const empty = renderEpicDashboard(state({ autonomy }));
    assert.doesNotMatch(empty, /<details class="readiness-summary"|<h2>Publication|No publication recorded|Skipped: autopilot stays local|None recorded/);
  }
});
test('publication shows unique published links and hides unpublished or unsafe records', () => {
  const html = renderEpicDashboard(state({ publication: [
    { outcome: 'intent', text: 'Publish later', reference: 'https://example.com/planned' },
    { outcome: 'declined', text: 'Declined', reference: 'chat' },
    { outcome: 'failed', text: 'Failed', reference: 'https://example.com/failed' },
    { outcome: 'published', text: 'Design <page>', url: 'https://example.com/design?a=1&b=2', reference: 'chat' },
    { outcome: 'linked', text: 'Linked design', url: 'https://example.com/design?a=1&b=2' },
    { text: 'Created ticket', reference: 'https://example.com/ticket' },
    { text: 'Unsafe link', reference: 'javascript:alert(1)' },
    { text: 'Local only', reference: 'architecture.md' },
  ] }));
  assert.match(html, /<h2>Publication<\/h2><ul><li><a href="https:\/\/example.com\/design\?a=1&amp;b=2">Design &lt;page&gt;<\/a><\/li>/);
  assert.match(html, /<a href="https:\/\/example.com\/ticket">Created ticket<\/a>/);
  assert.doesNotMatch(html, /Publish later|Declined|Linked design|Unsafe link|Local only|example.com\/failed/);
});
test('the audit shows actual transitions and timestamps with only the two primary artifacts', () => {
  const html = renderEpicDashboard(state({ history: [
    { at: '2026-01-01T10:00:00Z', event: 'intake', phase: 'shape', status: 'In Progress', detail: '' },
    { at: '2026-01-01T10:01:00Z', event: 'epic', phase: 'epic-review', status: 'Paused', detail: 'Review <draft>' },
  ] }));
  assert.match(html, /<td>Intake<\/td><td>Shape<\/td>/);
  assert.match(html, /<td>Shape<\/td><td>Shape<\/td>/);
  assert.match(html, /Activity: Epic review/);
  assert.match(html, /data-ts="2026-01-01T10:01:00Z"/); assert.match(html, /Review &lt;draft&gt;/);
  assert.equal((html.match(/class="artifact-tile"/g) ?? []).length, 2);
  assert.doesNotMatch(html, /href="(?:decisions.jsonl|state.json)"/); assert.match(html, /alt="InsideOut AI"/);
});
test('artifacts are followed immediately by the combined audit and slicing details stay in Markdown', () => {
  const html = renderEpicDashboard(state({ slices: [{ id: 'S-1', preparation: 'Prepared', open_items: [], external: [] }] }));
  const headings = [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map((m) => m[1]);
  assert.deepEqual(headings.slice(0, 2), ['Artifacts', 'Audit log']);
  assert.doesNotMatch(html, /<h2>Slices<|Dependencies and implementation order|Proposed parallel groups|class="slice-table"/);
});
test('decision points join their transition once with actual choice, source, scope, and reference', () => {
  const html = renderEpicDashboard(state({ history: [
    { id: 'choose-slicing', at: '2026-01-01T10:01:00Z', event: 'decision', phase: 'slice', status: 'In Progress', detail: 'Choose functional slicing' },
  ], decisions: [{ id: 'choose-slicing', at: '2026-01-01T10:01:00Z', phase: 'slice', text: 'Choose functional slicing', source: 'user', scope: ['S-1', 'S-2'], reference: 'User chose option 1' }] }));
  assert.equal((html.match(/Choose functional slicing/g) ?? []).length, 1);
  assert.match(html, /Your decision: Choose functional slicing — S-1, S-2/);
  assert.equal((html.match(/class="audit-decision"/g) ?? []).length, 1);
});
test('legacy event ordering joins saved decisions and unlinked decisions keep their recorded chronology', () => {
  const html = renderEpicDashboard(state({ history: [
    { at: '2026-01-01T10:01:00Z', event: 'epic', phase: 'slice', status: 'In Progress', detail: '' },
  ], events: [{ id: 'saved-epic' }], decisions: [
    { id: 'old-choice', at: '2026-01-01T10:00:30Z', phase: 'shape', text: 'Retain source constraints', source: 'user', scope: 'epic', reference: 'Interview' },
    { id: 'saved-epic', at: '2026-01-01T10:01:00Z', phase: 'epic-review', text: 'Continue automatically; no user approval', source: 'automatic', scope: 'epic' },
  ] }));
  assert.equal((html.match(/class="audit-decision"/g) ?? []).length, 2);
  assert.ok(html.indexOf('Retain source constraints') > html.indexOf('Continue automatically'));
  assert.match(html, /Automatic decision:/); assert.doesNotMatch(html, /Your decision:[^<]*no user approval/);
});
test('audit displays latest first with descending stable row numbers and reverses tied timestamps by event order', () => {
  const html = renderEpicDashboard(state({ history: [
    { id: 'first', at: '2026-01-01T10:00:00Z', event: 'intake', phase: 'shape', status: 'In Progress', detail: 'Earliest entry' },
    { id: 'second', at: '2026-01-01T10:01:00Z', event: 'decision', phase: 'shape', status: 'In Progress', detail: 'Middle entry' },
    { id: 'third', at: '2026-01-01T10:01:00Z', event: 'epic', phase: 'epic-review', status: 'Paused', detail: 'Latest entry' },
  ] }));
  assert.ok(html.indexOf('Latest entry') < html.indexOf('Middle entry'));
  assert.ok(html.indexOf('Middle entry') < html.indexOf('Earliest entry'));
  const body = html.match(/<table class="audit-table">[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)[1];
  assert.deepEqual([...body.matchAll(/<tr><td>(\d+)<\/td>/g)].map((m) => Number(m[1])), [3, 2, 1]);
});
test('active and completed status banners stay visible without disclosure controls', () => {
  for (const status of ['In Progress', 'Complete']) {
    const html = renderEpicDashboard(state({ status, phase: status === 'Complete' ? 'complete' : 'shape' }));
    assert.doesNotMatch(html, /<details\b|<summary\b/);
    const banner = html.match(/<div class="(?:current-activity|next-action|complete)" role="status">([\s\S]*?)<\/div>/)[1];
    assert.doesNotMatch(banner, /<p\b/);
  }
});

test('pending, paused and stopped runs use the implement waiting card with all detail collapsed', () => {
  for (const workflow of [undefined, 'architecture']) for (const status of ['In Progress', 'Paused', 'Stopped']) {
    const html = renderEpicDashboard(state({ workflow, status, stop_reason: status === 'Stopped' ? 'Missing <source>' : null,
      pending: status === 'In Progress' ? { question: 'Choose <scope>', options: ['Keep', { label: 'Change', description: 'Review & revise' }] } : null }));
    const card = html.match(/<section class="next-action pending-input"[^>]*>([\s\S]*?)<\/section>/)[1];
    const [title, details] = card.split('<details');
    assert.match(title, /class="pending-title"/);
    assert.match(title, new RegExp(`${workflow ? 'Architecture' : 'Epic preparation'} ${status === 'Stopped' ? 'is stopped — action needed' : 'is waiting for your input'}`));
    assert.doesNotMatch(title, /Choose|Missing|Continue the shaping/);
    assert.match(details, new RegExp(`<summary>View ${status === 'Stopped' ? 'details' : 'question'}</summary>`));
    assert.doesNotMatch(details, /^[^>]*\bopen\b/);
    assert.match(details, /Reply in the orchestration conversation/);
    if (status === 'In Progress') {
      assert.match(details, /Choose &lt;scope&gt;/);
      assert.match(details, /<li>Keep<\/li>/);
      assert.match(details, /Change: Review &amp; revise/);
    } else assert.match(details, status === 'Stopped' ? /Missing &lt;source&gt;/ : /Continue the shaping interview/);
  }
});

test('refinement-enabled runs show Refine separately and retain it through epic approval', () => {
  const expected = ['Intake', 'Shape', 'Refine', 'Architecture', 'Detailed design', 'Slice', 'Prepared', 'Implement slices'];
  for (const [phase, active] of [['shape', 'Shape'], ['product-refinement', 'Refine'], ['epic-review', 'Refine'], ['architecture-repos', 'Architecture']]) {
    for (const status of ['In Progress', 'Paused', 'Stopped']) {
      const html = renderEpicDashboard(state({ ...withDesign, refinement_version: 1, phase, status }));
      assert.deepEqual(steps(html).map(label), expected);
      assert.equal((timeline(html).match(/aria-current="step"/g) ?? []).length, 1);
      assert.match(stage(html, active), /aria-current="step"/);
      assert.match(stage(html, active), new RegExp(`>${status}</span>`));
      assert.match(stage(html, 'Refine'), /close-the-gaps/);
      if (active === 'Refine') {
        assert.match(stage(html, 'Shape'), /phase-dot passed/);
        assert.match(stage(html, 'Architecture'), />Pending<\/span>/);
      }
      if (active === 'Architecture') assert.match(stage(html, 'Refine'), /phase-dot passed/);
    }
  }
  const automatic = renderEpicDashboard(state({ ...withDesign, refinement_version: 1, phase: 'epic-review', autonomy: 'autopilot' }));
  assert.match(stage(automatic, 'Refine'), /Automatic continuation/);
  const complete = renderEpicDashboard(state({ ...withDesign, refinement_version: 1, phase: 'complete', status: 'Complete' }));
  assert.equal(steps(complete).filter(step => step.includes('phase-dot passed')).length, 7);
  const architecture = renderEpicDashboard(state({ ...withDesign, refinement_version: 1, workflow: 'architecture', phase: 'architecture' }));
  assert.doesNotMatch(timeline(architecture), />Refine</);
});

test('audit From and To use timeline stage names while outcomes retain detailed activities', () => {
  const phases = [
    ['intake', 'Intake'], ['shape', 'Shape'], ['product-refinement', 'Refine'], ['epic-review', 'Refine'],
    ['architecture-choice', 'Architecture'], ['architecture-repos', 'Architecture'], ['architecture', 'Architecture'],
    ['architecture-review', 'Architecture'], ['architecture-publication', 'Architecture'],
    ['lld-choice', 'Detailed design'], ['lld', 'Detailed design'], ['lld-review', 'Detailed design'],
    ['slice', 'Slice'], ['spike-review', 'Resolve spikes'], ['spike-resolution', 'Resolve spikes'],
    ['followup-review', 'Review questions'], ['product-followup', 'Review questions'], ['architecture-followup', 'Review questions'],
    ['complete', 'Prepared'],
  ];
  const history = phases.map(([phase], i) => ({ at: `2026-01-01T10:00:${String(i).padStart(2, '0')}Z`, phase, event: 'decision', detail: '' }));
  const html = renderEpicDashboard(state({ ...withDesign, refinement_version: 1, phase: 'complete', status: 'Complete', history,
    spike_resolution: { status: 'complete' }, followup: { status: 'complete' } }));
  const circleNames = new Set(steps(html).map(label));
  const rows = [...html.matchAll(/<tr><td>[\s\S]*?<\/tr>/g)].map(row => [...row[0].matchAll(/<td>([\s\S]*?)<\/td>/g)].map(cell => cell[1]));
  assert.equal(rows.length, phases.length);
  rows.forEach((row, i) => {
    const originalIndex = phases.length - 1 - i;
    assert.equal(row[2], phases[Math.max(0, originalIndex - 1)][1]);
    assert.equal(row[3], phases[originalIndex][1]);
    assert.ok(circleNames.has(row[2])); assert.ok(circleNames.has(row[3]));
  });
  assert.match(html, /Activity: Product refinement/);
  assert.match(html, /Activity: Repositories/);
  assert.match(html, /Activity: Detail review/);
});

test('prepared launches count as waiting for approval while child waits stay distinct', () => {
  const value = state({ phase: 'complete', status: 'Complete', workflow: 'epic',
    slices: ['S-1', 'S-2', 'S-3'].map(id => ({ id, title: id, preparation: 'Prepared' })),
    implementation_orchestration: { attempts: [
      { attempt_id: 'a', slice_id: 'S-1', status: 'Prepared' },
      { attempt_id: 'b', slice_id: 'S-2', status: 'Paused', observation: { waiting: 'Approve checkout in child' } },
      { attempt_id: 'c', slice_id: 'S-3', status: 'Prepared', needs_reconciliation: true },
    ] } });
  const html = renderEpicDashboard(value);
  assert.match(html, /Preparation complete/);
  assert.match(html, /2 waiting for input/);
  assert.match(html, /Waiting for launch approval/);
  assert.match(html, /Launch session \/ Choose another slice \/ Not now/);
  assert.match(html, /Approve checkout in child/);
  assert.match(html, /Needs reconciliation/);
});

test('implementation joins the circle flow with links, counts and one current step', () => {
  const value = state({ phase: 'complete', status: 'Complete', slices: [{ id: 'S-1', title: 'Export' }],
    implementation_orchestration: { attempts: [{ attempt_id: 'a', slice_id: 'S-1', status: 'In Progress',
      observation: { checkpoint_at: '2026-12-11T10:00:00Z', dashboard: '/tmp/child dashboard.html' } }] } });
  let html = renderEpicDashboard(value);
  assert.match(stage(html, 'Prepared'), /phase-dot passed/);
  assert.match(stage(html, 'Implement slices'), /aria-current="step"/);
  assert.equal((timeline(html).match(/aria-current="step"/g) ?? []).length, 1);
  assert.match(stage(html, 'Implement slices'), /href="#slice-implementation"/);
  assert.match(html, /id="slice-implementation" tabindex="-1"/);
  assert.match(stage(html, 'Implement slices'), /0\/1 complete/);
  assert.match(stage(html, 'Implement slices'), /S-1 · <a href="\/tmp\/child%20dashboard.html"/);
  assert.match(stage(html, 'Implement slices'), /data-implementation-updated="2026-12-11T10:00:00Z"/);
  assert.doesNotMatch(stage(html, 'Implement slices'), /spinning|phase-duration|phase-cost/);
  assert.match(html, /No recent update — current session state unknown/);
  value.implementation_orchestration.attempts[0].status = 'Complete';
  html = renderEpicDashboard(value);
  assert.match(stage(html, 'Implement slices'), /phase-dot passed/);
  assert.match(stage(html, 'Implement slices'), /1\/1 complete/);
  assert.doesNotMatch(timeline(html), /aria-current/);
  value.phase = 'slice'; value.status = 'In Progress';
  html = renderEpicDashboard(value);
  assert.match(stage(html, 'Slice'), /aria-current/);
  assert.doesNotMatch(stage(html, 'Implement slices'), /aria-current|phase-dot passed/);
  assert.equal((timeline(html).match(/aria-current="step"/g) ?? []).length, 1);
  assert.equal(stage(renderEpicDashboard(state({ workflow: 'architecture' })), 'Implement slices'), undefined);
});
