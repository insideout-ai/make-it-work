#!/usr/bin/env node
// Which sources are reachable right now. Usage:
//   access-check.mjs [--env <env>]      (no --env = every environment in config.local.json)
// Values: ok | missing (no credentials) | expired (credentials rejected) | error | n/a.
// A second line per env says where each working database login came from.
// Always exits 0: an unreachable source is a finding, not a failure.
import { createOsClient } from '../lib/os-client.mjs';
import { connectMongo, connectMysql } from '../lib/connect.mjs';
import { checkAccess, formatAccess } from '../lib/access.mjs';
import { resolveEnv, envNames } from '../lib/env.mjs';
import { parseCli, runCli } from '../lib/cli.mjs';

const today = () => new Date().toISOString().slice(0, 10);

function realDeps(env, sources) {
  return {
    osCount: () => createOsClient(env.os).count(`${env.os.indexPrefix}${today()}`, {}),
    mongoPing: async () => {
      const { client, db, source } = await connectMongo(env);
      try {
        await db.command({ ping: 1 });
        sources.mongo = source;
      } finally {
        await client.close();
      }
    },
    mysqlPing: async () => {
      const connection = await connectMysql(env);
      sources.mysql = connection.credential_source;
      await connection.end();
    },
  };
}

await runCli(async () => {
  const { env } = parseCli({}, { requireEnv: false });
  const envs = env ? [env] : envNames().map((name) => resolveEnv(name));
  if (!envs.length) {
    process.stdout.write('no environment is configured: copy config.local.example.json to config.local.json and describe yours\n');
    return;
  }
  const rows = await Promise.all(
    envs.map(async (one) => {
      const sources = {};
      return { env: one.name, ...(await checkAccess(one, realDeps(one, sources))), sources };
    }),
  );
  const out = [formatAccess(rows)];
  for (const row of rows) {
    const parts = Object.entries(row.sources).map(([db, source]) => `${db} from ${source}`);
    if (parts.length) out.push(`${row.env.padEnd(6)}${parts.join(' · ')}`);
  }
  const indices = envs.filter((one) => one.os).map((one) => `${one.name}: ${one.os.indexPrefix}${today()}`);
  out.push(`log indices today (UTC)  ${indices.join(' · ')}`);
  process.stdout.write(`${out.join('\n')}\n`);
});
