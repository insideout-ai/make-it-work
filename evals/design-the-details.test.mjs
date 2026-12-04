import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('detailed-design smoke fixture supplies browser evidence and preserves an independent source baseline', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-detail-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [new URL('./design-the-details/frontend-autopilot/fixture.sh', import.meta.url).pathname], { cwd: root });
  const hld = await readFile(path.join(root, 'hld.md'), 'utf8');
  assert.match(hld, /AP-1/); assert.match(hld, /AP-2/); assert.match(hld, /Label|label/);
  assert.match(hld, /not been agreed or tested/);
  assert.equal(await readFile(path.join(root, 'src/map.mjs'), 'utf8'), await readFile(path.join(root, '.eval-map.mjs'), 'utf8'));
});
