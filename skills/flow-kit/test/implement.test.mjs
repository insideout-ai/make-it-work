import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../lib/server.mjs';
import { buildPrompt, proposedVariants, IMPLEMENT_FILE } from '../lib/implement.mjs';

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
