import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readTicketSketch } from './ticket-sketch.mjs';

const script = fileURLToPath(new URL('./ticket-sketch.mjs', import.meta.url));
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR42mMAAQAABQABoIJXOQAAAABJRU5ErkJggg==';

async function fixture(t, { fail = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-sketch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'make-it-work', 'DEMO');
  const state = path.join(directory, 'miw-DEMO-state.md');
  const requests = path.join(root, 'requests.jsonl');
  const release = path.join(root, 'release');
  const stub = path.join(root, 'fetch.mjs');
  await mkdir(directory, { recursive: true });
  await Promise.all([
    writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ workflow: 'implement', artifact_naming_version: 1, artifact_layout_version: 1 })),
    writeFile(state, '# Demo workflow state\n'),
    writeFile(stub, `
      import { appendFile, stat } from 'node:fs/promises';
      import { setTimeout as delay } from 'node:timers/promises';
      globalThis.fetch = async (url, options) => {
        if (url !== 'https://api.openai.com/v1/images/generations') throw new Error('Unexpected URL');
        await appendFile(${JSON.stringify(requests)}, options.body + '\\n');
        for (let count = 0; count < 250; count++) {
          if (await stat(${JSON.stringify(release)}).catch(() => null)) {
            return { ok: ${!fail}, json: async () => ({ data: [{ b64_json: ${JSON.stringify(png)} }] }) };
          }
          await delay(20);
        }
        throw new Error('Test never released fake service');
      };`),
  ]);
  return { directory, state, requests, release, env: {
    ...process.env, MIW_TICKET_SKETCH_API_KEY: 'test-key', NODE_OPTIONS: `--import=${pathToFileURL(stub)}`,
  } };
}

function start({ state, env }, requirement) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, 'start', state], { env, timeout: 3000 });
    let stdout = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stdin.on('error', reject);
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Launcher exited ${code}`)));
    child.stdin.end(JSON.stringify(requirement));
  });
}

async function eventually(read) {
  for (let count = 0; count < 100; count++) {
    const result = await read();
    if (result) return result;
    await delay(20);
  }
  assert.fail('Timed out waiting for the sketch worker');
}

test('launch returns while the image service waits and a second launch never regenerates', async t => {
  const f = await fixture(t);
  const requirement = 'Let admins resend expired invitations.';
  const launches = await Promise.all([start(f, requirement), start(f, requirement)]);
  assert.deepEqual(launches.sort(), ['Ticket sketch: already attempted', 'Ticket sketch: started']);
  assert.deepEqual(await readTicketSketch(f.directory), { src: 'miw-ticket-sketch.png', pending: true });
  assert.equal(await start(f, 'A later requirement revision.'), 'Ticket sketch: already attempted');

  await writeFile(f.release, '');
  const saved = await eventually(async () => {
    const result = await readTicketSketch(f.directory);
    return result?.pending ? null : result;
  });
  assert.equal(saved.src, `data:image/png;base64,${png}`);
  const body = JSON.parse((await readFile(f.requests, 'utf8')).trim());
  assert.ok(body.prompt.endsWith(requirement));
  assert.equal(await start(f, 'Another round of refinement.'), 'Ticket sketch: already attempted');
});

test('disabled generation creates no attempt and failed generation stays optional', async t => {
  const f = await fixture(t, { fail: true });
  assert.equal(await start({ ...f, env: { ...f.env, MIW_TICKET_SKETCH_API_KEY: '' } }, 'Demo'), 'Ticket sketch: disabled');
  assert.equal(await readTicketSketch(f.directory), null);
  assert.equal(await start(f, 'Demo'), 'Ticket sketch: started');
  await writeFile(f.release, '');
  await eventually(async () => (await readTicketSketch(f.directory)) === null);
  assert.equal(await start(f, 'Demo after a failure'), 'Ticket sketch: already attempted');
  assert.equal((await readFile(f.requests, 'utf8')).trim().split('\n').length, 1);
});
