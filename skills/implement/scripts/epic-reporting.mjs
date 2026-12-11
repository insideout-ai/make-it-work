// Optional outbound reporting only. No parent reads and no workflow decisions here.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function epicLaunchMetadata(value, expectedTicket = null) {
  if (!value) return null;
  try {
    const data = typeof value === 'string' ? JSON.parse(value) : value;
    if (expectedTicket !== null && data?.ticket !== expectedTicket) return null;
    if (!data || typeof data.request !== 'string' || !data.request.startsWith('/') || /[\r\n\0]/.test(data.request)
        || !/^[a-f0-9-]{36}$/.test(data.attempt_id) || !/^[a-f0-9-]{36}$/.test(data.session_id)) return null;
    return JSON.stringify({ request: data.request, attempt_id: data.attempt_id, session_id: data.session_id, ...(data.ticket ? { ticket: data.ticket } : {}) });
  } catch { return null; }
}

export async function reportEpicProgress(statePath, fields, { start = spawn, timeoutMs = 2000, warn = message => process.stderr.write(message + '\n') } = {}) {
  // Keep this guard before any parent-specific work, including worker dispatch.
  if (!fields.epic_launch) return { skipped: true };
  try {
    if (!epicLaunchMetadata(fields.epic_launch)) throw new Error('Invalid optional Epic metadata.');
    const worker = fileURLToPath(new URL('../../../scripts/epic-implementation.mjs', import.meta.url));
    const result = await new Promise(resolve => {
      let child, timer, settled = false;
      const finish = value => { if (settled) return; settled = true; clearTimeout(timer); resolve(value); };
      try {
        child = start(process.execPath, [worker, 'sync', '--state', statePath], { stdio: 'ignore' });
        child.once('error', () => finish({ warning: true }));
        child.once('exit', code => finish(code === 0 ? { synced: true } : { warning: true }));
        timer = setTimeout(() => {
          // The worker stops before its next write; an in-flight atomic checkpoint
          // may finish cleanup. Never SIGKILL a process holding the Epic lock.
          try { child.kill('SIGTERM'); child.unref?.(); } catch {}
          finish({ warning: true });
        }, Math.min(2000, timeoutMs));
      } catch { finish({ warning: true }); }
    });
    if (result.warning) warn('Epic progress update unavailable; Implement continues normally. Reconcile from the Epic session.');
    return result;
  } catch {
    try { warn('Epic progress metadata unavailable; Implement continues normally.'); } catch {}
    return { warning: true };
  }
}
