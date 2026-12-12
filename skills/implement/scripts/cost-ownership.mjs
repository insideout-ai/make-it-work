import { constants } from 'node:fs';
import { open, unlink } from 'node:fs/promises';
import { withLock } from '../../../scripts/lib/artifacts.mjs';

// All acquisition/recovery transactions use this short-lived guard. A crash in
// the guard is reported as busy; unknown ownership is never reclaimed by age.
export const withCostOwnership = (file, action) => withLock(`${file}.ownership`, action);

export async function readCostOwner(file) {
  let handle;
  try {
    handle = await open(`${file}.lock`, constants.O_RDONLY | constants.O_NOFOLLOW);
    if (!(await handle.stat()).isFile()) return null;
    const owner = JSON.parse(await handle.readFile('utf8'));
    return owner.version === 1 && Number.isSafeInteger(owner.pid) && owner.pid > 0 &&
      typeof owner.token === 'string' && /^[a-f0-9-]{36}$/.test(owner.token) &&
      Number.isFinite(Date.parse(owner.createdAt)) ? owner : null;
  } catch { return null; }
  finally { await handle?.close(); }
}

export function ownerAbsent(owner) {
  try { process.kill(owner.pid, 0); return false; }
  catch (error) { return error.code === 'ESRCH'; }
}

export async function releaseCostOwner(file, token) {
  const owner = await readCostOwner(file);
  if (owner?.token === token) await unlink(`${file}.lock`);
}
