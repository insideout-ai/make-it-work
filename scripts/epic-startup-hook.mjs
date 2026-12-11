#!/usr/bin/env node
import path from 'node:path';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { artifactJoin } from './lib/artifact-path.mjs';
import { atomicWrite, digest } from './lib/artifacts.mjs';
import { hasStartupLink } from './lib/startup-link.mjs';
import { runtimeObjects } from '../skills/implement/scripts/runtime-output.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
const parent = event => !event.isMeta && !event.isSynthetic && !event.isSidechain && !event.parent_tool_use_id && !event.parentToolUseId;
const hasLink = (text, startup) => hasStartupLink(text, startup.dashboard, 'Open Epic dashboard');

export function epicStartupProgress(events) {
  const calls = new Set();
  let startup = null, initializationId = null, announced = false;
  for (const event of events) {
    if (!parent(event)) continue;
    const content = event.message?.content;
    // A new user turn is a resume, not a fresh initialization obligation.
    if (event.type === 'user' && (typeof content === 'string' || Array.isArray(content) && !content.some(p => p.type === 'tool_result'))) {
      startup = null; initializationId = null; announced = false; calls.clear();
    }
    for (const part of Array.isArray(content) ? content : []) {
      if (event.type === 'assistant' && part.type === 'tool_use' && ['Bash', 'exec_command'].includes(part.name)) {
        const command = part.input?.command ?? part.input?.cmd ?? '';
        const words = command.match(/"[^"]*"|'[^']*'|\S+/g)?.map(s => s.replace(/^(['"])(.*)\1$/, '$2')) ?? [];
        if (path.basename(words[0] ?? '') === 'node' && words[1] === controller && words[2] === 'init') calls.add(part.id);
      }
      if (event.type === 'user' && part.type === 'tool_result' && !part.is_error && calls.has(part.tool_use_id)) {
        const output = typeof part.content === 'string' ? part.content : (part.content ?? []).filter(p => p.type === 'text').map(p => p.text).join('\n');
        for (const value of runtimeObjects(output)) {
          if (value.startup_version !== 1 || value.workflow !== 'epic' || typeof value.run !== 'string' ||
              typeof value.directory !== 'string' || !path.isAbsolute(value.directory) || path.basename(value.directory) !== value.run ||
              typeof value.startup_message !== 'string' || typeof value.dashboard !== 'string' || typeof value.state_path !== 'string') continue;
          startup = value; initializationId = part.tool_use_id; announced = false;
        }
      }
      if (startup && event.type === 'assistant' && part.type === 'text' && hasLink(part.text ?? '', startup)) announced = true;
    }
  }
  return { startup, initializationId, announced };
}

async function readRegular(file) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 256 * 1024 * 1024) throw new Error('Not a bounded regular file.');
    return await handle.readFile('utf8');
  } finally { await handle.close(); }
}

async function context(input, progress) {
  const s = progress.startup;
  if (path.basename(path.dirname(s.directory)) !== 'make-it-work' || await realpath(s.directory) !== s.directory ||
      s.state_path !== artifactJoin(s.directory, 'state.json') || s.dashboard !== artifactJoin(s.directory, 'dashboard.html')) throw new Error('Startup paths do not match the run.');
  const state = JSON.parse(await readRegular(s.state_path));
  if (state.run !== s.run || state.workflow !== 'epic' || !hasLink(s.startup_message, s)) throw new Error('Startup does not match the saved Epic.');
  const binding = { version: 1, run: s.run, created_at: state.created_at,
    sessionHash: digest(`${input.session_id ?? ''}\0${path.resolve(input.transcript_path)}`),
    initializationHash: digest(progress.initializationId), dashboardHash: digest(s.dashboard) };
  return { state, binding, receipt: artifactJoin(s.directory, 'startup-confirmation.json') };
}

function reminder(startup) {
  return `The Epic dashboard exists, but its link needs an ASSISTANT CHAT MESSAGE. Tool output does not send it. Before any further tool, emit this exact clickable link as a standalone assistant response and finish the response:\n\n${startup.startup_message}\n\nThe Stop hook verifies chat and continues intake automatically; no user acknowledgment is needed.`;
}
function hold(input, reason) {
  return input.hook_event_name === 'PreToolUse'
    ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } }
    : { decision: 'block', reason };
}

export async function epicStartupHook(input, { attempts = 40 } = {}) {
  if (!['PreToolUse', 'PostToolUse', 'Stop'].includes(input.hook_event_name) || !input.transcript_path) return {};
  let progress, current, warning;
  try {
    for (let attempt = 0; ; attempt++) {
      const lines = (await readRegular(input.transcript_path)).split('\n');
      const events = lines.flatMap((line, index) => {
        if (!line.trim()) return [];
        try { return [JSON.parse(line)]; }
        catch (error) { if (index !== lines.length - 1) throw error; return []; }
      });
      progress = epicStartupProgress(events);
      if (!progress.startup && input.hook_event_name === 'PostToolUse' && !input.tool_response?.interrupted) {
        progress = epicStartupProgress([
          { type: 'assistant', message: { content: [{ type: 'tool_use', id: input.tool_use_id ?? 'startup', name: input.tool_name, input: input.tool_input }] } },
          { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: input.tool_use_id ?? 'startup', content: input.tool_response?.stdout ?? '' }] } },
        ]);
      }
      if (!progress.startup) return {};
      current = await context(input, progress);
      try {
        const saved = JSON.parse(await readRegular(current.receipt));
        if (saved.source === 'Stop' && /^[a-f0-9]{64}$/.test(saved.messageHash ?? '') &&
            Object.entries(current.binding).every(([k, v]) => saved[k] === v)) progress.announced = true;
      } catch { /* Missing or stale receipts are not evidence. */ }
      if (input.hook_event_name === 'Stop' && typeof input.last_assistant_message === 'string' && hasLink(input.last_assistant_message, progress.startup)) {
        progress.announced = true;
        try {
          await atomicWrite(current.receipt, JSON.stringify({ ...current.binding, source: 'Stop', messageHash: digest(input.last_assistant_message) }) + '\n');
        } catch { warning = 'Epic startup chat was verified, but its local receipt could not be saved; later hooks may need the transcript to catch up.'; }
      }
      if (progress.announced || input.hook_event_name === 'PostToolUse' || attempt >= attempts) break;
      await delay(100);
    }
  } catch (error) {
    // Keep repair tools available if the transcript or state is unavailable.
    return { systemMessage: `Epic startup verification unavailable: ${error.message}. Inspect the existing run; do not initialize another one.` };
  }
  if (!progress.announced) return hold(input, reminder(progress.startup));
  if (input.hook_event_name === 'Stop' && current.state.phase === 'intake' && current.state.status === 'In Progress' && !current.state.pending) {
    return { decision: 'block', reason: 'The Epic dashboard link has been shared. Continue source intake now without waiting for a user reply. Preserve the existing run and save any genuine question or blocker through the controller.', ...(warning ? { systemMessage: warning } : {}) };
  }
  return warning ? { systemMessage: warning } : {};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let data = ''; for await (const chunk of process.stdin) data += chunk;
  try { process.stdout.write(JSON.stringify(await epicStartupHook(JSON.parse(data || '{}'))) + '\n'); }
  catch { process.stdout.write('{}\n'); }
}
