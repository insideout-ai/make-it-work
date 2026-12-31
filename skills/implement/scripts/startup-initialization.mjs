import { randomUUID } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, open, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { assertRunState } from './artifact-layout.mjs';
import { parseState } from './render-status.mjs';
import { runtimeObjects, toolResultText } from './runtime-output.mjs';

const recordPath = directory => artifactJoin(directory, 'startup-initialization.json');
const bindingPath = directory => artifactJoin(directory, 'startup-initialization-binding.txt');
const continueContext = 'continue_context_check_without_user_reply';
const waitForAnswers = 'wait_for_offline_answers';

export async function saveInitializationRecord(initialized, continuation) {
  const id = randomUUID();
  const record = { version: 1, id, runId: initialized.fields.start_time, continuation,
    implementation_baseline: initialized.implementation_baseline };
  await writeFile(recordPath(path.dirname(initialized.state)), JSON.stringify(record) + '\n', { flag: 'wx', mode: 0o600 });
  return id;
}

// The two leading properties are a locator only. The rest of the JSON may
// have been cut off. Recover startup facts from the bound on-disk record.
function locator(output) {
  const prefix = typeof output === 'string' && output.match(/^\{"startup_message":"(?:[^"\\\r\n]|\\.)*","startup_receipt":"[a-f0-9-]{36}"(?=[,}])/m)?.[0];
  if (!prefix) return null;
  const { startup_message, startup_receipt } = JSON.parse(prefix + '}');
  const target = startup_message.match(/^\[Open implementation dashboard\]\(<([^>\r\n]+)>\)$/)?.[1];
  if (!target) return null;
  const dashboard = decodeURIComponent(target);
  const directory = path.dirname(dashboard), ticket = path.basename(directory);
  const root = path.dirname(path.dirname(directory));
  if (!path.isAbsolute(dashboard) || path.basename(path.dirname(directory)) !== 'make-it-work' ||
      dashboard !== artifactJoin(directory, `${ticket}-status.html`)) return null;
  const state = artifactJoin(directory, `${ticket}-state.md`);
  assertRunState(root, state, ticket);
  return { id: startup_receipt, startup_message, dashboard, state, directory, ticket };
}

async function readRegular(file) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    if (!(await handle.stat()).isFile()) throw new Error('Expected a regular startup file.');
    return await handle.readFile('utf8');
  } finally { await handle.close(); }
}

async function readStartup(location) {
  const { directory, state, dashboard, ticket, startup_message, id } = location;
  if (await realpath(directory) !== directory || !(await lstat(dashboard)).isFile()) return null;
  const record = JSON.parse(await readRegular(recordPath(directory)));
  if (record.version !== 1 || record.id !== id || ![continueContext, waitForAnswers].includes(record.continuation) ||
      !Array.isArray(record.implementation_baseline)) return null;
  const saved = parseState(await readRegular(state), state);
  if (saved.fields.ticket !== ticket || saved.fields.start_time !== record.runId || saved.audit[0]?.from !== 'start' ||
      saved.audit[0]?.to !== (record.continuation === waitForAnswers ? 'close-the-gaps' : 'context-check') ||
      saved.audit[0]?.epoch !== Date.parse(record.runId)) return null;
  const baseline = JSON.parse(saved.fields.implementation_baseline);
  if (baseline.runId !== record.runId || baseline.origin_hash !== digest(JSON.stringify(record.implementation_baseline))) return null;
  return { record, startup: { startup_message, state, dashboard, runId: record.runId,
    continuation: record.continuation, implementation_baseline: record.implementation_baseline } };
}

const binding = (input, toolId, record) => digest(JSON.stringify([
  input.session_id, path.resolve(input.transcript_path), toolId, record.runId, record.id,
])) + '\n';

export async function bindInitializationRecord(input) {
  if (!input.session_id || !input.transcript_path || !input.tool_use_id ||
      !/(?:^|[\s/"'])workflow\.mjs["']?\s+["']?init["']?(?=\s|$)/.test(input.tool_input?.command ?? '')) return null;
  try {
    const location = locator(input.tool_response?.stdout);
    const found = location && await readStartup(location);
    if (!found) return null;
    const file = bindingPath(location.directory);
    const expected = binding(input, input.tool_use_id, found.record);
    // An output replay must never move a record to a different call or session.
    try { await writeFile(file, expected, { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    return await readRegular(file) === expected ? found.startup : null;
  } catch { return null; } // The full initializer response remains usable.
}

export async function recoverInitializationRecords(input, events) {
  const recovered = new Map();
  if (!input.session_id) return recovered;
  for (const event of events) {
    if (event.type !== 'user' || event.isMeta || event.isSynthetic || event.isSidechain || event.parent_tool_use_id ||
        event.parentToolUseId || event.toolUseResult?.interrupted || !Array.isArray(event.message?.content)) continue;
    for (const part of event.message.content) {
      if (part.type !== 'tool_result' || part.is_error || !part.tool_use_id) continue;
      try {
        const output = toolResultText(part);
        const location = locator(output);
        if (!location || runtimeObjects(output).some(value => value.startup_receipt === location.id)) continue;
        const found = await readStartup(location);
        if (found && await readRegular(bindingPath(location.directory)) === binding(input, part.tool_use_id, found.record)) {
          recovered.set(part, found.startup);
        }
      } catch { /* Incomplete, stale or unreadable records cannot resume a run. */ }
    }
  }
  return recovered;
}
