#!/usr/bin/env node
// The host resolves skills; this helper journals the host's discovery and result.
// Never read a disabled skill's body as a fallback for a denied Skill invocation.
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { args, atomicWrite, cli, fail, jsonInput, requireText, within, withLock } from '../../../scripts/lib/artifacts.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { implementArtifactJoin } from '../../../scripts/lib/implement-layout.mjs';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { snapshot } from '../../../scripts/lib/repo-state.mjs';

export const POST_IMPLEMENT_SKILL = 'miw-post-implement';
const outcomes = ['absent', 'disabled', 'succeeded', 'failed', 'denied', 'interrupted'];
const journalPath = statePath => artifactJoin(path.dirname(statePath), 'post-implement.json');

export function postImplementAction(statePath, fields) {
  if (fields.post_implement_version !== '1' || fields.status !== 'Complete') return {};
  return { post_implement_action: { type: 'post-implement', state: statePath, runId: fields.start_time,
    skill: POST_IMPLEMENT_SKILL, instruction: 'After evidence/cost finalization, read references/post-implement.md and inspect post-implement.mjs. Resolve the exact available skill once; absent is a silent skip. Settle this checkpoint before delivery or Epic handoff.' } };
}

export async function readPostImplement(statePath, fields) {
  if (fields.post_implement_version !== '1' || fields.status !== 'Complete') return null;
  let journal;
  try {
    if (!(await lstat(journalPath(statePath))).isFile()) fail('Post-implement journal must be a regular file.');
    journal = JSON.parse(await readFile(journalPath(statePath), 'utf8'));
  }
  catch (error) { if (error.code === 'ENOENT') return { status: 'pending', skill: POST_IMPLEMENT_SKILL }; throw error; }
  if (journal.version !== 1 || journal.runId !== fields.start_time || journal.ticket !== fields.ticket ||
      journal.skill !== POST_IMPLEMENT_SKILL || !Array.isArray(journal.attempts) ||
      !['started', ...outcomes].includes(journal.status) || !['current', 'stale', 'unknown'].includes(journal.freshness)) fail('Invalid post-implement journal.');
  const attempts = journal.attempts;
  if (attempts.some(attempt => !attempt || typeof attempt.id !== 'string' || !attempt.id ||
      typeof attempt.identity !== 'string' || !attempt.identity || !Number.isFinite(Date.parse(attempt.started_at)) ||
      !Array.isArray(attempt.baseline) || !attempt.baseline.length) || new Set(attempts.map(a => a.id)).size !== attempts.length ||
      (!['absent', 'disabled'].includes(journal.status) && !attempts.length) ||
      (journal.status !== 'started' && !Number.isFinite(Date.parse(journal.finished_at))) ||
      (['succeeded', 'failed', 'denied', 'interrupted'].includes(journal.status) && attempts.at(-1)?.status !== journal.status)) fail('Invalid post-implement attempt history.');
  return journal;
}

export async function assertPostImplementReady(statePath, fields) {
  const journal = await readPostImplement(statePath, fields);
  if (!journal) return;
  if (['pending', 'started'].includes(journal.status)) fail('Settle the miw-post-implement checkpoint before delivery or Epic handoff; do not automatically retry an uncertain invocation.');
  if (journal.freshness !== 'current') fail(`Post-implement package freshness is ${journal.freshness}; delivery is blocked. Request recovery/revalidation; the original approval is historical.`);
}

export async function postImplementHold(statePath, fields) {
  let journal;
  try { journal = await readPostImplement(statePath, fields); }
  catch (error) { return `Post-implement checkpoint could not be verified: ${error.message}. Reconcile the saved journal before delivery; do not invoke the skill again or discard its execution history.`; }
  if (!journal || !['pending', 'started'].includes(journal.status)) return null;
  return journal.status === 'pending'
    ? 'Implementation is complete. Before finishing, inspect post-implement.mjs and follow references/post-implement.md. If miw-post-implement is absent, record an absent skip silently and continue to delivery. Do not ask the user to install it.'
    : 'The miw-post-implement attempt has started. Reconcile its actual outcome and finish its checkpoint before ending; record interrupted if execution is uncertain. Do not invoke it again automatically. Preserve genuine skill questions and permission waits.';
}

async function freshness(root, statePath, baseline, repos) {
  try {
    if (baseline && JSON.stringify(await snapshot(repos)) !== JSON.stringify(baseline)) return { freshness: 'stale', freshness_reason: 'Repository contents, branch or HEAD changed during miw-post-implement.' };
    const { checkFinalPackage } = await import('./final-package.mjs');
    await checkFinalPackage(root, statePath);
    return { freshness: 'current', freshness_reason: null };
  } catch (error) {
    return { freshness: /stale|changed|does not match/i.test(error.message) ? 'stale' : 'unknown', freshness_reason: error.message };
  }
}

export async function checkpointPostImplement(root, statePath, operation, input = {}) {
  statePath = await within(root, statePath);
  const { parseState, generateDashboard } = await import('./render-status.mjs');
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  const { fields } = state;
  if (fields.post_implement_version !== '1' || fields.status !== 'Complete' || fields.phase !== 'complete') fail('Post-implement requires a newly completed, enabled Implement run.');
  const file = journalPath(statePath);
  const result = await withLock(file, async () => {
    const prior = await readPostImplement(statePath, fields);
    if (operation === 'inspect') return { ...prior, ...postImplementAction(statePath, fields) };
    if (!['start', 'finish', 'skip', 'retry'].includes(operation)) fail('Unknown post-implement operation.');
    const repos = JSON.parse(fields.workspace_snapshot).map(repo => repo.root);
    let journal = prior.status === 'pending' ? { version: 1, runId: fields.start_time, ticket: fields.ticket,
      skill: POST_IMPLEMENT_SKILL, attempts: [], freshness: 'unknown' } : structuredClone(prior);
    const at = new Date().toISOString();
    if (operation === 'start' || operation === 'retry') {
      if (operation === 'start' && prior.status !== 'pending') return { ...prior, replayed: true, invoke: false };
      if (operation === 'retry' && (input.source !== 'user' || !['chat', 'question'].includes(input.via))) fail('Retry requires an explicit user request.');
      if (operation === 'retry' && prior.status === 'pending') fail('No prior attempt to retry.');
      if (operation === 'retry' && prior.status === 'started') fail('Reconcile and finish the uncertain attempt before retrying.');
      requireText(input.identity, 'Resolved skill identity');
      // Start only after ordinary terminal evidence and accounting have settled.
      const { readFeedbackProgress } = await import('./feedback-progress.mjs');
      const feedback = await readFeedbackProgress(statePath, state);
      if (!feedback || feedback.status === 'collecting') fail('Finish session evidence capture before post-implement.');
      const { readImplementationCost } = await import('./implementation-cost.mjs');
      const cost = await readImplementationCost(statePath, state);
      if (cost?.status === 'calculating') fail('Finish cost accounting before post-implement.');
      const { checkFinalPackage } = await import('./final-package.mjs');
      const checked = await checkFinalPackage(root, statePath);
      const attempt = { id: randomUUID(), identity: input.identity, started_at: at,
        baseline: await snapshot(repos), ...(operation === 'retry' ? { source: input.source, via: input.via } : {}) };
      journal.attempts.push(attempt);
      Object.assign(journal, { status: 'started', freshness: 'unknown', freshness_reason: null, reason: null, finished_at: null });
      await atomicWrite(file, JSON.stringify(journal, null, 2) + '\n');
      const context = { ticket: fields.ticket, repos, run_directory: path.dirname(statePath), state: statePath,
        final_package: checked.package, verification_summary: checked.verification_summary,
        assurance_summary: checked.assurance_summary,
        package_json: implementArtifactJoin(path.dirname(statePath), `${fields.ticket}-final-package.json`) };
      return { ...journal, invoke: true, attempt: attempt.id, next_action: {
        type: 'skill', skill: POST_IMPLEMENT_SKILL, args: JSON.stringify(context), context } };
    }
    if (operation === 'skip') {
      if (prior.status !== 'pending') return { ...prior, replayed: true, invoke: false };
      if (!['absent', 'disabled'].includes(input.status)) fail('Skip requires absent or disabled discovery.');
      if (input.status === 'disabled') requireText(input.reason, 'Restriction reason');
      Object.assign(journal, { status: input.status, reason: input.reason ?? 'Skill not installed',
        freshness: 'current', finished_at: at });
    } else {
      const attempt = journal.attempts.at(-1);
      if (!attempt || input.attempt !== attempt.id) fail('Post-implement attempt does not match.');
      if (prior.status !== 'started') return { ...prior, replayed: true, invoke: false };
      if (!['succeeded', 'failed', 'denied', 'interrupted'].includes(input.status)) fail('Invalid invocation outcome.');
      if (input.status !== 'succeeded') requireText(input.reason, 'Invocation outcome reason');
      const checked = await freshness(root, statePath, attempt.baseline, repos);
      Object.assign(attempt, { status: input.status, reason: input.reason ?? null, finished_at: at, ...checked });
      Object.assign(journal, { status: input.status, reason: input.reason ?? null, finished_at: at, ...checked });
    }
    await atomicWrite(file, JSON.stringify(journal, null, 2) + '\n');
    return { ...journal, invoke: false };
  });
  if (operation !== 'inspect') await generateDashboard(statePath);
  return { ...result, post_implement_context: { state: statePath, runId: fields.start_time } };
}

cli(import.meta.url, async argv => {
  const o = args(argv, ['--root', '--state', '--input']);
  if (!o.root || !o.state) fail('Usage: post-implement.mjs inspect|skip|start|finish|retry --root ROOT --state STATE [--input INPUT.json]');
  return checkpointPostImplement(o.root, o.state, o.command, o.input ? await jsonInput(o.input) : {});
});
