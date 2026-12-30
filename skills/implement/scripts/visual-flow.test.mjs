import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm, access } from 'node:fs/promises';
import os from 'node:os';
import { initializeWorkflow } from './workflow.mjs';
import { parseState } from './render-status.mjs';

async function fixture(t) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'vf-run-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' }).toString().trim();
  git('init', '-q', '-b', 'main'); git('config', 'user.email', 'fixture@example.invalid'); git('config', 'user.name', 'Fixture');
  await writeFile(artifactJoin(root, 'source.js'), 'module.exports = 1;\n');
  git('add', '.'); git('commit', '-qm', 'baseline'); git('switch', '-qc', 'DEMO');
  const input = { autonomy: 'autonomous', repos: [root], base: 'main', branch_guard: 'Existing feature branch' };
  const fields = async (extra) => parseState(await readFile((await initializeWorkflow(root, { ...input, ...extra })).state, 'utf8')).fields;
  return { root, input, fields };
}

test('visual flow is an explicit new-run opt-in, available in every autonomy mode', async t => {
  const f = await fixture(t);
  assert.equal((await f.fields({ ticket: 'PLAIN' })).visual_flow_version, undefined);
  assert.equal((await f.fields({ ticket: 'OFF', visual_flow: false })).visual_flow_version, undefined);
  assert.equal((await f.fields({ ticket: 'ON', visual_flow: true })).visual_flow_version, '1');
  for (const autonomy of ['guided', 'autopilot']) {
    assert.equal((await f.fields({ ticket: `ON-${autonomy}`, autonomy, visual_flow: true })).visual_flow_version, '1');
  }
});

test('a visual flow value that is not a boolean is refused before any state is written', async t => {
  const f = await fixture(t);
  for (const value of ['true', 1, null]) {
    await assert.rejects(initializeWorkflow(f.root, { ...f.input, ticket: 'BAD', visual_flow: value }), /visual_flow must be boolean/);
  }
  await assert.rejects(access(artifactJoin(f.root, 'make-it-work/BAD')));
});

// ── The dashboard embeds the drawn page.
const { renderStatus, generateDashboard } = await import('./render-status.mjs');
const { mkdir } = await import('node:fs/promises');
const path = (await import('node:path')).default;

async function startedRun(t, visual_flow) {
  const f = await fixture(t);
  const init = await initializeWorkflow(f.root, { ...f.input, ticket: 'DASH', visual_flow });
  return { ...f, state: init.state, directory: path.dirname(init.state) };
}
// The page keeps the name its own renderer gives it, so no artifact naming helper here.
const page = (directory) => path.join(directory, 'artifacts', 'visual-flow', 'flow.diagram.html');
const drawPage = async (directory) => { await mkdir(path.dirname(page(directory)), { recursive: true }); await writeFile(page(directory), '<!doctype html><title>flow</title>'); };
const dashboard = async (state) => readFile(await generateDashboard(state), 'utf8');

test('the dashboard embeds the drawn page for a visual-flow run, with a link to open it alone', async t => {
  const run = await startedRun(t, true);
  await drawPage(run.directory);
  const html = await dashboard(run.state);
  assert.match(html, /<section data-dashboard-section="visual-flow"/);
  assert.match(html, /<iframe[^>]*\bdata-src="artifacts\/visual-flow\/flow\.diagram\.html"[^>]*\bsandbox="allow-scripts"/);
  assert.match(html, /<a href="artifacts\/visual-flow\/flow\.diagram\.html" target="_blank"/);
});

test('the dashboard says the page is not drawn yet, and shows nothing for a run without the flag', async t => {
  const waiting = await startedRun(t, true);
  const before = await dashboard(waiting.state);
  assert.match(before, /<section data-dashboard-section="visual-flow"/);
  assert.match(before, /Not drawn yet/);
  assert.doesNotMatch(before, /<iframe/);

  const plain = await startedRun(t, false);
  await drawPage(plain.directory);
  const html = await dashboard(plain.state);
  assert.doesNotMatch(html, /visual-flow/);
  assert.doesNotMatch(html, /<iframe/);
});

test('templates without the placeholder still render', async t => {
  const run = await startedRun(t, true);
  const state = parseState(await readFile(run.state, 'utf8'));
  const html = renderStatus({ state, template: '<p>{{TICKET}}</p>', logoBase64: '', visualFlow: 'artifacts/visual-flow/flow.diagram.html' });
  assert.equal(html, '<p>DASH</p>');
});

// ── The first drawing is a step of its own, with a pause to look at it.
const { projectVisualFlow, buildTimeline, groupFinalization } = await import('./render-status.mjs');
const { applyWorkflow } = await import('./workflow.mjs');
const { createHash } = await import('node:crypto');
const { openDashboard } = await import('./open-dashboard.mjs');

function timelineOf(outcomes, { phase = 'close-the-gaps', flag = '1' } = {}) {
  const rows = [['start', 'context-check', 'New run'], ['context-check', 'close-the-gaps', 'context-ready'], ...outcomes];
  const audit = rows.map(([from, to, outcome, note], index) => ({ number: index + 1, from, to, outcome, note, epoch: index * 1000 }));
  const state = { audit, fields: { visual_flow_version: flag, phase, final_package_version: '1' } };
  const view = projectVisualFlow(groupFinalization(buildTimeline(state)), state);
  return { names: view.slots.map((slot) => slot.phase), active: view.activeSlot.phase, row: (name) => view.slots.find((slot) => slot.phase === name)?.activationRow?.number ?? null };
}
const same = (outcome, note) => ['close-the-gaps', 'close-the-gaps', outcome, note];

test('the drawing is its own step until it was looked at, then Refinement starts', () => {
  const drawing = timelineOf([same('Activity: Drawing how the process works today.', { kind: 'activity' }), same('Awaiting user input: Look [pending-input: visual-flow-review]')]);
  assert.deepEqual(drawing.names.slice(0, 3), ['context-check', 'visual-flow', 'close-the-gaps']);
  assert.equal(drawing.active, 'visual-flow');
  assert.equal(drawing.row('close-the-gaps'), null);
  for (const end of ['Input visual-flow-review resolved: Start the questions', 'Decision: Visual flow — Investigation drawn', 'Awaiting user input: Wave 1 [pending-input: wave-1]']) {
    const refining = timelineOf([same(end)]);
    assert.equal(refining.active, 'close-the-gaps', end);
    assert.equal(refining.row('visual-flow'), 2);
    assert.equal(refining.row('close-the-gaps'), 3);
  }
});

test('a run without the flag, or one that skipped the drawing, keeps its ordinary timeline', () => {
  assert.ok(!timelineOf([], { flag: 'none' }).names.includes('visual-flow'));
  const reused = timelineOf([['close-the-gaps', 'plan', 'Spec saved']], { phase: 'plan' });
  assert.equal(reused.active, 'plan');
  assert.equal(reused.row('visual-flow'), null);
  assert.equal(reused.row('close-the-gaps'), 2);
});

test('waiting for the person to look scrolls the dashboard to the drawing, and only then', async t => {
  const run = await startedRun(t, true);
  await drawPage(run.directory);
  const apply = async (event) => applyWorkflow({ root: run.root, statePath: run.state, input: { repos: [run.root], expected_hash: createHash('sha256').update(await readFile(run.state)).digest('hex'), ...event } });
  await apply({ id: 'ready', event: 'context-ready' });
  assert.doesNotMatch(await dashboard(run.state), /scrollIntoView/);
  await apply({ id: 'look', event: 'await-input', pending: { id: 'visual-flow-review', kind: 'question', question: 'Start the refinement questions?', choices: [{ id: 'continue', label: 'Start the questions' }, { id: 'correct', label: 'Something in the drawing is wrong' }] } });
  const waiting = await dashboard(run.state);
  assert.match(waiting, /scrollIntoView/);
  assert.match(waiting, /Ready for you to look at/);
  await apply({ id: 'looked', event: 'resolve-input', pending_id: 'visual-flow-review', answer: 'continue', source: 'user', via: 'question' });
  assert.doesNotMatch(await dashboard(run.state), /scrollIntoView/);
});

test('the dashboard opens in a local browser only, and a browser that fails is not an error', async t => {
  const run = await startedRun(t, true);
  await dashboard(run.state);
  const calls = [];
  const exec = async (...args) => { calls.push(args); };
  const mac = { platform: 'darwin', env: {}, exec };
  const opened = await openDashboard(run.state, mac);
  assert.equal(opened.opened, true);
  assert.deepEqual(calls.map(([command, args]) => [command, args]), [['open', [opened.dashboard]]]);
  assert.match(opened.dashboard, /-status\.html$/);
  assert.equal((await openDashboard(run.state, { ...mac, env: { SSH_CONNECTION: 'x' } })).opened, false);
  assert.equal((await openDashboard(run.state, { ...mac, platform: 'linux' })).opened, false);
  assert.equal((await openDashboard(run.state, { ...mac, exec: async () => { throw new Error('no browser'); } })).opened, false);
  const auto = await initializeWorkflow(run.root, { ...run.input, ticket: 'AUTO', autonomy: 'autopilot', visual_flow: true });
  assert.equal((await openDashboard(auto.state, mac)).opened, false);
  assert.equal(calls.length, 1);
});

// ── The frame is reopened where the person left it.
const { VISUAL_FLOW_VIEW } = await import('./render-status.mjs');
const { runInNewContext } = await import('node:vm');

function dashboardPage(stored) {
  const store = new Map(stored ? [['miw-visual-flow-view:/run/status.html', stored]] : []);
  const frame = { dataset: { src: 'artifacts/visual-flow/flow.diagram.html' }, contentWindow: {}, src: null };
  let listener = null;
  runInNewContext(VISUAL_FLOW_VIEW.replace(/<\/?script>/g, ''), {
    document: { querySelector: () => frame },
    location: { pathname: '/run/status.html' },
    sessionStorage: { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) },
    addEventListener: (type, fn) => { if (type === 'message') listener = fn; },
  });
  return { frame, store, send: (source, data) => listener({ source, data }) };
}

test('the frame opens at its start the first time and at the saved view after a reload', () => {
  assert.equal(dashboardPage().frame.src, 'artifacts/visual-flow/flow.diagram.html');
  const page = dashboardPage();
  page.send(page.frame.contentWindow, { type: 'flow-view', hash: 'flow=main&view=services&step=6&open=fix-u1,fix-u2&y=420' });
  const stored = page.store.get('miw-visual-flow-view:/run/status.html');
  assert.equal(stored, 'flow=main&view=services&step=6&open=fix-u1,fix-u2&y=420');
  assert.equal(dashboardPage(stored).frame.src, 'artifacts/visual-flow/flow.diagram.html#flow=main&view=services&step=6&open=fix-u1,fix-u2&y=420');
});

test('only the framed page can set the view, and only with a plain hash', () => {
  const page = dashboardPage();
  page.send({}, { type: 'flow-view', hash: 'flow=other' });
  page.send(page.frame.contentWindow, { type: 'something-else', hash: 'flow=other' });
  page.send(page.frame.contentWindow, { type: 'flow-view', hash: 'flow=x"><script>' });
  page.send(page.frame.contentWindow, { type: 'flow-view', hash: 'a'.repeat(2001) });
  assert.equal(page.store.size, 0);
  assert.equal(dashboardPage('javascript:alert(1) x').frame.src, 'artifacts/visual-flow/flow.diagram.html');
});
