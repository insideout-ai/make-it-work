import { Worker } from 'node:worker_threads';

export function computeCost(input, timeout = 8000) {
  return new Promise(resolve => {
    const worker = new Worker(new URL('./cost-worker.mjs', import.meta.url), { workerData: input, resourceLimits: { maxOldGenerationSizeMb: 512 } });
    let done = false;
    const finish = result => { if (done) return; done = true; clearTimeout(timer); void worker.terminate(); resolve(result); };
    const timer = setTimeout(() => finish({ status: 'unavailable', usd: null, reason: 'Cost calculation timed out.' }), timeout);
    worker.once('message', finish);
    worker.once('error', () => finish({ status: 'unavailable', usd: null, reason: 'Cost calculator failed.' }));
    worker.once('exit', () => finish({ status: 'unavailable', usd: null, reason: 'Cost calculator exited without a result.' }));
  });
}

