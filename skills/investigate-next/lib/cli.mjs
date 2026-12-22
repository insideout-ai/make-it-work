import { parseArgs } from 'node:util';
import { mask } from './mask.mjs';
import { resolveEnv, envNames } from './env.mjs';

// The AWS SDK warns about the Node version on every run. Helper output is read by a
// model, so keep stderr to what matters; every other warning still prints.
process.removeAllListeners('warning');
process.on('warning', (warning) => {
  if (`${warning.name}: ${warning.message}`.includes('NodeVersionSupportWarning')) return;
  process.stderr.write(`${warning.name}: ${warning.message}\n`);
});

// Exit codes shared by every bin/ script.
export const EXIT = { OK: 0, ERROR: 1, NO_CREDENTIALS: 2, AUTH: 3, GUARD: 4 };

export class NoCredentialsError extends Error {
  constructor(message) {
    super(message);
    this.name = 'NoCredentialsError';
  }
}

export class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

/** Driver errors can echo a connection string or a header back. Strip them. */
export function redact(text) {
  return String(text)
    .replace(/mongodb(\+srv)?:\/\/\S+/g, 'mongodb://***')
    .replace(/(\w+:\/\/)[^\s/@:]+:[^\s/@]+@/g, '$1***@')
    .replace(/(security_authentication\w*=)[^;\s]+/g, '$1***');
}

export function exitCodeFor(err) {
  switch (err?.name) {
    case 'NoCredentialsError':
    case 'OsNoCredentialsError':
      return EXIT.NO_CREDENTIALS;
    case 'OsAuthError':
      return EXIT.AUTH;
    case 'GuardError':
      return EXIT.GUARD;
    default:
      return EXIT.ERROR;
  }
}

/** Masked JSON on stdout. The only way a helper prints data. */
export function printJson(value) {
  process.stdout.write(`${JSON.stringify(mask(value))}\n`);
}

export function parseCli(options, { requireEnv = true } = {}) {
  const { values, positionals } = parseArgs({
    options: { env: { type: 'string' }, ...options },
    allowPositionals: true,
  });
  let env = null;
  if (values.env) env = resolveEnv(values.env);
  else if (requireEnv) throw new UsageError(`pass --env ${envNames().join('|') || '<env>  (none is configured: copy config.local.example.json to config.local.json)'}`);
  return { values, positionals, env };
}

export function parseJsonArg(raw, label) {
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new UsageError(`${label} is not valid JSON: ${err.message}`);
  }
}

/** Runs a script body and maps failures to the shared exit codes. */
export async function runCli(main) {
  try {
    await main();
  } catch (err) {
    const hint = err.hint ? ` — ${err.hint}` : '';
    process.stderr.write(`${err.name ?? 'Error'}: ${redact(err.message)}${hint}\n`);
    process.exitCode = exitCodeFor(err);
  }
}
