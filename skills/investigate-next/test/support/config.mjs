// An invented organisation, for the tests: what a config.local.json holds. No value here is real.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CONFIG = {
  envs: {
    qa: {
      os: { host: 'logs.qa.example.internal', auth: 'sigv4', awsProfile: 'example-qa', region: 'us-east-1', indexPrefix: 'qa-logs-', allowSelfSigned: true },
      mysql: { host: 'mysql.qa.example.internal', port: 3306, database: 'app' },
      mongo: {
        db: 'app_docs',
        fallback: { awsProfile: 'example-qa', region: 'us-east-1', secretId: 'qa/bridge-service', passwordKey: 'mongodb_password', srv: 'qa-cluster.example.net', user: 'app_reader' },
      },
    },
    prod: {
      os: { host: 'logs.prod.example.internal', auth: 'cookie', indexPrefix: 'prd-logs-', allowSelfSigned: true },
      mysql: { database: 'app' },
      mongo: { db: 'app_docs' },
    },
    dev: { mysql: { database: 'app' }, mongo: { db: 'app_docs' } },
  },
  sharedKeychainConfig: 'example-shared-config',
  ids: {
    uid: { digits: 20, clock: true, parts: { terminal: [12, 16], seq: [16, 20] } },
    file: '^[A-Z0-9_]+\\.\\d{8}\\.\\d{6}(\\.\\w+)?$',
  },
  timeline: {
    noise: ['^\\w+Codec/pack\\b', '^\\w+Codec/unpack - start', '^Frame/encode - result'],
    gatewayResponseMarker: 'sendRequest - response',
  },
  sql: { blockedTables: ['api_keys'] },
};

/** CONFIG with one env's mysql block extended, e.g. withMysql('qa', { user: 'me' }). */
export function withMysql(env, extra) {
  const copy = structuredClone(CONFIG);
  copy.envs[env].mysql = { ...copy.envs[env].mysql, ...extra };
  return copy;
}

/** Writes CONFIG to a temp file; pass its path as INVESTIGATE_CONFIG to a spawned helper. */
export function configFile() {
  const path = join(mkdtempSync(join(tmpdir(), 'investigate-config-')), 'config.local.json');
  writeFileSync(path, JSON.stringify(CONFIG));
  return path;
}
