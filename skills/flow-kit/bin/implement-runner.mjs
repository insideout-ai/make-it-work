#!/usr/bin/env node
// One Claude Code run, started by the flow page's server for the person who clicked Start.
// It talks to the server in JSON lines: the server sends start / answer / say / stop on stdin;
// this process prints init / text / ask / turn / error / closed on stdout.
// Every question the run asks (AskUserQuestion) and every permission prompt goes to the page and waits there.
import { createInterface } from 'node:readline';

const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

// Messages the person types on the page, fed to the run one at a time; the run stays open between them.
const inbox = [];
let wake = null;
let closed = false;
const pushUser = (text) => { inbox.push(text); wake?.(); };
async function* userMessages() {
  while (!closed) {
    while (inbox.length) {
      yield { type: 'user', message: { role: 'user', content: inbox.shift() }, parent_tool_use_id: null, session_id: '' };
    }
    await new Promise((resolve) => { wake = resolve; });
    wake = null;
  }
}

const waiting = new Map();
let ask_count = 0;
const allowed_for_run = new Set();
// Tools whose every use is shown to the person, even after "allow for this run" on another tool.
const ASK_EVERY_TIME = new Set(['Bash']);

/** Sends one question or permission prompt to the page and waits for the person's answer. */
function ask(kind, tool, input, signal) {
  const id = `a${++ask_count}`;
  return new Promise((resolve) => {
    waiting.set(id, resolve);
    signal?.addEventListener('abort', () => { if (waiting.delete(id)) { out({ type: 'withdrawn', id }); resolve(null); } });
    out({ type: 'ask', id, kind, tool, input });
  });
}

async function canUseTool(tool, input, options) {
  if (tool === 'AskUserQuestion') {
    const reply = await ask('question', tool, { questions: input.questions }, options?.signal);
    if (!reply) return { behavior: 'deny', message: 'The question was withdrawn before it was answered.' };
    const updated = { questions: input.questions, answers: reply.answers ?? {} };
    if (reply.response) updated.response = reply.response;
    return { behavior: 'allow', updatedInput: updated };
  }
  if (allowed_for_run.has(tool)) return { behavior: 'allow', updatedInput: input };
  const reply = await ask('permission', tool, input, options?.signal);
  // A shell command is approved one at a time: "for this run" would cover every later command, whatever it does.
  if (reply?.decision === 'allow_run' && !ASK_EVERY_TIME.has(tool)) allowed_for_run.add(tool);
  if (reply?.decision === 'allow' || reply?.decision === 'allow_run') return { behavior: 'allow', updatedInput: input };
  return { behavior: 'deny', message: reply?.message || 'The person at the flow page denied this action.' };
}

async function run({ prompt, cwd }) {
  let sdk;
  try {
    sdk = await import('@anthropic-ai/claude-agent-sdk');
  } catch {
    out({ type: 'error', message: 'The Claude Agent SDK is not installed. Run "npm install" in .claude/skills/flow-kit and start again.' });
    return;
  }
  pushUser(prompt);
  const command = /^\/([\w:-]+)/.exec(prompt)?.[1] ?? null;
  try {
    for await (const message of sdk.query({ prompt: userMessages(), options: { cwd, canUseTool, settingSources: ['user', 'project', 'local'] } })) {
      if (message.type === 'system' && message.subtype === 'init') {
        const known = !command || (message.slash_commands || []).includes(command);
        out({ type: 'init', session_id: message.session_id, command, command_known: known });
        if (!known) { out({ type: 'error', message: `This machine has no /${command} command.` }); break; }
      } else if (message.type === 'assistant' && !message.parent_tool_use_id) {
        for (const block of message.message?.content ?? []) {
          if (block.type === 'text' && block.text.trim()) out({ type: 'text', text: block.text });
          else if (block.type === 'tool_use' && block.name !== 'AskUserQuestion') out({ type: 'tool', tool: block.name });
        }
      } else if (message.type === 'result') {
        out({ type: 'turn', outcome: message.subtype, error: message.is_error === true });
      }
    }
  } catch (error) {
    out({ type: 'error', message: String(error?.message || error) });
  }
}

let started = false;
const lines = createInterface({ input: process.stdin });
lines.on('line', (line) => {
  let message;
  try { message = JSON.parse(line); } catch { return; }
  if (message.type === 'start' && !started) {
    started = true;
    run(message).finally(() => { out({ type: 'closed' }); process.exit(0); });
  } else if (message.type === 'answer') {
    const resolve = waiting.get(message.id);
    if (resolve) { waiting.delete(message.id); resolve(message.reply ?? {}); }
  } else if (message.type === 'say' && typeof message.text === 'string') {
    pushUser(message.text);
  } else if (message.type === 'stop') {
    closed = true;
    wake?.();
    for (const [id, resolve] of waiting) { waiting.delete(id); resolve(null); }
    setTimeout(() => process.exit(0), 1500).unref();
  }
});
lines.on('close', () => process.exit(0));
