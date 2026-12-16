#!/usr/bin/env node
// Read-only Mongo query. Usage:
//   mongo-query.mjs <collection> '<filter json>' --env <env>
//       [--sort '<json>'] [--limit 20] [--project '<json>'] [--count]
//   mongo-query.mjs <collection> --agg '<pipeline json>' --env <env> [--limit 20]
// Filters and pipelines accept extended JSON, e.g. {"_id":{"$oid":"..."}}.
// When more documents exist than the limit, a NOTICE line says so on stderr.
import { BSON } from 'mongodb';
import { connectMongo } from '../lib/connect.mjs';
import { planMongoQuery } from '../lib/mongo-plan.mjs';
import { UsageError, parseCli, printJson, runCli } from '../lib/cli.mjs';

const { EJSON } = BSON;
const MAX_TIME_MS = 30_000;

await runCli(async () => {
  const { values, positionals, env } = parseCli({
    sort: { type: 'string' },
    limit: { type: 'string' },
    project: { type: 'string' },
    agg: { type: 'string' },
    count: { type: 'boolean', default: false },
  });
  if (!positionals[0]) throw new UsageError('usage: mongo-query.mjs <collection> [filter json] --env <env>');

  // Every guard runs here, before any connection is opened.
  const plan = planMongoQuery({
    collection: positionals[0],
    filterRaw: positionals[1],
    agg: values.agg,
    sort: values.sort,
    project: values.project,
    limit: values.limit,
    count: values.count,
  });

  const { client, db } = await connectMongo(env);
  try {
    const collection = db.collection(plan.collection);
    if (plan.mode === 'count') {
      printJson({ count: await collection.countDocuments(plan.filter, { maxTimeMS: MAX_TIME_MS }) });
      return;
    }
    // Ask for one more than the limit, to know whether the answer was cut.
    const cursor = plan.mode === 'aggregate'
      ? collection.aggregate([...plan.pipeline, { $limit: plan.limit + 1 }], { maxTimeMS: MAX_TIME_MS })
      : collection.find(plan.filter, { maxTimeMS: MAX_TIME_MS }).sort(plan.sort).project(plan.project).limit(plan.limit + 1);
    const docs = await cursor.toArray();
    for (const doc of docs.slice(0, plan.limit)) printJson(EJSON.serialize(doc, { relaxed: true }));
    if (docs.length > plan.limit) {
      process.stderr.write(`NOTICE: more documents exist; showing the first ${plan.limit} (raise --limit, max 500, or use --count)\n`);
    }
  } finally {
    await client.close();
  }
});
