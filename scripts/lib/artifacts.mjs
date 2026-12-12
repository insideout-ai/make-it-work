import { artifactPath, artifactOutputJoin, namingVersion, prefixed } from './artifact-path.mjs';
import { protectArtifact } from './artifact-git.mjs';
import { createHash, randomUUID } from 'node:crypto';
import { realpathSync } from 'node:fs';
import { lstat, mkdir, open, readFile, realpath, rename, rm, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

export const fail = (message) => { throw new Error(message); };
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export function requireText(value, name) {
  if (typeof value !== 'string' || !value.trim() || /[\x00-\x1f]/.test(value)) fail(`${name} must be a nonempty single line.`);
  return value;
}
export function integer(value, name, min = 0) {
  if (!Number.isSafeInteger(value) || value < min) fail(`${name} must be an integer >= ${min}.`);
  return value;
}
export async function atomicWrite(file, content) {
  file = artifactPath(file);
  await protectArtifact(file);
  try { if (!(await lstat(file)).isFile()) fail(`Not a regular file: ${file}`); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const temp = `${file}.${randomUUID()}.tmp`;
  try { await writeFile(temp, content, { flag: 'wx' }); await rename(temp, file); }
  finally { await unlink(temp).catch((error) => { if (error.code !== 'ENOENT') throw error; }); }
}
// Waiting is opt-in for short state transactions. Never reclaim another owner's
// lock; cancellation stops queued writes but lets an acquired transaction finish.
export async function withLock(file, run, { waitMs = 0, retryMs = 100, signal } = {}) {
  integer(waitMs, 'Lock wait'); integer(retryMs, 'Lock retry interval', 1);
  file = artifactPath(file);
  await protectArtifact(file);
  const lock = `${file}.lock`;
  const deadline = performance.now() + waitMs;
  let handle;
  while (!handle) {
    signal?.throwIfAborted();
    try { handle = await open(lock, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      if (!waitMs) fail(`Checkpoint is locked: ${lock}. Reconcile an interrupted writer before retrying.`);
      const remaining = deadline - performance.now();
      if (remaining <= 0) {
        let owner = 'unknown';
        try { const value = (await readFile(lock, 'utf8')).trim(); if (/^\d{1,20}$/.test(value)) owner = value; }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
        const busy = new Error(`Epic state remained busy after ${waitMs} ms: ${lock} (recorded PID: ${owner}). Inspect the writer before retrying.`);
        busy.code = 'ELOCKBUSY';
        throw busy;
      }
      await delay(Math.min(retryMs, remaining), undefined, { signal });
    }
  }
  try { signal?.throwIfAborted(); await handle.writeFile(String(process.pid)); return await run(); }
  finally { await handle.close(); await unlink(lock); }
}
export async function within(root, file, { existing = true } = {}) {
  const base = await realpath(root);
  const resolved = artifactPath(path.resolve(base, file));
  if (!resolved.startsWith(`${base}${path.sep}`)) fail(`Path escapes root: ${file}`);
  const actual = existing ? await realpath(resolved) : path.join(await realpath(path.dirname(resolved)), path.basename(resolved));
  if (!actual.startsWith(`${base}${path.sep}`)) fail(`Symlink escapes root: ${file}`);
  if (existing && !(await lstat(resolved)).isFile()) fail(`Not a regular file: ${file}`);
  return resolved;
}
export function section(markdown, title) {
  const escaped = title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const matches = [...markdown.matchAll(new RegExp(`^## ${escaped}\\s*$`, 'gm'))];
  if (matches.length > 1) fail(`Duplicate section: ${title}`);
  if (!matches.length) return null;
  const start = matches[0].index + matches[0][0].length;
  const end = markdown.slice(start).search(/^## /m);
  return markdown.slice(start, end < 0 ? undefined : start + end).trim();
}
export function table(markdown, headers) {
  const rows = markdown.split(/\r?\n/).filter((line) => line.trim().startsWith('|'))
    .map((line) => line.trim().split(/(?<!\\)\|/).slice(1, -1).map((cell) => cell.trim().replaceAll('\\|', '|')));
  if (!rows.length || rows[0].join('|') !== headers.join('|') || !rows[1]?.every((cell) => /^:?-+:?$/.test(cell))) fail(`Expected table: ${headers.join(' | ')}`);
  return rows.slice(2).map((cells) => {
    if (cells.length !== headers.length) fail('Malformed table row.');
    return Object.fromEntries(headers.map((header, i) => [header, cells[i]]));
  });
}
export const cell = (value) => String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
export const slug = (value) => String(value).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled';
// Create nested output directories without following symlinks or escaping the owner.
export async function artifactDirectory(root, relative = '.') {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes('..')) fail('Unsafe artifact directory.');
  if (!(await lstat(root)).isDirectory() || (await lstat(root)).isSymbolicLink()) fail('Artifact directory must not be a symlink.');
  await protectArtifact(path.join(root, relative, 'miw-write-probe'));
  let directory = root;
  for (const part of relative.split(/[\\/]/).filter(p => p && p !== '.')) {
    directory = path.join(directory, part);
    await mkdir(directory).catch(error => { if (error.code !== 'EEXIST') throw error; });
    const info = await lstat(directory);
    if (!info.isDirectory() || info.isSymbolicLink()) fail('Artifact directories must not be symlinks.');
  }
  return directory;
}
export async function writeSet(directory, prefix, files, { versioned = false, nested = false } = {}) {
  await protectArtifact(path.join(directory, 'miw-write-probe'));
  if (namingVersion(path.join(directory, 'probe.md')) === 1 || artifactOutputJoin(directory, 'probe.md') !== path.join(directory, 'probe.md')) prefix = prefixed(prefix);
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) fail('Artifact directory must not be a symlink.');
  for (let n = 1; ; n += 1) {
    const name = n === 1 ? prefix : `${prefix}-${versioned ? 'v' : ''}${n}`;
    const bodies = files(name);
    const reserved = [];
    try {
      for (const [relative, body] of Object.entries(bodies)) {
        if (!nested && path.basename(relative) !== relative) fail('Artifact filenames must be basenames.');
        if (nested) {
          if (path.isAbsolute(relative) || relative.includes('\\') || relative.split('/').some(p => !p || p === '.' || p === '..')) fail('Unsafe artifact filename.');
          await artifactDirectory(directory, path.dirname(relative));
        }
        const file = path.join(directory, relative);
        const handle = await open(file, 'wx');
        reserved.push(file);
        try { await handle.writeFile(body); } finally { await handle.close(); }
      }
      return { prefix: name, files: reserved };
    } catch (error) {
      for (const file of reserved) await rm(file);
      if (error.code !== 'EEXIST') throw error;
    }
  }
}
export function args(argv, allowed) {
  const command = argv.shift();
  const options = {};
  while (argv.length) {
    const key = argv.shift();
    if (!allowed.includes(key) || !argv.length || Object.hasOwn(options, key.slice(2))) fail(`Invalid or duplicate option: ${key}`);
    options[key.slice(2)] = argv.shift();
  }
  return { command, ...options };
}
export function cli(meta, main) {
  if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(meta))) {
    Promise.resolve().then(() => main(process.argv.slice(2))).then((result) => {
      if (result !== undefined) process.stdout.write(`${typeof result === 'string' ? result : JSON.stringify(result)}\n`);
    }).catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
  }
}
export async function jsonInput(file) {
  if (!file) fail('--input is required.');
  return JSON.parse(await readFile(file, 'utf8'));
}
