#!/usr/bin/env node
// Read-only OpenSearch query. Usage:
//   os-query.mjs <index> '<dsl json>' --env <env> [--all] [--count]
// "<date>" inside <index> becomes today's UTC date, e.g. 'qa-logs-<date>' for an index prefix of qa-logs-.
// --all pages through every hit sorted by `timestamp` ascending (cap 5000; any sort in the
//   dsl is replaced; the index must have a `timestamp` field, so not an index of another shape).
// --count prints only the total. With --days N it counts each of the N days ending on the
//   index's date, all at once: {"per_day": {...}, "total", "missing": [days with no index]}.
// In the output: "missing": true = the index does not exist; "truncated": true = fewer
// lines came back than exist; "partial": true = the search timed out or a shard failed.
import { createOsClient } from '../lib/os-client.mjs';
import { countPerDay } from '../lib/os-days.mjs';
import { UsageError, parseCli, parseJsonArg, printJson, runCli } from '../lib/cli.mjs';

await runCli(async () => {
  const { values, positionals, env } = parseCli({
    all: { type: 'boolean', default: false },
    count: { type: 'boolean', default: false },
    days: { type: 'string' },
  });
  const [index_arg, dsl_raw = '{"query":{"match_all":{}}}'] = positionals;
  if (!index_arg) throw new UsageError("usage: os-query.mjs <index> '<dsl json>' --env <env>");
  if (!env.os) throw new UsageError(`${env.name} has no log store`);

  const index = index_arg.replaceAll('<date>', new Date().toISOString().slice(0, 10));
  const dsl = parseJsonArg(dsl_raw, 'dsl');
  const client = createOsClient(env.os);

  if (values.days !== undefined) {
    if (!values.count) throw new UsageError('--days works with --count');
    printJson(await countPerDay(client, index, dsl, Number(values.days)));
  } else if (values.count) {
    // A missing index is not a zero: say which it was.
    const total = await client.count(index, dsl);
    printJson(total === null ? { total: 0, missing: true } : { total });
  } else if (values.all) {
    printJson(await client.searchAll(index, dsl));
  } else {
    printJson(await client.search(index, dsl));
  }
});
