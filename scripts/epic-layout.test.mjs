import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { createQualityFixture, qualityHld, qualityLld, qualityBacklog } from './test-support/epic-quality-fixture.mjs';
import { initLegacyEpicRun } from './test-support/legacy-epic.mjs';
import { initEpicRun, inspectEpicRun } from './epic-workflow.mjs';
import { applyBoundEpicEvent } from './test-support/bound-epic.mjs';
import { atomicWrite, artifactDirectory, writeSet } from './lib/artifacts.mjs';
import { generateArtifactPreviews } from './lib/artifact-preview.mjs';
import { writeSlices } from './slices.mjs';
import { writeAssessmentReport } from './repo-assessment.mjs';
import { captureEpicEvidence } from './epic-evidence.mjs';
import { readCostArchive } from './lib/cost-archive.mjs';

async function root(t) {
  const value = await mkdtemp(path.join(os.tmpdir(), 'epic-layout-'));
  t.after(() => rm(value, { recursive: true, force: true }));
  return value;
}
async function review(f) {
  const current = await f.show();
  const reference = `reports/miw-review-${current.state.quality_pending.binding}.md`;
  await artifactDirectory(f.directory, 'reports');
  await atomicWrite(path.join(f.directory, reference), '# Synthetic fixture review\n\nNo actual model review.\n');
  return f.apply({ type: 'quality-result', review_binding: current.state.quality_pending.binding, outcome: 'clean', inspector: 'fresh-neutral', reference });
}
async function assertLinks(directory, relative) {
  const body = await readFile(path.join(directory, relative), 'utf8');
  for (const match of body.matchAll(/\]\(<?([^\s)>]+)>?\)/g)) {
    const target = match[1].split('#')[0];
    if (!target || /^[a-z]+:/i.test(target)) continue;
    await readFile(path.resolve(directory, path.dirname(relative), decodeURIComponent(target)));
  }
  return body;
}

test('new Epic runs group complete deliverables, previews, revisions and session evidence', async t => {
  const f = await createQualityFixture(await root(t), { autonomy: 'autopilot', lld: 'include' });
  assert.equal((await f.show()).state.artifact_layout_version, 1);
  assert.equal((await f.show()).output_directories.reports, 'reports');
  const assessment = await writeAssessmentReport(f.root, { ticket: f.run, report_path: `make-it-work/${f.run}/reports/miw-repositories.md`, markdown: '# Repository scope\n\n## Assessment Evidence\n\nNo checkout available.\n' });
  assert.equal(path.relative(f.directory, assessment.file), 'reports/miw-repositories.md');
  const hld = qualityHld();
  hld.epic_reference = `[Requirement](${(await f.show()).state.epic.path})`;
  await f.apply({ type: 'architecture', input: hld });
  let result = await review(f);
  await f.apply({ type: 'architecture-ready' });
  const details = qualityLld();
  details.documents = [{ id: 'terms', kind: 'glossary', title: 'Export terms', content: 'CSV means comma-separated values.' }];
  await f.apply({ type: 'lld', complete: true, input: details });
  await review(f); await f.apply({ type: 'lld-ready' });
  const backlog = qualityBacklog();
  backlog.slices.push({ ...structuredClone(backlog.slices[0]), id: 'S-2', title: 'Filter own exports', hard: ['S-1'], reasons: { 'S-1': 'Requires the existing export behavior.' } });
  await f.apply({ type: 'slices', input: backlog });
  result = await review(f);
  assert.equal(result.state.status, 'Complete');
  const state = result.state;
  const artifacts = [state.epic, state.architecture, state.lld, ...state.lld_documents, state.overview];
  for (const item of artifacts) { assert.ok(item.path.startsWith('artifacts/')); await assertLinks(f.directory, item.path); }
  for (const slice of state.slices) { assert.ok(slice.artifact.path.startsWith('slices/')); await assertLinks(f.directory, slice.artifact.path); }
  assert.match(await readFile(path.join(f.directory, state.lld.path), 'utf8'), /\]\(<miw-epic-architecture.md>\)/);
  assert.ok(state.timing.path.startsWith('reports/'));
  assert.ok(state.quality_history.every(q => q.report.path.startsWith('reports/')));
  const dashboard = await readFile(path.join(f.directory, 'miw-dashboard.html'), 'utf8');
  assert.match(dashboard, /previews\/artifacts\/miw-slicing-summary.md.preview.html/);
  assert.ok(!(await readdir(path.join(f.directory, 'artifacts'))).some(name => name.endsWith('.html')));
  const snapshot = await captureEpicEvidence({ root: f.root, run: f.run, enabled: false });
  assert.ok(snapshot.archive.path.startsWith('reports/'));
  const archive = readCostArchive(await readFile(path.join(f.directory, snapshot.archive.path)));
  for (const item of [state.epic, state.architecture, state.lld, ...state.lld_documents, state.overview, state.slices[0].artifact, state.timing]) {
    assert.ok(archive.manifest.entries.some(e => e.source === item.path && e.status === 'captured'), item.path);
  }
  assert.ok(archive.manifest.entries.some(e => e.source === 'reports/miw-repositories.md' && e.status === 'captured'));
  assert.deepEqual((await readdir(f.directory)).sort(), ['artifacts', 'miw-dashboard.html', 'miw-run.json', 'miw-state.json', 'previews', 'reports', 'slices']);
  await f.apply({ type: 'revise', scope: 'slices', reason: 'Clarify the saved backlog.', reference: 'Synthetic fixture user request.' });
  await f.apply({ type: 'slices', input: backlog }); await review(f);
  result = await f.show();
  assert.match(result.state.overview.path, /artifacts\/.*-v2.md$/);
  assert.ok(result.state.slices.every(s => /slices\/.*-v2.md$/.test(s.artifact.path)));
  for (const item of [...artifacts, ...result.state.slices.map(s => s.artifact), result.state.overview]) await assertLinks(f.directory, item.path);
  assert.deepEqual(result.problems, []);
});

test('flat marked runs stay flat on resume and revision; standalone architecture has no layout marker', async t => {
  const workspace = await root(t);
  const f = await initLegacyEpicRun({ root: workspace, input: { title: 'Flat run', goal: 'Keep saved paths', architecture: 'skip', autonomy: 'autopilot', sources: [{ id: 'brief', reference: 'Fixture brief', available: true, content: 'Export orders.' }] } });
  let n = 0;
  const apply = event => applyBoundEpicEvent({ root: workspace, run: f.run, event: { id: `flat-${++n}`, ...event } });
  await apply({ type: 'intake' });
  const input = { version: 1, title: 'Flat run', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Export orders.' }] };
  await apply({ type: 'epic', input });
  await apply({ type: 'stop', reason: 'Resume test' }); await apply({ type: 'resume' });
  await apply({ type: 'revise', scope: 'epic', reason: 'New requirement', reference: 'Fixture request' });
  await apply({ type: 'epic', input });
  const shown = await inspectEpicRun({ root: workspace, run: f.run });
  assert.equal(shown.state.artifact_layout_version, undefined);
  assert.ok(!shown.state.epic.path.includes('/'));
  assert.ok(!(await readdir(f.directory)).includes('artifacts'));
  const architecture = await initEpicRun({ root: workspace, input: { title: 'Standalone', goal: 'Design', workflow: 'architecture' } });
  assert.equal(architecture.state.artifact_layout_version, undefined);
});

test('unknown layout versions fail explicitly', async t => {
  const workspace = await root(t);
  const f = await initEpicRun({ root: workspace, input: { title: 'Unknown', goal: 'Version check' } });
  f.state.artifact_layout_version = 99;
  await writeFile(path.join(f.directory, 'miw-state.json'), JSON.stringify(f.state));
  await assert.rejects(inspectEpicRun({ root: workspace, run: f.run }), /Unsupported Epic artifact layout/);
});

test('mirrored previews rebase links and images, preserve queries/fragments and separate duplicate basenames', async t => {
  const directory = await root(t);
  await mkdir(path.join(directory, 'artifacts')); await mkdir(path.join(directory, 'reports'));
  await writeFile(path.join(directory, 'artifacts', 'same name.md'), '# Document\n\n[Report](../reports/same%20name.md?q=1#findings)\n\n![Diagram](local%20image.svg)\n\n[Heading](#document)\n\n[Current](?view=source)\n\n[External](https://example.invalid/?a=1#b)');
  await writeFile(path.join(directory, 'reports', 'same name.md'), '# Findings');
  const html = await generateArtifactPreviews('<a href="artifacts/same%20name.md?q=1#document">Doc</a><a href="reports/same%20name.md">Report</a>', { dashboardPath: path.join(directory, 'dashboard.html'), previewDirectory: 'previews' });
  assert.match(html, /previews\/artifacts\/same%20name.md.preview.html\?q=1#document/);
  assert.match(html, /previews\/reports\/same%20name.md.preview.html/);
  const preview = await readFile(path.join(directory, 'previews/artifacts/same name.md.preview.html'), 'utf8');
  assert.match(preview, /href="..\/..\/reports\/same%20name.md\?q=1#findings"/);
  assert.match(preview, /src="..\/..\/artifacts\/local%20image.svg"/);
  assert.match(preview, /href="..\/..\/artifacts\/same%20name.md"/);
  assert.match(preview, /href="..\/..\/dashboard.html"/);
  assert.match(preview, /href="#document"/);
  assert.match(preview, /href="..\/..\/artifacts\/same%20name.md\?view=source"/);
  assert.match(preview, /href="https:\/\/example.invalid\/\?a=1#b"/);
});

test('grouped writes roll back on collisions and reject traversal and symlink destinations', async t => {
  const directory = await root(t);
  await mkdir(path.join(directory, 'slices'));
  // A slice collision after reserving the overview must remove that partial overview.
  const input = qualityBacklog(); input.slices[0].title = 'Own order export';
  await writeFile(path.join(directory, 'slices/S-1-own-order-export.md'), 'collision');
  const saved = await writeSlices(directory, input, { compact: true, grouped: true });
  assert.match(saved.overview, /-v2.md$/);
  assert.ok(!(await readdir(path.join(directory, 'artifacts'))).includes('slicing-summary.md'));
  await assert.rejects(writeSet(directory, 'unsafe', () => ({ '../outside.md': 'no' }), { nested: true }), /Unsafe artifact filename/);
  const outside = await root(t);
  await symlink(outside, path.join(directory, 'reports'));
  await assert.rejects(artifactDirectory(directory, 'reports'), /symlinks/);
  await assert.rejects(writeSet(directory, 'unsafe', () => ({ 'reports/file.md': 'no' }), { nested: true }), /symlinks/);
  await assert.rejects(generateArtifactPreviews('<a href="artifacts/slicing-summary-v2.md">Doc</a>', { dashboardPath: path.join(directory, 'dashboard.html'), previewDirectory: '../outside' }), /Unsafe artifact directory/);
});
