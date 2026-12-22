#!/usr/bin/env node
// The local page server and the Claude side of its chat. Usage:
//   flow-server.mjs start <dir> [--open]     serve <dir>/flow.json; prints {pid, port, key, url}; runs until stopped
//   flow-server.mjs watch <dir>              print each new question from the page as one JSON line (for the Monitor tool)
//   flow-server.mjs reply <dir> [--to <id>] --text-file <path> [--variants a,b]   (no --to: an opening message)
//   flow-server.mjs stop <dir>
//   flow-server.mjs rebuild <dir> [--open]   re-render the page from flow.json with the newest design, then serve
//                                            it on a fresh server (the old one, holding older code, is stopped)
// Binds 127.0.0.1 only. Reads no log, database or network. Exit 0 ok, 1 error.
import { closeSync, existsSync, openSync, readFileSync, readSync, rmSync, statSync, watch, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { startServer, isFlowDir, WATCHER_PID_FILE } from '../lib/server.mjs';
import { renderFlow, FlowSpecError, TEMPLATES } from '../lib/flow.mjs';
import { appendChat, CHAT_FILE } from '../lib/chat.mjs';

const SERVER_FILE = '.server.json';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    open: { type: 'boolean', default: false },
    to: { type: 'string' },
    'text-file': { type: 'string' },
    variants: { type: 'string' },
  },
});
const [command, dir_arg] = positionals;
if (!['start', 'watch', 'reply', 'stop', 'rebuild'].includes(command) || !dir_arg) {
  console.error('usage: flow-server.mjs start|watch|reply|stop|rebuild <dir> [--open] [--text-file <path> [--to <id>] [--variants a,b]]');
  process.exit(1);
}
const dir = resolve(dir_arg);

const alive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
function running() {
  try {
    const info = JSON.parse(readFileSync(join(dir, SERVER_FILE), 'utf8'));
    return Number.isInteger(info.pid) && alive(info.pid) ? info : null;
  } catch {
    return null;
  }
}
// Remove a pid file only when it is still this process's, so a newer one is never deleted.
function removeOwn(file, matches) {
  try {
    if (matches(readFileSync(join(dir, file), 'utf8'))) rmSync(join(dir, file));
  } catch {
    // Already gone.
  }
}

async function start() {
  const existing = running();
  if (existing) {
    console.log(JSON.stringify(existing));
    return;
  }
  if (!isFlowDir(dir)) throw new Error(`${dir} has no flow.json`);
  const server = await startServer({ dir });
  const info = { pid: process.pid, port: server.port, key: server.key, url: server.url };
  writeFileSync(join(dir, SERVER_FILE), `${JSON.stringify(info)}\n`, { mode: 0o600 });
  console.log(JSON.stringify(info));
  if (values.open && process.platform === 'darwin') execFile('open', [server.url]);
  const shutdown = async () => {
    removeOwn(SERVER_FILE, (text) => JSON.parse(text).pid === process.pid);
    await server.close();
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

function watchChat() {
  writeFileSync(join(dir, WATCHER_PID_FILE), String(process.pid));
  const path = join(dir, CHAT_FILE);
  // Only what is asked from now on; earlier questions were answered, or asked while nobody listened.
  let offset = existsSync(path) ? statSync(path).size : 0;
  let partial = '';
  const drain = () => {
    if (!existsSync(path)) return;
    const size = statSync(path).size;
    if (size < offset) offset = 0;
    if (size === offset) return;
    const buffer = Buffer.alloc(size - offset);
    const fd = openSync(path, 'r');
    readSync(fd, buffer, 0, buffer.length, offset);
    closeSync(fd);
    offset = size;
    const lines = (partial + buffer.toString('utf8')).split('\n');
    partial = lines.pop();
    for (const line of lines) {
      try {
        if (JSON.parse(line).role === 'user') process.stdout.write(`${line}\n`);
      } catch {
        // Not a whole entry.
      }
    }
  };
  const watcher = watch(dir, (_event, name) => { if (name === CHAT_FILE) drain(); });
  // fs.watch can miss an event under load; a slow poll catches anything it dropped.
  const poll = setInterval(drain, 1000);
  const shutdown = () => {
    clearInterval(poll);
    watcher.close();
    removeOwn(WATCHER_PID_FILE, (text) => Number(text.trim()) === process.pid);
    process.exit(0);
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

function reply() {
  if (!values['text-file']) throw new Error('reply needs --text-file <path> (and --to <id> when it answers a question)');
  const text = readFileSync(values['text-file'], 'utf8').trim();
  if (!text) throw new Error('the reply text is empty');
  const variants_added = values.variants ? values.variants.split(',').map((id) => id.trim()).filter(Boolean) : [];
  const entry = { role: 'claude', text, variants_added };
  if (values.to) entry.reply_to = values.to;
  console.log(JSON.stringify(appendChat(dir, entry)));
}

function stop() {
  const info = running();
  if (!info) {
    rmSync(join(dir, SERVER_FILE), { force: true });
    console.log('not running');
    return;
  }
  process.kill(info.pid, 'SIGTERM');
  rmSync(join(dir, SERVER_FILE), { force: true });
  console.log(`stopped ${info.url.split('?')[0]}`);
}

/** The page from the data as it is, with the newest design; nothing is traced or changed. */
async function rebuild() {
  // Render first: a flow.json the newest rules refuse leaves the running server as it was.
  let html;
  try {
    html = renderFlow(JSON.parse(readFileSync(join(dir, 'flow.json'), 'utf8')), readFileSync(TEMPLATES.diagram, 'utf8'));
  } catch (error) {
    console.error(error.message);
    process.exit(error instanceof FlowSpecError || error instanceof SyntaxError ? 4 : 1);
  }
  writeFileSync(join(dir, 'flow.diagram.html'), html);
  const old = running();
  if (old) {
    process.kill(old.pid, 'SIGTERM');
    for (let waited = 0; alive(old.pid) && waited < 5000; waited += 100) await new Promise((resolve) => setTimeout(resolve, 100));
    rmSync(join(dir, SERVER_FILE), { force: true });
  }
  await start();
}

try {
  if (command === 'rebuild') await rebuild();
  if (command === 'start') await start();
  if (command === 'watch') watchChat();
  if (command === 'reply') reply();
  if (command === 'stop') stop();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
