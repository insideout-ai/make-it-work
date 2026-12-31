import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { readTicketSketch } from './ticket-sketch.mjs';
import { sketchViewBox } from './ticket-sketch-bounds.mjs';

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
    const json = strokes === undefined ? undefined : JSON.stringify(strokes);
    const args = action === 'record' && json !== undefined ? [script, action, state, json] : [script, action, state];
    const child = spawn(process.execPath, args, { timeout: 5000 });
    let stdout = '';
    child.stdout.setEncoding('utf8').on('data', chunk => { stdout += chunk; });
    child.stdin.on('error', reject);
    child.once('error', reject);
    child.once('close', code => code === 0 ? resolve(stdout.trim()) : reject(new Error(`Launcher exited ${code}`)));
    child.stdin.end(action === 'save' ? json : undefined);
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

test('the main-session command records and saves in one call without redrawing', async t => {
  const { directory, state } = await fixture(t);
  const paths = [{ d: 'M 25 25 L 110 25 L 110 75 L 25 75 Z' }];
  const results = await Promise.all([command('record', state, paths), command('record', state, paths)]);
  assert.deepEqual(results.sort(), ['Ticket sketch: already attempted', 'Ticket sketch: saved']);
  const first = await readFile(path.join(directory, 'miw-ticket-sketch.svg'), 'utf8');
  assert.ok(first.includes(paths[0].d));
  assert.equal(await command('record', state, [{ d: 'M 10 10 L 90 90' }]), 'Ticket sketch: already attempted');
  assert.equal(await readFile(path.join(directory, 'miw-ticket-sketch.svg'), 'utf8'), first);
});

test('a failed main-session save returns without a sketch or a second attempt', async t => {
  const { directory, state } = await fixture(t);
  assert.equal(await command('record', state, [{ d: 'M 10 10 L' }]), 'Ticket sketch: unavailable');
  await assert.rejects(readFile(path.join(directory, 'miw-ticket-sketch.svg')), { code: 'ENOENT' });
  assert.equal(await command('record', state, [{ d: 'M 10 10 L 90 90' }]), 'Ticket sketch: already attempted');
});

test('the calendar and funnel fit above the lower edge, including round strokes', async t => {
  const { directory, state } = await fixture(t);
  const paths = [
    { d: 'M14 26 L82 26 L82 108 L14 108 Z' },
    { d: 'M14 46 L82 46' },
    { d: 'M30 18 L30 34' },
    { d: 'M66 18 L66 34' },
    { d: 'M26 60 L36 60 M44 60 L54 60 M62 60 L72 60' },
    { d: 'M26 76 L36 76 M44 76 L54 76 M62 76 L72 76' },
    { d: 'M26 92 L36 92 M44 92 L54 92' },
    { d: 'M76 64 L128 64 L108 88 L108 114 L96 106 L96 88 Z', accent: true },
  ];
  assert.equal(await command('claim', state), 'Ticket sketch: claimed');
  assert.equal(await command('save', state, paths), 'Ticket sketch: saved');
  const image = path.join(directory, 'miw-ticket-sketch.svg');
  const fitted = await readFile(image, 'utf8');
  assert.match(fitted, /viewBox="0 0 140 122"/);
  for (const { d } of paths) assert.ok(fitted.includes(`d="${d}"`));

  const previouslyClipped = fitted.replace('0 0 140 122', '0 0 140 100');
  await writeFile(image, previouslyClipped);
  assert.equal((await readTicketSketch(directory)).src, `data:image/svg+xml;base64,${Buffer.from(fitted).toString('base64')}`);
  assert.equal(await readFile(image, 'utf8'), previouslyClipped);
});

test('sketch bounds cover relative paths, reflected controls and elliptical arcs', () => {
  assert.equal(sketchViewBox(['M 12 30 h -18 v -24 h 12 z']), '-14 -2 154 102');
  assert.equal(sketchViewBox(['M 20 40 q 12 60 25 50 t 25 30']), '0 0 140 128');
  assert.equal(sketchViewBox(['M 30 85 A 40 40 0 1070 85']), '0 0 140 168');
});
