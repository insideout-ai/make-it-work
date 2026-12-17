import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gradeHeadlessCase, gradeHeadlessLocal, parseGrader, transcriptContext } from './grade-headless.mjs';

test('Epic dashboard smoke grader accepts grouped previews while retaining its content and preview requirements', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-epic-dashboard-grader-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const run = path.join(root, 'make-it-work/drive-exports');
  await mkdir(run, { recursive: true });
  const grader = parseGrader(await readFile(new URL('./drive-the-epic/autopilot/graders/html-view.md', import.meta.url), 'utf8'), 'html-view.md');
  const grade = () => gradeHeadlessLocal(grader, transcriptContext(JSON.stringify({ type: 'result', result: 'Saved dashboard.' }), root));
  const html = href => `<div class="label">Requirement</div><div class="label">Slicing summary</div><a href="${href}">Read summary</a><h2>Audit log</h2><p>Future phase: implementation has not started.</p>`;
  for (const prefix of ['', 'miw-']) {
    const file = path.join(run, `${prefix}dashboard.html`);
    for (const directory of ['', 'previews/artifacts/']) {
      const href = `${directory}${prefix}slicing-summary-v2.md.preview.html`;
      await writeFile(file, html(href));
      assert.equal((await grade()).passed, true, href);
      await writeFile(file, html(href).replace('<h2>Audit log</h2>', ''));
      assert.equal((await grade()).passed, false, 'the audit is still required');
      await writeFile(file, html(href.replace('.preview.html', '')));
      assert.equal((await grade()).passed, false, 'a raw Markdown link is insufficient');
    }
    await rm(file);
  }
});

test('architecture smoke grader reads flat and grouped HLDs with either naming convention', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-architecture-grader-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const graderDir = path.join(root, 'graders');
  await mkdir(graderDir);
  await writeFile(path.join(graderDir, 'design.md'), await readFile(new URL('./architect-the-epic/autopilot/graders/design.md', import.meta.url), 'utf8'));
  for (const directory of ['', 'artifacts/design-history/']) {
    for (const prefix of ['', 'miw-']) {
      const output = path.join(root, 'make-it-work/drive-exports', directory, `${prefix}epic-architecture.md`);
      await mkdir(path.dirname(output), { recursive: true });
      await writeFile(output, 'SAVED HLD CONTENT; inspect this document, not a claimed success.');
      let calls = 0;
      const second = output.replace('.md', '-v2.md');
      const selected = path.relative(root, second).split(path.sep).join('/');
      const options = { graderDir, fixtureDir: root, transcript: JSON.stringify({ type: 'result', result: 'Saved architecture.' }), budgetUsd: 1,
        judge: async prompt => {
          calls++;
          assert.ok(prompt.includes('SAVED HLD CONTENT'));
          const versioned = prompt.includes('SECOND HLD CONTENT');
          const finalSelected = prompt.includes(`FINAL: Saved final architecture: ${selected}`);
          if (versioned) assert.ok(prompt.includes('Use the execution trace to identify the final saved architecture'));
          return { stdout: JSON.stringify({ total_cost_usd: 0.001, structured_output: { verdict: !versioned || finalSelected ? 'PASS' : 'FAIL', reason: versioned && !finalSelected ? 'Final artifact selection is not established.' : 'Actual saved HLD selected.' } }) };
        } };
      assert.equal((await gradeHeadlessCase(options)).passed, true, output);
      assert.equal(calls, 2, 'semantic grading still uses both votes');
      await writeFile(second, 'SECOND HLD CONTENT; a retained version must not be selected arbitrarily.');
      assert.equal((await gradeHeadlessCase(options)).passed, false, 'the semantic grader still rejects unestablished final selection');
      assert.equal(calls, 4, 'both versions reach semantic grading rather than causing a glob error');
      options.transcript = JSON.stringify({ type: 'result', result: `Saved final architecture: ${selected}` });
      assert.equal((await gradeHeadlessCase(options)).passed, true, 'retained versions are valid when the trace establishes final selection');
      assert.equal(calls, 6);
      await rm(second);
      await rm(output);
      assert.equal((await gradeHeadlessCase(options)).passed, false, 'missing evidence still fails');
      assert.equal(calls, 6);
    }
  }
});
