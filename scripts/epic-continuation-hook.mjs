#!/usr/bin/env node
import path from 'node:path';
import { constants } from 'node:fs';
import { open, realpath } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { artifactJoin } from './lib/artifact-path.mjs';
import { runtimeObjects } from '../skills/implement/scripts/runtime-output.mjs';
import { handoffOutstanding } from './epic-handoff.mjs';
import { refinementBoundary } from './lib/epic-preparation.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
const parent = e => !e.isMeta && !e.isSynthetic && !e.isSidechain && !e.parent_tool_use_id && !e.parentToolUseId;
const terminal = status => ['completed', 'failed', 'killed', 'cancelled', 'stopped'].includes(status);
const text = content => typeof content === 'string' ? content : (Array.isArray(content) ? content : []).filter(p => p.type === 'text').map(p => p.text).join('\n');

// Inspect literal shell commands, never evaluate them. Quoted examples and here-doc
// bodies are data, not controller invocations. Dynamic shell words are untrusted.
function shellCommands(source) {
  const commands = [], heredocs = [];
  let words = [], word = '', started = false, dynamic = false, quote = null, delimiter = false;
  const flush = () => {
    if (!started) return;
    if (delimiter) { heredocs.push({ value: word, tabs: delimiter === 'tabs' }); delimiter = false; }
    else words.push(dynamic ? null : word);
    word = ''; started = false; dynamic = false;
  };
  const finish = () => { flush(); if (words.length) commands.push(words); words = []; };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && /["\\$`\n]/.test(source[i + 1] ?? '')) word += source[++i];
      else { word += c; if (quote === '"' && /[$`]/.test(c)) dynamic = true; }
      continue;
    }
    if (c === '"' || c === "'") { quote = c; started = true; continue; }
    if (c === '\\') { if (source[i + 1] === '\n') i++; else { word += source[++i] ?? ''; started = true; } continue; }
    // Subshells/substitutions require a shell parser; never mistake their contents
    // for a completed top-level call. Ordinary quoted payloads remain supported.
    if (c === '`' || c === '$' && source[i + 1] === '(') return [];
    if (c === '#' && !started) { while (i < source.length && source[i] !== '\n') i++; i--; continue; }
    if (/\s/.test(c)) {
      flush();
      if (c === '\n') {
        finish();
        for (const doc of heredocs.splice(0)) {
          let found = false;
          while (i < source.length) {
            const end = source.indexOf('\n', i + 1), next = end < 0 ? source.length : end;
            const line = source.slice(i + 1, next);
            i = next;
            if ((doc.tabs ? line.replace(/^\t+/, '') : line) === doc.value) { found = true; break; }
          }
          if (!found) return commands;
        }
      }
      continue;
    }
    if (';|&()<>'.includes(c)) {
      flush();
      if (c === '<' && source[i + 1] === '<' && source[i + 2] !== '<') {
        i++; delimiter = source[i + 1] === '-' ? (i++, 'tabs') : true;
      } else if ('<>'.includes(c)) {
        // Redirections cannot supply arguments to node.
        words.push(c);
      } else { finish(); if (source[i + 1] === c) i++; }
      continue;
    }
    word += c; started = true; if (/[$`]/.test(c)) dynamic = true;
  }
  if (!quote) finish();
  return commands;
}

function controllerCalls(command, cwd) {
  const calls = [];
  for (const words of shellCommands(command)) {
    if (words[0] === 'cd' && words.length === 2 && words[1]) { cwd = path.resolve(cwd ?? '.', words[1]); continue; }
    const script = typeof words[1] === 'string' && (path.isAbsolute(words[1]) || cwd) ? path.resolve(cwd ?? '.', words[1]) : null;
    if (!words[0] || path.basename(words[0]) !== 'node' || script !== controller || !['init', 'event', 'show', 'refresh'].includes(words[2])) continue;
    const redirect = words.findIndex((w, i) => i > 2 && ['<', '>'].includes(w));
    const args = words.slice(3, redirect < 0 ? undefined : redirect);
    const rootValue = args.includes('--root') ? args[args.indexOf('--root') + 1] : cwd;
    const run = args[args.indexOf('--run') + 1];
    const root = typeof rootValue === 'string' && (path.isAbsolute(rootValue) || cwd) ? path.resolve(cwd ?? '.', rootValue) : null;
    calls.push({ action: words[2], root, run: args.includes('--run') && /^[a-z0-9][a-z0-9-]*$/.test(run ?? '') ? run : null });
  }
  return calls;
}

function outputTarget(value) {
  const run = value.state?.workflow === 'epic' ? value.state.run : value.startup_version === 1 && value.workflow === 'epic' ? value.run : null;
  if (typeof run !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(run) || typeof value.directory !== 'string' || !path.isAbsolute(value.directory) ||
      path.basename(value.directory) !== run || path.basename(path.dirname(value.directory)) !== 'make-it-work') return null;
  return { root: path.dirname(path.dirname(value.directory)), run };
}

export function epicContinuationProgress(events, cwd) {
  const calls = new Map(), agentCalls = new Map(), agents = new Map();
  let target = null, workerTarget = null;
  for (const event of events) {
    if (event.isSidechain || event.parent_tool_use_id || event.parentToolUseId) continue;
    // Only runtime notifications can retire a delegated wait, never assistant prose.
    const runtimeNotification = event.type === 'user' && event.promptSource === 'system' &&
      (event.origin?.kind === 'task-notification' || event.turnOrigin === 'task_notification');
    const notification = event.type === 'queue-operation' && event.operation === 'enqueue' ? event.content :
      runtimeNotification ? text(event.message?.content) : null;
    if (typeof notification === 'string' && notification.startsWith('<task-notification>') && terminal(notification.match(/<status>([^<]+)<\/status>/)?.[1])) agents.delete(notification.match(/<task-id>([^<]+)<\/task-id>/)?.[1]);
    if (event.type === 'system' && event.subtype === 'task_notification' && terminal(event.status)) agents.delete(event.task_id);
    if (!parent(event)) continue;
    const content = event.message?.content;
    const userMessage = event.type === 'user' && !runtimeNotification && (typeof content === 'string' ||
      Array.isArray(content) && !content.some(part => part.type === 'tool_result'));
    const prompt = event.type === 'user' ? text(content) : event.type === 'attachment' && event.attachment?.type === 'queued_command' ? event.attachment.prompt : '';
    // Like Implement, a genuine user message releases the previous continuation
    // obligation. Only a later successful controller call can bind it again.
    // Worker lifetimes survive this boundary so same-run recovery can still wait.
    if (userMessage) {
      target = null; calls.clear();
    }
    if ((userMessage || event.type === 'attachment' && event.attachment?.type === 'queued_command') &&
        /^(?:<command-name>)?\/(?!compact\b)[\w:-]+/m.test(prompt ?? '')) {
      target = null; workerTarget = null; calls.clear(); agentCalls.clear(); agents.clear();
    }
    for (const part of Array.isArray(content) ? content : []) {
      if (event.type === 'assistant' && part.type === 'tool_use') {
        if (part.name === 'Skill' && /^(?:make-it-work:)?(?:implement|drive-the-epic|deliver)$/.test(part.input?.skill ?? '')) {
          target = null; workerTarget = null; calls.clear(); agentCalls.clear(); agents.clear();
        }
        if (['Bash', 'exec_command'].includes(part.name)) {
          const source = part.input?.command ?? part.input?.cmd;
          if (typeof source === 'string') calls.set(part.id, controllerCalls(source, part.input?.cwd ?? part.input?.workdir ?? event.cwd ?? cwd));
        }
        const association = target ?? (['ListAgents', 'TaskOutput', 'TaskStop'].includes(part.name) ? workerTarget : null);
        if (association && ['Agent', 'Task', 'ListAgents', 'TaskOutput', 'TaskStop'].includes(part.name)) agentCalls.set(part.id, { name: part.name, target: `${association.root}/${association.run}` });
      }
      if (event.type !== 'user' || part.type !== 'tool_result' || part.is_error || event.toolUseResult?.interrupted ||
          (event.toolUseResult?.exitCode != null && event.toolUseResult.exitCode !== 0)) continue;
      if (calls.has(part.tool_use_id)) {
        const candidates = calls.get(part.tool_use_id); calls.delete(part.tool_use_id);
        const output = text(part.content), objects = runtimeObjects(output);
        let next = null;
        for (const value of objects) {
          const found = outputTarget(value);
          if (found && candidates.some(c => (!c.root || c.root === found.root) && (!c.run || c.run === found.run))) next = found;
        }
        // Projected output carries no state. Literal root/run arguments identify
        // an existing run; the hook verifies its actual state on disk below.
        if (!next && output.trim() && !/\b(?:Error:|"error"\s*:)/.test(output)) {
          const c = candidates.at(-1);
          if (c?.action !== 'init' && c?.root && c.run && !objects.some(v => v.error || v.state || v.workflow)) next = { root: c.root, run: c.run };
        }
        if (next) {
          if (!workerTarget || workerTarget.root !== next.root || workerTarget.run !== next.run) {
            agents.clear(); agentCalls.clear();
          }
          target = next; workerTarget = next;
        }
      }
      const launch = agentCalls.get(part.tool_use_id), runtime = event.toolUseResult;
      if (!launch || !workerTarget || launch.target !== `${workerTarget.root}/${workerTarget.run}`) continue;
      if (['Agent', 'Task'].includes(launch.name) && runtime?.isAsync === true && runtime.status === 'async_launched' && typeof runtime.agentId === 'string' && Number.isFinite(Date.parse(event.timestamp))) {
        agents.set(runtime.agentId, { launchedAt: Date.parse(event.timestamp) });
      }
      if (launch.name === 'ListAgents') {
        const inventory = runtime?.sections?.find(section => section.kind === 'subagents');
        if (Array.isArray(inventory?.rows)) for (const id of agents.keys()) if (!inventory.rows.some(row => row.id === id && ['running', 'busy'].includes(row.status))) agents.delete(id);
      }
      if (launch.name === 'TaskOutput' && terminal(runtime?.task?.status)) agents.delete(runtime.task.task_id);
      if (launch.name === 'TaskStop' && runtime?.task_id) agents.delete(runtime.task_id);
    }
  }
  return { target, agents: [...agents.values()] };
}

async function readRegular(file) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 256 * 1024 * 1024) throw new Error('Expected a bounded regular file.');
    return await handle.readFile('utf8');
  } finally { await handle.close(); }
}

function questionPresented(state, events) {
  const pending = state.pending;
  const saved = state.history?.findLast(row => row.event === 'question' && row.pending_id === pending?.id);
  if (!pending || !saved) return false;
  const labels = (pending.options ?? []).map(o => typeof o === 'string' ? o : o.label);
  const failed = new Set(events.filter(parent).flatMap(event => event.type === 'user' && Array.isArray(event.message?.content) ?
    event.message.content.filter(part => part.type === 'tool_result' && part.is_error).map(part => part.tool_use_id) : []));
  return events.some(event => {
    if (!parent(event) || event.type !== 'assistant' || Date.parse(event.timestamp) < Date.parse(saved.at) || !Number.isFinite(Date.parse(event.timestamp))) return false;
    const content = event.message?.content;
    return (Array.isArray(content) ? content : []).some(part => {
      if (part.type === 'tool_use' && part.name === 'AskUserQuestion' && !failed.has(part.id)) {
        return part.input?.questions?.some(q => q.question === pending.question &&
          JSON.stringify((q.options ?? []).map(o => o.label)) === JSON.stringify(labels));
      }
      // Hosts without a structured question tool use the documented text fallback.
      return part.type === 'text' && part.text.includes(pending.question) && labels.every(label => part.text.includes(label));
    });
  });
}

export async function epicContinuationHook(input) {
  if (input.hook_event_name !== 'Stop' || !input.transcript_path) return {};
  let progress;
  try {
    const lines = (await readRegular(input.transcript_path)).split('\n');
    let malformed = false;
    const events = lines.flatMap((line, i) => {
      if (!line.trim()) return [];
      try { return [JSON.parse(line)]; }
      catch { if (i !== lines.length - 1) malformed = true; return []; }
    });
    progress = epicContinuationProgress(events, input.cwd);
    if (!progress.target) return {};
    if (malformed) throw new Error('Malformed complete transcript record.');
    const { root, run } = progress.target, directory = path.join(await realpath(root), 'make-it-work', run);
    if (await realpath(directory) !== directory) throw new Error('The run folder must be a real directory.');
    const state = JSON.parse(await readRegular(artifactJoin(directory, 'state.json')));
    if (state.version !== 1 || state.workflow !== 'epic' || state.run !== run || typeof state.phase !== 'string' ||
        !['In Progress', 'Paused', 'Stopped', 'Complete'].includes(state.status)) throw new Error('Unsupported or mismatched Epic state.');
    // An explicitly selected refinement endpoint is a saved, resumable pause.
    if (refinementBoundary(state)) return {};
    if (state.status === 'Complete' && handoffOutstanding(state)) {
      if (questionPresented(state, events)) return {};
      return { decision: 'block', reason: `Epic preparation ${run} is Complete, but its optional implementation handoff has not been offered. Keep preparation Complete. Inspect the run and follow the completion action; settle or disclose session evidence, then read drive-the-epic/references/implementation.md, reconcile sessions, check eligibility and prepare the concrete batch preview with batch-prepare. Save the question with scope: post-preparation and site: implementation-batch-choice, then present ${state.implementation_execution_version === 1 ? 'Run all slices in Autopilot' : 'Run eligible slices in Autopilot'} / Launch one slice / Not now. A generic closing offer or manual command is insufficient. If repository/base information is missing, save and present that question first. If an external blocker prevents the offer, save implementation-handoff-blocked with its concrete text and evidence reference, then report it. Never infer launch approval.` };
    }
    if (state.status !== 'In Progress') return {};
    // A return to a phase (or a revision/resume) invalidates earlier launches.
    let entered = Date.parse(state.created_at), previous = null;
    for (const row of state.history ?? []) {
      if (row.phase !== previous || ['resume', 'revise'].includes(row.event)) entered = Date.parse(row.at);
      previous = row.phase;
    }
    if (Number.isFinite(entered) && progress.agents.some(agent => agent.launchedAt >= entered)) return {};
    return { decision: 'block', reason: `The Epic workflow ${run} is still In Progress at ${state.phase}. Continue its documented stage now in this turn. Answering a side question does not finish the workflow. Do not ask the user to send another message merely to continue, or invent a pause/completion. If a genuine question or external blocker prevents continuation, save it through the existing question or stop controller event, then report the actual wait. Preserve the current run and decisions.` };
  } catch (error) {
    const reason = `Epic continuation could not verify ${progress?.target?.run ?? 'the session transcript'}: ${error.message}. Inspect and repair the existing transcript/run state before ending an active run. Do not initialize another run or claim completion; keep recovery tools available.`;
    return progress?.target ? { decision: 'block', reason } : { systemMessage: reason };
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let data = ''; for await (const chunk of process.stdin) data += chunk;
  try { process.stdout.write(JSON.stringify(await epicContinuationHook(JSON.parse(data || '{}'))) + '\n'); }
  catch (error) { process.stdout.write(JSON.stringify({ decision: 'block', reason: `Epic continuation check failed: ${error.message}. Inspect the existing run before ending.` }) + '\n'); }
}
