// The implementation run a person starts from the flow page: one child process (bin/implement-runner.mjs)
// that runs /make-it-work:implement, with its questions and permission prompts shown on the page.
// Everything the page shows is saved masked to implement.jsonl, one JSON line per event.
import { spawn } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { maskChat } from './chat.mjs';
import { mask } from './mask.mjs';

export const IMPLEMENT_FILE = 'implement.jsonl';
export const IMPLEMENT_COMMAND = '/make-it-work:implement';
const RUNNER = fileURLToPath(new URL('../bin/implement-runner.mjs', import.meta.url));
const MAX_EVENTS = 2000;

/**
 * Where the run works: the folder that holds .claude/skills, walking up from the flow folder (the standalone
 * install). Under a plugin install the workspace has no such folder, so a flow folder at
 * <workspace>/docs/flows/<name> names its workspace by its own place.
 */
export function workspaceOf(dir) {
  let at = dir;
  for (let depth = 0; depth < 8; depth += 1) {
    if (existsSync(join(at, '.claude', 'skills'))) return at;
    const up = dirname(at);
    if (up === at) break;
    at = up;
  }
  const flows = dirname(dir);
  const docs = dirname(flows);
  if (basename(flows) === 'flows' && basename(docs) === 'docs' && dirname(docs) !== docs) return dirname(docs);
  return null;
}

const CAUSE_WORDS = { customer: 'the request itself', setup: 'definitions or configuration', external: 'an outside party' };

/**
 * What the page may offer. A run is started for a ticket, so:
 *   a ticket on the page                → Implement;
 *   no ticket, diagnosed as our bug     → "Open a ticket" first, Implement once the ticket is on the page;
 *   no ticket, anything else            → neither: there is nothing to implement.
 */
export function implementGate(spec) {
  // A page drawn inside an implement run is that run's own picture: it never starts another.
  if (spec?.drawn_by === 'implement') return { implement: false, open_ticket: false, reason: 'Drawn inside an implement run: the run that drew it is the implementation.' };
  if (spec?.ticket?.key) return { implement: true, open_ticket: false, reason: null };
  const cause = spec?.diagnosis?.cause;
  if (cause === 'bug') return { implement: false, open_ticket: true, reason: 'This bug has no ticket yet. Open one, and the fix can be implemented from here.' };
  if (cause) return { implement: false, open_ticket: false, reason: `Not a bug in our code: the cause is ${CAUSE_WORDS[cause] || cause}. Nothing to implement.` };
  return { implement: false, open_ticket: false, reason: 'No ticket and no diagnosis yet.' };
}

/**
 * The talk about opening the ticket, for the page to show beside the button: every request the button sent
 * and Claude's replies to them. `state` says whose turn it is:
 *   none     → nothing asked yet: the button is offered;
 *   asked    → the last word is the person's: Claude is working on it, nothing more can be sent;
 *   question → the last word is Claude's (it needs something, or could not open it): an answer box is offered.
 */
export function ticketTalk(chat) {
  const requests = new Set(chat.filter((entry) => entry.kind === 'open_ticket').map((entry) => entry.id));
  const thread = chat
    .filter((entry) => entry.kind === 'open_ticket' || (entry.role === 'claude' && requests.has(entry.reply_to)))
    .map(({ id, role, text, at }) => ({ id, role, text, at }));
  const last = thread.at(-1);
  return { state: !last ? 'none' : last.role === 'claude' ? 'question' : 'asked', thread };
}

/** A tracker project key the person may type next to "Open a ticket". */
export const PROJECT_KEY = /^[A-Z][A-Z0-9_]{1,19}$/;

/** What the run is started for: the ticket key, or the folder itself when the page began from a request id. */
export function targetOf(spec, dir, workspace) {
  return spec?.ticket?.key || relative(workspace, dir);
}

/** Proposed variants a run can be started from, as the page lists them. */
export function proposedVariants(spec) {
  return (spec?.flows ?? []).flatMap((flow) => (flow.variants ?? [])
    .filter((variant) => Array.isArray(variant.changes))
    .map((variant) => ({ flow: flow.id, id: variant.id, label: variant.label, origin: variant.origin })));
}

export function buildPrompt({ target, flow_dir, flow, variant, label }) {
  const chosen = variant ? ` The fix chosen on the flow page is "${variant}" (${label}) in flow "${flow}".` : '';
  return `${IMPLEMENT_COMMAND} ${target} Use the flow analysis in ${flow_dir}/ (flow.json, notes.md, chat.jsonl) as input.${chosen}`;
}

/** The progress page make-it-work keeps for a ticket, when a run has created one. */
export function statusPage(workspace, target) {
  const folder = join(workspace, 'make-it-work', target);
  try {
    const name = readdirSync(folder).find((file) => file.endsWith('-status.html'));
    if (!name) return null;
    const path = join(folder, name);
    return { path, at: statSync(path).mtimeMs };
  } catch {
    return null;
  }
}

/** True when make-it-work already holds work for this ticket, from this page or from a terminal. */
export function existingRun(workspace, target) {
  try {
    return readdirSync(join(workspace, 'make-it-work', target)).length > 0;
  } catch {
    return false;
  }
}

function readEvents(dir) {
  const path = join(dir, IMPLEMENT_FILE);
  if (!existsSync(path)) return [];
  const events = [];
  for (const line of readFileSync(path, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    try { events.push(JSON.parse(line)); } catch { /* a line cut short by a crash is skipped */ }
  }
  return events.slice(-MAX_EVENTS);
}

/**
 * One run at a time per flow folder. `onEvent` is called after each saved event, so the server can tell the page.
 * `runner` and `node` are replaceable for tests.
 */
export function createImplement({ dir, workspace, onEvent = () => {}, runner = RUNNER, node = process.execPath }) {
  let child = null;
  let status = 'idle';
  let count = 0;
  const pending = new Map();

  function save(event) {
    const saved = { ...event, n: ++count, at: new Date().toISOString() };
    if (typeof saved.text === 'string') saved.text = maskChat(saved.text);
    if (saved.input) saved.input = mask(saved.input);
    appendFileSync(join(dir, IMPLEMENT_FILE), `${JSON.stringify(saved)}\n`);
    onEvent(saved);
    return saved;
  }
  const setStatus = (next, why) => { status = next; save({ kind: 'status', status: next, ...(why ? { text: why } : {}) }); };
  const toRunner = (message) => child?.stdin.write(`${JSON.stringify(message)}\n`);

  function fromRunner(message) {
    if (message.type === 'init') {
      if (status === 'starting') setStatus('running');
    } else if (message.type === 'text') {
      save({ kind: 'text', text: message.text });
    } else if (message.type === 'tool') {
      save({ kind: 'tool', tool: message.tool });
    } else if (message.type === 'ask') {
      // The unmasked input stays in memory only: an answer must carry the questions back exactly as asked.
      pending.set(message.id, message);
      save({ kind: 'ask', ask: message.id, what: message.kind, tool: message.tool, input: message.input });
      status = 'waiting';
    } else if (message.type === 'withdrawn') {
      if (pending.delete(message.id)) save({ kind: 'answered', ask: message.id, text: 'Withdrawn by the run.' });
      if (!pending.size && status === 'waiting') status = 'running';
    } else if (message.type === 'turn') {
      save({ kind: 'turn', text: message.error ? `The run stopped with: ${message.outcome}` : 'Waiting for your next message.' });
      status = 'your turn';
    } else if (message.type === 'error') {
      save({ kind: 'error', text: message.message });
    }
  }

  function start({ target, flow, variant, label }) {
    if (child) return { error: 'A run is already going for this page.' };
    count = readEvents(dir).length;
    pending.clear();
    const prompt = buildPrompt({ target, flow_dir: relative(workspace, dir), flow, variant, label });
    child = spawn(node, [runner], { cwd: workspace, stdio: ['pipe', 'pipe', 'inherit'] });
    const mine = child;
    setStatus('starting', prompt);
    createInterface({ input: mine.stdout }).on('line', (line) => {
      try { fromRunner(JSON.parse(line)); } catch { /* not a message */ }
    });
    mine.on('error', (error) => save({ kind: 'error', text: error.message }));
    mine.on('exit', () => {
      if (child === mine) child = null;
      pending.clear();
      setStatus('ended');
    });
    toRunner({ type: 'start', prompt, cwd: workspace });
    return { ok: true };
  }

  function answer(id, reply) {
    const asked = pending.get(id);
    if (!asked) return { error: 'That question is no longer waiting.' };
    let text;
    if (asked.kind === 'question') {
      const answers = {};
      for (const question of asked.input.questions ?? []) {
        const given = reply?.answers?.[question.question];
        const value = Array.isArray(given) ? given.filter((one) => typeof one === 'string' && one).join(', ') : given;
        if (typeof value !== 'string' || !value.trim()) return { error: `No answer for: ${question.question}` };
        answers[question.question] = value.trim().slice(0, 2000);
      }
      toRunner({ type: 'answer', id, reply: { answers } });
      text = Object.entries(answers).map(([question, value]) => `${question} → ${value}`).join('\n');
    } else {
      const decision = ['allow', 'allow_run', 'deny'].includes(reply?.decision) ? reply.decision : 'deny';
      toRunner({ type: 'answer', id, reply: { decision } });
      text = { allow: 'Allowed once', allow_run: `Allowed ${asked.tool} for this run`, deny: 'Denied' }[decision];
    }
    pending.delete(id);
    save({ kind: 'answered', ask: id, text });
    if (!pending.size) status = 'running';
    return { ok: true };
  }

  function say(text) {
    if (!child) return { error: 'No run is going.' };
    toRunner({ type: 'say', text });
    save({ kind: 'user', text });
    status = 'running';
    return { ok: true };
  }

  function stop() {
    if (!child) return { error: 'No run is going.' };
    const mine = child;
    toRunner({ type: 'stop' });
    setTimeout(() => { if (child === mine) mine.kill('SIGINT'); }, 3000).unref();
    return { ok: true };
  }

  return {
    start, answer, say, stop,
    state: () => ({ status: child ? status : (status === 'ended' ? 'ended' : 'idle'), waiting: [...pending.keys()], events: readEvents(dir) }),
    close: () => { if (child) child.kill('SIGINT'); },
  };
}
