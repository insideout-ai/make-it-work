import https from 'node:https';
import aws4 from 'aws4';
import { readSecret } from './keychain.mjs';
import { assertIndexName } from './guards.mjs';

export class OsAuthError extends Error {
  constructor(message, hint) {
    super(message);
    this.name = 'OsAuthError';
    this.hint = hint;
  }
}

export class OsNoCredentialsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'OsNoCredentialsError';
  }
}

const PAGE_SIZE = 900;
const DEFAULT_MAX = 5000;
// The only host a client talks to is the one its environment names in config.local.json.
const PLAIN_HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;

/** The only network seam. Resolves with the raw body; never rejects on an HTTP status. */
function httpsRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () =>
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.setTimeout(60_000, () => req.destroy(new Error('OpenSearch request timed out after 60s')));
    req.on('error', reject);
    if (body) req.write(body);
    req.end();
  });
}

/**
 * Credentials for one named profile: its SSO session first, then its static keys.
 * A profile can have both (an SSO block in ~/.aws/config and old temporary keys in
 * ~/.aws/credentials); the SDK's own order would pick the stale keys.
 */
export async function loadAwsCredentials(profile, providers) {
  const { fromSSO, fromIni } = providers ?? (await import('@aws-sdk/credential-providers'));
  try {
    return await fromSSO({ profile })();
  } catch {
    return fromIni({ profile })();
  }
}

/**
 * Read-only OpenSearch client for one environment. It can build exactly two requests,
 * <index>/_search and <index>/_count, and the index is validated as a plain name first.
 * `os` is EnvConfig.os from lib/env.mjs.
 */
export function createOsClient(os, deps = {}) {
  if (typeof os?.host !== 'string' || !PLAIN_HOST.test(os.host)) throw new Error(`log host must be a plain host name (got ${os?.host})`);
  const request = deps.request ?? httpsRequest;
  const getSecret = deps.getSecret ?? readSecret;
  const getAwsCredentials = deps.getAwsCredentials ?? loadAwsCredentials;

  const cookie_hint = `refresh \`${os.cookieService}\` in Keychain`;
  const sso_hint = os.awsProfile ? `aws sso login --profile ${os.awsProfile}` : cookie_hint;

  let auth_promise = null;
  // Resolved once per client: { mode: 'sigv4', credentials } or { mode: 'cookie', cookie }.
  function resolveAuth() {
    auth_promise ??= (async () => {
      if (os.auth === 'sigv4') {
        try {
          return { mode: 'sigv4', credentials: await getAwsCredentials(os.awsProfile) };
        } catch {
          const cookie = getSecret(os.cookieService);
          if (cookie) return { mode: 'cookie', cookie };
          throw new OsAuthError(`no usable AWS credentials for profile ${os.awsProfile}`, sso_hint);
        }
      }
      const cookie = getSecret(os.cookieService);
      if (!cookie) throw new OsNoCredentialsError(`no ${os.cookieService} in Keychain`);
      return { mode: 'cookie', cookie };
    })();
    return auth_promise;
  }

  /** endpoint is '_search' or '_count'; nothing else is ever passed. */
  async function call(index, endpoint, dsl) {
    assertIndexName(index);
    const auth = await resolveAuth();
    const body = JSON.stringify(dsl);
    let options;
    if (auth.mode === 'sigv4') {
      options = aws4.sign(
        {
          host: os.host,
          path: `/${index}/${endpoint}`,
          method: 'POST',
          service: 'es',
          region: os.region,
          headers: { 'Content-Type': 'application/json' },
          body,
        },
        auth.credentials,
      );
      delete options.body;
    } else {
      options = {
        host: os.host,
        path: `/_dashboards/api/console/proxy?path=${encodeURIComponent(`${index}/${endpoint}`)}&method=POST`,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
          Cookie: auth.cookie,
          'osd-xsrf': 'true',
        },
      };
    }
    // TLS verification is relaxed only for an environment that says its log store has a private certificate.
    options.rejectUnauthorized = os.allowSelfSigned !== true;

    const res = await request(options, body);
    const hint = auth.mode === 'sigv4' ? sso_hint : cookie_hint;
    const where = `${index}/${endpoint}`;

    let parsed = null;
    try {
      parsed = JSON.parse(res.body);
    } catch {
      // handled per status below
    }
    const embedded = parsed?.statusCode;
    if (res.status === 401 || res.status === 403 || (res.status >= 300 && res.status < 400) || embedded === 401 || embedded === 403) {
      const reason = String(parsed?.message ?? parsed?.error?.reason ?? '').slice(0, 200);
      throw new OsAuthError(`OpenSearch rejected the credentials (HTTP ${embedded ?? res.status}${reason ? `: ${reason}` : ''})`, hint);
    }
    if (parsed === null) {
      // A 200 that is not JSON is the login page of an expired session. Any other
      // status with a non-JSON body is a gateway or proxy failure, not an auth problem.
      if (res.status === 200) throw new OsAuthError('OpenSearch answered with a login page instead of JSON', hint);
      throw new Error(`OpenSearch HTTP ${res.status} on ${where} with a non-JSON body (gateway or proxy error)`);
    }
    if (res.status === 404 && parsed?.error?.type === 'index_not_found_exception') return null;
    if (res.status < 200 || res.status >= 300) {
      const reason = parsed?.error?.reason ?? parsed?.error?.type ?? parsed?.message ?? 'no reason given';
      throw new Error(`OpenSearch HTTP ${res.status} on ${where}: ${String(reason).slice(0, 300)}`);
    }
    return parsed;
  }

  const isPartial = (parsed) => parsed.timed_out === true || (parsed._shards?.failed ?? 0) > 0;

  /** { total, hits, [aggregations], [partial], [missing] } */
  async function search(index, dsl) {
    const parsed = await call(index, '_search', { track_total_hits: true, ...dsl });
    if (parsed === null) return { total: 0, hits: [], missing: true };
    if (!parsed.hits || !Array.isArray(parsed.hits.hits)) {
      throw new Error(`OpenSearch gave an unexpected response on ${index}/_search (no hits object)`);
    }
    const total = parsed.hits.total;
    const result = {
      total: typeof total === 'number' ? total : (total?.value ?? 0),
      hits: parsed.hits.hits.map((hit) => ({ ...hit._source, _index: hit._index, _id: hit._id })),
    };
    if (parsed.aggregations) result.aggregations = parsed.aggregations;
    if (isPartial(parsed)) result.partial = true;
    return result;
  }

  /** The count, or null when the index does not exist (which is not the same as zero). */
  async function count(index, dsl) {
    const parsed = await call(index, '_count', dsl?.query ? { query: dsl.query } : {});
    if (parsed === null) return null;
    if (typeof parsed.count !== 'number') throw new Error(`OpenSearch gave an unexpected response on ${index}/_count (no count)`);
    return parsed.count;
  }

  /**
   * Every hit in time order, up to `max`. Always sorted by timestamp ascending.
   * `truncated` is true whenever fewer lines came back than the store says exist:
   * the cap was reached, or paging lost lines (same-millisecond lines can move
   * between pages, since there is no tiebreaker).
   */
  async function searchAll(index, dsl, { max = DEFAULT_MAX } = {}) {
    const seen = new Set();
    const hits = [];
    let total = 0;
    let partial = false;
    for (let from = 0; hits.length < max; from += PAGE_SIZE) {
      const page = await search(index, { ...dsl, sort: [{ timestamp: 'asc' }], from, size: PAGE_SIZE });
      if (page.missing) return { total: 0, hits: [], truncated: false, missing: true };
      total = page.total;
      if (page.partial) partial = true;
      for (const hit of page.hits) {
        if (seen.has(hit._id)) continue;
        seen.add(hit._id);
        hits.push(hit);
      }
      if (page.hits.length < PAGE_SIZE) break;
    }
    const kept = hits.slice(0, max);
    const result = { total, hits: kept, truncated: kept.length < total };
    if (partial) result.partial = true;
    return result;
  }

  return { search, count, searchAll };
}
