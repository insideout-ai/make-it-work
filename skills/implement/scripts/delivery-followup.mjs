// Observations only: never rewrite publication receipts or authorize Git actions.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { realpath } from 'node:fs/promises';
import path from 'node:path';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { inspectBase, observePullRequest } from './delivery-observations.mjs';
import { summarizeDelivery, validateFollowup } from './delivery-progress.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function execute(repo, args, timeout) {
  const result = spawnSync('git', ['-C', repo.path, ...args], { encoding: 'utf8', timeout,
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_TERMINAL_PROMPT: '0' } });
  if (result.error || result.status !== 0) throw new Error('Local checkout unavailable.');
  return result.stdout.trim();
}

export async function captureFollowup(context, { request, observe = observePullRequest, inspect = inspectBase, git = execute } = {}) {
  const { files, state } = context, ticket = state.fields.ticket;
  const plan = JSON.parse(await readFile(files.plan, 'utf8'));
  const progress = JSON.parse(await readFile(files.journal, 'utf8'));
  summarizeDelivery({ ticket, plan, progress });
  if (progress.status === 'running') throw new Error('Delivery is active; refresh after publication finishes.');
  if (progress.status !== 'delivered') throw new Error('Refresh requires completed delivery; preserve the existing partial-delivery recovery.');
  if (!Object.values(progress.repos).some(item => item.pr)) throw new Error('Refresh requires a recorded pull request.');
  let followup;
  try {
    const actual = await realpath(files.followup);
    if (path.dirname(actual) !== await realpath(path.dirname(files.followup))) throw new Error('Follow-up artifact leaves the run directory.');
    followup = JSON.parse(await readFile(actual, 'utf8'));
    validateFollowup(followup, ticket, plan, progress);
  }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  followup ??= { version: 1, ticket, plan_sha256: hash(plan), receipts_sha256: hash(progress.repos), repos: {} };
  for (const repo of plan.repos) {
    const receipt = progress.repos[repo.name];
    if (!receipt?.pr) continue;
    const end = Date.now() + 30_000, remaining = () => Math.max(0, end - Date.now());
    let local;
    try {
      const run = args => { if (!remaining()) throw new Error('Timed out.'); return git(repo, args, remaining()); };
      local = { status: 'available', head: run(['rev-parse', 'HEAD']), branch: run(['symbolic-ref', '--quiet', '--short', 'HEAD']),
        tree: run(['rev-parse', 'HEAD^{tree}']), dirty: Boolean(run(['status', '--porcelain'])) };
    } catch { local = { status: 'unknown', reason: 'Local checkout unavailable; no local alignment established.' }; }
    const provider = await observe(repo, receipt.pr, receipt.commit, { refresh: true, request, timeout: remaining() });
    const merged = provider.lifecycle?.status === 'merged';
    const base = merged ? { status: 'not-applicable' } : provider.lifecycle?.status !== 'unknown' && provider.head
      ? inspect(repo, { head: provider.head, timeout: remaining() }) : { status: 'unknown', reason: 'PR identity or head unavailable.' };
    const localBase = merged ? { status: 'not-applicable' } : local.status === 'available' && local.branch === repo.branch
      ? inspect(repo, { head: local.head, timeout: remaining() }) : { status: 'unknown', reason: 'Approved local branch unavailable.' };
    const changed = Boolean(provider.head && provider.head !== receipt.commit || local.status === 'available'
      && (local.head !== receipt.commit || local.tree !== repo.target_tree || local.dirty || local.branch !== repo.branch));
    const review = changed ? 'changed' : local.status === 'available' && provider.lifecycle?.status !== 'unknown' ? 'original' : 'unknown';
    const entry = followup.repos[repo.name] ??= { pr_id: receipt.pr.id, snapshots: [] };
    entry.snapshots.push({ ...provider, observed_at: provider.observed_at ?? new Date().toISOString(),
      captured_at: new Date().toISOString(), local, base, local_base: localBase, review });
  }
  followup.updated_at = new Date().toISOString();
  return followup;
}
