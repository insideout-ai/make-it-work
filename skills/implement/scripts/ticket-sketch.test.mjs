import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readTicketSketch } from './ticket-sketch.mjs';

const script = fileURLToPath(new URL('./ticket-sketch.mjs', import.meta.url));

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-sketch-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'make-it-work', 'DEMO');
  const state = path.join(directory, 'miw-DEMO-state.md');
  await mkdir(directory, { recursive: true });
  await Promise.all([
    writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ workflow: 'implement', artifact_naming_version: 1, artifact_layout_version: 1 })),
    writeFile(state, '# Demo workflow state\n'),
  ]);
  return { directory, state };
}

function command(action, state, strokes) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, action, state], { timeout: 5000 });
    let stdout = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stdin.on('error', reject);
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Launcher exited ${code}`)));
    child.stdin.end(strokes === undefined ? undefined : JSON.stringify(strokes));
  });
}

test('concurrent claims start only one attempt and later saves preserve the initial sketch', async t => {
  const { directory, state } = await fixture(t);
  assert.equal(await readTicketSketch(directory), null);
  const claims = await Promise.all([command('claim', state), command('claim', state)]);
  assert.deepEqual(claims.sort(), ['Ticket sketch: already attempted', 'Ticket sketch: claimed']);
  assert.deepEqual(await readTicketSketch(directory), { src: 'miw-ticket-sketch.svg', pending: true });

  const paths = [{ d: 'M 25 25 L 110 25 L 110 75 L 25 75 Z' }, { d: 'M 25 25 L 68 58 L 110 25', accent: true }];
  assert.equal(await command('save', state, paths), 'Ticket sketch: saved');
  const first = await readFile(path.join(directory, 'miw-ticket-sketch.svg'), 'utf8');
  assert.match(first, /viewBox="0 0 140 100"/);
  assert.match(first, /stroke="#2454cf"/);
  assert.equal((await readTicketSketch(directory)).src, `data:image/svg+xml;base64,${Buffer.from(first).toString('base64')}`);
  assert.equal(await command('save', state, [{ d: 'M 10 10 L 90 90' }]), 'Ticket sketch: already saved');
  assert.equal(await readFile(path.join(directory, 'miw-ticket-sketch.svg'), 'utf8'), first);
});

test('a malformed drawing stays optional and the attempt cannot be relaunched', async t => {
  const { directory, state } = await fixture(t);
  assert.equal(await command('save', state, [{ d: 'M 10 10 L 90 90' }]), 'Ticket sketch: unavailable');
  assert.equal(await command('claim', state), 'Ticket sketch: claimed');
  assert.equal(await command('save', state, [{ d: 'M 10 10" onload="alert(1)' }]), 'Ticket sketch: unavailable');
  assert.deepEqual(await readTicketSketch(directory), { src: 'miw-ticket-sketch.svg', pending: true });
  assert.equal(await command('claim', state), 'Ticket sketch: already attempted');
});
