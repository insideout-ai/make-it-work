import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../lib/server.mjs';
import { buildPrompt, implementGate, proposedVariants, workspaceOf, IMPLEMENT_FILE } from '../lib/implement.mjs';
import { appendChat, readChat } from '../lib/chat.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/process-example.flow.json', import.meta.url));
const FAKE = fileURLToPath(new URL('../test-support/fake-runner.mjs', import.meta.url));
const SPEC = JSON.parse(readFileSync(FIXTURE, 'utf8'));
const TARGET = SPEC.ticket.key;

/** A workspace with a flow folder inside it, and a server whose runs use the fake runner. */
async function setup() {
  const workspace = mkdtempSync(join(tmpdir(), 'flow-impl-'));
  mkdirSync(join(workspace, '.claude', 'skills'), { recursive: true });
  const dir = join(workspace, 'docs', 'flows', TARGET);
  mkdirSync(dir, { recursive: true });
  cpSync(FIXTURE, join(dir, 'flow.json'));
  const server = await startServer({ dir, implement_runner: FAKE });
  const origin = `http://127.0.0.1:${server.port}`;
  const call = async (path, body, headers = {}) => {
    const res = await fetch(`${origin}${path}${path.includes('?') ? '&' : '?'}key=${server.key}`, body === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json', origin, ...headers }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const until = async (check) => {
    for (let tries = 0; tries < 100; tries += 1) {
      const state = (await call('/implement')).body;
      if (check(state)) return state;
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error('the run never got there');
  };
  return { workspace, dir, server, call, until };
}

test('the page lists the proposed fixes and nothing is running at first', async () => {
  const { server, call } = await setup();
  try {
    const { status, body } = await call('/implement');
    assert.equal(status, 200);
    assert.equal(body.status, 'idle');
    assert.equal(body.target, TARGET);
    assert.deepEqual(body.variants.map((one) => one.id), proposedVariants(SPEC).map((one) => one.id));
    assert.ok(body.variants.length > 0);
    assert.equal(body.existing, false);
  } finally { await server.close(); }
});

test('a run starts only when the ticket key is typed, and only from this page', async () => {
  const { server, call } = await setup();
  try {
    assert.equal((await call('/implement/start', { confirm: 'yes' })).status, 400);
    assert.equal((await call('/implement/start', { confirm: TARGET, flow: 'x', variant: 'not-there' })).status, 400);
    assert.equal((await call('/implement/start', { confirm: TARGET }, { origin: 'http://127.0.0.1:1' })).status, 403);
    assert.equal((await call('/implement/start', { confirm: TARGET }, { 'content-type': 'text/plain' })).status, 415);
    assert.equal((await call('/implement')).body.status, 'idle');
  } finally { await server.close(); }
});

test('questions and permission prompts wait on the page and the answers reach the run', async () => {
  const { dir, server, call, until } = await setup();
  try {
    const fix = proposedVariants(SPEC)[0];
    assert.equal((await call('/implement/start', { confirm: TARGET, flow: fix.flow, variant: fix.id })).status, 200);
    assert.equal((await call('/implement/start', { confirm: TARGET })).status, 409, 'one run at a time');

    let state = await until((one) => one.waiting.includes('a1'));
    assert.equal(state.status, 'waiting');
    const started = state.events.find((event) => event.kind === 'status' && event.status === 'starting');
    assert.equal(started.text, buildPrompt({ target: TARGET, flow_dir: `docs/flows/${TARGET}`, flow: fix.flow, variant: fix.id, label: fix.label }));
    assert.match(started.text, /^\/make-it-work:implement /);
    assert.doesNotMatch(started.text, /--autopilot/);
    const asked = state.events.find((event) => event.kind === 'ask' && event.ask === 'a1');
    assert.equal(asked.input.questions[0].question, 'Which mode?');

    assert.equal((await call('/implement/answer', { id: 'a1', answers: {} })).status, 409, 'every question needs an answer');
    assert.equal((await call('/implement/answer', { id: 'a1', answers: { 'Which mode?': 'Guided' } })).status, 200);
    state = await until((one) => one.waiting.includes('a2'));
    assert.ok(state.events.some((event) => event.kind === 'text' && event.text === 'answer was: {"Which mode?":"Guided"}'));

    assert.equal((await call('/implement/answer', { id: 'a2', decision: 'allow' })).status, 200);
    state = await until((one) => one.status === 'your turn');
    assert.ok(state.events.some((event) => event.text === 'decision was: allow'));
    assert.equal((await call('/implement/answer', { id: 'a2', decision: 'allow' })).status, 409, 'an answered question is closed');

    assert.equal((await call('/implement/say', { text: 'go on' })).status, 200);
    state = await until((one) => one.events.some((event) => event.text === 'you said: go on'));

    assert.equal((await call('/implement/stop', {})).status, 200);
    state = await until((one) => one.status === 'ended');
    assert.equal((await call('/implement/say', { text: 'still there?' })).status, 409);

    const saved = readFileSync(join(dir, IMPLEMENT_FILE), 'utf8');
    assert.doesNotMatch(saved, /\d{12,}/, 'what the run says is masked before it is saved');
  } finally { await server.close(); }
});

test('the progress page of make-it-work is served once a run has written it', async () => {
  const { workspace, server, call } = await setup();
  try {
    assert.equal((await call('/implement/progress')).status, 404);
    const folder = join(workspace, 'make-it-work', TARGET);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, `miw-${TARGET}-status.html`), '<!doctype html><title>progress</title>');
    const state = (await call('/implement')).body;
    assert.equal(state.existing, true);
    assert.ok(state.progress > 0);
    const res = await fetch(`http://127.0.0.1:${server.port}/implement/progress?key=${server.key}`);
    assert.equal(res.status, 200);
    assert.match(await res.text(), /<title>progress<\/title>/);
  } finally { await server.close(); }
});

// ── A run is for a ticket: what the page offers when it began from an id.

/** The same page, begun from an operation id: no ticket, a subject, and the given diagnosis. */
async function setupFromId(cause, { plugin = false } = {}) {
  const workspace = mkdtempSync(join(tmpdir(), 'flow-gate-'));
  if (!plugin) mkdirSync(join(workspace, '.claude', 'skills'), { recursive: true });
  const dir = join(workspace, 'docs', 'flows', 'op-1');
  mkdirSync(dir, { recursive: true });
  const spec = structuredClone(SPEC);
  delete spec.ticket;
  spec.subject = { kind: 'operation_id', id: '…7911' };
  if (cause) spec.diagnosis = { cause, action: 'Do the one thing that fixes it.' }; else delete spec.diagnosis;
  for (const flow of spec.flows) for (const variant of flow.variants) if (variant.origin === 'ticket') variant.origin = 'claude';
  writeFileSync(join(dir, 'flow.json'), JSON.stringify(spec));
  const server = await startServer({ dir, implement_runner: FAKE });
  const origin = `http://127.0.0.1:${server.port}`;
  const call = async (path, body) => {
    const res = await fetch(`${origin}${path}?key=${server.key}`, body === undefined ? {} : {
      method: 'POST', headers: { 'content-type': 'application/json', origin }, body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const connect = () => writeFileSync(join(dir, '.watcher.pid'), String(process.pid));
  const addTicket = () => { spec.ticket = { key: 'PAY-900', type: 'bug' }; writeFileSync(join(dir, 'flow.json'), JSON.stringify(spec)); };
  return { workspace, dir, server, call, connect, addTicket };
}

test('the gate: a ticket implements, a bug without one opens a ticket, anything else offers neither', () => {
  assert.deepEqual(implementGate({ ticket: { key: 'PAY-1', type: 'feature' } }), { implement: true, open_ticket: false, reason: null });
  assert.equal(implementGate({ subject: {}, ticket: { key: 'PAY-1', type: 'bug' }, diagnosis: { cause: 'external' } }).implement, true);
  const bug = implementGate({ subject: {}, diagnosis: { cause: 'bug' } });
  assert.equal(bug.implement, false);
  assert.equal(bug.open_ticket, true);
  for (const cause of ['customer', 'setup', 'external']) {
    const gate = implementGate({ subject: {}, diagnosis: { cause } });
    assert.equal(gate.implement || gate.open_ticket, false, cause);
    assert.match(gate.reason, /Not a bug/);
  }
  assert.equal(implementGate({ subject: {} }).open_ticket, false);
  // A page an implement run drew for itself never starts another run.
  const own = implementGate({ ticket: { key: 'PAY-1', type: 'bug' }, drawn_by: 'implement', diagnosis: { cause: 'bug' } });
  assert.deepEqual([own.implement, own.open_ticket], [false, false]);
});

test('a flow folder under a plugin install names its workspace by its own place', () => {
  const workspace = mkdtempSync(join(tmpdir(), 'flow-plugin-'));
  const dir = join(workspace, 'docs', 'flows', 'PAY-1');
  mkdirSync(dir, { recursive: true });
  assert.equal(workspaceOf(dir), workspace);
  const stray = join(workspace, 'elsewhere', 'PAY-1');
  mkdirSync(stray, { recursive: true });
  assert.equal(workspaceOf(stray), null);
});

test('a bug with no ticket cannot be implemented, and a ticket is asked for through the chat', async () => {
  const { dir, server, call, connect, addTicket } = await setupFromId('bug', { plugin: true });
  try {
    const first = (await call('/implement')).body;
    assert.deepEqual([first.gate.implement, first.gate.open_ticket, first.ticket_asked], [false, true, false]);
    assert.equal((await call('/implement/start', { confirm: first.target })).status, 409);
    // Nobody is listening yet: the request would be lost.
    assert.equal((await call('/implement/ticket', {})).status, 409);
    connect();
    assert.equal((await call('/implement/ticket', { project: 'not a key!' })).status, 400);
    const asked = await call('/implement/ticket', { project: 'pay' });
    assert.equal(asked.status, 200);
    const entry = readChat(dir).at(-1);
    assert.deepEqual([entry.role, entry.kind, entry.project], ['user', 'open_ticket', 'PAY']);
    assert.match(entry.text, /Open a ticket for this bug in project PAY/);
    assert.equal((await call('/implement')).body.ticket_asked, true);
    // One request at a time: a second press opens no second ticket.
    assert.equal((await call('/implement/ticket', {})).status, 409);
    // Claude asks something: the page shows it beside the button and the answer goes back the same way.
    const question = appendChat(dir, { role: 'claude', text: 'Which bug type: Regression or Progression?', reply_to: entry.id });
    const waiting = (await call('/implement')).body;
    assert.equal(waiting.ticket.state, 'question');
    assert.deepEqual(waiting.ticket.thread.map((one) => one.role), ['user', 'claude']);
    assert.equal(waiting.ticket_asked, false);
    assert.equal((await call('/implement/ticket', {})).status, 400);
    assert.equal((await call('/implement/ticket', { answer: 'Progression' })).status, 200);
    const answer = readChat(dir).at(-1);
    assert.deepEqual([answer.kind, answer.answer, answer.reply_to], ['open_ticket', 'Progression', question.id]);
    assert.equal((await call('/implement')).body.ticket.state, 'asked');
    assert.equal((await call('/implement/ticket', { answer: 'again' })).status, 409);
    // The session records the new ticket beside the subject: now the run can start.
    addTicket();
    const after = (await call('/implement')).body;
    assert.deepEqual([after.gate.implement, after.gate.open_ticket, after.target], [true, false, 'PAY-900']);
    assert.equal((await call('/implement/ticket', {})).status, 409);
    assert.equal((await call('/implement/start', { confirm: 'PAY-900' })).status, 200);
  } finally { await server.close(); }
});

test('a request that is not our bug offers neither a ticket nor a run', async () => {
  const { server, call, connect } = await setupFromId('external');
  try {
    connect();
    const state = (await call('/implement')).body;
    assert.deepEqual([state.gate.implement, state.gate.open_ticket], [false, false]);
    assert.equal((await call('/implement/ticket', {})).status, 409);
    assert.equal((await call('/implement/start', { confirm: state.target })).status, 409);
  } finally { await server.close(); }
});
