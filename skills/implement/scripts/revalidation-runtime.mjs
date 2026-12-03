// Recovery is restricted to this helper's direct start invocation and runtime pair.
import path from 'node:path';
import { atomicWrite, digest, fail, withLock } from '../../../scripts/lib/artifacts.mjs';
import { readRevalidation, recoveredRevalidationStartup, revalidationScript } from './revalidate.mjs';

// Literal shell words only; never evaluate shell expressions or expand variables.
function words(command) {
  const result = []; let word = '', quote = null, started = false;
  for (let i = 0; i < command.length; i++) {
    const c = command[i];
    if (quote === "'") { if (c === "'") quote = null; else word += c; continue; }
    if (quote === '"') {
      if (c === '"') { quote = null; continue; }
      if (c === '$' || c === '`' || c === '\n' || c === '\r') return null;
      if (c === '\\') { if (!command[i + 1]) return null; word += command[++i]; } else word += c;
      continue;
    }
    if (/\s/.test(c)) {
      if (c === '\n' || c === '\r') return null;
      if (started) { result.push(word); word = ''; started = false; }
    } else if (c === "'" || c === '"') { quote = c; started = true; }
    else if (/[;|&<>`$()*?\[\]{}#~]/.test(c)) return null;
    else if (c === '\\') { if (!command[i + 1]) return null; word += command[++i]; started = true; }
    else { word += c; started = true; }
  }
  if (quote) return null;
  if (started) result.push(word);
  return result;
}

export function revalidationStartCommand(command) {
  if (typeof command !== 'string' || !/\bnode\s+(?:"[^"\n]*revalidate\.mjs"|'[^'\n]*revalidate\.mjs'|[^\s;|&]*revalidate\.mjs)\s+start\b/.test(command)) return null;
  const tokens = words(command);
  if (!tokens || tokens.length !== 5 || path.basename(tokens[0]) !== 'node' || tokens[1] !== revalidationScript ||
      tokens[2] !== 'start' || tokens[3] !== '--journal' || !path.isAbsolute(tokens[4])) return { invalid: true };
  return { journal: tokens[4] };
}
const identity = input => digest(`${input.session_id ?? ''}\0${path.resolve(input.transcript_path)}`);
const parent = event => !event.isMeta && !event.isSynthetic && !event.isSidechain && !event.parent_tool_use_id && !event.parentToolUseId;

export async function bindRevalidationStart(input) {
  const start = input.tool_name === 'Bash' && revalidationStartCommand(input.tool_input?.command);
  if (!start) return null;
  if (start.invalid) return 'Run revalidate.mjs start alone using the exact command returned by prepare/inspect. Keep stdout intact: no pipes, redirections, variables or chained commands.';
  if (!input.tool_use_id || !input.transcript_path || !input.session_id) return 'Revalidation startup requires the runtime tool-call ID, session ID and transcript path. Inspect the saved journal; do not bypass the startup hook.';
  try {
    await withLock(start.journal, async () => {
      const j = await readRevalidation(start.journal);
      if (!['approved', 'starting', 'started'].includes(j.status)) fail('Approve the saved revalidation preview before startup.');
      const binding = { tool_id: input.tool_use_id, session: identity(input) };
      j.runtime_attempts ??= [];
      if (!j.runtime_attempts.some(attempt => attempt.tool_id === binding.tool_id && attempt.session === binding.session)) j.runtime_attempts.push(binding);
      await atomicWrite(start.journal, JSON.stringify(j, null, 2) + '\n');
    });
    return null;
  } catch (error) { return `Revalidation startup could not be registered: ${error.message}. Inspect the exact journal before retrying.`; }
}

export async function recoverRevalidationEvents(input, events) {
  const calls = new Map(), output = [...events];
  let problem = null;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!parent(event) || !['assistant', 'user'].includes(event.type)) continue;
    const content = event.message?.content;
    if (event.type === 'user' && event.promptSource !== 'system' && event.origin?.kind !== 'task-notification' && event.turnOrigin !== 'task_notification' &&
        (typeof content === 'string' || Array.isArray(content) && !content.some(part => part.type === 'tool_result'))) {
      calls.clear(); problem = null; // A later user turn follows ordinary Resume handling.
    }
    if (!Array.isArray(content)) continue;
    for (let index = 0; index < content.length; index++) {
      const part = content[index];
      if (event.type === 'assistant' && part.type === 'tool_use' && part.name === 'Bash') {
        const start = revalidationStartCommand(part.input?.command);
        if (start) calls.set(part.id, start);
      }
      if (event.type !== 'user' || part.type !== 'tool_result' || !calls.has(part.tool_use_id)) continue;
      const start = calls.get(part.tool_use_id);
      if (start.invalid) { problem = 'The revalidation start command was filtered or ambiguous. Inspect its journal, then retry the exact standalone start command; do not initialize another run.'; continue; }
      if (part.is_error) continue; // A failed tool result cannot prove startup.
      try {
        const j = await readRevalidation(start.journal);
        if (!j.runtime_attempts?.some(attempt => attempt.tool_id === part.tool_use_id && attempt.session === identity(input))) fail('Runtime session/tool binding does not match.');
        if (!['starting', 'started'].includes(j.status) || !j.run_id) fail('Initialization has not produced a bound new run.');
        const startup = await recoveredRevalidationStartup(j);
        const copy = structuredClone(output[i]);
        copy.message.content[index].content = JSON.stringify(startup);
        output[i] = copy;
        problem = null;
      } catch (error) {
        problem = `Revalidation startup could not be verified: ${error.message}. Inspect ${start.journal}; recover this exact run or save its documented technical pause/stop. Do not create another run or claim completion.`;
      }
    }
  }
  return { events: output, problem };
}
