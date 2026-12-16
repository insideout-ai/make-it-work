// Where database credentials come from, in order, for one environment:
//   1. the dedicated Keychain item   investigate-mongo-<env> / investigate-mysql-<env> (or the names
//      config.local.json gives them)
//   2. a shared Keychain item, when config.local.json names one (sharedKeychainConfig): one base64
//      JSON document, block <env>.db
//   3. Mongo only, and only for an environment whose config has mongo.fallback: a secret in AWS
//      Secrets Manager
// Every source belongs to the requested environment; one environment's credentials are
// never used for another. Values stay in memory: nothing here logs or prints them.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readSecret, parseMysqlSecret } from './keychain.mjs';
import { NoCredentialsError } from './cli.mjs';

const run = promisify(execFile);

/** Reads one secret as an object through the AWS CLI, so the SSO session is used. Null when unreadable. */
async function awsCliSecret(secret_id, profile, region) {
  try {
    const { stdout } = await run(
      'aws',
      ['secretsmanager', 'get-secret-value', '--profile', profile, '--region', region, '--secret-id', secret_id,
        '--query', 'SecretString', '--output', 'text'],
      { timeout: 20_000, maxBuffer: 4 * 1024 * 1024 },
    );
    const parsed = JSON.parse(stdout);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** The <env>.db block of the shared config item, or null. */
function sharedDbBlock(env, getSecret) {
  if (!env.shared) return null;
  const raw = getSecret(env.shared);
  if (!raw) return null;
  try {
    const config = JSON.parse(Buffer.from(raw, 'base64').toString('utf8'));
    return config?.[env.name]?.db ?? null;
  } catch {
    return null;
  }
}

const srvUri = (user, password, host) =>
  `mongodb+srv://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}/`;

function noCredentials(what, env, tried) {
  return new NoCredentialsError(`no ${what} credentials for ${env.name}. Tried: ${tried.join('; ')}`);
}

/** Returns { uri, source }. Throws NoCredentialsError naming every source tried. */
export async function resolveMongoUri(env, deps = {}) {
  const getSecret = deps.getSecret ?? readSecret;
  const getAwsSecret = deps.getAwsSecret ?? awsCliSecret;
  const tried = [];

  const own = getSecret(env.mongo.service);
  if (own) return { uri: own, source: `keychain ${env.mongo.service}` };
  tried.push(`Keychain ${env.mongo.service} (not found)`);

  if (env.shared) {
    const block = sharedDbBlock(env, getSecret)?.mongo;
    if (block?.srv && block.user && block.password) {
      return { uri: srvUri(block.user, block.password, block.srv), source: `keychain ${env.shared}` };
    }
    tried.push(`Keychain ${env.shared} (no complete ${env.name}.db.mongo block)`);
  }

  const fallback = env.mongo.fallback;
  if (fallback) {
    const secret = await getAwsSecret(fallback.secretId, fallback.awsProfile, fallback.region);
    const password = secret?.[fallback.passwordKey];
    if (password) {
      return { uri: srvUri(fallback.user, password, fallback.srv), source: `secrets manager ${fallback.secretId}` };
    }
    tried.push(`Secrets Manager ${fallback.secretId} (not readable: aws sso login --profile ${fallback.awsProfile})`);
  }
  throw noCredentials('Mongo', env, tried);
}

/** Returns { host, port, database, user, password, source }. Throws NoCredentialsError. */
export async function resolveMysqlLogin(env, deps = {}) {
  const getSecret = deps.getSecret ?? readSecret;
  const tried = [];
  const base = { host: env.mysql.host, port: env.mysql.port, database: env.mysql.database };

  const raw = getSecret(env.mysql.service);
  if (raw) {
    const secret = parseMysqlSecret(raw);
    const user = secret.user ?? env.mysql.user;
    if (user) {
      if (!base.host) throw new NoCredentialsError(`no MySQL host configured for ${env.name}`);
      return { ...base, user, password: secret.password, source: `keychain ${env.mysql.service}` };
    }
    tried.push(`Keychain ${env.mysql.service} (password found but no user: set INVESTIGATE_MYSQL_${env.name.toUpperCase()}_USER or envs.${env.name}.mysql.user in config.local.json)`);
  } else {
    tried.push(`Keychain ${env.mysql.service} (not found)`);
  }

  if (env.shared) {
    const block = sharedDbBlock(env, getSecret)?.mysql;
    if (block?.host && block.user && block.password) {
      return {
        host: block.host,
        port: Number(block.port) || base.port,
        database: block.database ?? base.database,
        user: block.user,
        password: block.password,
        source: `keychain ${env.shared}`,
      };
    }
    tried.push(`Keychain ${env.shared} (no complete ${env.name}.db.mysql block)`);
  }

  // No Secrets Manager source for MySQL: a service's own login is scoped to that service's
  // tables, and a login that connects but is denied on every useful table would only mislead.
  throw noCredentials('MySQL', env, tried);
}
