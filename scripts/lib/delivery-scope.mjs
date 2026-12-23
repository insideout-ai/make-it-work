// One binary-safe branch-to-base change set for review and delivery.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { resolveBaseRevision } from './base-ref.mjs';

const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fail = (message) => { throw new Error(message); };
function git(repo, args, { acceptDiff = false } = {}) {
  const result = spawnSync('git', ['-C', repo, ...args], { encoding: null, maxBuffer: 100 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0 && !(acceptDiff && result.status === 1)) {
    fail(`git ${args[0]} failed in ${repo}: ${result.stderr.toString('utf8').trim()}`);
  }
  return result.stdout;
}

// Paths that plugin-managed delivery never stages automatically.
export const SENSITIVE_PATH = /(^|\/)(\.env[^/]*|\.npmrc|[^/]*\.(?:pem|key)|[^/]*credentials[^/]*)$/i;

function uniquePaths(changed, untracked) { return [...new Set([...changed, ...untracked])].sort(); }

export async function snapshotDeliveryRepo(repoPath, base, { name: selectedName, comparison_base_sha } = {}) {
  const repo = await realpath(repoPath);
  if (!base) fail('A base branch is required.');
  if (selectedName !== undefined && (typeof selectedName !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(selectedName))) fail('Invalid selected repository name.');
  const name = selectedName ?? path.basename(repo);
  const top = git(repo, ['rev-parse', '--show-toplevel']).toString('utf8').trim();
  if (await realpath(top) !== repo) fail(`Not a repository root: ${repoPath}`);
  const branch = git(repo, ['symbolic-ref', '--quiet', '--short', 'HEAD']).toString('utf8').trim();
  const head = git(repo, ['rev-parse', 'HEAD']).toString('utf8').trim();
  // Legacy selections resolve the base by branch name, with origin as a fallback.
  if (comparison_base_sha !== undefined && (typeof comparison_base_sha !== 'string' ||
      !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(comparison_base_sha))) fail('Invalid saved comparison commit.');
  const baseSha = comparison_base_sha ?? resolveBaseRevision(repo, base).sha;
  const mergeBase = git(repo, ['merge-base', baseSha, head]).toString('utf8').trim();
  if (comparison_base_sha !== undefined && mergeBase !== baseSha) fail('Branch no longer contains the approved comparison commit. Use the workspace reconciliation route.');
  const excludes = ['--', '.', ':(exclude)make-it-work'];
  const changed = git(repo, ['diff', '--name-only', '--no-renames', '-z', mergeBase, ...excludes]).toString('utf8').split('\0').filter(Boolean);
  const untracked = git(repo, ['ls-files', '--others', '--exclude-standard', '-z', ...excludes]).toString('utf8').split('\0').filter(Boolean);
  const paths = uniquePaths(changed, untracked);
  const changedSet = new Set(changed);
  const untrackedSet = new Set(untracked);
  const pieces = [];
  // Use the same path order before and after new files enter the index. Otherwise
  // staging/committing identical content changes the diff hash used by assessment.
  for (const relative of paths) {
    const absolute = path.resolve(repo, relative);
    if (!absolute.startsWith(`${repo}${path.sep}`)) fail(`Changed path escapes repo: ${relative}`);
    // A file deleted in HEAD and restored locally can be both changed against
    // the base and untracked. Preserve its deletion followed by its addition.
    if (changedSet.has(relative)) pieces.push(git(repo, ['diff', '--binary', '--no-ext-diff', '--no-renames', mergeBase, '--', `:(literal)${relative}`]));
    if (untrackedSet.has(relative)) pieces.push(git(repo, ['diff', '--no-index', '--binary', '--no-ext-diff', '--', '/dev/null', relative], { acceptDiff: true }));
  }
  const diff = Buffer.concat(pieces);
  return {
    name, path: repo, base, base_sha: baseSha, ...(comparison_base_sha ? { comparison_base_sha } : {}), merge_base: mergeBase, branch, head,
    paths, diff_sha256: sha(diff), diff,
  };
}

