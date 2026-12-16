#!/usr/bin/env node
import { implementArtifactJoin } from '../../../scripts/lib/implement-layout.mjs';
import { assertArtifactIgnored, assertNoOutgoingArtifacts } from '../../../scripts/lib/artifact-git.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile, writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { mkdtemp, open, realpath, rename, rm, stat, unlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFinalPackage } from './final-package.mjs';
import { assertPostImplementReady } from './post-implement.mjs';
import { generateDashboard, parseState } from './render-status.mjs';
import { assertRunState, runDirectory } from './artifact-layout.mjs';
import { deliveryPaths, readDelivery } from './delivery-progress.mjs';
import { captureFollowup } from './delivery-followup.mjs';
import { inspectBase, baseLabel, observePullRequest } from './delivery-observations.mjs';
import { reviewDisclosure } from '../../../scripts/lib/review-evidence.mjs';
import { SENSITIVE_PATH } from '../../../scripts/lib/delivery-scope.mjs';
import { readFeedbackProgress } from './feedback-progress.mjs';
import { finalizeCost } from './finalization-cost.mjs';
import { candidateScope, omittedLocalPaths, parseSelection, selectionDisclosure, selectionPreview } from './delivery-selection.mjs';
import { assertFullDeliveryTree, fullDeliveryScope } from './delivery-full-tree.mjs';

const sha = (value) => createHash('sha256').update(value).digest('hex');
const fail = (message) => { throw new Error(message); };
const utf8 = (value) => value.toString('utf8').trim();

function command(bin, args, options = {}) {
  const result = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0 && !options.allowFailure) fail(`${bin} ${args[0]} failed: ${result.stderr.trim() || result.stdout.trim()}`);
  return result;
}

function git(repo, args, options = {}) {
  return command('git', ['-C', repo, ...args], options);
}

async function atomicWrite(target, value) {
  const temporary = `${target}.${process.pid}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`);
  await rename(temporary, target);
}

async function loadProgress(context) {
  try {
    const progress = JSON.parse(await readFile(context.files.journal, 'utf8'));
    if (progress.version !== 1 || !progress.repos || typeof progress.repos !== 'object' || Array.isArray(progress.repos)
        || (progress.ticket && progress.ticket !== context.state.fields.ticket)) fail('Invalid delivery progress.');
    return progress;
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

async function refreshDashboard(context) {
  const dashboard = context.statePath.replace(/-state\.md$/, '-status.html');
  try { await stat(dashboard); }
  catch (error) { if (error.code === 'ENOENT') return; throw error; }
  await generateDashboard(context.statePath);
}

async function saveProgress(context, progress) {
  // Readiness describes a pending offer only; it must not go stale in later records.
  if (progress.status !== 'offered') delete progress.readiness;
  progress.version = 1;
  progress.ticket = context.state.fields.ticket;
  progress.updated_at = new Date().toISOString();
  await atomicWrite(context.files.journal, progress);
  try { await refreshDashboard(context); }
  catch (error) { fail(`Delivery progress was saved, but dashboard refresh failed: ${error.message}`); }
}

const withoutCheckTime = (readiness) => JSON.stringify({ ...readiness, checked_at: null });

async function lifecycle(context, action, readiness = null) {
  const prior = await loadProgress(context);
  if (action === 'offer' && prior && prior.status !== 'offered') { await refreshDashboard(context); return prior; }
  if (action === 'offer' && prior) {
    // Rewrite the journal only when the outcome changed, not on every re-check.
    if (readiness && (!prior.readiness || withoutCheckTime(prior.readiness) !== withoutCheckTime(readiness))) {
      prior.readiness = readiness;
      await saveProgress(context, prior);
    } else await refreshDashboard(context);
    return prior;
  }
  if (prior && (!['offered', 'awaiting-approval', 'declined', 'failed'].includes(prior.status) || Object.keys(prior.repos).length)) {
    fail('Delivery already started; inspect its progress instead of changing its offer.');
  }
  const progress = { version: 1, repos: {}, ...prior, status: action === 'offer' ? 'offered' : 'declined', activity: null, error: null };
  if (action === 'offer') {
    progress.offered_at = new Date().toISOString();
    if (readiness) progress.readiness = readiness;
  } else progress.declined_at = new Date().toISOString();
  await saveProgress(context, progress);
  return progress;
}

async function recordFailure(context, error, onlyUnstarted = false) {
  const progress = await loadProgress(context) ?? { version: 1, repos: {} };
  if (onlyUnstarted && (!['offered', 'awaiting-approval', 'declined', 'failed', undefined].includes(progress.status) || Object.keys(progress.repos).length)) return;
  const partial = Object.values(progress.repos).some((repo) => repo.commit || repo.pushed || repo.pr);
  progress.status = partial ? 'partial' : 'failed';
  progress.error = error.message;
  progress.activity = null;
  progress.stopped_at = new Date().toISOString();
  await saveProgress(context, progress);
}

// Hosts that serve Git for a supported provider. The provider's API and web
// host are derived from the provider, never from the origin's SSH host.
const PROVIDER_HOSTS = new Map([
  ['github.com', 'github'], ['ssh.github.com', 'github'],
  ['bitbucket.org', 'bitbucket'], ['ssh.bitbucket.org', 'bitbucket'], ['altssh.bitbucket.org', 'bitbucket'],
]);
// Endpoints that serve Git over SSH only; an HTTPS origin must use the main host.
const SSH_ONLY_HOSTS = new Set(['ssh.github.com', 'ssh.bitbucket.org', 'altssh.bitbucket.org']);
// A leading letter or digit keeps an option-like value out of any command line.
const REMOTE_HOST = '[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?';
const REMOTE_PATH = '([^/]+)\\/([^/]+?)(?:\\.git)?\\/?$';
const SSH_PORT_REMOTE = new RegExp(`^ssh:\\/\\/git@(${REMOTE_HOST}):(\\d{1,5})\\/${REMOTE_PATH}`);
const SSH_REMOTE = new RegExp(`^(?:git@|ssh:\\/\\/git@)(${REMOTE_HOST})[:/]${REMOTE_PATH}`);
const HTTPS_REMOTE = new RegExp(`^https:\\/\\/(${REMOTE_HOST})\\/${REMOTE_PATH}`);

export function parseRemoteUrl(remote) {
  const text = typeof remote === 'string' ? remote : '';
  const port = SSH_PORT_REMOTE.exec(text);
  if (port) return { scheme: 'ssh', host: port[1].toLowerCase(), port: Number(port[2]), owner: port[3], repo: port[4] };
  const ssh = SSH_REMOTE.exec(text);
  if (ssh) return { scheme: 'ssh', host: ssh[1].toLowerCase(), port: null, owner: ssh[2], repo: ssh[3] };
  const https = HTTPS_REMOTE.exec(text);
  if (https) return { scheme: 'https', host: https[1].toLowerCase(), port: null, owner: https[2], repo: https[3] };
  return null;
}

// Resolves an SSH config alias (Host work-bitbucket / HostName bitbucket.org).
// Local only; any failure, including a missing ssh, means "not an alias".
function resolveSshHost(host) {
  try {
    const result = spawnSync('ssh', ['-G', '--', host], { encoding: 'utf8', timeout: 5_000, stdio: ['ignore', 'pipe', 'ignore'] });
    if (result.error || result.status !== 0) return null;
    return /^hostname\s+(\S+)\s*$/mi.exec(result.stdout)?.[1].toLowerCase() ?? null;
  } catch { return null; }
}

function describeRemote(remote) {
  const text = String(remote ?? '').replace(/[^\x20-\x7e]/g, '?');
  // User info runs to the last @ before the path. Any HTTP(S) user info, and any
  // user:password pair, is a credential; a bare SSH login such as git@ is not.
  const redacted = text.replace(/^([A-Za-z][A-Za-z0-9+.-]*:\/\/)([^/]*)@/, (match, scheme, userinfo) =>
    (/^https?:\/\/$/i.test(scheme) || userinfo.includes(':') ? `${scheme}<credentials removed>@` : match));
  return redacted.length > 200 ? `${redacted.slice(0, 200)}…` : redacted;
}

export function parseRemote(remote, { resolveHost = resolveSshHost } = {}) {
  const parsed = parseRemoteUrl(remote);
  let provider = parsed && !(parsed.scheme === 'https' && SSH_ONLY_HOSTS.has(parsed.host)) ? PROVIDER_HOSTS.get(parsed.host) : undefined;
  if (parsed && !provider && parsed.scheme === 'ssh') provider = PROVIDER_HOSTS.get(String(resolveHost(parsed.host) ?? '').toLowerCase());
  if (!provider) {
    fail(`Unsupported origin remote "${describeRemote(remote)}"; use GitHub or Bitbucket Cloud as git@HOST:OWNER/REPO.git, ssh://git@HOST[:PORT]/OWNER/REPO.git or https://HOST/OWNER/REPO.git without credentials embedded in the URL. HOST is github.com or bitbucket.org; for SSH it may also be ${[...SSH_ONLY_HOSTS].join(', ')}, or an SSH config alias for any of these (read with "ssh -G"; core.sshCommand and GIT_SSH_COMMAND are not consulted).`);
  }
  return { provider, owner: parsed.owner, repo: parsed.repo };
}

function originPushUrl(repo) {
  const pushUrls = git(repo.path, ['remote', 'get-url', '--push', '--all', 'origin']).stdout.trim().split('\n').filter(Boolean);
  if (pushUrls.length !== 1) fail(`Expected exactly one origin push URL in ${repo.name}.`);
  if (/^https?:\/\/[^/@]+@/.test(pushUrls[0])) fail(`Origin push URL embeds credentials in ${repo.name}; use a credential helper instead.`);
  return pushUrls[0];
}

function assertSafeRepo(repo) {
  if (repo.branch === repo.base || !repo.branch || !repo.base) fail(`Delivery requires a non-base branch in ${repo.name}.`);
  if (repo.paths.length === 0) fail(`No changed paths in ${repo.name}.`);
  for (const changed of repo.paths) {
    if (changed.startsWith('-') || changed.includes('\0') || changed === 'make-it-work' || changed.startsWith('make-it-work/')) fail(`Unsafe changed path: ${changed}`);
    if (SENSITIVE_PATH.test(changed)) {
      fail(`Sensitive path requires manual delivery: ${changed}`);
    }
  }
}

async function targetTree(repo) {
  const directory = await mkdtemp(implementArtifactJoin(os.tmpdir(), 'make-it-work-delivery-'));
  const index = implementArtifactJoin(directory, 'index');
  try {
    const env = { ...process.env, GIT_INDEX_FILE: index };
    git(repo.path, ['read-tree', repo.head], { env });
    git(repo.path, ['add', '-A', '--', ...repo.paths.map((item) => `:(literal)${item}`)], { env });
    return git(repo.path, ['write-tree'], { env }).stdout.trim();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

async function readContext(rootInput, stateInput) {
  const root = await realpath(rootInput);
  const statePath = await realpath(stateInput);
  const state = parseState(await readFile(statePath, 'utf8'), statePath);
  assertRunState(root, statePath, state.fields.ticket);
  if (state.fields.status !== 'Complete' || state.fields.phase !== 'complete' || state.fields.final_package_version !== '1') {
    fail('Delivery requires a completed package-enabled run.');
  }
  return { root, statePath, state, files: deliveryPaths(root, state.fields.ticket) };
}

function preview(plan) {
  const lines = [`# Optional delivery — ${plan.ticket}`, '', `Approved package SHA-256: \`${plan.package_sha256}\``, '',
    'This is a separate request to commit, push to origin, and create or update pull requests. It does not merge or post to Jira.', ''];
  if (plan.selection_version === 1) lines.push(selectionPreview(plan), '');
  if (plan.full_delivery_version === 1) lines.push('Full delivery includes the commit changes needed to reproduce the saved package result, including reversals of earlier branch changes.', '');
  for (const repo of plan.repos) {
    const fullScope = repo.full_result;
    lines.push(`## ${repo.name}`, '', `Repository: \`${repo.path}\``, `Origin: \`${repo.remote}\``, `Push transport: \`${repo.push_url}\``,
      `Branch: \`${repo.branch}\` → base \`${repo.base}\``, `Provider: ${repo.provider}`, '');
    if (plan.readiness_version === 1) {
      const readiness = repo.pr_readiness;
      lines.push(`PR readiness: ${readiness.status === 'draft' ? 'Draft' : 'Ready for review'}`,
        readiness.existing_id === null ? 'Action: Create a new pull request.' : `Action: Update existing PR ${readiness.existing_id}; preserve readiness.`, '');
    }
    if ([1, 2].includes(plan.observation_version)) lines.push(`Base freshness: ${baseLabel(repo.base_observation)}`,
      `Observed base commit: ${repo.base_observation.base_sha ?? 'unknown'}`,
      'Freshness is advisory. Publication does not establish CI success or merge readiness.', '');
    lines.push(`Commit message: ${plan.draft.commit_message}`, `PR title: ${plan.draft.pr_title}`, '',
      plan.draft.pr_description, '', 'Paths:', '', ...repo.paths.map((item) => `- \`${item}\``), '');
    if (plan.full_delivery_version === 1) {
      const list = items => items.length ? items.map(item => `- ${JSON.stringify(item)}`) : ['- None'];
      lines.push('Reviewed branch-to-base paths:', ...list(fullScope.source_paths), '',
        'Actual new-commit changes:', ...list(fullScope.commit_paths), '',
        'Required reversals outside the source-package path list:', ...list(fullScope.reversal_paths), '');
    }
  }
  lines.push('Approval is for this exact delivery plan. Hooks may run during commit; if they change the approved tree, delivery stops before push.', '');
  return lines.join('\n');
}

async function savedFullScope(context, repo) {
  if (typeof repo.diff_file !== 'string' || !/^(?:reports\/)?[A-Za-z0-9._-]+\.diff$/.test(repo.diff_file)) fail('Invalid saved package diff path.');
  const file = implementArtifactJoin(runDirectory(context.root, context.state.fields.ticket), repo.diff_file);
  if (await realpath(file) !== file) fail('Saved package diff leaves the run directory.');
  return fullDeliveryScope(repo, await readFile(file));
}

async function withDeliveryLock(context, operation) {
  // Scope changes and execution share one lock, including failure reporting.
  const lock = await open(context.files.lock, 'wx').catch((error) => {
    if (error.code === 'EEXIST') throw Object.assign(new Error(`Delivery already running or interrupted; inspect ${context.files.lock} before retrying.`), { code: 'EDELIVERYLOCKED' });
    throw error;
  });
  try { return await operation(); }
  finally { await lock.close(); await unlink(context.files.lock); }
}

async function prepare(context, selectionFile, prStatus) {
  // Check real storage before any lock, artifact write or mutating failure report.
  await assertArtifactIgnored(path.dirname(runDirectory(context.root, context.state.fields.ticket)));
  return withDeliveryLock(context, async () => {
    try {
      const input = selectionFile ? JSON.parse(await readFile(artifactResolve(selectionFile), 'utf8')) : undefined;
      return await prepareLocked(context, input, prStatus);
    } catch (error) {
      await recordFailure(context, error, true).catch((checkpointError) => { error.message += `; could not refresh delivery status: ${checkpointError.message}`; });
      throw error;
    }
  });
}

async function prepareLocked(context, selectionInput, prStatus) {
  const { root, statePath, state, files } = context;
  await assertPostImplementReady(statePath, state.fields);
  const prior = await loadProgress(context);
  if (prior && (!['offered', 'awaiting-approval', 'declined', 'failed'].includes(prior.status) || Object.keys(prior.repos).length)) {
    fail('Delivery already started; use status or run to resume.');
  }
  if (prStatus === undefined) {
    try { prStatus = JSON.parse(await readFile(files.plan, 'utf8')).pr_status ?? null; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  prStatus ??= null;
  if (![null, 'draft', 'ready'].includes(prStatus)) fail('Invalid saved PR readiness choice.');
  const check = state.fields.post_package_exception_version === '1'
    ? await (await import('./post-package.mjs')).checkException(root, statePath, true, { allowOwnLock: true })
    : await checkFinalPackage(root, statePath, state.fields.autonomy === 'guided');
  const pkg = JSON.parse(await readFile(implementArtifactJoin(runDirectory(root, state.fields.ticket), `${state.fields.ticket}-final-package.json`), 'utf8'));
  if (pkg.exception_version === 1 && selectionInput !== undefined) fail('Post-package exceptions deliver the full approved candidate; selected delivery requires ordinary revalidation.');
  const selection = selectionInput === undefined ? null : parseSelection(selectionInput, pkg);
  const repos = [];
  const candidateDiffs = [];
  const baseObservations = new Map();
  for (const original of selection?.repos ?? pkg.repos) {
    const full = selection ? null : await savedFullScope(context, original);
    const repo = { ...original, paths: full?.paths ?? original.paths };
    if (repo.paths.length === 0) continue; // Supporting repos stay bound; canceled inherited work may still need a commit.
    assertNoOutgoingArtifacts(repo.path);
    assertSafeRepo(repo);
    if (utf8(git(repo.path, ['rev-parse', 'HEAD']).stdout) !== repo.head) fail(`HEAD changed in ${repo.name}.`);
    if (utf8(git(repo.path, ['symbolic-ref', '--quiet', '--short', 'HEAD']).stdout) !== repo.branch) fail(`Branch changed in ${repo.name}.`);
    if (git(repo.path, ['diff', '--cached', '--quiet'], { allowFailure: true }).status !== 0) fail(`Index already has staged changes in ${repo.name}.`);
    const remote = utf8(git(repo.path, ['config', '--get', 'remote.origin.url']).stdout);
    const host = parseRemote(remote);
    const pushUrl = originPushUrl(repo);
    const target = await targetTree(repo);
    const entry = { name: repo.name, path: repo.path, branch: repo.branch, base: repo.base,
      head: repo.head, paths: repo.paths, target_tree: target, remote, push_url: pushUrl, ...host };
    if (full) {
      assertFullDeliveryTree(original, full.scope, target);
      entry.full_result = full.scope;
    }
    if (selection) {
      const source = pkg.repos.find(item => item.name === repo.name);
      const candidate = candidateScope(source, repo.paths, target);
      if (!candidate.scope.commit_paths.length) fail(`Selection has no new commit changes in ${repo.name}. Select changed files or omit this repository; existing branch history is not removed by file selection.`);
      const diffFile = `${path.basename(files.plan, '.json')}-candidate-${repos.length + 1}.diff`;
      entry.selection = { ...candidate.scope, omitted_local_paths: omittedLocalPaths(source, repo.paths), branch_diff_file: diffFile };
      candidateDiffs.push({ file: implementArtifactJoin(path.dirname(files.plan), diffFile), bytes: candidate.branchDiff });
    }
    repos.push(entry);
  }
  if (!repos.length) fail('No changed repositories to deliver.');
  try { await checkDeliveryPrerequisites(repos); }
  catch (error) {
    fail(`${error.message} Preparation stopped before delivery approval. Existing package draft: ${pkg.draft_path}. Fix the blocker and prepare again; no commit, push or PR write was performed.`);
  }
  for (const repo of repos) {
    const { observed_at, ...baseObservation } = inspectBase(repo);
    repo.base_observation = baseObservation;
    baseObservations.set(repo.name, { ...baseObservation, observed_at });
    const existing = await discoverPullRequest(repo);
    if (existing && prStatus && existing.status !== prStatus) fail(`PR readiness conflicts with requested ${prStatus} in ${repo.name}: ${existing.url}. Resolve readiness outside delivery, then prepare again.`);
    repo.pr_readiness = { status: existing?.status ?? prStatus ?? 'ready', existing_id: existing?.id ?? null };
  }
  const disclosure = reviewDisclosure(check.review_scope, check.ui_verification, check.validation_notes);
  const sourceDraft = selection?.draft ?? pkg.draft;
  const candidateDisclosure = selection ? selectionDisclosure(repos, selection.omitted_repos) : '## Review and browser verification\n\n';
  const draft = { ...sourceDraft, pr_description: `${sourceDraft.pr_description}\n\n${candidateDisclosure}${disclosure}` };
  const plan = { version: pkg.exception_version === 1 ? 2 : 1, observation_version: pkg.exception_version === 1 ? 2 : 1, readiness_version: 1, pr_status: prStatus, ticket: pkg.ticket, package_sha256: check.sha256, draft, repos,
    ...(selection ? { selection_version: 1, selection: { omitted_repos: selection.omitted_repos } } : { full_delivery_version: 1 }) };
  const hash = sha(JSON.stringify(plan));
  for (const item of candidateDiffs) await writeFile(item.file, item.bytes);
  await writeFile(files.preview, preview(plan));
  await atomicWrite(files.plan, plan);
  await saveProgress(context, { version: 1, ticket: state.fields.ticket, plan_sha256: hash,
    expected_repos: repos.map((repo) => repo.name), repos: {}, status: 'awaiting-approval',
    observations: Object.fromEntries(repos.map(repo => [repo.name, { prepared_base: baseObservations.get(repo.name) }])),
    ...(prior?.offered_at ? { offered_at: prior.offered_at } : {}), prepared_at: new Date().toISOString(), activity: null, error: null });
  return { plan: files.preview, sha256: hash, repos: repos.map(({ name, branch, base, remote, base_observation }) => ({ name, branch, base, remote, base_observation })) };
}

async function verifyEvidence(context, plan) {
  const exception = context.state.fields.post_package_exception_version === '1';
  if (exception ? plan.version !== 2 || plan.observation_version !== 2 : plan.version !== 1) fail('Unsupported delivery plan contract.');
  if (exception) await (await import('./post-package.mjs')).checkException(context.root, context.statePath, true, { currentSource: false });
  if (plan.observation_version !== undefined && (![1, ...(exception ? [2] : [])].includes(plan.observation_version) || plan.repos.some(repo => !repo.base_observation || !['current', 'behind', 'unknown'].includes(repo.base_observation.status)))) fail('Invalid delivery observation contract.');
  if (plan.readiness_version !== undefined) {
    if (plan.readiness_version !== 1 || ![null, 'draft', 'ready'].includes(plan.pr_status)) fail('Invalid PR readiness contract.');
    for (const repo of plan.repos) {
      const value = repo.pr_readiness;
      if (!value || !['draft', 'ready'].includes(value.status)
          || !(value.existing_id === null || Number.isInteger(value.existing_id) && value.existing_id > 0)) fail('Invalid repository PR readiness.');
    }
  } else if (plan.pr_status !== undefined || plan.repos.some(repo => repo.pr_readiness !== undefined)) fail('Missing PR readiness contract version.');
  const pkgPath = implementArtifactJoin(runDirectory(context.root, plan.ticket), `${plan.ticket}-final-package.json`);
  const pkg = JSON.parse(await readFile(pkgPath, 'utf8'));
  if (sha(JSON.stringify(pkg)) !== plan.package_sha256) fail('Approved final package changed.');
  const evidenceDirectory = runDirectory(context.root, plan.ticket);
  for (const item of [...Object.values(pkg.evidence), { path: pkg.draft_path, sha256: pkg.draft_sha256 }]) {
    const file = artifactResolve(context.root, item.path);
    if (!file.startsWith(`${evidenceDirectory}${path.sep}`)) fail(`Approved evidence path escaped: ${item.path}`);
    const actual = await realpath(file);
    if (!actual.startsWith(`${evidenceDirectory}${path.sep}`) || sha(await readFile(actual)) !== item.sha256) fail(`Approved evidence changed: ${item.path}`);
  }
  if (context.state.fields.autonomy === 'guided' || context.state.fields.post_package_exception_version === '1') {
    const stamp = JSON.parse(await readFile(implementArtifactJoin(runDirectory(context.root, plan.ticket), `${plan.ticket}-final-approval.json`), 'utf8'));
    if (stamp.package_sha256 !== plan.package_sha256) fail('Final package approval changed.');
  }
  if (plan.full_delivery_version !== undefined) {
    if (plan.full_delivery_version !== 1 || plan.selection_version !== undefined) fail('Unsupported full-delivery plan contract.');
    const expected = [];
    for (const original of pkg.repos) {
      const full = await savedFullScope(context, original);
      if (full.paths.length === 0) continue;
      expected.push(original.name);
      const repo = plan.repos[expected.length - 1];
      if (!repo || ['name', 'path', 'branch', 'base', 'head'].some(key => original[key] !== repo[key])
          || JSON.stringify(repo.paths) !== JSON.stringify(full.paths)
          || JSON.stringify(repo.full_result) !== JSON.stringify(full.scope)) fail(`Full delivery scope differs from the saved package in ${original.name}.`);
      assertFullDeliveryTree(original, full.scope, repo.target_tree);
    }
    if (plan.repos.length !== expected.length) fail('Full delivery repository list differs from the saved package.');
  }
  if (plan.selection_version !== undefined) {
    if (plan.selection_version !== 1) fail('Unsupported delivery selection version.');
    const selected = parseSelection({ version: 1, repos: plan.repos.map(repo => ({ name: repo.name, paths: repo.paths })), draft: plan.draft }, pkg);
    if (JSON.stringify(selected.omitted_repos) !== JSON.stringify(plan.selection?.omitted_repos)) fail('Omitted delivery repositories changed.');
    for (const [index, repo] of plan.repos.entries()) {
      const original = pkg.repos.find(item => item.name === repo.name);
      if (selected.repos[index]?.name !== repo.name || !original || ['name', 'path', 'branch', 'base', 'head'].some(key => original[key] !== repo[key])) fail('Selected delivery repository differs from the source package.');
      const candidate = candidateScope(original, repo.paths, repo.target_tree);
      if (!candidate.scope.commit_paths.length || Object.entries(candidate.scope).some(([key, value]) => JSON.stringify(repo.selection?.[key]) !== JSON.stringify(value))) fail(`Candidate scope changed in ${repo.name}.`);
      const file = `${path.basename(context.files.plan, '.json')}-candidate-${index + 1}.diff`;
      if (repo.selection.branch_diff_file !== file) fail('Candidate diff path changed.');
      const target = implementArtifactJoin(path.dirname(context.files.plan), file);
      if (await realpath(target) !== target || sha(await readFile(target)) !== candidate.scope.branch_diff_sha256) fail(`Candidate diff changed in ${repo.name}.`);
    }
  }
}

function token() {
  const raw = process.env.MAKE_IT_WORK_BITBUCKET_TOKEN_JSON;
  if (!raw) fail('Bitbucket token missing; set MAKE_IT_WORK_BITBUCKET_TOKEN_JSON for delivery.');
  let parsed;
  try { parsed = JSON.parse(raw); } catch { fail('Invalid Bitbucket token JSON.'); }
  if (!parsed || typeof parsed !== 'object') fail('Invalid Bitbucket token JSON.');
  if (typeof parsed.token !== 'string' || !parsed.token.trim() || !['basic', 'bearer'].includes(parsed.auth) || (parsed.auth === 'basic' && (typeof parsed.user !== 'string' || !parsed.user.trim()))) fail('Invalid Bitbucket token JSON.');
  return parsed;
}

async function bitbucketRequest(method, url, body, options = {}) {
  const credential = token();
  const authorization = credential.auth === 'basic'
    ? `Basic ${Buffer.from(`${credential.user}:${credential.token}`).toString('base64')}`
    : `Bearer ${credential.token}`;
  const response = await fetch(url, { method, headers: { Authorization: authorization, Accept: 'application/json', 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined, ...options });
  if (!response.ok) fail(`Bitbucket ${method} failed: HTTP ${response.status}.`);
  return response.json();
}

function githubPullRequests(repo, options = {}) {
  return JSON.parse(command('gh', ['pr', 'list', '--repo', `${repo.owner}/${repo.repo}`, '--head', repo.branch, '--base', repo.base, '--state', 'open', '--json', 'number,url'], options).stdout);
}

// These reads establish prerequisites, not permission to publish or a promise that hooks/push will succeed.
export async function checkDeliveryPrerequisites(repos, { timeout = 30_000 } = {}) {
  let githubReady = false;
  for (const repo of repos) {
    let step = 'credentials';
    try {
      if (repo.provider === 'github') {
        if (!githubReady) {
          step = 'gh availability'; command('gh', ['--version'], { timeout });
          step = 'gh authentication'; command('gh', ['auth', 'status'], { timeout });
          githubReady = true;
        }
        step = 'repository access';
        if (!Array.isArray(githubPullRequests(repo, { timeout }))) fail('Invalid GitHub PR listing response.');
      } else if (repo.provider === 'bitbucket') {
        token();
        step = 'repository access';
        const api = (process.env.MAKE_IT_WORK_BITBUCKET_API_BASE || 'https://api.bitbucket.org/2.0').replace(/\/$/, '');
        await bitbucketRequest('GET', `${api}/repositories/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}`, undefined,
          { signal: AbortSignal.timeout(timeout), redirect: 'error' });
      } else fail('Unsupported delivery provider.');
    } catch (error) {
      // Provider output is untrusted and may contain credentials. Expose only actionable classifications.
      const reason = error.code === 'ENOENT' ? 'gh is missing from PATH; install/configure it outside this workflow'
        : error.code === 'ETIMEDOUT' || ['TimeoutError', 'AbortError'].includes(error.name) ? 'check timed out; verify connectivity and retry preparation'
          : /SAML|SSO/i.test(error.message) ? 'repository SAML SSO authorization required'
            : repo.provider === 'bitbucket' && step === 'credentials' ? 'set valid MAKE_IT_WORK_BITBUCKET_TOKEN_JSON outside chat'
              : /HTTP \d+/.exec(error.message)?.[0] ?? 'check failed; verify provider authentication, repository access and connectivity';
      fail(`${repo.provider} prerequisites for ${repo.name} (${step}): ${reason}.`);
    }
  }
}

// Only new readiness-enabled plans use these reads; historical plans retain their contract.
function bitbucketPullRoot(repo) {
  const api = (process.env.MAKE_IT_WORK_BITBUCKET_API_BASE || 'https://api.bitbucket.org/2.0').replace(/\/$/, '');
  return `${api}/repositories/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/pullrequests`;
}

export async function discoverPullRequest(repo) {
  let found;
  if (repo.provider === 'github') {
    found = JSON.parse(command('gh', ['pr', 'list', '--repo', `${repo.owner}/${repo.repo}`, '--head', repo.branch,
      '--base', repo.base, '--state', 'open', '--json', 'number,url,isDraft'], { timeout: 30_000 }).stdout);
    if (!Array.isArray(found)) fail('Invalid GitHub PR listing response.');
    found = found.map(item => ({ id: item.number, url: item.url, draft: item.isDraft }));
  } else if (repo.provider === 'bitbucket') {
    const query = encodeURIComponent(`source.branch.name=${JSON.stringify(repo.branch)} AND destination.branch.name=${JSON.stringify(repo.base)} AND state="OPEN"`);
    const response = await bitbucketRequest('GET', `${bitbucketPullRoot(repo)}?q=${query}&pagelen=2`, undefined,
      { signal: AbortSignal.timeout(30_000), redirect: 'error' });
    if (!Array.isArray(response.values)) fail('Invalid Bitbucket PR listing response.');
    if (response.next) fail(`Multiple open PRs may match ${repo.name}.`);
    found = response.values.map(item => ({ id: item.id, url: item.links?.html?.href, draft: item.draft }));
  } else fail('Unsupported delivery provider.');
  if (found.length > 1) fail(`Multiple open PRs match ${repo.name}.`);
  if (!found.length) return null;
  const item = found[0];
  if (!Number.isInteger(item.id) || item.id <= 0 || typeof item.draft !== 'boolean') fail(`Unknown PR identity or readiness in ${repo.name}.`);
  const url = new URL(item.url);
  const host = repo.provider === 'github' ? 'github.com' : 'bitbucket.org';
  if (url.protocol !== 'https:' || url.hostname !== host || url.username || url.password) fail(`Invalid PR URL in ${repo.name}.`);
  return { id: item.id, url: url.href, status: item.draft ? 'draft' : 'ready' };
}

export async function checkPullReadiness(repo, { allowRecovery = false } = {}) {
  const expected = repo.pr_readiness;
  const found = await discoverPullRequest(repo);
  if (expected.existing_id === null && found && !allowRecovery) fail(`Unapproved matching PR appeared in ${repo.name}: ${found.url}. Prepare and approve a new plan.`);
  if (expected.existing_id !== null && found?.id !== expected.existing_id) fail(`Approved existing PR changed or disappeared in ${repo.name}.`);
  if (found && found.status !== expected.status) fail(`PR readiness changed in ${repo.name}: ${found.url}. Expected ${expected.status}; no readiness conversion was performed.`);
  return found;
}

async function pullRequestWithReadiness(repo, draft, { allowRecovery = false, onAttempt } = {}) {
  const existing = await checkPullReadiness(repo, { allowRecovery });
  await onAttempt?.();
  if (repo.provider === 'github') {
    const args = existing ? ['pr', 'edit', String(existing.id), '--repo', `${repo.owner}/${repo.repo}`]
      : ['pr', 'create', '--repo', `${repo.owner}/${repo.repo}`, '--base', repo.base, '--head', repo.branch,
        ...(repo.pr_readiness.status === 'draft' ? ['--draft'] : [])];
    // Keep multiline prose out of shell parsing and command-line body arguments.
    command('gh', [...args, '--title', draft.pr_title, '--body-file', '-'], { input: draft.pr_description });
  } else {
    const root = bitbucketPullRoot(repo);
    const body = { title: draft.pr_title, description: draft.pr_description,
      source: { branch: { name: repo.branch } }, destination: { branch: { name: repo.base } },
      ...(!existing ? { draft: repo.pr_readiness.status === 'draft' } : {}) };
    await bitbucketRequest(existing ? 'PUT' : 'POST', existing ? `${root}/${existing.id}` : root, body,
      { signal: AbortSignal.timeout(30_000), redirect: 'error' });
  }
  const result = await checkPullReadiness(repo, { allowRecovery: true });
  if (!result || existing && result.id !== existing.id) fail(`PR creation/update could not be verified in ${repo.name}; inspect provider state before explicitly retrying.`);
  return { id: result.id, url: result.url, action: existing ? 'updated' : 'created', status: result.status };
}

export async function pullRequest(repo, draft, readinessOptions) {
  if (repo.pr_readiness) return pullRequestWithReadiness(repo, draft, readinessOptions);
  if (repo.provider === 'github') {
    const slug = `${repo.owner}/${repo.repo}`;
    const found = githubPullRequests(repo);
    if (found.length > 1) fail(`Multiple open PRs match ${repo.name}.`);
    if (found.length === 1) {
      command('gh', ['pr', 'edit', String(found[0].number), '--repo', slug, '--title', draft.pr_title, '--body', draft.pr_description]);
      return { id: found[0].number, url: found[0].url, action: 'updated' };
    }
    const url = command('gh', ['pr', 'create', '--repo', slug, '--base', repo.base, '--head', repo.branch,
      '--title', draft.pr_title, '--body', draft.pr_description]).stdout.trim();
    return { id: null, url, action: 'created' };
  }
  const api = (process.env.MAKE_IT_WORK_BITBUCKET_API_BASE || 'https://api.bitbucket.org/2.0').replace(/\/$/, '');
  const root = `${api}/repositories/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/pullrequests`;
  const query = encodeURIComponent(`source.branch.name="${repo.branch}" AND state="OPEN"`);
  const found = await bitbucketRequest('GET', `${root}?q=${query}`);
  if (!Array.isArray(found.values)) fail('Bitbucket PR search returned an invalid response.');
  if (found.values.length > 1) fail(`Multiple open PRs match ${repo.name}.`);
  const body = { title: draft.pr_title, description: draft.pr_description,
    source: { branch: { name: repo.branch } }, destination: { branch: { name: repo.base } } };
  const existing = found.values[0];
  const result = existing
    ? await bitbucketRequest('PUT', `${root}/${existing.id}`, body)
    : await bitbucketRequest('POST', root, body);
  return { id: result.id, url: result.links?.html?.href || null, action: existing ? 'updated' : 'created' };
}

async function run(context, expectedHash) {
  return withDeliveryLock(context, () => runLocked(context, expectedHash));
}

async function runLocked(context, expectedHash) {
  const { files } = context;
  let plan;
  try {
    plan = JSON.parse(await readFile(files.plan, 'utf8'));
    if (sha(JSON.stringify(plan)) !== expectedHash || plan.ticket !== context.state.fields.ticket) fail('Delivery plan hash or ticket mismatch.');
    if (await readFile(files.preview, 'utf8') !== preview(plan)) fail('Delivery preview changed. Prepare a new plan.');
    await verifyEvidence(context, plan);
  } catch (error) {
    await recordFailure(context, error, true).catch((checkpointError) => { error.message += `; could not refresh delivery status: ${checkpointError.message}`; });
    throw error;
  }
  try {
    let progress = await loadProgress(context);
    if (progress?.plan_sha256 && progress.plan_sha256 !== expectedHash) fail('Delivery progress belongs to a different plan.');
    if (progress?.status === 'delivered' && [1, 2].includes(plan.observation_version)
        && plan.repos.every(repo => progress.repos[repo.name]?.commit && progress.repos[repo.name]?.pushed === progress.repos[repo.name]?.commit && progress.repos[repo.name]?.pr && progress.observations?.[repo.name]?.post_pr)) {
      return { delivered: true, progress: files.journal, repos: progress.repos, observations: progress.observations };
    }
    const hadActions = progress && Object.keys(progress.repos).length > 0;
    if (!hadActions) {
      await assertPostImplementReady(context.statePath, context.state.fields);
      if (context.state.fields.post_package_exception_version === '1') await (await import('./post-package.mjs')).checkException(context.root, context.statePath, true, { allowOwnLock: true });
      else await checkFinalPackage(context.root, context.statePath, context.state.fields.autonomy === 'guided');
    }
    progress ??= { version: 1, repos: {} };
    progress.plan_sha256 = expectedHash;
    progress.expected_repos = plan.repos.map((repo) => repo.name);
    progress.status = 'running';
    progress.activity = 'Checking delivery prerequisites.';
    progress.error = null;
    progress.approved_at ??= new Date().toISOString();
    if (!hadActions) progress.started_at ??= new Date().toISOString();
    delete progress.completed_at;
    delete progress.stopped_at;
    await saveProgress(context, progress);
    if (!hadActions) {
      await checkDeliveryPrerequisites(plan.repos);
    }
    if (plan.readiness_version === 1) {
      for (const repo of plan.repos) if (!progress.repos[repo.name]?.pr) {
        await checkPullReadiness(repo, { allowRecovery: Boolean(progress.repos[repo.name]?.pr_attempted) });
      }
    }
    for (const repo of plan.repos) {
      const item = progress.repos[repo.name] ?? {};
      progress.activity = `Checking ${repo.name}.`;
      await saveProgress(context, progress);
      if (utf8(git(repo.path, ['symbolic-ref', '--quiet', '--short', 'HEAD']).stdout) !== repo.branch) fail(`Branch changed in ${repo.name}.`);
      if (utf8(git(repo.path, ['config', '--get', 'remote.origin.url']).stdout) !== repo.remote) fail(`Origin changed in ${repo.name}.`);
      if (utf8(git(repo.path, ['remote', 'get-url', '--push', '--all', 'origin']).stdout) !== repo.push_url) fail(`Origin push transport changed in ${repo.name}.`);
      if (plan.readiness_version === 1 && !item.pr) await checkPullReadiness(repo, { allowRecovery: Boolean(item.pr_attempted) });
      if ([1, 2].includes(plan.observation_version) && !item.pr) {
        progress.observations ??= {};
        progress.observations[repo.name] ??= {};
        progress.observations[repo.name].before_publication = inspectBase(repo);
        await saveProgress(context, progress);
      }
      let head = utf8(git(repo.path, ['rev-parse', 'HEAD']).stdout);
      if (!item.commit) {
        if (head === repo.head) {
          if (git(repo.path, ['diff', '--cached', '--quiet'], { allowFailure: true }).status !== 0) fail(`Index already has staged changes in ${repo.name}.`);
          if (await targetTree(repo) !== repo.target_tree) fail(`Working tree changed in ${repo.name}.`);
          git(repo.path, ['add', '-A', '--', ...repo.paths.map((name) => `:(literal)${name}`)]);
          if (utf8(git(repo.path, ['write-tree']).stdout) !== repo.target_tree) fail(`Staged tree differs from approved tree in ${repo.name}.`);
          if (utf8(git(repo.path, ['diff', '--cached', '--name-only', '-z']).stdout).split('\0').filter(Boolean).some((name) => !repo.paths.includes(name))) {
            fail(`Staged paths exceed approved paths in ${repo.name}.`);
          }
          if (git(repo.path, ['diff', '--cached', '--quiet'], { allowFailure: true }).status !== 0) {
            progress.activity = `Committing ${repo.name}.`;
            await saveProgress(context, progress);
            git(repo.path, ['commit', '-m', plan.draft.commit_message]);
            head = utf8(git(repo.path, ['rev-parse', 'HEAD']).stdout);
            item.commit = head;
            progress.repos[repo.name] = item;
            progress.activity = `Validating the commit in ${repo.name}.`;
            await saveProgress(context, progress);
          }
        }
        if (utf8(git(repo.path, ['rev-parse', 'HEAD^{tree}']).stdout) !== repo.target_tree) fail(`Commit or hook changed approved tree in ${repo.name}; nothing was pushed for this repo.`);
        if (head === repo.head) fail(`No new commit to deliver in ${repo.name}.`);
        if (utf8(git(repo.path, ['rev-parse', 'HEAD^']).stdout) !== repo.head
          || utf8(git(repo.path, ['log', '-1', '--format=%B']).stdout) !== plan.draft.commit_message.trim()) {
          fail(`Unrecognized commit in ${repo.name}; inspect it before retrying.`);
        }
        item.commit = head;
        progress.repos[repo.name] = item;
        await saveProgress(context, progress);
      } else if (head !== item.commit || utf8(git(repo.path, ['rev-parse', 'HEAD^{tree}']).stdout) !== repo.target_tree) {
        fail(`Committed content changed in ${repo.name}.`);
      }
      if (utf8(git(repo.path, ['rev-parse', 'HEAD^']).stdout) !== repo.head
          || utf8(git(repo.path, ['log', '-1', '--format=%B']).stdout) !== plan.draft.commit_message.trim()) {
        fail(`Unrecognized commit in ${repo.name}; inspect it before retrying.`);
      }
      const remoteHead = utf8(git(repo.path, ['ls-remote', '--heads', 'origin', `refs/heads/${repo.branch}`]).stdout).split(/\s+/)[0];
      if (!item.pushed) {
        progress.activity = `Pushing ${repo.name}.`;
        await saveProgress(context, progress);
        assertNoOutgoingArtifacts(repo.path);
        if (remoteHead !== item.commit) git(repo.path, ['push', 'origin', `refs/heads/${repo.branch}:refs/heads/${repo.branch}`]);
        item.pushed = item.commit;
        await saveProgress(context, progress);
      } else if (remoteHead !== item.pushed) fail(`Remote branch changed in ${repo.name}.`);
      if (!item.pr) {
        progress.activity = `Opening or updating the pull request for ${repo.name}.`;
        await saveProgress(context, progress);
        item.pr = await pullRequest(repo, plan.draft, {
          allowRecovery: Boolean(item.pr_attempted),
          onAttempt: async () => { item.pr_attempted = true; await saveProgress(context, progress); },
        });
        await saveProgress(context, progress);
      }
      if ([1, 2].includes(plan.observation_version) && !progress.observations?.[repo.name]?.post_pr) {
        progress.activity = `Observing base freshness, CI and mergeability for ${repo.name}.`;
        await saveProgress(context, progress);
        const observationStarted = Date.now();
        const provider = await observePullRequest(repo, item.pr, item.commit, { request: bitbucketRequest });
        const base = inspectBase(repo, { head: item.commit, timeout: Math.max(0, 30_000 - (Date.now() - observationStarted)) });
        progress.observations ??= {};
        progress.observations[repo.name] ??= {};
        progress.observations[repo.name].post_pr = { ...provider, base };
        await saveProgress(context, progress);
      }
    }
    progress.status = 'delivered';
    progress.activity = null;
    progress.completed_at = new Date().toISOString();
    await saveProgress(context, progress);
    return { delivered: true, progress: files.journal, repos: progress.repos, ...([1, 2].includes(plan.observation_version) ? { observations: progress.observations } : {}) };
  } catch (error) {
    await recordFailure(context, error).catch((checkpointError) => { error.message += `; could not refresh delivery status: ${checkpointError.message}`; });
    throw error;
  }
}

const BITBUCKET_TOKEN_HINT = 'set valid MAKE_IT_WORK_BITBUCKET_TOKEN_JSON outside chat, as {"auth":"bearer","token":"…"} or {"auth":"basic","user":"…","token":"…"}';

async function exists(file, kind) {
  try { const entry = await stat(file); return kind === 'file' ? entry.isFile() : entry.isDirectory(); }
  catch { return false; }
}

/**
 * What can already be known, on this machine and without the network, about
 * whether delivery can work. It runs at the offer, before the user opts in, so
 * it never throws and never writes. Provider authentication, repository access
 * and remote freshness remain preparation checks.
 */
async function deliveryReadiness(context) {
  const blockers = [], warnings = [];
  const text = (error) => String(error?.message ?? error).replace(/\s+/g, ' ').trim().slice(0, 600);
  let repos = [];
  try {
    const ticket = context.state.fields.ticket;
    const pkg = JSON.parse(await readFile(implementArtifactJoin(runDirectory(context.root, ticket), `${ticket}-final-package.json`), 'utf8'));
    repos = pkg.repos.filter((repo) => repo.paths?.length);
  } catch (error) { blockers.push({ repo: 'all', step: 'final package', reason: `The final package could not be read: ${text(error)}` }); }
  let ghChecked = false;
  for (const repo of repos) {
    const block = (step, reason) => blockers.push({ repo: repo.name, step, reason });
    const warn = (step, reason) => warnings.push({ repo: repo.name, step, reason });
    try {
      let host = null;
      try {
        const remote = utf8(git(repo.path, ['config', '--get', 'remote.origin.url'], { allowFailure: true }).stdout);
        if (!remote) fail('No origin remote is configured.');
        host = parseRemote(remote);
      } catch (error) { block('origin remote', text(error)); }
      if (host) {
        try { originPushUrl(repo); } catch (error) { block('origin remote', text(error)); }
      }
      if (host?.provider === 'bitbucket') {
        try { token(); } catch { block('credentials', `${BITBUCKET_TOKEN_HINT}.`); }
      } else if (host?.provider === 'github' && !ghChecked) {
        ghChecked = true;
        const gh = spawnSync('gh', ['--version'], { encoding: 'utf8', timeout: 5_000, stdio: 'ignore' });
        if (gh.error?.code === 'ENOENT') block('gh availability', 'gh is missing from PATH; install/configure it outside this workflow.');
        else if (gh.error || gh.status !== 0) block('gh availability', 'gh --version failed; repair the GitHub CLI outside this workflow.');
      }
      if (git(repo.path, ['rev-parse', '--verify', '--quiet', `refs/remotes/origin/${repo.base}`], { allowFailure: true }).status !== 0) {
        warn('base branch', `origin/${repo.base} is not known locally, so it is unconfirmed that ${repo.base} exists on the remote. The pull request targets ${repo.base}; fetch it outside delivery to confirm.`);
      }
      const hooks = path.resolve(repo.path, utf8(git(repo.path, ['rev-parse', '--git-path', 'hooks']).stdout));
      if (await exists(path.join(hooks, 'pre-commit'), 'file') && await exists(path.join(repo.path, 'package.json'), 'file')
          && !await exists(path.join(repo.path, 'node_modules'), 'directory')) {
        warn('commit hook', 'A pre-commit hook is installed, and package.json has no installed node_modules. Delivery runs commit hooks, so the commit may fail; install dependencies outside delivery first.');
      }
    } catch (error) { block('repository', text(error)); }
  }
  // Repositories without a blocker can still be delivered on their own through selected delivery.
  const blocked = new Set(blockers.map((item) => item.repo));
  const available_repos = blocked.has('all') ? [] : repos.map((repo) => repo.name).filter((name) => !blocked.has(name));
  return { ready: blockers.length === 0, checked_at: new Date().toISOString(), blockers, warnings, available_repos };
}

async function inspectBases(context) {
  const pkg = JSON.parse(await readFile(implementArtifactJoin(runDirectory(context.root, context.state.fields.ticket), `${context.state.fields.ticket}-final-package.json`), 'utf8'));
  const progress = await loadProgress(context);
  const locked = await stat(context.files.lock).then(() => true, error => { if (error.code === 'ENOENT') return false; throw error; });
  const canRestart = !locked && !Object.keys(progress?.repos ?? {}).length;
  const canRevalidate = !locked && pkg.repos.length === 1 && (canRestart || progress?.status === 'delivered');
  return { repos: pkg.repos.map(repo => ({ name: repo.name, path: repo.path, branch: repo.branch, ...inspectBase(repo) })),
    revalidation: { available: canRevalidate, previous_state: context.statePath, same_session: true, delivery_status: progress?.status ?? 'not-started',
      guide: fileURLToPath(new URL('../references/revalidation.md', import.meta.url)),
      guidance: canRevalidate
        ? 'After separately authorized alignment, follow guided revalidation in this same conversation: retain the same checkout, preserve the previous artifact root, and create separate new run storage. Use the saved question and exact standalone revalidate.mjs start command; do not ask for another slash command.'
        : 'Guided revalidation requires one repository and no running or partially executed delivery. Preserve existing recovery rules.' },
    restart: { available: canRestart, ticket: context.state.fields.ticket, artifact_root: context.root, state: context.statePath,
      invocation: `/make-it-work:implement ${context.state.fields.ticket}`,
      guidance: canRestart
        ? canRevalidate
          ? 'Stop delivery. After separately requested alignment, follow guided revalidation in this same conversation using the same checkout; preserve the previous artifact root in place and create separate new storage. Reassess spec/plan/tests for reuse; fresh validation, independent review and a new package are required. Do not ask for another slash command.'
          : 'Stop delivery. Request alignment of the existing worktree with its configured remote base, then re-invoke implement. Select a fresh run using the same checkout, preserve the previous artifact root, and reassess spec/plan/tests for reuse. Fresh validation, independent review and a new package are required. Alignment is a separately requested operation.'
        : 'Delivery is running or actions already exist. Preserve this exact plan and use its partial-delivery recovery; do not restart or change scope.' } };
}

async function main(args) {
  const action = args.shift();
  const options = {};
  while (args.length) {
    const flag = args.shift();
    if (!['--root', '--state', '--hash', '--selection', '--pr-status'].includes(flag) || !args.length) fail(`Invalid option: ${flag}`);
    options[flag.slice(2)] = args.shift();
  }
  if (!['offer', 'decline', 'prepare', 'run', 'status', 'inspect-base', 'refresh'].includes(action) || !options.root || !options.state) {
    fail('Usage: deliver.mjs offer|decline|prepare|run|status|inspect-base|refresh --root ROOT --state STATE [--hash PLAN_SHA256] [--selection SELECTION.json] [--pr-status draft|ready]');
  }
  if (options.selection && action !== 'prepare') fail('--selection is only supported by prepare.');
  if (options['pr-status'] !== undefined && (action !== 'prepare' || !['draft', 'ready'].includes(options['pr-status']))) fail('--pr-status requires prepare and draft|ready.');
  const context = await readContext(options.root, options.state);
  if (action === 'refresh') {
    await assertArtifactIgnored(path.dirname(runDirectory(context.root, context.state.fields.ticket)));
    return withDeliveryLock(context, async () => {
      const followup = await captureFollowup(context, { request: bitbucketRequest });
      await atomicWrite(context.files.followup, followup);
      try { await refreshDashboard(context); }
      catch { fail(`Observations saved to ${context.files.followup}, but dashboard refresh failed; existing HTML is outdated. Repair rendering and retry refresh, not delivery.`); }
      return { observations: context.files.followup, ...followup };
    });
  }
  if (action === 'offer' || action === 'decline') {
    if (action === 'offer') await assertPostImplementReady(context.statePath, context.state.fields);
    // Do this before acquiring the delivery lock: that lock itself correctly
    // makes the cost CLI regard delivery as already running.
    const feedback = action === 'offer' ? await readFeedbackProgress(context.statePath, context.state) : null;
    const cost = action === 'offer' && feedback?.status !== 'collecting' ? await finalizeCost(context.statePath) : undefined;
    // Local and read-only, so it stays outside the delivery lock like the cost step.
    const readiness = action === 'offer' ? await deliveryReadiness(context) : null;
    const progress = await withDeliveryLock(context, () => lifecycle(context, action, readiness));
    // Readiness describes a pending offer only; an earlier outcome is returned as recorded.
    return { ...progress, ...(readiness && progress.status === 'offered' ? { readiness } : {}), ...(cost ? { cost } : {}) };
  }
  if (action === 'inspect-base') return inspectBases(context);
  if (action === 'prepare') return prepare(context, options.selection, options['pr-status']);
  if (action === 'status') {
    try {
      const saved = JSON.parse(await readFile(context.files.journal, 'utf8'));
      const summary = await readDelivery(context.root, context.state.fields.ticket);
      const repos = Object.fromEntries(summary.repos.filter(repo => repo.followups?.length).map(repo => [repo.name, repo.followups.at(-1)]));
      return { ...saved, ...(Object.keys(repos).length || summary.followupError ? { followup: {
        updated_at: summary.updatedAt, lifecycle: summary.lifecycle, error: summary.followupError ?? null, repos,
      } } : {}) };
    }
    catch (error) { if (error.code === 'ENOENT') return { started: false }; throw error; }
  }
  if (!/^[a-f0-9]{64}$/.test(options.hash || '')) fail('run requires --hash PLAN_SHA256.');
  return run(context, options.hash);
}

if (process.argv[1] && artifactResolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then((result) => console.log(JSON.stringify(result))).catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
