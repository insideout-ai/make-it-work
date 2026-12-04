import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gradeHeadlessCase } from './grade-headless.mjs';

test('detailed-design smoke fixture supplies browser evidence and preserves an independent source baseline', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-detail-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [new URL('./design-the-details/frontend-autopilot/fixture.sh', import.meta.url).pathname], { cwd: root });
  const hld = await readFile(path.join(root, 'hld.md'), 'utf8');
  assert.match(hld, /AP-1/); assert.match(hld, /AP-2/); assert.match(hld, /Label|label/);
  assert.match(hld, /not been agreed or tested/);
  assert.equal(await readFile(path.join(root, 'src/map.mjs'), 'utf8'), await readFile(path.join(root, '.eval-map.mjs'), 'utf8'));
});

test('detailed-design grader includes the main design and its supporting documents', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-detail-grader-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const artifacts = path.join(root, 'make-it-work'), graderDir = path.join(root, 'graders');
  await mkdir(artifacts); await mkdir(graderDir);
  await writeFile(path.join(graderDir, 'design.md'), await readFile(new URL('./design-the-details/frontend-autopilot/graders/design.md', import.meta.url), 'utf8'));
  for (const prefix of ['', 'miw-']) {
    const main = path.join(artifacts, `${prefix}epic-details.md`);
    await writeFile(main, 'MAIN DESIGN EVIDENCE');
    await writeFile(path.join(artifacts, `${prefix}epic-details-map-vocabulary.md`), 'SUPPORTING ONLY');
    await writeFile(path.join(artifacts, `${prefix}epic-details-print-components.md`), 'SUPPORTING ONLY');
    let calls = 0;
    const result = await gradeHeadlessCase({ graderDir, transcript: JSON.stringify({ type: 'result', result: 'Saved design' }), fixtureDir: root, budgetUsd: 1,
      judge: async prompt => {
        calls++;
        assert.ok(prompt.includes('MAIN DESIGN EVIDENCE'));
        assert.ok(prompt.includes('SUPPORTING ONLY'));
        for (const name of ['epic-details.md', 'epic-details-map-vocabulary.md', 'epic-details-print-components.md']) {
          assert.ok(prompt.includes(`FILE: make-it-work/${prefix}${name}`), name);
        }
        return { stdout: JSON.stringify({ total_cost_usd: 0.001, structured_output: { verdict: 'PASS', reason: 'Full design set selected' } }) };
      } });
    assert.equal(result.passed, true, JSON.stringify(result.verdicts));
    assert.equal(calls, 2);
    await rm(main);
  }
});
