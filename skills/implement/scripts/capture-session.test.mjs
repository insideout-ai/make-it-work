import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { captureSession } from './capture-session.mjs';
import { feedbackAction, feedbackHold, feedbackStateHash } from './feedback-handoff.mjs';
import { finalizeFeedback } from './feedback-finalization.mjs';
import { readFeedbackProgress } from './feedback-progress.mjs';
import { parseState, generateDashboard } from './render-status.mjs';
import { computeCost } from './implementation-cost-core.mjs';
import { BUNDLED_PRICING } from '../../../scripts/lib/cost-pricing.mjs';
import { readCostArchive } from '../../../scripts/lib/cost-archive.mjs';

async function fixture(t, { stop = false, modern = false } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw capture '));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = path.join(root, 'make-it-work', 'DEMO');
  await mkdir(directory, { recursive: true });
  let source = await readFile(new URL('../../../evals/implement/feedback-clean/fixture/fixture-artifacts/DEMO-state.md', import.meta.url), 'utf8');
  if (modern) source = source.replace('ticket: DEMO', 'ticket: DEMO\nartifact_naming_version: 1');
  source = source.replace('status: In Progress', `status: ${stop ? 'Stopped' : 'Complete'}`).replace('phase: final-sync', `phase: ${stop ? 'review' : 'complete'}`);
  if (stop) source = source.replace(/^pause_reason:.*$/m, 'pause_reason: Review limit reached');
  source += `\n| 7 | 2026-01-01T10:06:00Z | final-sync | ${stop ? 'review' : 'complete'} | ${stop ? 'Review limit reached' : 'Complete'} |\n`;
  const statePath = path.join(directory, modern ? 'miw-DEMO-state.md' : 'DEMO-state.md');
  await writeFile(statePath, source);
  if (modern) await writeFile(path.join(directory, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1 }));
  const transcriptPath = path.join(root, 'session.jsonl');
  await writeFile(transcriptPath, JSON.stringify({ type: 'user', message: { content: 'The review took too long.' } }) + '\n');
  return { root, directory, statePath, source, transcriptPath, state: parseState(source, statePath) };
}

test('terminal capture saves a report-free ZIP with provenance, raw comments and run artifacts, then reuses it', async t => {
  const f = await fixture(t);
  await generateDashboard(f.statePath);
  const result = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  assert.equal(result.status, 'saved');
  assert.equal(result.kind, 'capture');
  const archive = readCostArchive(await readFile(result.archive.archivePath));
  assert.equal(archive.manifest.run.runId, f.state.fields.start_time);
  assert.equal(archive.manifest.run.stateHash, feedbackStateHash(f.state.fields, f.state.audit));
  assert.equal(archive.manifest.run.pluginVersion, '4.6.0');
  assert.match(archive.files.get('miw-main-transcript.jsonl').toString(), /review took too long/);
  assert.ok(archive.manifest.entries.some(e => e.role === 'artifact' && e.source === 'DEMO-state.md'));
  assert.ok(!archive.manifest.entries.some(e => e.role === 'report'));
  const receipt = await readFile(path.join(f.directory, 'feedback-finalized.json'), 'utf8');
  const repeated = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  assert.equal(repeated.reused, true);
  assert.equal(repeated.archive.archivePath, result.archive.archivePath);
  assert.equal(await readFile(path.join(f.directory, 'feedback-finalized.json'), 'utf8'), receipt);
  const saved = parseState(await readFile(f.statePath, 'utf8'), f.statePath);
  assert.deepEqual(saved.fields, f.state.fields);
  assert.equal((await readFeedbackProgress(f.statePath, saved)).captureOnly, true);
  const html = await readFile(await generateDashboard(f.statePath), 'utf8');
  assert.match(html, /Download transcripts ZIP/);
  assert.doesNotMatch(html, /Download feedback file|Session retrospective|Collecting session feedback/);
  assert.equal((await readdir(f.directory)).filter(n => n.endsWith('.zip')).length, 1);
  assert.ok(!(await readdir(f.directory)).includes('workflow-feedback.md'));
  assert.ok(!(await readdir(path.dirname(f.directory))).includes('implement-feedback.md'));
});

test('CLI and hook capture retry-limit runs without retrospective proof or report readback', async t => {
  const f = await fixture(t, { stop: true });
  const action = feedbackAction(f.statePath, f.state.fields).next_action;
  assert.equal(Object.keys(action.commands).join(), 'capture');
  const command = action.commands.capture.replace('<session-jsonl>', `'${f.transcriptPath}'`);
  const result = spawnSync(command, { shell: true, encoding: 'utf8', env: { ...process.env, MIW_ESTIMATE_COST: '0' } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).status, 'saved');
  assert.equal(await feedbackHold({ hook_event_name: 'Stop', transcript_path: f.transcriptPath }, f.statePath, f.state.fields, []), null);
  assert.equal(parseState(await readFile(f.statePath, 'utf8'), f.statePath).fields.status, 'Stopped');
});

test('hook captures once and does not hold completion, including missing transcript sources', async t => {
  const f = await fixture(t);
  const result = await feedbackHold({ hook_event_name: 'Stop' }, f.statePath, f.state.fields, []);
  assert.equal(result.decision, undefined);
  assert.match(result.systemMessage, /Session evidence capture settled/);
  const receipt = JSON.parse(await readFile(path.join(f.directory, 'feedback-finalized.json'), 'utf8'));
  assert.equal(receipt.archive.unavailableTranscripts, 1);
  assert.equal(await feedbackHold({ hook_event_name: 'Stop' }, f.statePath, f.state.fields, []), null);
});

test('pauses, user stops and setup failures do not capture', async t => {
  for (const replacement of [ ['Paused', 'review', 'Waiting for user'], ['Stopped', 'review', 'User stopped'], ['Stopped', 'context-check', 'Setup failed'] ]) {
    const f = await fixture(t);
    const source = f.source.replace('status: Complete', `status: ${replacement[0]}`).replace('phase: complete', `phase: ${replacement[1]}`).replace(/^pause_reason:.*$/m, `pause_reason: ${replacement[2]}`);
    await writeFile(f.statePath, source);
    assert.equal((await captureSession(f.statePath)).status, 'not-eligible');
    assert.ok(!(await readdir(f.directory)).some(n => n.endsWith('.zip')));
  }
});

test('a persisted legacy outcome is honored without backfilling or rewriting reports', async t => {
  const f = await fixture(t);
  await finalizeFeedback(f.statePath, { runId: f.state.fields.start_time, stateHash: feedbackStateHash(f.state.fields, f.state.audit), status: 'saved', kind: 'verified-report' });
  await writeFile(path.join(f.directory, 'workflow-feedback.md'), '# Historical feedback');
  const result = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  assert.equal(result.reused, true);
  assert.equal(result.kind, 'verified-report');
  assert.equal(await readFile(path.join(f.directory, 'workflow-feedback.md'), 'utf8'), '# Historical feedback');
  assert.ok(!(await readdir(f.directory)).some(n => n.endsWith('.zip')));
});

test('receipt persistence failure never blocks completion or starts repeated archives', async t => {
  const f = await fixture(t);
  await mkdir(path.join(f.directory, 'feedback-finalized.json'));
  const result = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  assert.equal(result.status, 'saved');
  assert.match(result.warning, /could not be persisted/);
  assert.equal((await captureSession(f.statePath)).reused, true);
  assert.equal(await feedbackHold({ hook_event_name: 'Stop' }, f.statePath, f.state.fields, []), null);
  const recovered = spawnSync(process.execPath, [path.resolve('skills/implement/scripts/capture-session.mjs'), '--state', f.statePath], { encoding: 'utf8' });
  assert.equal(recovered.status, 0, recovered.stderr);
  assert.equal(JSON.parse(recovered.stdout).reused, true);
  const progress = await readFeedbackProgress(f.statePath, parseState(await readFile(f.statePath, 'utf8'), f.statePath));
  assert.equal(progress.status, 'saved');
  assert.equal((await readdir(f.directory)).filter(n => n.endsWith('.zip')).length, 1);
});

test('archive failure settles unavailable and concurrent capture calls share one snapshot', async t => {
  const f = await fixture(t);
  // A symlink cannot stand in for the identified run directory.
  const { symlink } = await import('node:fs/promises');
  const bad = path.join(f.root, 'make-it-work', 'ALIAS');
  await symlink(f.directory, bad);
  const result = await captureSession(path.join(bad, 'DEMO-state.md'), { transcriptPath: f.transcriptPath });
  assert.equal(result.status, 'unavailable');
  const other = await fixture(t);
  const results = await Promise.all([captureSession(other.statePath), captureSession(other.statePath)]);
  assert.equal(results[0].archive.archivePath, results[1].archive.archivePath);
});

test('report-free archives remain priceable and mismatched run bindings are rejected', async t => {
  const f = await fixture(t);
  await writeFile(f.transcriptPath, [
    { type: 'user', timestamp: f.state.fields.start_time, message: { content: '/make-it-work:implement DEMO' } },
    { type: 'assistant', timestamp: '2026-01-01T10:01:00Z', message: { id: 'msg-1', model: 'claude-sonnet-4-6', usage: { input_tokens: 1000, output_tokens: 100 } } },
  ].map(JSON.stringify).join('\n'));
  const captured = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  const input = { archivePath: captured.archive.archivePath, runId: f.state.fields.start_time,
    stateHash: feedbackStateHash(f.state.fields, f.state.audit), ticket: 'DEMO', pricing: BUNDLED_PRICING };
  const result = await computeCost(input);
  assert.equal(result.status, 'partial');
  assert.ok(result.usd > 0);
  assert.equal((await computeCost({ ...input, stateHash: '0'.repeat(64) })).status, 'unavailable');
});

test('modern runs retain miw naming and capture only their direct MIW artifacts', async t => {
  const f = await fixture(t, { modern: true });
  await writeFile(path.join(f.directory, 'user-note.txt'), 'unrelated');
  await writeFile(path.join(f.directory, 'miw-review.md'), '# Retained review');
  const result = await captureSession(f.statePath, { transcriptPath: f.transcriptPath });
  assert.equal(result.status, 'saved');
  const archive = readCostArchive(await readFile(result.archive.archivePath));
  assert.ok(archive.manifest.entries.some(e => e.source === 'miw-DEMO-state.md' && e.status === 'captured'));
  assert.ok(archive.manifest.entries.some(e => e.source === 'miw-review.md' && e.status === 'captured'));
  assert.ok(!archive.manifest.entries.some(e => e.source === 'user-note.txt' && e.status === 'captured'));
  assert.ok((await readdir(f.directory)).includes('miw-feedback-finalized.json'));
});
