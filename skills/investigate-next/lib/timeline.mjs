// One cross-service timeline for an id: find the operations that mention it,
// fetch every line of those operations and of the operations they started.

import { loadLocalConfig, toPatterns } from './config.mjs';

const DAY_MS = 86_400_000;

/**
 * What one organisation's logs need, from config.local.json `timeline`:
 *   noise                  regular expressions of log messages that are chatter (a codec packing a
 *                          message field by field, a health check). Hidden from the printed timeline
 *                          on request; they stay in the raw file.
 *   gatewayResponseMarker  text that marks the log line carrying an outside party's answer, or a list of
 *                          such texts when connectors log their answers differently; those lines are
 *                          repeated in the timeline's header.
 */
/** One marker or several: always a list of non-empty strings, or null when there is none. */
function toMarkers(value) {
  const markers = (Array.isArray(value) ? value : [value]).filter((one) => typeof one === 'string' && one !== '');
  return markers.length ? markers : null;
}

export function timelineSettings(local = loadLocalConfig()) {
  const timeline = local?.timeline ?? {};
  return {
    noise: toPatterns(timeline.noise, 'timeline.noise'),
    gatewayResponseMarker: toMarkers(timeline.gatewayResponseMarker),
  };
}

/** True for a line matching a noise pattern. An error or a warning is never noise. */
export function isNoise(hit, patterns = []) {
  const level = String(hit?.level ?? '').toLowerCase();
  if (level === 'error' || level === 'warn') return false;
  const message = String(hit?.message ?? '');
  return patterns.some((pattern) => pattern.test(message));
}

function isRealDate(day) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const parsed = Date.parse(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed) && new Date(parsed).toISOString().slice(0, 10) === day;
}

/** The day plus/minus `span` days, as YYYY-MM-DD, ascending. */
export function indexDates(iso_date, span = 1) {
  const day = String(iso_date).slice(0, 10);
  if (!isRealDate(day)) throw new Error(`date must be YYYY-MM-DD (got ${iso_date})`);
  const base = Date.parse(`${day}T00:00:00Z`);
  const dates = [];
  for (let offset = -span; offset <= span; offset += 1) {
    dates.push(new Date(base + offset * DAY_MS).toISOString().slice(0, 10));
  }
  return dates;
}

/**
 * Which day to search around: an explicit --date, else the uid's own clock date, else
 * today (UTC). Test automation may send uids of random digits, so a uid date that is not a
 * real date falls back to today with a note instead of failing.
 */
export function resolveSearchDate({ explicit, uid_clock, now = new Date() } = {}) {
  const today = now.toISOString().slice(0, 10);
  if (explicit !== undefined) {
    const day = String(explicit).slice(0, 10);
    if (!isRealDate(day)) throw new Error(`--date ${explicit} is not a real date (use YYYY-MM-DD)`);
    return { date: day, note: null };
  }
  if (uid_clock) {
    const day = uid_clock.slice(0, 10);
    if (isRealDate(day)) return { date: day, note: null };
    return {
      date: today,
      note: `uid clock ${uid_clock} is not a real date; searching around today. Pass --date to choose the day.`,
    };
  }
  return { date: today, note: null };
}

export function safeFileName(id) {
  return String(id).replace(/[^A-Za-z0-9._-]/g, '_');
}

function seedQuery({ kind, value }) {
  if (kind === 'operation_id') return { match_phrase: { operation_id: value } };
  const escaped = value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  return { query_string: { query: `"${escaped}"`, lenient: true } };
}

/**
 * Gathers the raw hits. `client` is createOsClient(); `indices` are the days to search.
 *
 * Pass 1 asks every day which operations mention the id. Pass 2 fetches those
 * operations from every day, so an operation that starts on one day and ends on the
 * next is complete. Lines that mention the id but carry no operation id are fetched
 * directly.
 *
 * Returns { hits, operations, truncated, partial, searched_indices, missing_indices }.
 */
export async function collectHits(client, detected, indices, { max = 5000, maxOps = 20 } = {}) {
  const query = seedQuery(detected);
  const searched = [];
  const missing_indices = [];
  const operations = [];
  let truncated = false;
  let partial = false;

  for (const index of indices) {
    const seed = await client.search(index, {
      size: 0,
      query,
      aggs: { ops: { terms: { field: 'operation_id.keyword', size: maxOps + 1 } } },
    });
    if (seed.missing) {
      missing_indices.push(index);
      continue;
    }
    if (seed.partial) partial = true;
    const buckets = seed.aggregations?.ops?.buckets ?? [];
    if (buckets.length > maxOps) truncated = true;
    for (const bucket of buckets) {
      if (!operations.includes(bucket.key)) operations.push(bucket.key);
    }
    searched.push({ index, mentions_without_operation: seed.total > 0 && buckets.length === 0 });
  }
  if (operations.length > maxOps) {
    truncated = true;
    operations.length = maxOps;
  }

  const by_id = new Map();
  const add = (page) => {
    if (page.truncated) truncated = true;
    if (page.partial) partial = true;
    for (const hit of page.hits) by_id.set(hit._id ?? `${by_id.size}`, hit);
  };
  for (const { index, mentions_without_operation } of searched) {
    const remaining = () => max - by_id.size;
    if (operations.length > 0) {
      if (remaining() <= 0) {
        truncated = true;
        continue;
      }
      add(await client.searchAll(
        index,
        {
          query: {
            bool: {
              should: [
                { terms: { 'operation_id.keyword': operations } },
                { terms: { 'source_operation_id.keyword': operations } },
              ],
              minimum_should_match: 1,
            },
          },
        },
        { max: remaining() },
      ));
    }
    if (mentions_without_operation && remaining() > 0) {
      add(await client.searchAll(index, { query }, { max: remaining() }));
    }
  }

  const hits = [...by_id.values()].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  return {
    hits,
    operations,
    truncated,
    partial,
    searched_indices: searched.map((s) => s.index),
    missing_indices,
  };
}

function clock(timestamp) {
  return new Date(timestamp ?? 0).toISOString().slice(11, 23);
}

function formatLine(hit, param_chars) {
  let line = `${clock(hit.timestamp)}  ${hit.label ?? '?'}  ${hit.level ?? '?'}  ${hit.message ?? ''}`;
  if (hit.params !== undefined && hit.params !== null && hit.params !== '') {
    let params = typeof hit.params === 'string' ? hit.params : JSON.stringify(hit.params);
    params = params.replace(/\s+/g, ' ');
    if (params.length > param_chars) params = `${params.slice(0, param_chars)}…`;
    line += ` | ${params}`;
  }
  return line;
}

/**
 * Pure formatting. `hits` must already be masked.
 * header = { services, operations, count, hidden, from, to, first_error, gateway_responses, truncated }
 * hideNoise leaves the lines matching `noise` out of `lines` (never an error or a warning); `count` stays the total.
 * gatewayResponseMarker (one text or a list), when given, collects the lines whose message holds one in header.gateway_responses.
 */
export function buildTimeline(hits, { paramChars = 300, truncated = false, hideNoise = false, noise = [], gatewayResponseMarker = null } = {}) {
  const ordered = [...hits].sort((a, b) => (a.timestamp ?? 0) - (b.timestamp ?? 0));
  const services = [];
  const operations = [];
  const gateway_responses = [];
  const markers = toMarkers(gatewayResponseMarker) ?? [];
  let first_error = null;
  let hidden = 0;
  const lines = ordered.flatMap((hit) => {
    const line = formatLine(hit, paramChars);
    if (hit.label && !services.includes(hit.label)) services.push(hit.label);
    if (hit.operation_id && !operations.includes(hit.operation_id)) operations.push(hit.operation_id);
    if (first_error === null && String(hit.level).toLowerCase() === 'error') first_error = line;
    if (markers.some((marker) => String(hit.message ?? '').includes(marker))) gateway_responses.push(line);
    if (hideNoise && isNoise(hit, noise)) {
      hidden += 1;
      return [];
    }
    return [line];
  });
  const iso = (hit) => (hit ? new Date(hit.timestamp ?? 0).toISOString() : null);
  return {
    header: {
      services,
      operations,
      count: ordered.length,
      hidden,
      from: iso(ordered[0]),
      to: iso(ordered[ordered.length - 1]),
      first_error,
      gateway_responses,
      truncated,
    },
    lines,
  };
}
