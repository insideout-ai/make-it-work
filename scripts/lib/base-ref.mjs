import { execFileSync } from 'node:child_process';

// The saved base is the name of the branch work merges into. Delivery uses it
// as a remote branch name, so it must never be a remote-tracking ref. A base
// branch that exists only on the remote has no local ref; local Git commands
// then use its origin tracking ref instead.

const git = (root, argv) => execFileSync('git', ['-C', root, ...argv], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const hasRef = (root, ref) => { try { git(root, ['rev-parse', '--verify', '--quiet', ref]); return true; } catch { return false; } };

/**
 * Resolves the base to a commit. The ordinary lookup is tried first, so an
 * existing local branch behaves exactly as before; only a name that does not
 * resolve at all falls back to origin's tracking ref. `ref` is `origin/<base>`
 * when that fallback was used.
 */
export function resolveBaseRevision(root, base) {
  try { return { sha: git(root, ['rev-parse', '--verify', `${base}^{commit}`]), ref: base }; }
  catch (error) {
    const tracking = `refs/remotes/origin/${base}`;
    if (typeof base !== 'string' || !base || !hasRef(root, tracking)) throw error;
    return { sha: git(root, ['rev-parse', '--verify', `${tracking}^{commit}`]), ref: `origin/${base}` };
  }
}

/** A revision argument for local Git commands such as diff and merge-base. */
export function baseRevision(root, base) {
  const resolved = resolveBaseRevision(root, base);
  return resolved.ref === base ? base : `refs/remotes/${resolved.ref}`;
}

/**
 * Turns a remote-tracking ref given as a base (`origin/release`) into its
 * branch name (`release`). A real local branch of that name, or a name with no
 * matching tracking ref, is returned unchanged.
 */
export function normalizeBaseInput(root, base) {
  if (typeof base !== 'string' || !base.startsWith('origin/') || base.length === 'origin/'.length) return { base };
  if (hasRef(root, `refs/heads/${base}`) || !hasRef(root, `refs/remotes/${base}`)) return { base };
  return { base: base.slice('origin/'.length), rewritten_from: base };
}
