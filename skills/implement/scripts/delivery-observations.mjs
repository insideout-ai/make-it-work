// Advisory snapshots only. These helpers never authorize or repeat publication.
import { spawnSync } from 'node:child_process';

const oid = value => typeof value === 'string' && /^[a-f0-9]{40}(?:[a-f0-9]{24})?$/.test(value);
const unknown = reason => ({ status: 'unknown', reason });
const now = () => new Date().toISOString();
function run(bin, args, options = {}) {
  const result = spawnSync(bin, args, { encoding: 'utf8', maxBuffer: 8 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Observation command failed.');
  return result.stdout.trim();
}
function budget(timeout) {
  const end = Date.now() + timeout;
  return () => {
    const remaining = end - Date.now();
    if (remaining <= 0) throw new Error('Observation timed out.');
    return remaining;
  };
}
function reason(error) {
  // Never echo provider bodies, command output, URLs or credentials.
  if (error?.code === 'ETIMEDOUT' || ['TimeoutError', 'AbortError'].includes(error?.name) || error?.message === 'Observation timed out.') return 'Observation timed out; check connectivity.';
  if (['PR identity changed.', 'PR changed during observation.', 'Incomplete pagination.', 'Invalid pagination.'].includes(error?.message)) return `${error.message} Status is unknown; inspect the provider before relying on it.`;
  return 'Observation unavailable; check provider access, connectivity and response support.';
}

export function inspectBase(repo, { timeout = 30_000, execute = run, head = null } = {}) {
  const remaining = budget(timeout);
  const snapshot = { observed_at: now(), head: null, base: repo.base, base_sha: null };
  const git = args => execute('git', ['-C', repo.path, ...args], { timeout: remaining(), env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } });
  try {
    snapshot.head = head ?? git(['rev-parse', 'HEAD']);
    if (!oid(snapshot.head)) throw new Error('Invalid source commit.');
    git(['check-ref-format', `refs/heads/${repo.base}`]);
    const remote = git(['ls-remote', '--exit-code', '--heads', 'origin', `refs/heads/${repo.base}`]);
    const lines = remote.split('\n');
    const [sha, ref] = lines[0].split(/\s+/);
    if (lines.length !== 1 || !oid(sha) || ref !== `refs/heads/${repo.base}`) return { ...snapshot, ...unknown('Remote base branch could not be resolved.') };
    snapshot.base_sha = sha;
    // Exact object fetch: no FETCH_HEAD, tag, branch, remote-tracking or submodule updates.
    git(['-c', 'fetch.writeCommitGraph=false', 'fetch', '--no-tags', '--no-write-fetch-head', '--no-recurse-submodules', '--no-auto-maintenance', '--refmap=', 'origin', sha]);
    if (git(['rev-parse', '--is-shallow-repository']) !== 'false') return { ...snapshot, ...unknown('Shallow history cannot establish an exact behind count; obtain complete history outside delivery.') };
    git(['merge-base', snapshot.head, sha]); // Unrelated/incomplete history is not a count of upstream changes.
    const count = git(['rev-list', '--count', `${snapshot.head}..${sha}`]);
    if (!/^\d+$/.test(count) || !Number.isSafeInteger(Number(count))) return { ...snapshot, ...unknown('Ancestry count is unavailable.') };
    return { ...snapshot, status: count === '0' ? 'current' : 'behind', behind: Number(count) };
  } catch (error) {
    return { ...snapshot, ...unknown(`${reason(error)} Fresh remote-base ancestry was not established.`) };
  }
}

export function baseLabel(value) {
  if (!value) return 'Not recorded';
  if (value.status === 'behind' && Number.isSafeInteger(value.behind) && value.behind > 0) return `Behind base by ${value.behind} commit(s)`;
  if (value.status === 'current') return 'Current with observed base';
  if (value.status === 'not-applicable') return 'Not applicable — PR merged';
  return `Unknown${typeof value.reason === 'string' ? ` — ${value.reason}` : ''}`;
}

export function aggregateChecks(checks) {
  if (!Array.isArray(checks)) return unknown('Provider did not return a check list.');
  const result = { checks };
  if (checks.some(check => check.status === 'failing')) return { ...result, status: 'failing' };
  if (checks.some(check => check.status === 'unknown')) return { ...result, ...unknown('Some check results were unavailable or unsupported.') };
  if (checks.some(check => check.status === 'pending')) return { ...result, status: 'pending' };
  if (checks.some(check => check.status === 'passing')) return { ...result, status: 'passing' };
  return { ...result, status: 'none reported', reason: 'No successful checks reported; absent, skipped or neutral checks do not prove CI passed.' };
}
const safeName = value => typeof value === 'string' ? value.slice(0, 200) : 'Unnamed check';
function githubChecks(value) {
  if (!Array.isArray(value)) return unknown('Provider did not return a check list.');
  const result = aggregateChecks(value.map(check => {
    let status = 'unknown';
    if (check?.__typename === 'CheckRun') {
      if (check.status === 'COMPLETED') {
        if (check.conclusion === 'SUCCESS') status = 'passing';
        else if (['NEUTRAL', 'SKIPPED'].includes(check.conclusion)) status = 'neutral';
        else if (['FAILURE', 'TIMED_OUT', 'CANCELLED', 'ACTION_REQUIRED', 'STALE', 'STARTUP_FAILURE'].includes(check.conclusion)) status = 'failing';
      } else if (['QUEUED', 'IN_PROGRESS', 'WAITING', 'PENDING', 'REQUESTED'].includes(check.status)) status = 'pending';
    } else if (check?.__typename === 'StatusContext') {
      status = { SUCCESS: 'passing', FAILURE: 'failing', ERROR: 'failing', PENDING: 'pending', EXPECTED: 'pending' }[check.state] ?? 'unknown';
    }
    return { name: safeName(check?.name ?? check?.context), status };
  }));
  // gh's GraphQL rollup is capped; at the boundary completeness is unproven.
  if (value.length >= 100) return { ...result, ...unknown('Check rollup may be truncated; inspect the provider for the complete result.') };
  return result;
}
function githubMerge(value) {
  const state = ['BEHIND', 'BLOCKED', 'CLEAN', 'DIRTY', 'DRAFT', 'HAS_HOOKS', 'UNKNOWN', 'UNSTABLE'].includes(value.mergeStateStatus) ? value.mergeStateStatus : 'UNKNOWN';
  const status = value.mergeable === 'CONFLICTING' ? 'conflicting'
    : ['BLOCKED', 'BEHIND', 'DRAFT'].includes(state) ? 'blocked'
      : value.mergeable === 'MERGEABLE' ? 'mergeable' : 'unknown';
  return { status, provider_state: state, reason: 'Provider snapshot only; this is not a guarantee that merging is permitted.' };
}

export async function observePullRequest(repo, pr, commit, { timeout = 30_000, execute = run, request, refresh = false } = {}) {
  const snapshot = { observed_at: now(), head: null, base_sha: null, ci: unknown('Not observed.'), mergeability: unknown('Not observed.') };
  const remaining = budget(timeout);
  try {
    if (!Number.isInteger(pr.id) || pr.id <= 0 || !oid(commit)) throw new Error('Invalid receipt.');
    if (repo.provider === 'github') {
      const value = JSON.parse(execute('gh', ['pr', 'view', String(pr.id), '--repo', `${repo.owner}/${repo.repo}`, '--json',
        'number,headRefName,baseRefName,headRefOid,baseRefOid,mergeable,mergeStateStatus,statusCheckRollup' + (refresh ? ',state,mergedAt,mergeCommit,isCrossRepository,isDraft' : '')], { timeout: remaining() }));
      if (value.number !== pr.id || value.headRefName !== repo.branch || value.baseRefName !== repo.base || (!refresh && value.headRefOid !== commit) || !oid(value.headRefOid) || !oid(value.baseRefOid) || (refresh && value.isCrossRepository !== false)) throw new Error('PR identity changed.');
      return { ...snapshot, head: value.headRefOid, base_sha: value.baseRefOid, ci: githubChecks(value.statusCheckRollup), mergeability: refresh && value.state === 'MERGED' ? { status: 'not-applicable', reason: 'PR merged.' } : githubMerge(value),
        ...(refresh ? { lifecycle: lifecycle(value.state, value.mergeCommit?.oid, value.mergedAt), readiness: value.isDraft ? 'draft' : 'ready' } : {}) };
    }
    if (repo.provider !== 'bitbucket' || !request) throw new Error('Unsupported provider.');
    const api = (process.env.MAKE_IT_WORK_BITBUCKET_API_BASE || 'https://api.bitbucket.org/2.0').replace(/\/$/, '');
    const root = `${api}/repositories/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.repo)}/pullrequests/${pr.id}`;
    const get = url => request('GET', url, undefined, { signal: AbortSignal.timeout(remaining()), redirect: 'error' });
    const identity = value => value?.id === pr.id && value.source?.branch?.name === repo.branch && value.destination?.branch?.name === repo.base
      && (refresh ? oid(value.source?.commit?.hash) && value.source?.repository?.full_name === `${repo.owner}/${repo.repo}` && value.destination?.repository?.full_name === `${repo.owner}/${repo.repo}` : value.source?.commit?.hash === commit) && oid(value.destination?.commit?.hash);
    const before = await get(root);
    if (!identity(before)) throw new Error('PR identity changed.');
    snapshot.head = before.source.commit.hash; snapshot.base_sha = before.destination.commit.hash;
    async function collection(endpoint) {
      const values = [];
      let url = `${root}/${endpoint}?pagelen=100`;
      for (let page = 0; page < 10; page++) {
        const value = await get(url);
        if (!Array.isArray(value?.values)) throw new Error('Invalid collection.');
        values.push(...value.values);
        if (!value.next) return values;
        const next = new URL(value.next);
        const expected = new URL(url);
        if (next.origin !== expected.origin || next.pathname !== expected.pathname || next.username || next.password) throw new Error('Invalid pagination.');
        url = next.href;
      }
      throw new Error('Incomplete pagination.');
    }
    const capture = async operation => { try { return await operation(); } catch (error) { return unknown(reason(error)); } };
    const [ci, mergeability] = await Promise.all([
      capture(async () => aggregateChecks((await collection('statuses')).map(check => ({ name: safeName(check?.name ?? check?.key),
        status: { SUCCESSFUL: 'passing', FAILED: 'failing', STOPPED: 'failing', INPROGRESS: 'pending' }[check?.state] ?? 'unknown' })))),
      capture(async () => {
        if (refresh && before.state === 'MERGED') return { status: 'not-applicable', reason: 'PR merged.' };
        const checks = await collection('mergeability/checks');
        if (!checks.length || checks.some(check => typeof check?.blocking !== 'boolean' || !['PASSED', 'FAILED', 'PENDING'].includes(check.status))) return unknown('Mergeability results were incomplete or unsupported.');
        return { status: checks.some(check => check.blocking) ? 'blocked' : checks.some(check => check.status === 'PENDING') ? 'pending' : 'mergeable',
          checks: checks.map(check => ({ type: safeName(check.type), status: check.status, blocking: check.blocking })),
          reason: 'Provider checks are not an exhaustive guarantee that merging is permitted.' };
      }),
    ]);
    const after = await get(root);
    if (!identity(after) || after.source.commit.hash !== snapshot.head || after.state !== before.state || after.destination.commit.hash !== snapshot.base_sha) throw new Error('PR changed during observation.');
    return { ...snapshot, ci, mergeability, ...(refresh ? { lifecycle: lifecycle(before.state, before.merge_commit?.hash, null), readiness: before.draft ? 'draft' : 'ready' } : {}) };
  } catch (error) {
    return { ...snapshot, ci: unknown(reason(error)), mergeability: unknown(reason(error)), ...(refresh ? { head: null, base_sha: null, lifecycle: unknown(reason(error)) } : {}) };
  }
}

function lifecycle(state, mergeCommit, mergedAt) {
  const status = { OPEN: 'open', CLOSED: 'closed', DECLINED: 'closed', SUPERSEDED: 'closed', MERGED: 'merged' }[state] ?? 'unknown';
  if (status === 'merged' && !oid(mergeCommit)) throw new Error('Invalid merge receipt.');
  return { status, merge_commit: status === 'merged' ? mergeCommit : null, merged_at: typeof mergedAt === 'string' && Number.isFinite(Date.parse(mergedAt)) ? mergedAt : null };
}
