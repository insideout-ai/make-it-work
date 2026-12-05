// A durable in-flight rename blocks controller progress until exact recovery.
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { realpath } from 'node:fs/promises';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { fail, within, digest } from '../../../scripts/lib/artifacts.mjs';
import path from 'node:path';

export const renamePointer = statePath => artifactJoin(path.dirname(statePath), 'branch-rename.json');
export async function renameRecord(statePath) {
  // Render/activity callers may use macOS /var aliases; containment must use
  // the canonical directory on both sides, even when no rename file exists.
  statePath = path.join(await realpath(path.dirname(statePath)), path.basename(statePath));
  let pointer;
  try { pointer = JSON.parse(await readFile(await within(path.dirname(statePath), renamePointer(statePath)), 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (pointer.version !== 1 || typeof pointer.record !== 'string' || path.basename(pointer.record) !== pointer.record) fail('Invalid branch rename pointer.');
  const file = await within(path.dirname(statePath), pointer.record);
  const record = JSON.parse(await readFile(file, 'utf8'));
  if (record.version !== 1 || record.hash !== pointer.hash || record.hash !== digest(JSON.stringify(record.plan)) ||
      !['prepared', 'running', 'applied'].includes(record.status)) fail('Invalid branch rename record.');
  return { file, record };
}
export async function assertNoPendingRename(statePath) {
  const saved = await renameRecord(statePath);
  if (saved?.record.status === 'running') fail('Branch rename recovery is pending. Use branch-rename.mjs status/run with the saved hash before continuing.');
}
