// The host chooses and runs the checker. A receipt is data, never a command or authorization.
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { digest, fail } from '../../../scripts/lib/artifacts.mjs';

export function projectPreflight(status) {
  const { MIW_TEST_PREFLIGHT: location, MIW_TEST_BASE: base } = process.env;
  if (status !== 'ready' || (location === undefined && base === undefined)) return;
  if (!location || !path.isAbsolute(location)) fail('Supply an absolute MIW_TEST_PREFLIGHT receipt path.');
  if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(base ?? '')) fail('Supply the full trusted MIW_TEST_BASE commit.');
  return { location, base };
}

export async function checkProjectReceipt({ location, base }, plan, files) {
  let data;
  try {
    if (!(await lstat(location)).isFile()) fail('Expected a regular receipt file.');
    data = JSON.parse(await readFile(location, 'utf8'));
  } catch {
    fail('Project test preflight missing or unreadable. Run the configured check before recording preparation.');
  }
  if (data?.version !== 1 || data.base !== base || data.status !== 'pass' ||
      !Array.isArray(data.findings) || data.findings.length || data.plan_sha256 !== digest(plan) ||
      !Array.isArray(data.files) || data.files.length !== files.length) {
    fail('Project test preflight failed or stale. Resolve findings and refresh affected test evidence.');
  }
  const key = f => JSON.stringify([f?.cwd, f?.file, f?.sha256]);
  const expected = new Set(files.map(key));
  for (const entry of data.files) {
    if (!expected.delete(key(entry))) fail('Project test preflight file mismatch. Repeat the check for the exact test files.');
  }
}
