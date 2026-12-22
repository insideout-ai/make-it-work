// Which sources are reachable right now, per environment.

function classify(err) {
  switch (err?.name) {
    case 'NoCredentialsError':
    case 'OsNoCredentialsError':
      return 'missing';
    case 'OsAuthError':
      return 'expired';
    default:
      return 'error';
  }
}

async function probe(fn) {
  try {
    await fn();
    return 'ok';
  } catch (err) {
    return classify(err);
  }
}

/**
 * deps = { osCount, mongoPing, mysqlPing }: each resolves when the source answers.
 * Each value of the result is 'ok' | 'missing' | 'expired' | 'error' | 'n/a'.
 */
export async function checkAccess(env, deps) {
  const [logs, mongo, mysql] = await Promise.all([
    env.os ? probe(deps.osCount) : 'n/a',
    probe(deps.mongoPing),
    probe(deps.mysqlPing),
  ]);
  return { logs, mongo, mysql };
}

export function formatAccess(rows) {
  return rows
    .map((row) => `${row.env.padEnd(6)}logs: ${row.logs} · mongo: ${row.mongo} · mysql: ${row.mysql}`)
    .join('\n');
}
