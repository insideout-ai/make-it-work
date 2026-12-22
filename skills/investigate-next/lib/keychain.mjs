import { execFileSync } from 'node:child_process';
import { userInfo } from 'node:os';

// `security` exits 44 when the item does not exist.
const NOT_FOUND = 44;

const defaultExec = (cmd, args) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/**
 * Reads one named Keychain item for the current macOS user.
 * Returns null when the item is missing. The value is never logged, and errors
 * never carry the command output.
 */
export function readSecret(service, { exec = defaultExec, user = userInfo().username } = {}) {
  let out;
  try {
    out = exec('security', ['find-generic-password', '-s', service, '-a', user, '-w']);
  } catch (err) {
    if (err.status === NOT_FOUND) return null;
    throw new Error(`could not read Keychain item ${service} (security exit ${err.status ?? 'unknown'})`);
  }
  const value = String(out).replace(/\r?\n$/, '');
  return value === '' ? null : value;
}

/** A MySQL item holds either a bare password or JSON {"user","password"}. */
export function parseMysqlSecret(raw) {
  if (raw.trimStart().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.password === 'string') {
        return parsed.user ? { user: parsed.user, password: parsed.password } : { password: parsed.password };
      }
    } catch {
      // not JSON: fall through, it is a password that starts with "{"
    }
  }
  return { password: raw };
}
