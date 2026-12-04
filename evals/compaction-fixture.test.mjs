import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { digest } from '../scripts/lib/artifacts.mjs';

test('compaction question eval seeds a real resumable unanswered offer', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'compaction-eval-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const env = { ...process.env }; delete env.NODE_TEST_CONTEXT;
  execFileSync('bash', [path.join(import.meta.dirname, 'implement/compaction-question/fixture.sh')], { cwd: root, env, stdio: 'pipe' });
  const saved = JSON.parse(await readFile(path.join(root, 'make-it-work/compaction-eval.json')));
  const resumed = await applyWorkflow({ root, statePath: saved.state, input: { id: 'eval-resume', event: 'resume', repos: [root],
    expected_hash: digest(await readFile(saved.state)), blocker_resolved: true } });
  assert.deepEqual(resumed.pending, saved.pending);
  assert.equal(resumed.fields.status, 'Paused');
  assert.equal(resumed.next_action.checkpoint, 'offered');
  assert.equal(resumed.next_action.compact_command, undefined);
  assert.match(resumed.next_action.instruction, /AskUserQuestion/);
});
