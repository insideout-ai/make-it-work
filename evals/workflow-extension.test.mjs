import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { inspectEpicRun } from '../scripts/epic-workflow.mjs';
const base = path.dirname(new URL(import.meta.url).pathname);
for (const [skill, name] of [['architect-the-epic', 'document-answer-reuse'], ['drive-the-epic', 'spike-answer-reslice'], ['slice-the-epic', 'delivery-phase-coverage']]) {
  test(`extension fixture ${name} starts at its intended evidence/checkpoint`, async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'miw-extension-eval-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    execFileSync('bash', [path.join(base, skill, name, 'fixture.sh')], { cwd: root });
    assert.match(await readFile(path.join(root, 'architecture-notes.md'), 'utf8'), /No historical migration/);
    if (name === 'delivery-phase-coverage') return;
    const run = path.basename((await readFile(path.join(root, 'run-location.txt'), 'utf8')).trim());
    const { state, problems } = await inspectEpicRun({ root, run }); assert.deepEqual(problems, []);
    if (name === 'document-answer-reuse') {
      assert.equal(state.phase, 'architecture'); assert.equal(state.architecture_supporting_complete, true);
      assert.equal(state.pending, null); assert.match(state.decisions.at(-1).text, /architecture-notes/);
    } else {
      assert.equal(state.phase, 'spike-resolution'); assert.equal(state.status, 'Paused');
      assert.equal(state.spike_resolution.status, 'active');
      assert.match(state.pending.question, /historical/); assert.equal(state.slices[1].kind, 'spike');
    }
  });
}
