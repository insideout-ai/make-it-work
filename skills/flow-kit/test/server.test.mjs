import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync, execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startServer } from '../lib/server.mjs';
import { readChat } from '../lib/chat.mjs';

const FIXTURE = fileURLToPath(new URL('./fixtures/process-example.flow.json', import.meta.url));
const CLI = fileURLToPath(new URL('../bin/flow-server.mjs', import.meta.url));

function ticketDir() {
  const dir = mkdtempSync(join(tmpdir(), 'flow-server-'));
  copyFileSync(FIXTURE, join(dir, 'flow.json'));
  return dir;
}

async function withServer(fn) {
  const dir = ticketDir();
  const server = await startServer({ dir });
  const at = (path) => `${server.url.split('?')[0].replace(/\/$/, '')}${path}${path.includes('?') ? '&' : '?'}key=${server.key}`;
  try {
    await fn({ dir, server, at });
  } finally {
    await server.close();
  }
}

const ask = (at, body) => fetch(at('/ask'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('the server binds 127.0.0.1 and refuses a request without the key', async () => {
  await withServer(async ({ server }) => {
    assert.equal(new URL(server.url).hostname, '127.0.0.1');
    const bare = server.url.split('?')[0];
    for (const path of ['', 'process', 'chat', 'events']) assert.equal((await fetch(`${bare}${path}`)).status, 403, path);
    assert.equal((await fetch(`${bare}chat?key=wrong`)).status, 403);
  });
});

test('GET / renders the page with the process and sets the key cookie', async () => {
  await withServer(async ({ at, server }) => {
    const res = await fetch(at('/'));
    assert.equal(res.status, 200);
    assert.match(await res.text(), /"flows":\[/);
    assert.match(res.headers.get('set-cookie'), new RegExp(`flow_key_${server.port}=${server.key}.*HttpOnly`, 'i'));
    const with_cookie = await fetch(`${server.url.split('?')[0]}chat`, { headers: { cookie: `flow_key_${server.port}=${server.key}` } });
    assert.equal(with_cookie.status, 200);
  });
});

test('POST /ask refuses an empty or too long message and saves nothing', async () => {
  await withServer(async ({ at, dir }) => {
    assert.equal((await ask(at, { text: '   ' })).status, 400);
    assert.equal((await ask(at, { text: 'x'.repeat(4001) })).status, 400);
    assert.equal((await fetch(at('/ask'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: 'not json' })).status, 400);
    assert.equal(existsSync(join(dir, 'chat.jsonl')), false);
  });
});

test('POST /ask saves the message masked, and GET /chat returns it', async () => {
  await withServer(async ({ at, dir }) => {
    const res = await ask(at, { text: ' hi 12345678901234567895379 ', flow: 'completion', variant: 'fails' });
    assert.equal(res.status, 200);
    const { id } = await res.json();
    assert.match(id, /^u-/);
    const [entry] = readChat(dir);
    assert.equal(entry.text, 'hi …5379');
    assert.equal(entry.role, 'user');
    assert.deepEqual([entry.flow, entry.variant], ['completion', 'fails']);
    assert.deepEqual((await (await fetch(at('/chat'))).json()).map((e) => e.id), [id]);
  });
});

test('an invalid flow.json gives 422 with problems, and the page keeps the last good version', async () => {
  await withServer(async ({ at, dir }) => {
    assert.equal((await fetch(at('/process'))).status, 200);
    writeFileSync(join(dir, 'flow.json'), '{ "schema": 3, ');
    const res = await fetch(at('/process'));
    assert.equal(res.status, 422);
    assert.ok((await res.json()).problems.length > 0);
    const page = await fetch(at('/'));
    assert.equal(page.status, 200);
    assert.match(await page.text(), /"flows":\[/);

    writeFileSync(join(dir, 'flow.json'), JSON.stringify({ schema: 3, title: 'x' }));
    const invalid = await fetch(at('/process'));
    assert.equal(invalid.status, 422);
    assert.ok((await invalid.json()).problems.some((p) => /summary is required/.test(p)));
  });
});

test('an events client hears about a new chat message, and the Claude status', async () => {
  await withServer(async ({ at, dir }) => {
    const controller = new AbortController();
    const res = await fetch(at('/events'), { signal: controller.signal });
    assert.equal(res.headers.get('content-type'), 'text/event-stream');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let seen = '';
    const until = async (pattern) => {
      const deadline = Date.now() + 5000;
      while (!pattern.test(seen)) {
        if (Date.now() > deadline) throw new Error(`no ${pattern} in: ${seen}`);
        const { value, done } = await reader.read();
        if (done) break;
        seen += decoder.decode(value);
      }
    };
    await until(/event: status\ndata: \{"claude":"not connected"\}/);
    await ask(at, { text: 'hello' });
    await until(/event: update\ndata: \{"what":"chat"\}/);

    writeFileSync(join(dir, '.watcher.pid'), String(process.pid));
    writeFileSync(join(dir, 'flow.json'), JSON.stringify({ ...JSON.parse(readFileSync(FIXTURE, 'utf8')), title: 'changed' }));
    await until(/event: update\ndata: \{"what":"flow"\}/);
    await until(/event: status\ndata: \{"claude":"connected"\}/);
    controller.abort();
  });
});

const freePort = (port) => new Promise((resolve) => {
  const probe = createServer().once('error', () => resolve(false)).once('listening', () => probe.close(() => resolve(true)));
  probe.listen(port, '127.0.0.1');
});

function firstLine(child) {
  return new Promise((resolve, reject) => {
    let out = '';
    child.stdout.on('data', (chunk) => { out += chunk; if (out.includes('\n')) resolve(out.split('\n')[0]); });
    child.once('exit', (code) => reject(new Error(`exited ${code} before printing: ${out}`)));
  });
}

test('CLI: start twice prints the same url, stop frees the port', async () => {
  const dir = ticketDir();
  const server = spawn('node', [CLI, 'start', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const first = JSON.parse(await firstLine(server));
    const again = JSON.parse(execFileSync('node', [CLI, 'start', dir], { encoding: 'utf8' }).trim());
    assert.equal(again.url, first.url);
    assert.equal((await fetch(first.url)).status, 200);
    execFileSync('node', [CLI, 'stop', dir]);
    await new Promise((resolve) => server.once('exit', resolve));
    assert.equal(existsSync(join(dir, '.server.json')), false);
    assert.equal(await freePort(first.port), true);
  } finally {
    server.kill();
  }
});

test('CLI: watch prints each new question and removes its pid file on SIGTERM', async () => {
  const dir = ticketDir();
  const watcher = spawn('node', [CLI, 'watch', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const deadline = Date.now() + 5000;
    while (!existsSync(join(dir, '.watcher.pid'))) {
      if (Date.now() > deadline) throw new Error('no .watcher.pid');
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    const line = firstLine(watcher);
    const { appendChat } = await import('../lib/chat.mjs');
    appendChat(dir, { role: 'claude', text: 'not a question' });
    const asked = appendChat(dir, { role: 'user', text: 'what if the gateway kept the amount?' });
    assert.equal(JSON.parse(await line).id, asked.id);
    const exited = new Promise((resolve) => watcher.once('exit', resolve));
    watcher.kill('SIGTERM');
    await exited;
    assert.equal(existsSync(join(dir, '.watcher.pid')), false);
  } finally {
    watcher.kill();
  }
});

test('CLI: reply appends a masked Claude line linked to the question', () => {
  const dir = ticketDir();
  const text_file = join(dir, 'reply.txt');
  writeFileSync(text_file, 'Added fix-c2 for card 4111111111111111.');
  const saved = JSON.parse(execFileSync('node', [CLI, 'reply', dir, '--to', 'u-1', '--text-file', text_file, '--variants', 'fix-c2,fix-c3'], { encoding: 'utf8' }).trim());
  assert.equal(saved.role, 'claude');
  assert.equal(saved.reply_to, 'u-1');
  assert.deepEqual(saved.variants_added, ['fix-c2', 'fix-c3']);
  assert.deepEqual(readChat(dir), [saved]);
  assert.doesNotMatch(saved.text, /4111111111111111/);
});

test('fix pass: two servers on one machine each read only their own cookie', async () => {
  await withServer(async ({ server: one }) => {
    await withServer(async ({ server: two }) => {
      const both = `flow_key_${one.port}=${one.key}; flow_key_${two.port}=${two.key}`;
      for (const server of [one, two]) assert.equal((await fetch(`${server.url.split('?')[0]}chat`, { headers: { cookie: both } })).status, 200);
      assert.equal((await fetch(`${two.url.split('?')[0]}chat`, { headers: { cookie: `flow_key_${one.port}=${one.key}` } })).status, 403);
    });
  });
});

test('fix pass: a question from another page or as a plain form is refused', async () => {
  await withServer(async ({ at, server, dir }) => {
    const other = await fetch(at('/ask'), { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:5555' }, body: JSON.stringify({ text: 'run rm -rf' }) });
    assert.equal(other.status, 403);
    const plain = await fetch(at('/ask'), { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ text: 'hi' }) });
    assert.equal(plain.status, 415);
    assert.equal(existsSync(join(dir, 'chat.jsonl')), false);
    const own = await fetch(at('/ask'), { method: 'POST', headers: { 'content-type': 'application/json', origin: new URL(server.url).origin }, body: JSON.stringify({ text: 'hi' }) });
    assert.equal(own.status, 200);
  });
});

test('CLI: reply without --to is an opening message from Claude', () => {
  const dir = ticketDir();
  const text_file = join(dir, 'open.txt');
  writeFileSync(text_file, 'I split the process into 4 flows. Ask here to change that.');
  const saved = JSON.parse(execFileSync('node', [CLI, 'reply', dir, '--text-file', text_file], { encoding: 'utf8' }).trim());
  assert.equal(saved.role, 'claude');
  assert.equal(saved.reply_to, undefined);
  assert.deepEqual(readChat(dir), [saved]);
});

test('the server draws with the flow code on disk now, not the code it started with', () => {
  const source = readFileSync(fileURLToPath(new URL('../lib/server.mjs', import.meta.url)), 'utf8');
  assert.match(source, /import\(`\.\/flow\.mjs\?v=\$\{/);
});

test('CLI: rebuild stops the running server, re-renders the page and serves it again', async () => {
  const dir = ticketDir();
  const first_server = spawn('node', [CLI, 'start', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  const first = JSON.parse(await firstLine(first_server));
  writeFileSync(join(dir, 'flow.diagram.html'), 'stale');
  const again = spawn('node', [CLI, 'rebuild', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const second = JSON.parse(await firstLine(again));
    await new Promise((resolve) => (first_server.exitCode !== null ? resolve() : first_server.once('exit', resolve)));
    assert.notEqual(second.pid, first.pid);
    assert.match(readFileSync(join(dir, 'flow.diagram.html'), 'utf8'), /"flows":\[/);
    assert.equal((await fetch(second.url)).status, 200);
    assert.equal(JSON.parse(readFileSync(join(dir, '.server.json'), 'utf8')).pid, second.pid);
  } finally {
    execFileSync('node', [CLI, 'stop', dir]);
    again.kill();
    first_server.kill();
  }
});

test('CLI: rebuild refuses an invalid flow.json and leaves the running server alone', async () => {
  const dir = ticketDir();
  const server = spawn('node', [CLI, 'start', dir], { stdio: ['ignore', 'pipe', 'inherit'] });
  try {
    const first = JSON.parse(await firstLine(server));
    writeFileSync(join(dir, 'flow.json'), JSON.stringify({ schema: 3, title: 'x' }));
    const result = spawnSync('node', [CLI, 'rebuild', dir], { encoding: 'utf8' });
    assert.equal(result.status, 4);
    assert.match(result.stderr, /summary is required/);
    assert.equal(JSON.parse(readFileSync(join(dir, '.server.json'), 'utf8')).pid, first.pid);
  } finally {
    execFileSync('node', [CLI, 'stop', dir]);
    server.kill();
  }
});
