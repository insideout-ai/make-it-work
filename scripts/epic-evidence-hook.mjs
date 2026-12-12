#!/usr/bin/env node
import path from 'node:path';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { captureEpicEvidence } from './epic-evidence.mjs';
import { runtimeObjects } from '../skills/implement/scripts/runtime-output.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';

const controller = fileURLToPath(new URL('./epic-workflow.mjs', import.meta.url));
export function epicHookTarget(events) {
  const calls = new Map(); let target = null, epoch = 0;
  for (const event of events) {
    if (event.isMeta || event.isSynthetic || event.isSidechain || event.parent_tool_use_id || event.parentToolUseId) continue;
    if (event.type === 'user' && typeof event.message?.content === 'string') {
      const command = event.message.content.match(/^(?:<command-name>)?\/(?:make-it-work:)?([\w:-]+)/m)?.[1];
      if (command && command !== 'compact') { target = null; epoch++; }
    }
    for (const block of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (event.type === 'assistant' && block.type === 'tool_use' && typeof block.id === 'string' && block.id && ['Bash', 'exec_command'].includes(block.name)) {
        const command = block.input?.command ?? block.input?.cmd;
        if (typeof command !== 'string' || /[;|&<>`$\r\n]/.test(command)) continue;
        const words = command.match(/"[^"]*"|'[^']*'|\S+/g)?.map(s => s.replace(/^(['"])(.*)\1$/, '$2')) ?? [];
        if (path.basename(words[0] ?? '') === 'node' && words[1] === controller && ['init', 'event', 'show', 'refresh'].includes(words[2])) calls.set(block.id, epoch);
      }
      if (event.type === 'user' && block.type === 'tool_result' && !block.is_error && calls.get(block.tool_use_id) === epoch) {
        const output = typeof block.content === 'string' ? block.content : (block.content ?? []).filter(p => p.type === 'text').map(p => p.text).join('\n');
        for (const result of runtimeObjects(output)) {
          if (result.state?.workflow === 'epic' && typeof result.directory === 'string' && path.basename(result.directory) === result.state.run) target = { root: path.dirname(path.dirname(result.directory)), run: result.state.run };
          if (result.startup_version === 1 && result.workflow === 'epic' && typeof result.directory === 'string' && path.isAbsolute(result.directory) &&
              path.basename(result.directory) === result.run && result.state_path === artifactJoin(result.directory, 'state.json') &&
              result.dashboard === artifactJoin(result.directory, 'dashboard.html')) target = { root: path.dirname(path.dirname(result.directory)), run: result.run };
        }
      }
    }
  }
  return target;
}
export async function epicEvidenceHook(input, { capture = captureEpicEvidence, signal } = {}) {
  if (!['PostToolUse', 'Stop'].includes(input.hook_event_name) || !input.transcript_path) return {};
  let target;
  if (input.hook_event_name === 'PostToolUse') {
    // The final controller result may not be flushed to the transcript yet.
    // Use the host's paired call/result, never a previous run's cached target.
    const response = input.tool_response;
    if (!response || response.interrupted || response.is_error || response.exit_code != null && response.exit_code !== 0) return {};
    const id = input.tool_use_id ?? 'evidence-controller';
    target = epicHookTarget([
      { type: 'assistant', message: { content: [{ type: 'tool_use', id, name: input.tool_name, input: input.tool_input }] } },
      { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content: response.stdout ?? '' }] } },
    ]);
    if (!target) return {};
  }
  let handle;
  try {
    handle = await open(input.transcript_path, constants.O_RDONLY | constants.O_NOFOLLOW);
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 256 * 1024 * 1024) return {};
    if (!target) {
      const events = (await handle.readFile('utf8')).split('\n').flatMap(line => { try { return [JSON.parse(line)]; } catch { return []; } });
      target = epicHookTarget(events);
    }
    if (!target) return {};
    const result = await capture({ ...target, transcriptPath: input.transcript_path, signal });
    if (result.status === 'not-eligible' || result.reused && !result.next_action) return {};
    return { systemMessage: `Epic session evidence outcome: ${JSON.stringify(result)}. Link any saved Local transcript ZIP with a raw-data review reminder and disclose partial/unavailable costs. Do not block completion or upload/analyze feedback. Invite optional comments once unless Autopilot; reuse saved outcomes.` };
  } catch { return { systemMessage: 'Optional Epic session evidence could not be captured. Disclose unavailable evidence; preparation remains unchanged.' }; }
  finally { await handle?.close(); }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  // Hook timeouts must not strand a state/receipt lock. Cancel queued writes,
  // and let an already acquired checkpoint finish and release its locks.
  const controller = new AbortController();
  const cancel = () => { controller.abort(); process.exitCode = 1; };
  process.on('SIGTERM', cancel); process.on('SIGINT', cancel);
  let input = ''; for await (const part of process.stdin) input += part;
  try { process.stdout.write(JSON.stringify(await epicEvidenceHook(JSON.parse(input || '{}'), { signal: controller.signal })) + '\n'); }
  catch { process.stdout.write('{}\n'); }
}
