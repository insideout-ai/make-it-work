import assert from 'node:assert/strict';
import { mkdtemp, mkdir, realpath, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { execFileSync } from 'node:child_process';
import { initializeWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { implementArtifactJoin, implementOutputPath, implementReference, implementRunFor } from './lib/implement-layout.mjs';
import { runArtifactName } from '../skills/implement/scripts/artifact-layout.mjs';
import { generateArtifactPreviews } from './lib/artifact-preview.mjs';
import { createFeedbackArchive } from './feedback-archive.mjs';
import { feedbackArchiveName } from './lib/feedback-archive-name.mjs';

async function fixture(t, grouped = true) {
  const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'implement-layout-')));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'make-it-work', 'DEMO');
  await mkdir(directory, { recursive: true });
  const fields = { artifact_naming_version: 1, ...(grouped ? { artifact_layout_version: 1, workflow: 'implement' } : {}) };
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify(fields));
  for (const category of ['artifacts', 'reports', 'previews']) await mkdir(path.join(directory, category));
  return { root, directory, fields };
}

test('Implement routes canonical outputs, keeps controls at root, and leaves saved references verbatim', async t => {
  const { directory, fields } = await fixture(t);
  for (const [name, category] of [['spec.md', 'artifacts'], ['plan-v2.md', 'artifacts'], ['final-package.json', 'artifacts'], ['testing-readiness.md', 'reports'], ['verification-v2.json', 'reports'], ['review-2-api.diff', 'reports'], ['final-api.diff', 'reports']]) {
    const filename = `DEMO-${name}`;
    assert.equal(implementArtifactJoin(directory, filename), path.join(directory, category, `miw-${filename}`));
    assert.equal(implementReference('DEMO', filename, fields), `make-it-work/DEMO/${category}/miw-${filename}`);
  }
  for (const name of ['DEMO-state.md', 'DEMO-status.html', 'DEMO-final-approval.json', 'DEMO-planning-tests.json', 'activity-timing.json']) assert.equal(path.dirname(implementArtifactJoin(directory, name)), directory);
  assert.equal(implementArtifactJoin(directory, 'artifacts/miw-DEMO-spec.md'), path.join(directory, 'artifacts/miw-DEMO-spec.md'));
  assert.equal(implementArtifactJoin(path.dirname(directory), 'DEMO/miw-DEMO-spec.md'), path.join(directory, 'miw-DEMO-spec.md'));
  assert.equal(runArtifactName('make-it-work/DEMO/reports/miw-DEMO-review.md', 'DEMO'), 'reports/miw-DEMO-review.md');
  for (const bad of ['../OTHER/a.md', 'reports/../a.md', 'reports//a.md', 'reports/a/b.md', 'reports\\a.md']) assert.throws(() => runArtifactName(`make-it-work/DEMO/${bad}`, 'DEMO'));
});

test('existing flat prefixed and unprefixed runs retain their layout even when category folders exist', async t => {
  const { directory, fields } = await fixture(t, false);
  assert.equal(implementArtifactJoin(directory, 'DEMO-plan.md'), path.join(directory, 'miw-DEMO-plan.md'));
  assert.equal(implementReference('DEMO', 'DEMO-plan.md', fields), 'make-it-work/DEMO/miw-DEMO-plan.md');
  await rm(path.join(directory, 'miw-run.json'));
  await writeFile(path.join(directory, 'DEMO-state.md'), 'legacy');
  assert.equal(implementArtifactJoin(directory, 'DEMO-plan.md'), path.join(directory, 'DEMO-plan.md'));
});

test('layout versions and symlinked category folders fail explicitly', async t => {
  const { directory } = await fixture(t);
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_layout_version: 2 }));
  assert.throws(() => implementRunFor(path.join(directory, 'x.md')), /Unsupported/);
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1, artifact_layout_version: 1, workflow: 'implement' }));
  await rm(path.join(directory, 'reports'), { recursive: true });
  await symlink(os.tmpdir(), path.join(directory, 'reports'));
  assert.throws(() => implementOutputPath(directory, 'worker.json', 'reports'), /symlink/);
});

test('grouped previews mirror sources and rebase cross-category links', async t => {
  const { root, directory } = await fixture(t);
  await writeFile(path.join(directory, 'artifacts/miw-DEMO-plan.md'), '# Plan\n\n[Evidence](../reports/miw-worker.json)');
  await writeFile(path.join(directory, 'reports/miw-worker.json'), '{}');
  const dashboardPath = path.join(directory, 'miw-DEMO-status.html');
  const html = await generateArtifactPreviews('<a href="artifacts/miw-DEMO-plan.md">Plan</a><a href="reports/miw-worker.json">Evidence</a>', { dashboardPath, sourceRoot: root, previewDirectory: 'previews' });
  assert.match(html, /previews\/artifacts\/miw-DEMO-plan.md.preview.html/);
  const preview = await readFile(path.join(directory, 'previews/artifacts/miw-DEMO-plan.md.preview.html'), 'utf8');
  assert.match(preview, /\.\.\/\.\.\/reports\/miw-worker.json/);
  assert.match(preview, /\.\.\/\.\.\/miw-DEMO-status.html/);
  assert.match(preview, /Source: make-it-work\/DEMO\/artifacts\/miw-DEMO-plan.md<\/span>/);
  const jsonPreview = await readFile(path.join(directory, 'previews/reports/miw-worker.json.preview.html'), 'utf8');
  assert.match(jsonPreview, /Source: make-it-work\/DEMO\/reports\/miw-worker.json<\/span>/);
  assert.match(jsonPreview, /href="..\/..\/reports\/miw-worker.json">Open original JSON<\/a>/);
  assert.deepEqual(await readdir(path.join(directory, 'artifacts')), ['miw-DEMO-plan.md']);
});

test('grouped capture collects documents and nested evidence, excluding previews, symlinks and archives', async t => {
  const { root, directory } = await fixture(t);
  await writeFile(path.join(directory, 'miw-DEMO-state.md'), 'snapshot');
  await writeFile(path.join(directory, 'artifacts/miw-DEMO-plan.md'), 'plan');
  await mkdir(path.join(directory, 'reports/nested'));
  await writeFile(path.join(directory, 'reports/nested/miw-worker.json'), '{}');
  await writeFile(path.join(directory, 'reports/miw-previous.zip'), 'old');
  await writeFile(path.join(directory, 'previews/miw-preview.html'), 'preview');
  await symlink('/etc/hosts', path.join(directory, 'reports/miw-link.md'));
  const transcriptPath = path.join(root, 'session.jsonl');
  await writeFile(transcriptPath, '{"type":"assistant"}\n');
  const result = await createFeedbackArchive({ root, runDirectory: directory, outputDirectory: path.join(directory, 'reports'), transcriptPath, run: { runId: 'test' } });
  assert.equal(result.status, 'saved');
  assert.equal(path.dirname(result.archivePath), path.join(directory, 'reports'));
  const zip = await readFile(result.archivePath);
  assert.ok(zip.includes(Buffer.from('miw-artifact-artifacts--DEMO-plan.md')));
  assert.ok(zip.includes(Buffer.from('miw-artifact-reports--nested--worker.json')));
  assert.ok(!zip.includes(Buffer.from('preview.html')));
  const relative = path.relative(directory, result.archivePath);
  assert.equal(feedbackArchiveName(`Result: Local transcript ZIP saved (raw, potentially sensitive); evidence: ${relative}`), relative);
  assert.equal(feedbackArchiveName('Result: Local transcript ZIP saved (raw, potentially sensitive); evidence: ../reports/miw-session-debug.zip'), null);
});


test('initialization refuses a saved unmarked run without adding a marker or relocating files', async t => {
  const { root, directory } = await fixture(t, false);
  await rm(path.join(directory, 'miw-run.json'));
  const state = path.join(directory, 'DEMO-state.md');
  await writeFile(state, 'Existing saved state');
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-b', 'main');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', 'Initial');
  git('switch', '-c', 'feature');
  await assert.rejects(initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'autonomous', base: 'main', repos: [root], branch_guard: 'Existing feature branch' }), { code: 'EEXIST' });
  assert.equal(await readFile(state, 'utf8'), 'Existing saved state');
  await assert.rejects(readFile(path.join(directory, 'miw-run.json')), { code: 'ENOENT' });
});

test('tickets already starting with miw retain their identity in grouped references', () => {
  const fields = { artifact_naming_version: 1, artifact_layout_version: 1 };
  assert.equal(implementReference('miw-DEMO', 'miw-DEMO-spec.md', fields), 'make-it-work/miw-DEMO/artifacts/miw-DEMO-spec.md');
});


test('new grouped state supports root-relative CLI inspection from another cwd and rejects marker drift', async t => {
  const { root, directory } = await fixture(t, false);
  await rm(path.join(directory, 'miw-run.json'));
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { stdio: 'pipe' });
  git('init', '-b', 'main');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-m', 'Initial');
  git('switch', '-c', 'feature');
  const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'autonomous', base: 'main', repos: [root], branch_guard: 'Existing feature branch' });
  const script = path.resolve('skills/implement/scripts/workflow.mjs');
  const inspect = () => execFileSync(process.execPath, [script, 'inspect', '--root', root, '--state', path.relative(root, initialized.state)], { cwd: os.tmpdir(), encoding: 'utf8', stdio: 'pipe' });
  const value = JSON.parse(inspect());
  assert.deepEqual(value.output_directories, { artifacts: 'artifacts', reports: 'reports', previews: 'previews' });
  assert.equal(value.fields.artifact_layout_version, '1');
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1 }));
  assert.throws(inspect, /layouts disagree/);
  await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1, artifact_layout_version: 2, workflow: 'implement' }));
  assert.throws(inspect, /Unsupported/);
});
