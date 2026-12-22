#!/usr/bin/env node
// Cross-service timeline for one id. Usage:
//   timeline.mjs <id> --env <env> [--date YYYY-MM-DD] [--span 1] [--param-chars 300] [--all-lines]
// <id> = operation id, uid, payment/refund token, file name, or any text.
// --all-lines also prints the lines that config.local.json timeline.noise hides.
// Without --date: a uid uses its own clock date, everything else uses today (UTC).
// Raw masked hits are written to work/<id>.json so they can be re-read without a second fetch.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createOsClient } from '../lib/os-client.mjs';
import { detectId, decodeUid } from '../lib/ids.mjs';
import { indexDates, resolveSearchDate, collectHits, buildTimeline, safeFileName, timelineSettings } from '../lib/timeline.mjs';
import { mask } from '../lib/mask.mjs';
import { UsageError, parseCli, runCli } from '../lib/cli.mjs';

const MAX_LINES = 5000;
const MAX_OPERATIONS = 20;

await runCli(async () => {
  const { values, positionals, env } = parseCli({
    date: { type: 'string' },
    span: { type: 'string', default: '1' },
    'param-chars': { type: 'string', default: '300' },
    'all-lines': { type: 'boolean', default: false },
  });
  if (positionals.length !== 1) throw new UsageError('usage: timeline.mjs <id> --env <env> [--date YYYY-MM-DD]');
  if (!env.os) throw new UsageError(`${env.name} has no log store`);

  const detected = detectId(positionals[0]);
  const uid = detected.kind === 'uid' ? decodeUid(detected.value) : null;
  const { date, note } = resolveSearchDate({ explicit: values.date, uid_clock: uid?.clock });
  const span = Math.max(0, Number.parseInt(values.span, 10) || 0);
  const indices = indexDates(date, span).map((day) => `${env.os.indexPrefix}${day}`);

  const client = createOsClient(env.os);
  const collected = await collectHits(client, detected, indices, { max: MAX_LINES, maxOps: MAX_OPERATIONS });
  const hits = mask(collected.hits);

  const out = [];
  if (collected.truncated) {
    out.push(`TRUNCATED: more exists than is shown (caps: ${MAX_LINES} lines, ${MAX_OPERATIONS} operations; lines can also be lost between pages). Narrow with --date and --span 0.`);
  }
  if (collected.partial) out.push('PARTIAL: a search timed out or a shard failed; lines may be missing. Run it again.');
  out.push(`TIMELINE ${detected.kind} ${detected.value} env=${env.name}`);
  if (uid) {
    const { clock, ...parts } = uid;
    const described = [clock ? `clock ${clock} (zone unknown)` : null, ...Object.entries(parts).map(([name, value]) => `${name}=${value}`)];
    out.push(`uid: ${described.filter(Boolean).join(' ')}`);
  }
  if (note) out.push(`note: ${note}`);
  out.push(`indices: ${collected.searched_indices.join(', ') || 'none'}`);
  if (collected.missing_indices.length) out.push(`missing indices: ${collected.missing_indices.join(', ')}`);

  if (hits.length === 0) {
    out.push(`no hits for ${detected.kind} ${detected.value} in ${indices.join(', ')}`);
    process.stdout.write(`${out.join('\n')}\n`);
    return;
  }

  const work_dir = fileURLToPath(new URL('../work/', import.meta.url));
  mkdirSync(work_dir, { recursive: true });
  const raw_path = `${work_dir}${safeFileName(detected.value)}.json`;
  writeFileSync(raw_path, JSON.stringify(hits));

  const timeline = buildTimeline(hits, {
    paramChars: Math.max(0, Number.parseInt(values['param-chars'], 10) || 0),
    truncated: collected.truncated,
    hideNoise: !values['all-lines'],
    ...timelineSettings(),
  });
  const { header } = timeline;
  out.push(`lines: ${header.count}  from ${header.from}  to ${header.to}`);
  if (header.hidden) out.push(`hidden: ${header.hidden} noise lines (they are in the raw file; --all-lines prints them)`);
  out.push(`services: ${header.services.join(', ')}`);
  out.push(`operations (${header.operations.length}): ${header.operations.join(', ')}`);
  out.push(`first error: ${header.first_error ?? 'none'}`);
  for (const line of header.gateway_responses) out.push(`gateway response: ${line}`);
  out.push(`raw: ${raw_path}`);
  out.push('---');
  process.stdout.write(`${out.join('\n')}\n${timeline.lines.join('\n')}\n`);
});
