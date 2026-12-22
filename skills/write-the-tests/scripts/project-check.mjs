// The host chooses and runs the checker. A receipt is data, never a command or authorization.
import { lstat, readFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { artifactPath } from '../../../scripts/lib/artifact-path.mjs';
import { atomicWrite, digest, fail, requireText, withLock } from '../../../scripts/lib/artifacts.mjs';
import { implementRunFor } from '../../../scripts/lib/implement-layout.mjs';
import { declaresTestFile, parseSteps, planHash } from '../../../scripts/lib/plan.mjs';

const validBase = base => typeof base === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(base);
const fileKey = entry => JSON.stringify([entry?.cwd, entry?.file]);
const receiptKey = entry => JSON.stringify([entry?.cwd, entry?.file, entry?.sha256]);

function preflightPaths(planPath) {
  planPath = artifactPath(planPath);
  const run = implementRunFor(planPath);
  if (run) {
    return { policy: artifactPath(path.join(run.directory, 'project-test-preflight.json')),
      lock: path.join(run.directory, 'project-test-preparation') };
  }
  return { policy: artifactPath(planPath + '.preflight.json'), lock: planPath + '.tests' };
}

export const preparationLock = planPath => preflightPaths(planPath).lock;

export async function configureProjectPreflight(planPath, input) {
  planPath = artifactPath(planPath);
  const { MIW_TEST_BASE: base } = process.env;
  if (!validBase(base)) fail('Supply the full trusted MIW_TEST_BASE commit.');
  if (!Array.isArray(input?.files) || !input.files.length) fail('Supply the approved project test preflight files.');
  const { policy, lock } = preflightPaths(planPath);
  return withLock(lock, async () => {
    const plan = await readFile(planPath, 'utf8');
    const steps = parseSteps(plan);
    const files = [];
    for (const entry of input.files) {
      const cwd = requireText(entry?.cwd, 'Project test working directory');
      const file = requireText(entry?.file, 'Project test file');
      if (!path.isAbsolute(cwd) || path.isAbsolute(file) || file.split(/[\\/]/).includes('..') ||
          !steps.some(step => declaresTestFile(step, file))) {
        fail('Project test preflight requires absolute working directories and declared relative test files.');
      }
      files.push({ cwd: await realpath(cwd), file });
    }
    if (new Set(files.map(fileKey)).size !== files.length) fail('Duplicate approved project test preflight file.');
    if (await readFile(planPath, 'utf8') !== plan) fail('Plan changed during project test preflight configuration.');
    await atomicWrite(policy, JSON.stringify({ version: 1, base, plan: path.basename(planPath), plan_hash: planHash(plan), files }, null, 2) + '\n');
    return { base, files };
  });
}

export async function projectPreflight(planPath, plan, status) {
  if (status !== 'ready') return;
  const { MIW_TEST_PREFLIGHT: location, MIW_TEST_BASE: base } = process.env;
  const { policy } = preflightPaths(planPath);
  let saved;
  try {
    if (!(await lstat(policy)).isFile()) fail('Project test preflight configuration must be a regular file.');
    saved = JSON.parse(await readFile(policy, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    if (base === undefined && location === undefined) return;
    fail('Configure the project test preflight and its approved files before recording ready preparation.');
  }
  if (saved?.version !== 1 || !validBase(saved.base) || !Array.isArray(saved.files) || !saved.files.length) {
    fail('Invalid saved project test preflight configuration.');
  }
  if (base !== undefined && base !== saved.base) fail('MIW_TEST_BASE differs from the saved project test preflight base. Reconfigure and obtain a fresh receipt.');
  if (saved.plan !== path.basename(artifactPath(planPath)) || saved.plan_hash !== planHash(plan)) {
    fail('Reconfigure the project test preflight for the current approved plan.');
  }
  return { base: saved.base, files: saved.files, location };
}

export function assertProjectScope(approved, prepared) {
  const remaining = new Set(prepared.map(fileKey));
  for (const file of approved) {
    if (!remaining.delete(fileKey(file))) fail(`Project test preflight is missing an approved file in preparation: ${file.file}`);
  }
  if (remaining.size) fail('Preparation includes files outside the approved project test preflight scope.');
}

export async function checkProjectReceipt({ location, base }, plan, files) {
  if (!location || !path.isAbsolute(location)) fail('Supply an absolute MIW_TEST_PREFLIGHT receipt path.');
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
  const expected = new Set(files.map(receiptKey));
  for (const entry of data.files) {
    if (!expected.delete(receiptKey(entry))) fail('Project test preflight file mismatch. Repeat the check for the exact test files.');
  }
}
