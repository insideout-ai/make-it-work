#!/usr/bin/env node
// Cross-service timeline from a log export, for when the log store cannot be reached. Usage:
//   csv-timeline.mjs <export.csv> [<id>] [--env <env>] [--param-chars 300] [--all-lines]
// <export.csv> = an OpenSearch Discover CSV export (a _source column, or one column per field).
// <id> = operation id, uid, payment/refund token or any text; without it every row is used.
// With --env, an export whose _index is from another env is refused. Masked hits go to work/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hitsFromCsv, selectHits } from '../lib/csv-logs.mjs';
import { buildTimeline, safeFileName, timelineSettings } from '../lib/timeline.mjs';
import { loadLocalConfig } from '../lib/config.mjs';
import { mask } from '../lib/mask.mjs';
import { UsageError, parseCli, runCli } from '../lib/cli.mjs';

await runCli(async () => {
  const { values, positionals, env } = parseCli({ 'param-chars': { type: 'string', default: '300' }, 'all-lines': { type: 'boolean', default: false } }, { requireEnv: false });
  if (positionals.length < 1 || positionals.length > 2) throw new UsageError('usage: csv-timeline.mjs <export.csv> [<id>] [--env <env>]');
  const [path, id] = positionals;
  const name = basename(path);

  const index_envs = Object.entries(loadLocalConfig().envs ?? {})
    .filter(([, def]) => def?.os?.indexPrefix)
    .map(([env_name, def]) => [def.os.indexPrefix, env_name]);
  const read = hitsFromCsv(readFileSync(path, 'utf8'), { indexEnvs: index_envs });
  // Never read one env's lines as another's.
  if (env && read.env && read.env !== env.name) throw new UsageError(`this export is from ${read.env} (its _index), not ${env.name}`);
  const picked = id ? selectHits(read.hits, id) : { hits: read.hits, operations: [], truncated: false };
  const hits = mask(picked.hits);

  const out = [];
  if (picked.truncated) out.push('TRUNCATED: more than 20 operations follow from this id; only the first 20 are shown.');
  out.push(`TIMELINE csv ${name}${id ? ` id ${id}` : ''}`);
  out.push(`source: log export, ${read.hits.length} log rows${read.skipped ? `, ${read.skipped} rows skipped (not a log line)` : ''}`);
  out.push(`env (from _index): ${read.env ?? 'unknown'}`);
  out.push(`times: from the ${read.time_source ?? 'unknown'} field${read.time_source === 'timestamp' ? ' (UTC)' : ''}`);
  out.push('note: an export holds only the rows that were selected and exported, and the export may be capped; an absence here is not proof that a line was never written.');

  if (hits.length === 0) {
    out.push(id ? `no rows mention ${id} in ${name}` : `no log rows in ${name}`);
    process.stdout.write(`${out.join('\n')}\n`);
    return;
  }

  const work_dir = fileURLToPath(new URL('../work/', import.meta.url));
  mkdirSync(work_dir, { recursive: true });
  const raw_path = `${work_dir}csv-${safeFileName(`${name}${id ? `-${id}` : ''}`)}.json`;
  writeFileSync(raw_path, JSON.stringify(hits));

  const timeline = buildTimeline(hits, {
    paramChars: Math.max(0, Number.parseInt(values['param-chars'], 10) || 0),
    truncated: picked.truncated,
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
