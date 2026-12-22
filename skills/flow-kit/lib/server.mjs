// Serves one ticket's flow page on 127.0.0.1 and carries the chat between the page and the Claude session.
// Every request needs the session key: ?key= on the first load, then the cookie that load sets.
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync, watch } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { join } from 'node:path';
import { TEMPLATES } from './flow.mjs';
import { appendChat, readChat, CHAT_FILE } from './chat.mjs';
import { createImplement, existingRun, implementGate, proposedVariants, statusPage, targetOf, ticketTalk, workspaceOf, IMPLEMENT_FILE, PROJECT_KEY } from './implement.mjs';

export const FLOW_FILE = 'flow.json';
export const WATCHER_PID_FILE = '.watcher.pid';
const MAX_TEXT = 4000;
const MAX_BODY = 64 * 1024;
const STATUS_EVERY_MS = 5000;
const DEBOUNCE_MS = 200;

/** The Claude session is connected while its watcher process is alive. */
export function claudeStatus(dir) {
  try {
    const pid = Number(readFileSync(join(dir, WATCHER_PID_FILE), 'utf8').trim());
    if (!Number.isInteger(pid) || pid <= 0) return 'not connected';
    process.kill(pid, 0);
    return 'connected';
  } catch {
    return 'not connected';
  }
}

// The drawing code is loaded again whenever flow.mjs changes on disk, so a page refresh always gets
// the same version of the code as of the template (a server keeps running across skill updates).
const FLOW_CODE = new URL('./flow.mjs', import.meta.url);
let flow_code = null;
let flow_code_at = null;
async function flowCode() {
  const at = statSync(FLOW_CODE).mtimeMs;
  if (at !== flow_code_at) {
    flow_code = await import(`./flow.mjs?v=${at}`);
    flow_code_at = at;
  }
  return flow_code;
}

/** flow.json as an expanded process, or the problems that stop it from being drawn. */
async function loadProcess(dir) {
  let spec;
  try {
    spec = JSON.parse(readFileSync(join(dir, FLOW_FILE), 'utf8'));
  } catch (error) {
    return { problems: [`${FLOW_FILE} could not be read: ${error.message}`] };
  }
  const { validateFlow, expandProcess } = await flowCode();
  const problems = validateFlow(spec);
  return problems.length ? { problems } : { spec, process: expandProcess(spec) };
}

function sameKey(given, key) {
  const a = Buffer.from(String(given ?? ''));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Cookies are shared by every port on 127.0.0.1, so each server's cookie carries its port in its name.
const cookieKey = (req, name) => new RegExp(`(?:^|;\\s*)${name}=([^;]+)`).exec(req.headers.cookie || '')?.[1];

function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'content-type': type, 'cache-control': 'no-store', ...headers });
  res.end(type.startsWith('application/json') ? JSON.stringify(body) : body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('body too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export function startServer({ dir, port = 0, key = randomBytes(16).toString('hex'), implement_runner }) {
  const clients = new Set();
  // The implementation run a person may start from the page; null when the folder is outside a workspace.
  const workspace = workspaceOf(dir);
  let implement = null;
  let last_page = null;
  let last_status = claudeStatus(dir);
  let cookie_name = null;
  let own_origin = null;

  // The page as last rendered from a valid flow.json, so a half-saved file never blanks it.
  async function page() {
    const loaded = await loadProcess(dir);
    // The template is read on every render, so a newer page design shows on the next reload.
    if (loaded.spec) last_page = (await flowCode()).renderFlow(loaded.spec, readFileSync(TEMPLATES.diagram, 'utf8'));
    return last_page;
  }

  const push = (event, data) => {
    for (const res of clients) res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };
  const pushStatus = (force) => {
    const status = claudeStatus(dir);
    if (force || status !== last_status) push('status', { claude: status });
    last_status = status;
  };

  // One watch on the folder catches files that are replaced or created, not only edited in place.
  const timers = new Map();
  const watcher = watch(dir, (_event, name) => {
    const what = name === FLOW_FILE ? 'flow' : name === CHAT_FILE ? 'chat' : name === WATCHER_PID_FILE ? 'status' : name === IMPLEMENT_FILE ? 'implement' : null;
    if (!what) return;
    clearTimeout(timers.get(what));
    timers.set(what, setTimeout(() => {
      if (what === 'status') pushStatus(false);
      else { push('update', { what }); pushStatus(false); }
    }, DEBOUNCE_MS));
  });
  const heartbeat = setInterval(() => pushStatus(true), STATUS_EVERY_MS);

  if (workspace) implement = createImplement({ dir, workspace, ...(implement_runner ? { runner: implement_runner } : {}) });
  const readSpec = () => { try { return JSON.parse(readFileSync(join(dir, FLOW_FILE), 'utf8')); } catch { return null; } };
  /** Only this page may change anything: same checks as a chat question, and the body must be JSON. */
  async function ownJson(req, res) {
    const origin = req.headers.origin;
    const site = req.headers['sec-fetch-site'];
    if ((origin && origin !== own_origin) || (site && site !== 'same-origin')) { send(res, 403, { error: 'forbidden' }); return null; }
    if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) { send(res, 415, { error: 'content-type must be application/json' }); return null; }
    try {
      const body = JSON.parse(await readBody(req));
      if (body && typeof body === 'object') return body;
      send(res, 400, { error: 'body must be a JSON object' });
    } catch (error) {
      send(res, error.status || 400, { error: error.status ? 'message too large' : 'body must be JSON' });
    }
    return null;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const from_query = url.searchParams.get('key');
    if (!sameKey(from_query ?? cookieKey(req, cookie_name), key)) return send(res, 403, { error: 'forbidden' });
    const route = `${req.method} ${url.pathname}`;
    try {
      if (route === 'GET /') {
        const html = await page();
        if (!html) return send(res, 422, (await loadProcess(dir)).problems.join('\n'), 'text/plain; charset=utf-8');
        return send(res, 200, html, 'text/html; charset=utf-8', { 'set-cookie': `${cookie_name}=${key}; HttpOnly; SameSite=Strict; Path=/` });
      }
      if (route === 'GET /process') {
        const loaded = await loadProcess(dir);
        return loaded.problems ? send(res, 422, { problems: loaded.problems }) : send(res, 200, loaded.process);
      }
      if (route === 'GET /chat') return send(res, 200, readChat(dir));
      if (route === 'POST /ask') {
        // Another page on 127.0.0.1 gets the cookie too (SameSite ignores the port): only this page may ask.
        const origin = req.headers.origin;
        const site = req.headers['sec-fetch-site'];
        if ((origin && origin !== own_origin) || (site && site !== 'same-origin')) return send(res, 403, { error: 'forbidden' });
        // A cross-site form can post text/plain without asking first; JSON needs a preflight this server never grants.
        if (!/^application\/json\b/i.test(req.headers['content-type'] || '')) return send(res, 415, { error: 'content-type must be application/json' });
        let body;
        try {
          body = JSON.parse(await readBody(req));
        } catch (error) {
          return send(res, error.status || 400, { error: error.status ? 'message too large' : 'body must be JSON' });
        }
        const text = typeof body?.text === 'string' ? body.text.trim() : '';
        if (!text || text.length > MAX_TEXT) return send(res, 400, { error: `text must be 1 to ${MAX_TEXT} characters` });
        const asString = (value) => (typeof value === 'string' && value ? value.slice(0, 200) : null);
        const saved = appendChat(dir, { role: 'user', text, flow: asString(body.flow), variant: asString(body.variant) });
        return send(res, 200, { id: saved.id });
      }
      if (url.pathname.startsWith('/implement')) {
        if (!implement) return send(res, 404, { error: 'no workspace found above this folder' });
        const spec = readSpec();
        const target = targetOf(spec, dir, workspace);
        const gate = implementGate(spec);
        // What was said about opening the ticket, and whose turn it is.
        const talk = gate.open_ticket ? ticketTalk(readChat(dir)) : { state: 'none', thread: [] };
        if (route === 'GET /implement') {
          return send(res, 200, { ...implement.state(), target, gate, ticket: talk, ticket_asked: talk.state === 'asked', variants: proposedVariants(spec), existing: existingRun(workspace, target), progress: statusPage(workspace, target)?.at ?? null });
        }
        if (route === 'GET /implement/progress') {
          const found = statusPage(workspace, target);
          return found ? send(res, 200, readFileSync(found.path, 'utf8'), 'text/html; charset=utf-8') : send(res, 404, { error: 'no progress page yet' });
        }
        if (req.method !== 'POST') return send(res, 404, { error: 'not found' });
        const body = await ownJson(req, res);
        if (!body) return undefined;
        let result;
        if (route === 'POST /implement/ticket') {
          // The click is the person's own request. The ticket is opened by the Claude session that watches this
          // page, through whatever tracker connector it has: this server never talks to a tracker.
          if (!gate.open_ticket) return send(res, 409, { error: gate.implement ? 'This page already has a ticket.' : gate.reason });
          if (claudeStatus(dir) !== 'connected') return send(res, 409, { error: 'Claude is not connected, so nobody can open the ticket.' });
          if (talk.state === 'asked') return send(res, 409, { error: 'A ticket was already asked for. Claude is working on it.' });
          if (talk.state === 'question') {
            // Claude asked something about the ticket (which project, a field the tracker requires): the answer
            // is given here, beside its question, and goes back the same way.
            const answer = typeof body.answer === 'string' ? body.answer.trim() : '';
            if (!answer || answer.length > 500) return send(res, 400, { error: 'Type your answer (up to 500 characters).' });
            const saved = appendChat(dir, { role: 'user', kind: 'open_ticket', text: `About the ticket: ${answer}`, answer, reply_to: talk.thread.at(-1).id });
            return send(res, 200, { ok: true, id: saved.id });
          }
          const project = typeof body.project === 'string' ? body.project.trim().toUpperCase() : '';
          if (project && !PROJECT_KEY.test(project)) return send(res, 400, { error: 'A project key looks like PAY or CLCT.' });
          const chosen = proposedVariants(spec).find((one) => one.flow === body.flow && one.id === body.variant);
          const text = `Open a ticket for this bug${project ? ` in project ${project}` : ''}.${chosen ? ` Proposed fix to describe: ${chosen.label}.` : ''}`;
          const saved = appendChat(dir, { role: 'user', kind: 'open_ticket', text, ...(project ? { project } : {}), flow: chosen?.flow ?? null, variant: chosen?.id ?? null });
          return send(res, 200, { ok: true, id: saved.id });
        }
        if (route === 'POST /implement/start') {
          if (!gate.implement) return send(res, 409, { error: gate.reason });
          // Typing the ticket key is the person's own go-ahead; a click alone never starts a run.
          if (body.confirm !== target) return send(res, 400, { error: `type ${target} to start` });
          const chosen = proposedVariants(spec).find((one) => one.flow === body.flow && one.id === body.variant);
          if (body.variant && !chosen) return send(res, 400, { error: 'that fix is not on this page' });
          result = implement.start({ target, flow: chosen?.flow, variant: chosen?.id, label: chosen?.label });
        } else if (route === 'POST /implement/answer') {
          result = implement.answer(String(body.id ?? ''), body);
        } else if (route === 'POST /implement/say') {
          const text = typeof body.text === 'string' ? body.text.trim() : '';
          if (!text || text.length > MAX_TEXT) return send(res, 400, { error: `text must be 1 to ${MAX_TEXT} characters` });
          result = implement.say(text);
        } else if (route === 'POST /implement/stop') {
          result = implement.stop();
        } else {
          return send(res, 404, { error: 'not found' });
        }
        return result.error ? send(res, 409, result) : send(res, 200, result);
      }
      if (route === 'GET /events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(`event: status\ndata: ${JSON.stringify({ claude: claudeStatus(dir) })}\n\n`);
        clients.add(res);
        req.on('close', () => clients.delete(res));
        return undefined;
      }
      return send(res, 404, { error: 'not found' });
    } catch (error) {
      return send(res, 500, { error: error.message });
    }
  });

  return page().then(() => new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const bound = server.address().port;
      cookie_name = `flow_key_${bound}`;
      own_origin = `http://127.0.0.1:${bound}`;
      resolve({
        url: `http://127.0.0.1:${bound}/?key=${key}`,
        port: bound,
        key,
        close: () => new Promise((done) => {
          clearInterval(heartbeat);
          for (const timer of timers.values()) clearTimeout(timer);
          watcher.close();
          implement?.close();
          for (const res of clients) res.end();
          clients.clear();
          server.closeAllConnections?.();
          server.close(() => done());
        }),
      });
    });
  }));
}

export const isFlowDir = (dir) => existsSync(join(dir, FLOW_FILE));
