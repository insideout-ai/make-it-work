import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { runDirectory } from './artifact-layout.mjs';

export function deliveryPaths(root, ticket) {
  const base = artifactJoin(runDirectory(root, ticket), `${ticket}-delivery.json`).slice(0, -5);
  return { plan: `${base}-plan.json`, preview: `${base}-plan.md`, journal: `${base}-progress.json`, followup: `${base}-followup.json`, lock: `${base}.lock` };
}

const statuses = new Set(['offered', 'awaiting-approval', 'running', 'partial', 'failed', 'delivered', 'declined']);
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const timestamp = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;
export function publicUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

// Offer-time readiness, reduced to the plain text the dashboard shows.
function readinessSummary(value) {
  if (!object(value) || typeof value.ready !== 'boolean') return null;
  const items = (list) => (Array.isArray(list) ? list : []).filter(object)
    .map((item) => ({ repo: typeof item.repo === 'string' ? item.repo : '', step: typeof item.step === 'string' ? item.step : '', reason: typeof item.reason === 'string' ? item.reason : '' }))
    .filter((item) => item.reason);
  const blockers = items(value.blockers);
  const available = (Array.isArray(value.available_repos) ? value.available_repos : []).filter((name) => typeof name === 'string' && name);
  return { ready: value.ready && blockers.length === 0, checkedAt: timestamp(value.checked_at), blockers, warnings: items(value.warnings), available };
}

export function summarizeDelivery({ ticket, plan = null, progress = null, locked = false, followup = null }) {
  if (plan && (![1, 2].includes(plan.version) || plan.version === 2 && plan.observation_version !== 2 || plan.ticket !== ticket || !Array.isArray(plan.repos))) throw new Error('Delivery plan does not match this ticket.');
  if (progress && (progress.version !== 1 || (progress.ticket && progress.ticket !== ticket) || !object(progress.repos))) throw new Error('Invalid delivery progress.');
  if (progress?.plan_sha256 && plan && progress.plan_sha256 !== createHash('sha256').update(JSON.stringify(plan)).digest('hex')) throw new Error('Delivery progress belongs to another plan.');
  const names = plan ? plan.repos.map((repo) => repo.name) : progress?.expected_repos ?? [];
  if (!Array.isArray(names) || names.some((name) => typeof name !== 'string' || !name.trim()) || new Set(names).size !== names.length) throw new Error('Invalid delivery repo list.');
  const entries = progress?.repos ?? {};
  if (followup) validateFollowup(followup, ticket, plan, progress);
  const repos = [...new Set([...names, ...Object.keys(entries)])].map((name) => {
    const item = entries[name] ?? {};
    if (!object(item)) throw new Error('Invalid repository delivery progress.');
    const config = plan?.repos.find((repo) => repo.name === name);
    const commit = typeof item.commit === 'string' && item.commit ? item.commit : null;
    const pushed = Boolean(commit && item.pushed === commit);
    const pr = publicUrl(item.pr?.url);
    const prRecorded = Boolean(pr || (object(item.pr) && (typeof item.pr.id === 'number' || (typeof item.pr.id === 'string' && item.pr.id.trim()))));
    const host = config?.provider === 'github' ? 'github.com' : config?.provider === 'bitbucket' ? 'bitbucket.org' : null;
    const commitUrl = commit && host && config.owner && config.repo
      ? `https://${host}/${encodeURIComponent(config.owner)}/${encodeURIComponent(config.repo)}/${host === 'github.com' ? 'commit' : 'commits'}/${encodeURIComponent(commit)}` : null;
    return { name, repository: config?.repo ? [config.owner, config.repo].filter(Boolean).join('/') : null,
      branch: config?.branch ?? null, commit, commitUrl, pushed, pr, prRecorded,
      followups: followup?.repos?.[name]?.snapshots ?? [],
      observations: progress?.observations?.[name] ?? null,
      prStatus: ['draft', 'ready'].includes(item.pr?.status) ? item.pr.status : null, complete: Boolean(commit && pushed && prRecorded) };
  });
  const complete = names.length > 0 && names.every((name) => repos.find((repo) => repo.name === name)?.complete);
  const anyActions = repos.some((repo) => repo.commit || repo.pushed || repo.prRecorded);
  let status = progress?.status;
  if (status && !statuses.has(status)) throw new Error('Unknown delivery status.');
  if (status === 'delivered' && !complete) throw new Error('Delivered status has incomplete repository evidence.');
  if (!status) status = complete ? 'delivered' : locked ? 'running' : progress ? (anyActions ? 'partial' : 'unknown') : plan ? 'awaiting-approval' : 'not-started';
  return {
    status, repos, anyActions,
    lifecycle: repos.length && repos.every(repo => repo.followups.at(-1)?.lifecycle?.status === 'merged') ? 'merged' : null,
    activity: typeof progress?.activity === 'string' ? progress.activity : null,
    error: typeof progress?.error === 'string' ? progress.error : null,
    readiness: status === 'offered' ? readinessSummary(progress?.readiness) : null,
    startedAt: timestamp(progress?.started_at),
    updatedAt: timestamp(followup?.updated_at ?? progress?.updated_at),
    completedAt: timestamp(progress?.completed_at ?? progress?.stopped_at),
  };
}

export function validateFollowup(value, ticket, plan, progress) {
  const hash = input => createHash('sha256').update(JSON.stringify(input)).digest('hex');
  if (!plan || !progress || value.version !== 1 || value.ticket !== ticket || value.plan_sha256 !== hash(plan)
      || value.receipts_sha256 !== hash(progress.repos) || !object(value.repos) || !timestamp(value.updated_at)) throw new Error('Follow-up observations do not match delivery records.');
  for (const [name, entry] of Object.entries(value.repos)) {
    const repo = plan.repos.find(repo => repo.name === name), receipt = progress.repos[name];
    if (!repo || !receipt?.pr || entry.pr_id !== receipt.pr.id || !Array.isArray(entry.snapshots)
        || entry.snapshots.some(snapshot => !object(snapshot) || !timestamp(snapshot.observed_at)
          || !['open', 'closed', 'merged', 'unknown'].includes(snapshot.lifecycle?.status)
          || !['original', 'changed', 'unknown'].includes(snapshot.review)
          || snapshot.lifecycle.status === 'merged' && !/^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(snapshot.lifecycle.merge_commit ?? ''))) throw new Error('Invalid follow-up repository observations.');
  }
}

async function optionalJson(file) {
  try {
    const actual = await realpath(file);
    if (path.dirname(actual) !== await realpath(path.dirname(file))) throw new Error('Delivery artifact leaves the run directory.');
    return JSON.parse(await readFile(actual, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw error;
  }
}

export async function readDelivery(root, ticket) {
  const files = deliveryPaths(root, ticket);
  try {
    const [plan, progress, lock] = await Promise.all([
      optionalJson(files.plan), optionalJson(files.journal),
      stat(files.lock).then(() => true, (error) => { if (error.code === 'ENOENT') return false; throw error; }),
    ]);
    const summary = summarizeDelivery({ ticket, plan, progress, locked: lock });
    try {
      const followup = await optionalJson(files.followup);
      return summarizeDelivery({ ticket, plan, progress, locked: lock, followup });
    } catch { return { ...summary, followupError: 'Follow-up observations unavailable; original delivery records shown as history.' }; }
  } catch (error) {
    return { status: 'unknown', repos: [], anyActions: false, error: error.message };
  }
}
