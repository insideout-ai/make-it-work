import { parentPort, workerData } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { open } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { readCostArchive } from './cost-archive.mjs';
import { estimateArchive } from './cost-estimate.mjs';
import { loadPricing } from './cost-pricing.mjs';

const started = performance.now(), timingsMs = {};
let stage, stageStarted = started;
function begin(next) {
  if (stage) timingsMs[stage] = performance.now() - stageStarted;
  stage = next; stageStarted = performance.now();
  parentPort.postMessage({ type: 'cost-progress', stage, timingsMs });
}
function diagnostics() {
  return { stage, stageElapsedMs: performance.now() - stageStarted,
    timingsMs: { ...timingsMs, [stage]: performance.now() - stageStarted }, totalMs: performance.now() - started };
}
try {
  begin('readArchive');
  const handle = await open(workerData.archivePath, constants.O_RDONLY | constants.O_NOFOLLOW);
  let bytes;
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > 256 * 1024 * 1024) throw new Error('Archive size/type unsupported');
    bytes = await handle.readFile();
  } finally { await handle.close(); }
  begin('validateArchive');
  const archive = readCostArchive(bytes);
  const report = archive.manifest.entries.find(e => e.role === 'report');
  const body = archive.files.get(report?.name)?.toString('utf8') ?? '';
  const bound = archive.manifest.run;
  const matches = bound ? bound.runId === workerData.runId && bound.stateHash === workerData.stateHash && (workerData.workflow !== 'drive-the-epic' || bound.workflow === 'drive-the-epic')
    : body.includes(`<!-- run:${workerData.runId} -->`) && body.includes(`<!-- feedback-state:${workerData.stateHash} -->`);
  if (!matches) throw new Error('Archive belongs to a different workflow boundary');
  begin('loadPricing');
  const pricing = workerData.pricing ?? await loadPricing();
  begin('estimate');
  const result = estimateArchive(archive, { runId: workerData.runId, ticket: workerData.ticket, workflow: workerData.workflow, runReferences: workerData.runReferences, phaseIntervals: workerData.phaseIntervals, pricing });
  const archiveSha256 = createHash('sha256').update(bytes).digest('hex');
  parentPort.postMessage({ ...result, archiveSha256, diagnostics: diagnostics() });
} catch {
  parentPort.postMessage({ status: 'unavailable', usd: null, reason: 'The current transcript archive could not be read, validated or priced.', diagnostics: diagnostics() });
}
