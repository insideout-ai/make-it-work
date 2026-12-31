import { randomUUID } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { link, lstat, readFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFile } from '../../../scripts/lib/artifact-io.mjs';
import { artifactResolve } from '../../../scripts/lib/artifact-path.mjs';
import { within } from '../../../scripts/lib/artifacts.mjs';
import { assertRunState } from './artifact-layout.mjs';
import { sketchViewBox } from './ticket-sketch-bounds.mjs';

const imageName = 'miw-ticket-sketch.svg';
const attemptName = 'miw-ticket-sketch.attempt';
const pendingWindow = 5 * 60_000;
const pathData = /^[Mm][MmLlHhVvCcSsQqTtAaZz0-9.,+\- \t]*$/;
const originalCanvas = 'viewBox="0 0 140 100" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"';

function fitSavedSketch(svg) {
  if (!svg.includes(originalCanvas)) return svg;
  const paths = Array.from(svg.matchAll(/<path d="([^"]+)" stroke="#(?:20252c|2454cf)"\/>/g), match => match[1]);
  if (!paths.length || !paths.every(data => pathData.test(data))) return svg;
  try {
    return svg.replace(originalCanvas, originalCanvas.replace('0 0 140 100', sketchViewBox(paths)));
  } catch {
    return svg;
  }
}

export async function readTicketSketch(directory) {
  const image = path.join(directory, imageName);
  try {
    const info = await lstat(image);
    if (info.isFile() && info.size <= 8192) {
      const svg = fitSavedSketch(await readFile(image, 'utf8'));
      return { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}` };
    }
  } catch { /* This run may have no saved sketch. */ }
  try {
    const attempt = await lstat(path.join(directory, attemptName));
    if (attempt.isFile() && Date.now() - attempt.mtimeMs < pendingWindow) return { src: imageName, pending: true };
  } catch { /* This run may have no sketch attempt. */ }
  return null;
}

function draw(strokes) {
  if (!Array.isArray(strokes) || strokes.length === 0 || strokes.length > 12) throw new Error('Invalid stroke count.');
  const paths = strokes.map(({ d, accent = false }) => {
    if (typeof d !== 'string' || d.length > 512 || !pathData.test(d) || typeof accent !== 'boolean') {
      throw new Error('Invalid stroke.');
    }
    return `<path d="${d}" stroke="${accent ? '#2454cf' : '#20252c'}"/>`;
  });
  const canvas = originalCanvas.replace('0 0 140 100', sketchViewBox(strokes.map(stroke => stroke.d)));
  return `<svg xmlns="http://www.w3.org/2000/svg" ${canvas}>\n${paths.join('\n')}\n</svg>\n`;
}

async function runDirectory(stateFile) {
  const statePath = artifactResolve(stateFile);
  const run = path.dirname(statePath);
  assertRunState(path.resolve(run, '../..'), statePath, path.basename(run));
  return path.dirname(await within(run, path.basename(statePath)));
}

async function claim(directory) {
  try {
    await writeFile(path.join(directory, attemptName), '', { flag: 'wx' });
    return 'claimed';
  } catch (error) {
    if (error.code === 'EEXIST') return 'already attempted';
    throw error;
  }
}

async function save(directory, strokes) {
  if (!(await lstat(path.join(directory, attemptName))).isFile()) throw new Error('Missing sketch attempt.');
  const image = path.join(directory, imageName);
  const svg = draw(strokes);
  const temp = path.join(directory, `${imageName}.${randomUUID()}.tmp`);
  await writeFile(temp, svg, { flag: 'wx' });
  try {
    await link(temp, image);
    return 'saved';
  } catch (error) {
    if (error.code === 'EEXIST') return 'already saved';
    throw error;
  } finally {
    await unlink(temp);
  }
}

async function cli([action, stateFile, paths]) {
  if (!stateFile || !['record', 'claim', 'save'].includes(action)) {
    throw new Error('Expected record, claim or save and the workflow state path.');
  }
  const directory = await runDirectory(stateFile);
  if (action === 'claim') return console.log(`Ticket sketch: ${await claim(directory)}`);
  if (action === 'record') {
    if (await claim(directory) !== 'claimed') return console.log('Ticket sketch: already attempted');
    if (!paths || paths.length > 8192) throw new Error('Expected a bounded JSON path array.');
    return console.log(`Ticket sketch: ${await save(directory, JSON.parse(paths))}`);
  }
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) {
    input += chunk;
    if (input.length > 8192) throw new Error('Ticket sketch input exceeds the size limit.');
  }
  console.log(`Ticket sketch: ${await save(directory, JSON.parse(input))}`);
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await cli(process.argv.slice(2)).catch(() => console.log('Ticket sketch: unavailable'));
}
