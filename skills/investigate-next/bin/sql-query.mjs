#!/usr/bin/env node
// Read-only MySQL query. Usage:
//   sql-query.mjs "<SELECT ...>" --env <env>
// Allowed: SELECT, EXPLAIN SELECT, DESCRIBE <table>, and SHOW TABLES / COLUMNS / INDEX /
// CREATE TABLE / TABLE STATUS. A SELECT that does not end in LIMIT gets LIMIT 200 (a
// NOTICE on stderr says so); LIMIT may not exceed 1000. The server stops a SELECT after
// 30 seconds.
import { connectMysql } from '../lib/connect.mjs';
import { assertReadOnlySql } from '../lib/guards.mjs';
import { UsageError, parseCli, printJson, runCli } from '../lib/cli.mjs';

await runCli(async () => {
  const { positionals, env } = parseCli({});
  if (positionals.length !== 1) throw new UsageError('usage: sql-query.mjs "<sql>" --env <env>');
  const statement = assertReadOnlySql(positionals[0]);
  const limit_added = /\sLIMIT 200$/.test(statement) && !/\blimit\s+200\s*;?\s*$/i.test(positionals[0]);

  const connection = await connectMysql(env);
  try {
    const [rows] = await connection.query(statement);
    printJson(rows);
    if (limit_added && Array.isArray(rows) && rows.length === 200) {
      process.stderr.write('NOTICE: LIMIT 200 was added and 200 rows came back; more rows may exist\n');
    }
  } finally {
    await connection.end();
  }
});
