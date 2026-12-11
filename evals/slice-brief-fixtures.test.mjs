import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { gradeHeadlessCase } from './grade-headless.mjs';

const base = fileURLToPath(new URL('./slice-the-epic/', import.meta.url));

test('Jira description fixture seeds a full individual brief with unresolved and unmapped dependency context', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'slice-description-fixture-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [path.join(base, 'jira-self-contained-description/fixture.sh')], { cwd: root });
  const target = (await readFile(path.join(root, 'brief-location.txt'), 'utf8')).trim();
  const brief = await readFile(path.join(root, target), 'utf8');
  for (const text of ['Writers can continue their own unfinished work', 'GET /drafts/{id}', 'ownerId',
    'outcome: "resumed"', 'Retention duration remains undecided', 'Needs refinement', 'Shared-file evidence is missing.',
    'S-1', 'Create draft', 'S-3', 'Audit recovery', 'S-4', 'Recovery feedback', 'Sequencing advice only; not a blocker.']) assert.ok(brief.includes(text), text);
  assert.match(brief, /## Required by[\s\S]*Audit recovery: Consumes the emitted/);
});

test('isolated-reader graders receive only the selected file, without user input, trace or other artifact contents', async t => {
  for (const [folder, target] of [
    ['self-contained-brief', 'make-it-work/slices-test-S-2-resume-draft.md'],
    ['jira-self-contained-description', 'make-it-work/jira-description-S-2.md'],
  ]) {
    const root = await mkdtemp(path.join(os.tmpdir(), 'slice-reader-isolation-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const graderDir = path.join(root, 'graders'); await mkdir(graderDir);
    await mkdir(path.dirname(path.join(root, target)), { recursive: true });
    await writeFile(path.join(root, target), 'SELECTED_BRIEF_ONLY');
    await writeFile(path.join(root, 'make-it-work/overview.md'), 'OVERVIEW_ONLY_SECRET');
    await writeFile(path.join(graderDir, 'isolated-reader.md'), await readFile(path.join(base, folder, 'graders/isolated-reader.md'), 'utf8'));
    let calls = 0;
    const grade = () => gradeHeadlessCase({ graderDir, fixtureDir: root, budgetUsd: 1,
      userPrompt: 'INPUT_ONLY_SECRET', transcript: JSON.stringify({ type: 'result', result: 'TRACE_ONLY_SECRET' }),
      judge: async prompt => {
        calls++;
        assert.match(prompt, /SELECTED_BRIEF_ONLY/);
        assert.doesNotMatch(prompt, /INPUT_ONLY_SECRET|TRACE_ONLY_SECRET|OVERVIEW_ONLY_SECRET|RUNNER-SUPPLIED USER PROMPT/);
        return { stdout: JSON.stringify({ structured_output: { verdict: 'PASS', reason: 'Evidence isolation only; this stub does not assess brief quality.' } }) };
      },
    });
    assert.equal((await grade()).passed, true);
    assert.ok(calls >= 2);
    const previousCalls = calls; await rm(path.join(root, target));
    assert.equal((await grade()).passed, false); assert.equal(calls, previousCalls);
  }
});
