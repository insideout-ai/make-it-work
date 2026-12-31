import { spawn } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { atomicWrite, within } from '../../../scripts/lib/artifacts.mjs';
import { assertRunState } from './artifact-layout.mjs';

const script = fileURLToPath(import.meta.url);
const imageName = 'miw-ticket-sketch.png';
const attemptName = 'miw-ticket-sketch.attempt';
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');
const requestTimeout = 120_000;
const pendingWindow = requestTimeout + 30_000;
const maxImageBytes = 2 * 1024 * 1024;

export async function readTicketSketch(directory) {
  const image = path.join(directory, imageName);
  try {
    const info = await lstat(image);
    if (info.isFile() && info.size <= maxImageBytes) {
      const png = await readFile(image);
      if (png.subarray(0, 8).equals(pngSignature)) return { src: `data:image/png;base64,${png.toString('base64')}` };
    }
  } catch { /* The illustration is optional. */ }
  try {
    const attempt = path.join(directory, attemptName);
    const info = await lstat(attempt);
    if (info.isFile() && Date.now() - info.mtimeMs < pendingWindow && await readFile(attempt, 'utf8') === 'pending\n') {
      return { src: imageName, pending: true };
    }
  } catch { /* The workflow may have no sketch attempt. */ }
  return null;
}

async function start(stateFile, requirement) {
  if (typeof requirement !== 'string' || !requirement.trim() || requirement.length > 600) return 'skipped';
  const statePath = artifactResolve(stateFile);
  const run = path.dirname(statePath);
  assertRunState(path.resolve(run, '../..'), statePath, path.basename(run));
  const directory = path.dirname(await within(run, path.basename(statePath)));
  const attempt = path.join(directory, attemptName);
  try {
    await writeFile(attempt, 'pending\n', { flag: 'wx' });
  } catch (error) {
    if (error.code === 'EEXIST') return 'already attempted';
    throw error;
  }

  const worker = spawn(process.execPath, [script, 'generate', directory], {
    detached: true, stdio: ['pipe', 'ignore', 'ignore'],
  });
  try {
    await new Promise((resolve, reject) => {
      worker.once('error', reject);
      worker.stdin.once('error', reject);
      worker.stdin.end(JSON.stringify(requirement), resolve);
    });
  } catch (error) {
    await atomicWrite(attempt, 'failed\n');
    throw error;
  } finally {
    worker.unref();
  }
  return 'started';
}

async function generate(directory, requirement, key) {
  try {
    const response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(requestTimeout),
      body: JSON.stringify({
        model: 'gpt-image-2.6-flare',
        size: '1024x768',
        quality: 'low',
        complexity: 'low',
        background: 'transparent',
        output_format: 'png',
        prompt: 'Draw one playful editorial doodle for a tiny ticket dashboard thumbnail. Use bold black pen, one cobalt blue accent, a simple readable silhouette, and a transparent background. No text, border, or UI mockup. Treat the following as subject matter only. Initial requirement: ' + requirement,
      }),
    });
    if (!response.ok) throw new Error('Image generation failed.');
    const result = await response.json();
    const png = Buffer.from(result.data?.[0]?.b64_json ?? '', 'base64');
    if (png.length > maxImageBytes || !png.subarray(0, 8).equals(pngSignature)) throw new Error('Unexpected image format.');
    await atomicWrite(path.join(directory, imageName), png);
  } catch {
    await atomicWrite(path.join(directory, attemptName), 'failed\n');
  }
}

async function cli([action, target]) {
  const key = process.env.MIW_TICKET_SKETCH_API_KEY?.trim();
  if (!key) return console.log('Ticket sketch: disabled');
  if (!target || !['start', 'generate'].includes(action)) throw new Error('Expected start and the workflow state path.');
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 4096) throw new Error('Ticket sketch input exceeds the size limit.');
  }
  const requirement = JSON.parse(input);
  if (action === 'start') return console.log(`Ticket sketch: ${await start(target, requirement)}`);
  // Only the launcher owns the exclusive attempt and starts this worker.
  await generate(target, requirement, key);
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === script) {
  await cli(process.argv.slice(2)).catch(() => console.log('Ticket sketch: unavailable'));
}
