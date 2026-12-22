// Mode policy is opt-in for fresh runs. Older saved contracts remain unchanged.
import { lstat, readFile, readlink, realpath } from 'node:fs/promises';
import path from 'node:path';
import { digest, fail } from '../../../scripts/lib/artifacts.mjs';

export const TEST_MAP_FILES = ['.claude/testing/test-map.json', '.claude/testing/TEST-MAP.md'];

export function testMapPolicy(fields = {}) {
  if (fields.test_map_policy_version === undefined) return 'legacy';
  if (fields.test_map_policy_version !== '1') fail('Unsupported test-map policy version.');
  if (fields.mode === 'tdd') return 'enabled';
  if (![undefined, 'none', 'lightweight', 'planned'].includes(fields.mode)) fail('Unknown mode for test-map policy.');
  return 'disabled';
}

export function testMapContext(fields) {
  const policy = testMapPolicy(fields);
  return policy === 'legacy' ? {} : { test_map_policy: { version: 1, policy } };
}

async function image(repo, file) {
  const target = path.join(repo, file);
  try {
    const info = await lstat(target);
    if (!info.isFile() && !info.isSymbolicLink()) fail(`Test-map path must be a file: ${target}`);
    if (info.isSymbolicLink()) {
      const link = await readlink(target);
      let targetHash = null;
      try { targetHash = digest(await readFile(target)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
      return { type: 'symlink', sha256: digest(link), target_sha256: targetHash };
    }
    return { type: 'file', sha256: digest(await readFile(target)) };
  } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
}

export async function captureTestMapBaseline(roots, previous = []) {
  const records = [...previous];
  for (const root of roots) {
    const repo = await realpath(root);
    if (records.some(record => record.repo === repo)) continue;
    const files = {};
    for (const file of TEST_MAP_FILES) files[file] = await image(repo, file);
    records.push({ repo, files });
  }
  return records;
}

// Hashes enforce unchanged bytes; they never parse mappings or judge freshness.
export async function checkTestMapWrites(fields) {
  if (testMapPolicy(fields) !== 'disabled') return;
  let baseline;
  try { baseline = JSON.parse(fields.test_map_baseline); } catch { fail('Starting test-map write baseline is unavailable; do not recapture it.'); }
  if (!Array.isArray(baseline) || !baseline.length) fail('Starting test-map write baseline is unavailable; do not recapture it.');
  const selected = fields.workspace_version === '1' ? JSON.parse(fields.workspace_contract).repos : JSON.parse(fields.workspace_snapshot);
  for (const { root } of selected) {
    const repo = await realpath(root), saved = baseline.find(record => record.repo === repo);
    if (!saved) fail(`Starting test-map write baseline is missing for ${repo}.`);
    for (const file of TEST_MAP_FILES) {
      if (!Object.hasOwn(saved.files ?? {}, file)) fail('Invalid starting test-map write baseline.');
      if (JSON.stringify(await image(repo, file)) !== JSON.stringify(saved.files[file])) {
        fail(`Test-map changes are excluded by ${fields.mode ?? 'unselected'} mode: ${path.join(repo, file)} differs from its starting state. Preserve user changes; do not automatically revert it.`);
      }
    }
  }
}
