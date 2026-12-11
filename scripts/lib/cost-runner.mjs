import { Worker } from 'node:worker_threads';
import { performance } from 'node:perf_hooks';
import { COST_COMPUTE_BUDGET_MS } from './cost-limits.mjs';

export function computeCost(input, timeout = COST_COMPUTE_BUDGET_MS) {
  return new Promise(resolve => {
    const started = performance.now();
    const worker = new Worker(new URL('./cost-worker.mjs', import.meta.url), { workerData: input, resourceLimits: { maxOldGenerationSizeMb: 512 } });
    let done = false, stage = 'worker-start', stageStarted = started, timingsMs = {};
    const finish = result => {
      if (done) return;
      done = true; clearTimeout(timer); void worker.terminate();
      resolve({ ...result, diagnostics: { stage, stageElapsedMs: performance.now() - stageStarted, timingsMs,
        ...result.diagnostics, totalMs: performance.now() - started } });
    };
    const timer = setTimeout(() => finish({ status: 'unavailable', usd: null, reason: 'Cost calculation timed out.' }), timeout);
    worker.on('message', message => {
      if (message.type === 'cost-progress') {
        stage = message.stage; stageStarted = performance.now(); timingsMs = message.timingsMs;
      } else finish(message);
    });
    worker.once('error', () => finish({ status: 'unavailable', usd: null, reason: 'Cost calculator failed.' }));
    worker.once('exit', () => finish({ status: 'unavailable', usd: null, reason: 'Cost calculator exited without a result.' }));
  });
}
