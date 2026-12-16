// One environment, as config.local.json describes it. Secrets are never in that file: they
// live in the macOS Keychain, under the item names resolved here.
import { loadLocalConfig } from './config.mjs';

const HOST = /^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/;
const OS_AUTH = ['sigv4', 'cookie'];
const SETUP_HINT = 'copy config.local.example.json to config.local.json and describe your environments';

/** The environment names the local config defines, in its order. */
export function envNames(local = loadLocalConfig()) {
  return Object.keys(local?.envs ?? {});
}

function resolveOs(name, os) {
  if (!os) return null;
  if (typeof os.host !== 'string' || !HOST.test(os.host)) throw new Error(`config.local.json: envs.${name}.os.host must be a plain host name`);
  if (!OS_AUTH.includes(os.auth)) throw new Error(`config.local.json: envs.${name}.os.auth must be one of ${OS_AUTH.join(', ')}`);
  if (typeof os.indexPrefix !== 'string' || os.indexPrefix === '') throw new Error(`config.local.json: envs.${name}.os.indexPrefix is required`);
  if (os.auth === 'sigv4' && !(os.awsProfile && os.region)) throw new Error(`config.local.json: envs.${name}.os needs awsProfile and region for sigv4`);
  const resolved = {
    host: os.host,
    auth: os.auth,
    cookieService: os.cookieService ?? `investigate-os-${name}-cookie`,
    indexPrefix: os.indexPrefix,
  };
  if (os.awsProfile) resolved.awsProfile = os.awsProfile;
  if (os.region) resolved.region = os.region;
  // A log store behind a private certificate authority: verification is relaxed only when asked.
  if (os.allowSelfSigned === true) resolved.allowSelfSigned = true;
  return resolved;
}

export function resolveEnv(name, local = loadLocalConfig()) {
  const names = envNames(local);
  if (!names.length) throw new Error(`No environment is configured: ${SETUP_HINT}`);
  const def = local.envs[name];
  if (!def || !names.includes(name)) throw new Error(`Unknown env "${name}" (use ${names.join('|')})`);
  const mysql = def.mysql ?? {};
  const mongo = def.mongo ?? {};
  const env_prefix = `INVESTIGATE_MYSQL_${name.toUpperCase()}`;
  return {
    name,
    os: resolveOs(name, def.os),
    // A Keychain item that holds one base64 JSON document with a <env>.db block, when a team shares one.
    shared: local.sharedKeychainConfig ?? null,
    mongo: {
      service: mongo.service ?? `investigate-mongo-${name}`,
      db: mongo.db ?? null,
      // Where the login can also be found when no Keychain item has it: a secret in AWS Secrets Manager
      // that holds only the password, so the cluster and the user are named beside it.
      fallback: mongo.fallback ?? null,
    },
    mysql: {
      service: mysql.service ?? `investigate-mysql-${name}`,
      host: process.env[`${env_prefix}_HOST`] ?? mysql.host ?? null,
      port: Number(process.env[`${env_prefix}_PORT`] ?? mysql.port) || null,
      database: mysql.database ?? null,
      user: process.env[`${env_prefix}_USER`] ?? mysql.user ?? null,
    },
  };
}
