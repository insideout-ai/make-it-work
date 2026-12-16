import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { checkFeedback, inspectFeedback, inspectState, renderBlock, upsertBlock, writeFeedback, feedbackWriteReceipt } from './write-feedback.mjs';
import { noteCell } from './audit-notes.mjs';
import { createHash } from 'node:crypto';
import { parseState } from './render-status.mjs';
import { recordFeedbackArchive } from './feedback-progress.mjs';
import { readCostArchive } from '../../../scripts/lib/cost-archive.mjs';

function withoutFeedbackNotes(markdown) {
  return markdown.replace(/^\| \d+ \| [^\n]*\[audit-note: (?:activity|result); id: (?:feedback-(?:start|saved|unavailable|archive-saved|archive-unavailable)|cost-(?:start|result|finalization-unavailable)):[a-f0-9]{64}\] \|\n/gm, '');
}

const EVAL_ROOT = path.resolve(import.meta.dirname, '../../../evals/implement');
const SCRIPT_PATH = artifactJoin(import.meta.dirname, 'write-feedback.mjs');

async function fixture(name) {
  return readFile(artifactJoin(EVAL_ROOT, name, 'fixture/fixture-artifacts/DEMO-state.md'), 'utf8');
}

function finish(markdown, time = '2026-01-03T10:06:00Z') {
  const next = markdown.replace('status: In Progress', 'status: Complete')
    .replace('phase: final-sync', 'phase: complete');
  const count = [...next.matchAll(/^\| \d+ \|/gm)].length;
  return `${next.trimEnd()}\n| ${count + 1} | ${time} | final-sync | complete | Final context sync complete |\n`;
}

function diagnosis(summary) {
  return {
    events: summary.events.map((event) => ({
      ...event,
      trigger: 'An acceptance path was missed during planning',
      rootCause: 'planning gap',
      explanation: 'The approved requirement was not mapped to a step and test',
      earliestStage: 'plan-the-work',
      preventability: 'likely',
      owner: 'plan-the-work',
      improvement: 'Map every acceptance path to a step, test, or explicit no-change decision',
      confidence: 'high',
    })),
    recommendations: ['Map every acceptance path to a step and test'],
    clarifications: [],
    openQuestions: [],
  };
}

function guardrailState(markdown, { resolved = true, afterComplete = false } = {}) {
  const stop = noteCell({ kind: 'result', id: 'guardrail-stop:sample', text: 'Guardrail stop. A private-example expectation requires clarification.', reference: 'private-source' });
  const resolution = noteCell({ kind: 'result', id: 'guardrail-resolve:sample', text: 'Guardrail resolved with user guidance via chat. Confirmed private-example behavior.', reference: 'private-source' });
  const lines = markdown.split('\n');
  const insertAt = afterComplete ? lines.length : lines.findIndex(line => /^\| \d+ \| .*\| execute \| review \|/.test(line));
  assert.ok(insertAt >= 0);
  const phase = afterComplete ? 'complete' : 'execute';
  lines.splice(insertAt, 0, `| 0 | 2026-01-01T10:03:10Z | ${phase} | ${phase} | ${stop} |`, ...(resolved ? [`| 0 | 2026-01-01T10:03:20Z | ${phase} | ${phase} | ${resolution} |`] : []));
  let number = 0;
  return lines.map(line => /^\| \d+ \|/.test(line) ? line.replace(/^\| \d+ \|/, `| ${++number} |`) : line).join('\n');
}

function guardrailAnalysis(summary) {
  return { ...diagnosis(summary), guardrails: summary.guardrails.map(item => ({ row: item.row, resolutionRow: item.resolutionRow,
    trigger: 'An expected outcome required clarification', resolution: item.resolutionRow ? 'The user clarified the intended outcome' : 'Resolution was not recorded',
    lesson: 'No workflow change recommended', confidence: 'high' })) };
}

async function workspace(t, state) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'implement-feedback-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const directory = artifactJoin(root, 'make-it-work');
  const runDirectory = artifactJoin(directory, 'DEMO');
  await mkdir(runDirectory, { recursive: true });
  const statePath = artifactJoin(runDirectory, 'DEMO-state.md');
  await writeFile(statePath, state);
  return { directory, statePath, feedbackPath: artifactJoin(directory, 'implement-feedback.md') };
}

function sessionReview() {
  return {
    status: 'pending',
    context: ['Outcome: implementation complete', 'Conversation turns 1 through 4 reviewed; earlier context unavailable'],
    findings: [{
      id: 'F1', title: 'A supplied preference was requested again',
      expectedObserved: 'The user supplied a preference but was asked for it again',
      evidence: ['Conversation turn 2, user paraphrase: proceed with the supplied preference',
        'Conversation turn 4, assistant paraphrase: requested the preference again'],
      impact: 'An extra reply was needed; cause unknown',
      investigation: 'Proposed reproduction — not independently tested: supply a preference before starting',
      nextStep: 'Investigate reusing the recorded preference at the next stage',
      owner: 'implement', verification: 'Check that the same preference is not requested twice', confidence: 'medium',
    }],
    userInput: [], limitations: ['Client version unknown'],
  };
}

test('feedback opening preserves provisional input, evidence limits and proposed remedies', async () => {
  const summary = inspectState(finish(await fixture('feedback-clean')));
  const review = sessionReview();
  const opening = renderBlock(summary, null, review).split('### Run details')[0];
  assert.match(opening, /provisional; your input has not been received/);
  assert.ok(opening.includes(review.findings[0].impact));
  assert.ok(opening.includes(review.limitations[0]));
  assert.match(opening, /earlier context unavailable/);
  assert.match(opening, /have not been applied automatically/);
  assert.match(opening, /not been independently tested/);
  assert.match(opening, /reply is not required/);
  review.status = 'complete';
  review.userInput = ['User confirmed the observation'];
  const complete = renderBlock(summary, null, review).split('### Run details')[0];
  assert.doesNotMatch(complete, /provisional/);
  assert.match(complete, /includes your recorded input/);
  assert.match(complete, /None required/);
});

test('writer prepares a prefixed transcript ZIP and preserves it in compact receipts', async t => {
  const f = await workspace(t, finish(await fixture('feedback-clean')));
  const transcriptPath = path.join(path.dirname(f.statePath), 'source.jsonl');
  await writeFile(transcriptPath, '{"type":"user","message":{"content":"hello"}}\n');
  const result = await writeFeedback(f.statePath, { sessionReview: sessionReview(), transcriptPath });
  assert.equal(result.archive.status, 'saved');
  assert.match(path.basename(result.archive.archivePath), /^miw-session-debug-\d{8}T\d{9}Z-[a-f0-9]{12}\.zip$/);
  assert.equal(result.archive.capturedTranscripts, 1);
  const snapshot = readCostArchive(await readFile(result.archive.archivePath));
  const stateEntry = snapshot.manifest.entries.find(entry => entry.role === 'artifact' && entry.source === path.basename(f.statePath));
  assert.equal(stateEntry.status, 'captured');
  assert.ok(snapshot.files.get(stateEntry.name).toString().includes('status: Complete'));
  assert.ok(result.archive.capturedArtifacts > 0);
  assert.equal(result.archive.auditRecorded, true);
  assert.equal((await readFile(result.archive.archivePath)).readUInt32LE(0), 0x04034b50);
  assert.deepEqual(feedbackWriteReceipt(result, { compact: true }).archive, result.archive);
  const before = parseState(await readFile(f.statePath, 'utf8'));
  const note = before.audit.filter(row => row.note?.id.startsWith('feedback-archive-saved:'));
  assert.equal(note.length, 1);
  assert.ok(note[0].outcome.endsWith(`evidence: ${path.basename(result.archive.archivePath)}`));
  const again = await writeFeedback(f.statePath, { sessionReview: sessionReview(), transcriptPath });
  const after = parseState(await readFile(f.statePath, 'utf8'));
  assert.deepEqual(after.fields, before.fields);
  assert.equal(after.audit.filter(row => row.note?.id.startsWith('feedback-archive-saved:')).length, 2);
  assert.notEqual(again.archive.archivePath, result.archive.archivePath);
  assert.ok((await readFile(result.archive.archivePath)).length);
  assert.equal(again.stateHash, result.stateHash);
});

test('archive outcomes retain failures and recoveries without touching unrelated files', async t => {
  const f = await workspace(t, finish(await fixture('feedback-clean')));
  const target = path.join(path.dirname(f.statePath), 'private.txt'); await writeFile(target, 'private');
  const legacyArchive = path.join(path.dirname(f.statePath), 'miw-session-debug.zip');
  await symlink(target, legacyArchive);
  const unavailable = { status: 'unavailable', reason: 'EACCES' };
  const summary = inspectState(await readFile(f.statePath, 'utf8'));
  assert.equal((await recordFeedbackArchive(f.statePath, summary, unavailable)).auditRecorded, true);
  const result = await writeFeedback(f.statePath, { sessionReview: sessionReview() });
  assert.equal(result.feedbackReport, 'combined');
  assert.equal(result.archive.status, 'saved');
  assert.equal(result.archive.auditRecorded, true);
  assert.equal(await readFile(target, 'utf8'), 'private');
  assert.equal(await readFile(legacyArchive, 'utf8'), 'private');
  const notes = parseState(await readFile(f.statePath, 'utf8')).audit.filter(row => row.note?.id.startsWith('feedback-archive-'));
  assert.equal(notes.length, 2);
  assert.match(notes[0].outcome, /Local transcript ZIP unavailable/);
  assert.match(notes[1].outcome, /Local transcript ZIP saved/);
  await recordFeedbackArchive(f.statePath, summary, unavailable);
  await writeFeedback(f.statePath, { sessionReview: sessionReview() });
  const later = parseState(await readFile(f.statePath, 'utf8')).audit.filter(row => row.note?.id.startsWith('feedback-archive-'));
  assert.equal(later.length, 4, 'each changed outcome is retained, including a second recovery');
});

test('audit logging failure preserves the saved ZIP result and reports the missing audit note', async () => {
  const archive = { status: 'saved', archivePath: '/fixture/miw-session-debug.zip' };
  const result = await recordFeedbackArchive('/missing-workflow-state.md', { stateHash: 'abc' }, archive);
  assert.equal(result.status, 'saved');
  assert.equal(result.archivePath, archive.archivePath);
  assert.equal(result.auditRecorded, false);
  assert.match(result.auditWarning, /could not be added/);
});

test('conversation friction on a zero-retry run shares captured provenance and updates both reports with only informational state notes', async (t) => {
  const state = finish(await fixture('feedback-clean'));
  const f = await workspace(t, state);
  const review = sessionReview();
  review.pluginVersion = '99.0.0'; // Model input cannot replace captured provenance.
  const first = await writeFeedback(f.statePath, { sessionReview: review });
  const original = await readFile(f.feedbackPath, 'utf8');
  assert.match(original, /Plugin version: 4\.6\.0/);
  assert.doesNotMatch(original, /99\.0\.0/);
  assert.match(original, /Fix rounds: 0/);
  assert.match(original, /F1 — A supplied preference/);
  assert.match(original, /Conversation turn 2/);
  assert.match(original, /Suggested next step: Investigate reusing/);
  assert.match(original, /Suggested owner: implement/);
  assert.match(original, /Proposed verification — not independently tested: Check that/);
  assert.match(original, /Provisional — user input pending/);
  assert.doesNotMatch(original, /Extra-round analysis/);
  await writeFeedback(f.statePath, { sessionReview: review });
  assert.equal(await readFile(f.feedbackPath, 'utf8'), original);
  review.status = 'complete';
  review.findings = [];
  review.userInput = ['User correction: the second question concerned a different preference; F1 withdrawn'];
  await writeFeedback(f.statePath, { sessionReview: review });
  const updated = await readFile(f.feedbackPath, 'utf8');
  assert.equal((updated.match(/<!-- run:/g) ?? []).length, 1);
  assert.match(updated, /No supported workflow problems found/);
  assert.match(updated, /F1 withdrawn/);
  assert.doesNotMatch(updated, /Provisional|F1 —/);
  assert.equal(await readFile(first.sessionOutputPath, 'utf8'), updated);
  assert.equal(withoutFeedbackNotes(await readFile(f.statePath, 'utf8')), state);
});

test('combined review coexists with required artifact analysis and keeps legacy provenance unknown', async (t) => {
  const state = finish(await fixture('feedback-nonminimal')).replace(/^plugin_version: .*\n/m, '');
  const f = await workspace(t, state);
  const summary = inspectState(state);
  await assert.rejects(writeFeedback(f.statePath, { sessionReview: sessionReview() }), /Analysis must be/);
  const review = { ...sessionReview(), status: 'skipped', findings: [] };
  const result = await writeFeedback(f.statePath, { analysis: diagnosis(summary), sessionReview: review });
  const output = await readFile(result.sessionOutputPath, 'utf8');
  assert.match(output, /Plugin version: not captured \(legacy run\)/);
  assert.match(output, /Extra-round analysis/);
  assert.match(output, /User declined additional input/);
  assert.equal(withoutFeedbackNotes(await readFile(f.statePath, 'utf8')), state);
});

test('combined save derives sanitized collection notes even when model findings are empty, without extra writes or rounds', async t => {
  const state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const f = await workspace(t, state), transcriptPath = artifactJoin(f.directory, 'runtime.jsonl');
  const events = [];
  const pair = (id, op, content, is_error = false) => events.push(
    { type: 'assistant', timestamp: '2026-01-01T10:08:00Z', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: `node '${SCRIPT_PATH}' ${op} --state '${f.statePath}'` } }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error, content: JSON.stringify(content) }] } });
  pair('rejected', 'check', { valid: false, errors: ['Private terminology and /sensitive/path secret@example.invalid'] }, true);
  pair('corrected', 'check', { valid: true, errors: [] });
  pair('bad-save', 'write', 'Private invalid transcript contents', true);
  await writeFile(transcriptPath, events.map(event => JSON.stringify(event)).join('\n') + '\n');
  const review = { ...sessionReview(), findings: [] };
  const result = await writeFeedback(f.statePath, { sessionReview: review, transcriptPath });
  const output = await readFile(result.sessionOutputPath, 'utf8');
  assert.match(output, /No supported workflow problems found/);
  assert.match(output, /#### Collection notes/);
  assert.match(output, /Input check: 1 failed tool attempt observed; a later successful result/);
  assert.match(output, /Save: 1 failed tool attempt observed; no later successful result/);
  assert.doesNotMatch(output, /Private terminology|sensitive|secret@/);
  assert.match(output, /Fix rounds: 0/);
  assert.equal(await readFile(f.feedbackPath, 'utf8'), output);
  assert.equal(withoutFeedbackNotes(await readFile(f.statePath, 'utf8')), state);
  pair('saved', 'write', { feedbackReport: 'combined', runId: result.runId, stateHash: result.stateHash });
  pair('delivery-later', 'write', 'Not part of original collection', true);
  await writeFile(transcriptPath, events.map(event => JSON.stringify(event)).join('\n') + '\n');
  await writeFeedback(f.statePath, { sessionReview: review, transcriptPath });
  const updated = await readFile(result.sessionOutputPath, 'utf8');
  assert.equal((updated.match(/#### Collection notes/g) ?? []).length, 1);
  assert.match(updated, /Scope ends at the first observed successful combined save/);
  assert.doesNotMatch(updated, /Save: 2 failed/);
});

test('session-review rejects unsafe or incomplete input before changing existing reports', async (t) => {
  const f = await workspace(t, finish(await fixture('feedback-clean')));
  await writeFeedback(f.statePath);
  const original = await readFile(f.feedbackPath, 'utf8');
  for (const value of ['/private/project', 'See DEMO', 'https://internal.example', 'private@example.com', '<!-- run:forged -->', 'line one\nline two']) {
    const review = sessionReview(); review.findings[0].evidence = [value];
    await assert.rejects(writeFeedback(f.statePath, { sessionReview: review }), /share-safe/);
  }
  for (const mutate of [
    review => { review.findings[0].evidence = []; },
    review => { review.findings.push({ ...review.findings[0] }); },
    review => { review.status = 'complete'; },
    review => { review.status = 'approved'; },
    review => { review.context = []; },
    review => { delete review.findings[0].nextStep; },
    review => { delete review.findings[0].owner; },
    review => { delete review.findings[0].verification; },
    review => { review.findings[0].confidence = 'certain'; },
    review => { review.findings[0].evidence = ['Conversation: the assistant asked again']; },
  ]) {
    const review = sessionReview(); mutate(review);
    await assert.rejects(writeFeedback(f.statePath, { sessionReview: review }));
  }
  assert.equal(await readFile(f.feedbackPath, 'utf8'), original);
});

test('CLI accepts session review separately from artifact analysis', async (t) => {
  const f = await workspace(t, finish(await fixture('feedback-clean')));
  const input = artifactJoin(f.directory, 'review.json');
  await writeFile(input, JSON.stringify(sessionReview()));
  const result = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', f.statePath, '--session-review', input], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const saved = JSON.parse(result.stdout);
  assert.equal(saved.pluginVersion, '4.6.0');
  assert.match(await readFile(saved.sessionOutputPath, 'utf8'), /A supplied preference/);
  const body = await readFile(saved.sessionOutputPath, 'utf8');
  const compact = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', f.statePath, '--session-review', input, '--compact'], { encoding: 'utf8' });
  assert.equal(compact.status, 0, compact.stderr);
  const receipt = JSON.parse(compact.stdout);
  assert.equal(receipt.feedbackReport, 'combined'); assert.deepEqual(receipt.readback, saved.readback);
  assert.equal(receipt.runId, saved.runId); assert.equal(receipt.stateHash, saved.stateHash);
  assert.equal(await readFile(saved.sessionOutputPath, 'utf8'), body);
  const rejected = spawnSync(process.execPath, [SCRIPT_PATH, 'inspect', '--state', f.statePath, '--session-review', input], { encoding: 'utf8' });
  assert.equal(rejected.status, 1);
  const missing = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', f.statePath, '--session-review'], { encoding: 'utf8' });
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /requires a JSON path/);
});

test('minimal run is counted from Audit log and written without analysis', async (t) => {
  const state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const { statePath, feedbackPath } = await workspace(t, state);
  const summary = inspectState(state);
  assert.deepEqual([summary.minimal, summary.fixRounds, summary.replans, summary.reviewCycles], [true, 0, 0, 1]);
  await writeFeedback(statePath);
  const feedback = await readFile(feedbackPath, 'utf8');
  assert.match(feedback, /Reporter: Anonymous/);
  assert.match(feedback, /Plugin version: 4\.6\.0/);
  assert.match(feedback, /- Minimal path: Yes/);
  assert.match(feedback, /- Review cycles: 1/);
  assert.doesNotMatch(feedback, /Extra-round analysis|DEMO/);
});

test('input check reports independent errors together without changing existing reports', async (t) => {
  const f = await workspace(t, finish(await fixture('feedback-nonminimal')));
  const summary = await inspectFeedback(f.statePath);
  const analysis = { ...diagnosis(summary), version: 2 };
  await writeFeedback(f.statePath, { analysis: diagnosis(summary) });
  const before = await readFile(f.feedbackPath, 'utf8');
  delete analysis.recommendations; delete analysis.clarifications;
  const session = { ...sessionReview(), version: 2 }; session.findings[0].evidence = ['The assistant asked again'];
  const result = await checkFeedback(f.statePath, { analysis, sessionReview: session });
  assert.equal(result.valid, false);
  assert.ok(result.errors.some(error => error.includes('recommendations')));
  assert.ok(result.errors.some(error => error.includes('clarifications')));
  assert.ok(result.errors.some(error => error.includes('basis.requirement')));
  assert.ok(result.errors.some(error => error.includes('numbered source locator')));
  const analysisPath = artifactJoin(f.directory, 'analysis-input.json'), sessionPath = artifactJoin(f.directory, 'session-input.json');
  await writeFile(analysisPath, JSON.stringify(analysis)); await writeFile(sessionPath, JSON.stringify(session));
  const cli = spawnSync(process.execPath, [SCRIPT_PATH, 'check', '--state', f.statePath, '--analysis', analysisPath, '--session-review', sessionPath], { encoding: 'utf8' });
  assert.equal(cli.status, 1, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), result);
  await assert.rejects(writeFeedback(f.statePath, { analysis, sessionReview: session }), /recommendations/);
  assert.equal(await readFile(f.feedbackPath, 'utf8'), before);
  analysis.recommendations = ['Map every acceptance path to a step and test']; analysis.clarifications = [];
  for (const event of analysis.events) event.basis = {
    requirement: 'Spec source, row 2: the behavior was explicitly required',
    knownEvidence: 'Plan source, row 4: the accepted behavior was available during planning',
    observedAction: 'Plan source, row 8: the behavior was omitted from the steps',
    attribution: 'Planning omission is primary; earlier requirement ambiguity was not established',
  };
  session.findings = [];
  assert.deepEqual(await checkFeedback(f.statePath, { analysis, sessionReview: session }), { valid: true, errors: [] });
  assert.equal(await readFile(f.feedbackPath, 'utf8'), before);
  await writeFeedback(f.statePath, { analysis, sessionReview: session });
  assert.match(await readFile(f.feedbackPath, 'utf8'), /Primary versus contributing causes/);
});

test('a resolved guardrail receives neutral analysis while preserving a minimal execution path and zero extra rounds', async (t) => {
  const state = guardrailState(finish(await fixture('feedback-clean')));
  const summary = inspectState(state);
  assert.equal(summary.minimal, true);
  assert.equal(summary.analysisRequired, true);
  assert.equal(summary.fixRounds, 0); assert.equal(summary.replans, 0);
  assert.deepEqual(summary.events, []);
  assert.equal(summary.guardrails.length, 1);
  assert.equal(summary.guardrails[0].source, 'user'); assert.equal(summary.guardrails[0].via, 'chat');
  assert.throws(() => renderBlock(summary), /Analysis must be a JSON object/);
  const f = await workspace(t, state);
  const analysis = guardrailAnalysis(summary);
  const first = await writeFeedback(f.statePath, { analysis });
  const original = await readFile(f.feedbackPath, 'utf8');
  await writeFeedback(f.statePath, { analysis });
  assert.equal(await readFile(f.feedbackPath, 'utf8'), original);
  assert.match(original, /Minimal path: Yes/);
  assert.match(original, /Guardrail interventions: 1/);
  assert.match(original, /Decision source: user via chat/);
  assert.match(original, /No workflow change recommended/);
  assert.doesNotMatch(original, /Extra-round analysis|private-example|private-source/);
  assert.equal(await readFile(first.sessionOutputPath, 'utf8'), original);
  assert.equal(withoutFeedbackNotes(await readFile(f.statePath, 'utf8')), state);
});

test('guardrail analysis matches actual stop/resolution rows and enforces share-safe paraphrases', async () => {
  const summary = inspectState(guardrailState(finish(await fixture('feedback-clean'))));
  const analysis = guardrailAnalysis(summary);
  assert.throws(() => renderBlock(summary, { ...analysis, guardrails: [] }), /each recorded guardrail/);
  const wrong = structuredClone(analysis); wrong.guardrails[0].resolutionRow += 1;
  assert.throws(() => renderBlock(summary, wrong), /audit rows/);
  const raw = structuredClone(analysis); raw.guardrails[0].trigger = 'The private-example requirement needed clarification';
  assert.throws(() => renderBlock(summary, raw), /project terminology/);
  const unresolved = inspectState(guardrailState(finish(await fixture('feedback-clean')), { resolved: false }));
  assert.equal(unresolved.guardrails[0].resolutionRow, null);
  assert.equal(unresolved.guardrails[0].source, 'unavailable');
  assert.match(renderBlock(unresolved, guardrailAnalysis(unresolved)), /Resolution was not recorded/);
});

test('guardrails coexist with extra rounds without becoming fixes, and post-completion notes are excluded', async () => {
  const extra = inspectState(guardrailState(finish(await fixture('feedback-nonminimal'))));
  const original = inspectState(finish(await fixture('feedback-nonminimal')));
  assert.equal(extra.fixRounds, original.fixRounds); assert.equal(extra.replans, original.replans);
  assert.equal(extra.events.length, original.events.length);
  assert.equal(extra.guardrails.length, 1);
  assert.match(renderBlock(extra, guardrailAnalysis(extra)), /Extra-round analysis/);
  const late = inspectState(guardrailState(finish(await fixture('feedback-clean')), { afterComplete: true }));
  assert.deepEqual(late.guardrails, []);
  assert.equal(late.analysisRequired, false);
});

test('non-minimal run counts reset cycles from history and formats structured diagnosis', async (t) => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z');
  const { statePath, feedbackPath } = await workspace(t, state);
  const summary = inspectState(state);
  assert.deepEqual([summary.minimal, summary.fixRounds, summary.replans, summary.reviewCycles], [false, 1, 1, 3]);
  assert.deepEqual(summary.events, [{ kind: 'Fix', row: 6 }, { kind: 'Replan', row: 10 }]);
  await writeFeedback(statePath, { analysis: diagnosis(summary) });
  const feedback = await readFile(feedbackPath, 'utf8');
  assert.match(feedback, /#### Event 1 — Fix/);
  assert.match(feedback, /#### Event 2 — Replan/);
  assert.match(feedback, /- Root cause: planning gap/);
  assert.match(feedback, /### Open questions\n\n- None/);
});

test('feedback preserves the plugin version captured by the run', () => {
  const state = inspectState(finish('```\nticket: DEMO\nstatus: In Progress\nphase: final-sync\nstart_time: 2026-01-01T10:00:00Z\nplugin_version: 4.6.0\npause_reason: none\n```\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | start | final-sync | Started |'));
  assert.equal(state.pluginVersion, '4.6.0');
  assert.match(renderBlock(state), /Plugin version: 4\.6\.0/);
  assert.throws(() => inspectState(finish('```\nticket: DEMO\nstatus: In Progress\nphase: final-sync\nstart_time: 2026-01-01T10:00:00Z\nplugin_version: latest\npause_reason: none\n```\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | start | final-sync | Started |')), /plugin_version/);
});

test('same run replaces only its block and preserves user text and other runs', async (t) => {
  const state = finish(await fixture('feedback-idempotent'));
  const { statePath, feedbackPath } = await workspace(t, state);
  const original = await readFile(artifactJoin(EVAL_ROOT, 'feedback-idempotent/fixture/fixture-artifacts/implement-feedback.md'), 'utf8');
  await writeFile(feedbackPath, original);
  await writeFeedback(statePath);
  const once = await readFile(feedbackPath, 'utf8');
  await writeFeedback(statePath);
  assert.equal(await readFile(feedbackPath, 'utf8'), once);
  assert.match(once, /User note: keep this sentence/);
  assert.match(once, /<!-- run:2025-12-01T09:00:00Z -->/);
  assert.doesNotMatch(once, /stale placeholder/);
  assert.equal((once.match(/<!-- run:2026-01-03T10:00:00Z -->/g) ?? []).length, 1);
});

test('session export contains only current run and refreshes after clarification', async (t) => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z');
  const { statePath, feedbackPath } = await workspace(t, state);
  const older = await readFile(artifactJoin(EVAL_ROOT, 'feedback-idempotent/fixture/fixture-artifacts/implement-feedback.md'), 'utf8');
  await writeFile(feedbackPath, older);
  const analysis = diagnosis(inspectState(state));
  const result = await writeFeedback(statePath, { analysis });
  assert.equal(result.sessionOutputPath, artifactJoin(path.dirname(statePath), 'workflow-feedback.md'));
  const exported = await readFile(result.sessionOutputPath, 'utf8');
  assert.match(exported, /Reporter: Anonymous/);
  assert.match(exported, /Map every acceptance path/);
  assert.doesNotMatch(exported, /2025-12-01|User note|DEMO/);
  assert.equal((exported.match(/<!-- run:/g) ?? []).length, 1);
  analysis.clarifications.push({ question: 'Was the requirement available?', answer: 'It was available before planning' });
  await writeFeedback(statePath, { analysis });
  assert.match(await readFile(result.sessionOutputPath, 'utf8'), /It was available before planning/);
  assert.match(await readFile(feedbackPath, 'utf8'), /User note: keep this sentence/);
  assert.equal(withoutFeedbackNotes(await readFile(statePath, 'utf8')), state);
  assert.equal((await readdir(path.dirname(statePath))).some((name) => name.endsWith('.tmp')), false);
});

test('session export refuses a symlink without changing its target or cumulative feedback', async (t) => {
  const { statePath, feedbackPath } = await workspace(t, finish(await fixture('feedback-clean')));
  const target = artifactJoin(path.dirname(feedbackPath), 'private-note.md');
  await writeFile(target, 'Keep this private');
  await writeFile(feedbackPath, 'Existing feedback');
  await symlink(target, artifactJoin(path.dirname(statePath), 'workflow-feedback.md'));
  await assert.rejects(writeFeedback(statePath), /Session feedback path must be a regular file/);
  assert.equal(await readFile(target, 'utf8'), 'Keep this private');
  assert.equal(await readFile(feedbackPath, 'utf8'), 'Existing feedback');
});

test('malformed markers are preserved and reported while appending a new block', async () => {
  const state = inspectState(finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z'));
  const original = `User note\n\n<!-- run:${state.runId} -->\nold text\n`;
  const result = upsertBlock(original, state, renderBlock(state));
  assert.match(result.warning, /Malformed/);
  assert.ok(result.text.startsWith(original));
  assert.equal((result.text.match(new RegExp(`<!-- run:${state.runId} -->`, 'g')) ?? []).length, 2);
  const rerun = upsertBlock(result.text, state, renderBlock(state));
  assert.equal(rerun.text, result.text);
  assert.match(rerun.warning, /Preserved malformed/);
});

test('ineligible stop and missing run ID cannot write', async (t) => {
  const complete = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const stopped = complete.replace('status: Complete', 'status: Stopped')
    .replace('phase: complete', 'phase: review')
    .replace('| final-sync | complete | Final context sync complete |', '| review | review | User stopped |');
  const { directory, statePath } = await workspace(t, stopped);
  await assert.rejects(writeFeedback(statePath), /explicitly confirmed/);
  await assert.rejects(writeFeedback(statePath, { limitStop: true }), /limit\/cap\/exhausted evidence/);
  await writeFile(statePath, complete.replace('start_time: 2026-01-01T10:00:00Z', 'start_time: none'));
  await assert.rejects(writeFeedback(statePath), /start_time/);
  assert.deepEqual(await readdir(directory), ['DEMO']);
});

test('analysis mismatch and unsafe text fail without touching existing feedback', async (t) => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z');
  const { statePath, feedbackPath } = await workspace(t, state);
  await writeFile(feedbackPath, 'User-owned text\n');
  const summary = inspectState(state);
  const analysis = diagnosis(summary);
  analysis.events[0].row = 7;
  await assert.rejects(writeFeedback(statePath, { analysis }), /must match/);
  analysis.events[0].row = 6;
  analysis.events[0].trigger = 'See make-it-work/DEMO/DEMO-spec.md';
  await assert.rejects(writeFeedback(statePath, { analysis }), /share-safe/);
  assert.equal(await readFile(feedbackPath, 'utf8'), 'User-owned text\n');
});

test('source-specific Audit terms must be paraphrased before feedback is written', async (t) => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z');
  const { statePath, feedbackPath } = await workspace(t, state);
  const summary = inspectState(state);
  assert.ok(summary.sourceCompounds.includes('denied-role'));
  const analysis = diagnosis(summary);
  analysis.events[0].trigger = 'The denied-role outcome was omitted from the plan';
  await assert.rejects(writeFeedback(statePath, { analysis }), /paraphrase.*share-safe/);
  await assert.rejects(readFile(feedbackPath, 'utf8'), { code: 'ENOENT' });

  analysis.events[0].trigger = 'A required rejection outcome was omitted from the plan';
  await writeFeedback(statePath, { analysis });
  const feedback = await readFile(feedbackPath, 'utf8');
  assert.match(feedback, /required rejection outcome/);
  assert.doesNotMatch(feedback, /denied-role/);
});

test('workflow skill names in Audit prose remain valid feedback terms', async (t) => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z')
    .replace('Initial execution and gate passed', 'Initial run-regression gate passed; execution-mode subagent-driven; waive-manual-verification via waive-manual; accept-workspace and manual-walkthrough');
  const { statePath, feedbackPath } = await workspace(t, state);
  const summary = inspectState(state);
  for (const term of ['run-regression', 'execution-mode', 'subagent-driven', 'waive-manual-verification', 'waive-manual', 'accept-workspace', 'manual-walkthrough']) assert.ok(!summary.sourceCompounds.includes(term));
  const analysis = diagnosis(summary);
  analysis.recommendations = ['Have run-regression verify coverage after the plan is approved; use execution-mode and waive-manual-verification through their supported routes'];
  await writeFeedback(statePath, { analysis });
  assert.match(await readFile(feedbackPath, 'utf8'), /run-regression verify coverage/);
});

test('WF-007: exact public vocabulary is saved without paraphrasing', async t => {
  const terms = ['pending-input', 'approval-time', 'cycle-3', 'future-dated', 'full-suite', 'fix-round', 'workflow-event',
    'not-run', 'self-review', 'per-step', 'make-it-work', 'read-only', 'pre-existing', 'display-only', 'test-map'];
  for (const term of terms) {
    const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z')
      .replace('Initial execution and gate passed', `Initial execution and gate passed; ${term}`);
    const summary = inspectState(state);
    assert.ok(!summary.sourceCompounds.includes(term), term);
    const analysis = diagnosis(summary);
    analysis.recommendations = [`Inspect the ${term} behavior before choosing a change`];
    const f = await workspace(t, state);
    const saved = await writeFeedback(f.statePath, { analysis });
    assert.ok((await readFile(f.feedbackPath, 'utf8')).includes(analysis.recommendations[0]), term);
    assert.equal(await readFile(saved.sessionOutputPath, 'utf8'), await readFile(f.feedbackPath, 'utf8'));
    analysis.recommendations = [`Inspect ${term.toUpperCase()} behavior before choosing a change`];
    assert.ok(renderBlock(summary, analysis).includes(analysis.recommendations[0]), term);
  }
});

test('WF-007: new public literals preserve compound privacy, ticket checks and saved reports', async t => {
  const terms = ['not-run', 'self-review', 'per-step', 'make-it-work', 'read-only', 'pre-existing', 'display-only', 'test-map'];
  const mixed = value => value.replace(/[a-z]/g, (letter, index) => index % 2 ? letter.toUpperCase() : letter);
  const compounds = terms.flatMap(term => [`customer-${term}`, `${term}-customer`]);
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z')
    .replace('Initial execution and gate passed', `Initial execution and gate passed; ${[...terms, ...compounds].map(mixed).join(' ')}`);
  const summary = inspectState(state);
  for (const term of terms) assert.ok(!summary.sourceCompounds.includes(term), term);
  for (const term of compounds) assert.ok(summary.sourceCompounds.includes(term), term);
  const analysis = diagnosis(summary);
  analysis.recommendations = [`Inspect ${terms.map(mixed).join(' and ')} behavior`];
  const f = await workspace(t, state);
  const saved = await writeFeedback(f.statePath, { analysis });
  const before = await readFile(f.feedbackPath, 'utf8');
  assert.ok(before.includes(analysis.recommendations[0]));
  for (const compound of compounds) {
    analysis.recommendations = [`Inspect ${mixed(compound)} behavior`];
    await assert.rejects(writeFeedback(f.statePath, { analysis }), /share-safe|project terminology/, compound);
    assert.equal(await readFile(f.feedbackPath, 'utf8'), before);
    assert.equal(await readFile(saved.sessionOutputPath, 'utf8'), before);
  }
  for (const term of terms) {
    const ticketSummary = inspectState(state.replace(/^ticket: DEMO$/m, `ticket: ${term}`));
    const ticketAnalysis = diagnosis(ticketSummary);
    ticketAnalysis.recommendations = [`Inspect ${mixed(term)} behavior`];
    assert.throws(() => renderBlock(ticketSummary, ticketAnalysis), /ticket ID/, term);
  }
});

test('public vocabulary exceptions retain private compounds and reject unsafe mixed feedback without replacing saved reports', async t => {
  const privateTerms = ['customer-payroll-window', 'pending-input-customer', 'customer-full-suite', 'cycle-3-secret', 'sk-private-test-credential', 'future-dated-client'];
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z')
    .replace('Initial execution and gate passed', `Initial execution and gate passed; pending-input full-suite cycle-3 ${privateTerms.join(' ')}`);
  const summary = inspectState(state);
  for (const term of privateTerms) assert.ok(summary.sourceCompounds.includes(term), term);
  const analysis = diagnosis(summary);
  analysis.recommendations = ['Inspect pending-input and full-suite behavior before choosing a change'];
  const f = await workspace(t, state);
  const saved = await writeFeedback(f.statePath, { analysis });
  const before = await readFile(f.feedbackPath, 'utf8');
  const privateValues = [...privateTerms, '/private/full-suite/secrets.json',
    'https://user:password@internal.example/pending-input', 'owner@example.test', 'DEMO'];
  for (const value of privateValues) {
    analysis.recommendations = [`Inspect pending-input with ${value}`];
    await assert.rejects(writeFeedback(f.statePath, { analysis }), /share-safe|project terminology/, value);
    assert.equal(await readFile(f.feedbackPath, 'utf8'), before);
    assert.equal(await readFile(saved.sessionOutputPath, 'utf8'), before);
  }
});

test('an allowlisted workflow term still cannot expose the current ticket ID', async () => {
  const state = finish(await fixture('feedback-nonminimal'), '2026-01-02T10:13:00Z')
    .replace(/^ticket: DEMO$/m, 'ticket: pending-input');
  const summary = inspectState(state);
  const analysis = diagnosis(summary);
  analysis.recommendations = ['Inspect pending-input behavior'];
  assert.throws(() => renderBlock(summary, analysis), /ticket ID/);
});

test('explicit limit stop is accepted with matching terminal evidence', async (t) => {
  let state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  state = state.replace('status: Complete', 'status: Stopped').replace('phase: complete', 'phase: review')
    .replace('pause_reason: none', 'pause_reason: review limit exhausted')
    .replace('| final-sync | complete | Final context sync complete |', '| review | review | Review limit reached |');
  const { statePath, feedbackPath } = await workspace(t, state);
  await writeFeedback(statePath, { limitStop: true });
  assert.match(await readFile(feedbackPath, 'utf8'), /Outcome: Stopped — loop limit/);
});

test('CLI inspect records collection and CLI write emits the summary', async (t) => {
  const state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const { directory, statePath, feedbackPath } = await workspace(t, state);
  const inspect = spawnSync(process.execPath, [SCRIPT_PATH, 'inspect', '--state', statePath], { encoding: 'utf8' });
  assert.equal(inspect.status, 0, inspect.stderr);
  assert.equal(JSON.parse(inspect.stdout).minimal, true);
  assert.deepEqual(await readdir(directory), ['DEMO']);
  const write = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', statePath], { encoding: 'utf8' });
  assert.equal(write.status, 0, write.stderr);
  assert.equal(JSON.parse(write.stdout).outputPath, feedbackPath);
  assert.match(await readFile(feedbackPath, 'utf8'), /Minimal path: Yes/);
  assert.equal(JSON.parse(write.stdout).compact, undefined, 'default output retains compatibility');
  const before = await readFile(feedbackPath, 'utf8'), savedState = await readFile(statePath, 'utf8');
  const compact = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', statePath, '--compact'], { encoding: 'utf8' });
  assert.equal(compact.status, 0, compact.stderr);
  const receipt = JSON.parse(compact.stdout);
  assert.equal(receipt.compact, true); assert.equal(receipt.outputPath, feedbackPath);
  assert.equal(receipt.stateHash, JSON.parse(write.stdout).stateHash);
  assert.equal(receipt.hookAnalysis, undefined); assert.equal(receipt.omitted_detail_counts.hookAnalysis, 0);
  assert.equal(await readFile(feedbackPath, 'utf8'), before);
  assert.equal(withoutFeedbackNotes(await readFile(statePath, 'utf8')), withoutFeedbackNotes(savedState));
  assert.notEqual(receipt.archive.archivePath, JSON.parse(write.stdout).archive.archivePath);
});

function adaptiveState(rows, { status = 'Complete', phase = 'complete', mode = 'lightweight', risk = 'low', source = 'assessed', escalations = 0, pause = 'none' } = {}) {
  const fields = `ticket: DEMO\nstatus: ${status}\nphase: ${phase}\nstart_time: 2026-02-01T10:00:00Z\nplugin_version: 4.19.0\npause_reason: ${pause}\n` +
    `adaptive_version: 1\nrisk: ${risk}\nmode: ${mode}\nmode_source: ${source}\nrisk_rationale: Small isolated change\nescalations: ${escalations}\nimplementation_report: none`;
  const table = rows.map(([from, to, outcome], index) =>
    `| ${index + 1} | 2026-02-01T10:${String(index).padStart(2, '0')}:00Z | ${from} | ${to} | ${outcome} |`).join('\n');
  return `\`\`\`\n${fields}\n\`\`\`\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n${table}\n`;
}

test('adaptive Lightweight run adds Mode and Escalations lines and stays minimal when clean', () => {
  const summary = inspectState(adaptiveState([
    ['start', 'close-the-gaps', 'Started'], ['close-the-gaps', 'lightweight', 'Spec saved; low risk'],
    ['lightweight', 'review', 'Implemented'], ['review', 'final-sync', 'Review cycle 1 clean'],
    ['final-sync', 'complete', 'Final context sync complete'],
  ]));
  assert.deepEqual([summary.minimal, summary.fixRounds, summary.replans, summary.reviewCycles], [true, 0, 0, 1]);
  const block = renderBlock(summary);
  assert.match(block, /- Plugin version: 4\.19\.0\n- Mode: lightweight \(low risk, assessed\)\n- Escalations: 0\n- Stages skipped: plan, execute, regression gate\n- Elapsed: \d+h \d+m\n- Metric scope: [^\n]+\n- Outcome: Complete\n/);
});

test('Planned feedback records its route without claiming a prescribed TDD gate', () => {
  const summary = inspectState(adaptiveState([
    ['start', 'close-the-gaps', 'Started'], ['close-the-gaps', 'plan', 'Spec accepted'],
    ['plan', 'execute', 'Plan accepted'], ['execute', 'review', 'Harness-selected observations recorded'],
    ['review', 'final-sync', 'Review cycle 1 clean'], ['final-sync', 'complete', 'Context synced'],
  ], { mode: 'planned', risk: 'medium' }));
  const block = renderBlock(summary);
  assert.match(block, /Mode: planned \(medium risk, assessed\)/);
  assert.match(block, /Stages skipped: write-tests\n/);
  assert.equal(summary.minimal, true);
});

test('review to lightweight counts as Fix and an Escalation row is its own event, not a Replan', () => {
  const summary = inspectState(adaptiveState([
    ['start', 'close-the-gaps', 'Started'], ['close-the-gaps', 'lightweight', 'Spec saved; low risk'],
    ['lightweight', 'review', 'Implemented'], ['review', 'lightweight', 'Review cycle 1 fix required'],
    ['lightweight', 'review', 'Fixed'], ['review', 'plan', 'Escalation: repeat offender finding after fix'],
    ['plan', 'execute', 'Plan approved'], ['execute', 'review', 'Gate passed'], ['review', 'plan', 'Review cycle 1 replan required'],
    ['plan', 'execute', 'Replanned'], ['execute', 'review', 'Gate passed'], ['review', 'final-sync', 'Review cycle 2 clean'],
    ['final-sync', 'complete', 'Final context sync complete'],
  ], { mode: 'tdd', risk: 'medium', source: 'user', escalations: 1 }));
  assert.deepEqual(summary.events, [{ kind: 'Fix', row: 4 }, { kind: 'Escalation', row: 6 }, { kind: 'Replan', row: 9 }]);
  assert.deepEqual([summary.minimal, summary.fixRounds, summary.replans], [false, 1, 1]);
  const analysis = diagnosis(summary);
  analysis.events[1].owner = 'implement';
  const block = renderBlock(summary, analysis);
  assert.match(block, /- Mode: tdd \(medium risk, user\)\n- Escalations: 1\n- Stages skipped: none\n/);
  assert.match(block, /#### Event 2 — Escalation/);
});

test('limit stop is accepted in the lightweight phase', () => {
  const summary = inspectState(adaptiveState([
    ['start', 'close-the-gaps', 'Started'], ['close-the-gaps', 'lightweight', 'Spec saved'],
    ['lightweight', 'lightweight', 'Fix limit exhausted'],
  ], { status: 'Stopped', phase: 'lightweight', pause: 'fix limit exhausted' }), { limitStop: true });
  assert.equal(summary.outcome, 'Stopped — loop limit');
  assert.ok(!summary.sourceCompounds.includes('lightweight'));
});

test('old runs emit no adaptive lines', async () => {
  const summary = inspectState(finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z'));
  assert.equal(summary.adaptive, undefined);
  assert.doesNotMatch(renderBlock(summary), /- Mode:|- Escalations:/);
});

const hookHash = (text) => createHash('sha256').update(text).digest('hex');
function hookObservation(id, kind = 'active-stage', at = '2026-01-01T10:03:00Z') {
  return { version: 1, eventId: hookHash(id), runId: '2026-01-01T10:00:00Z', at, hook: 'Stop', phase: 'execute', kind, subject: hookHash(kind) };
}
function hookDiagnosis(summary) {
  return { ...diagnosis(summary), hooks: summary.hookAnalysis.map((item) => ({ id: item.id,
    trigger: 'The workflow required another continuation',
    resolution: item.resolvedAt ? 'The hook subsequently permitted continuation' : 'No release was observed',
    lesson: 'Inspect repeated interruptions separately from implementation retries', confidence: 'high' })) };
}

test('hook-only failures require analysis despite zero fix rounds, and resolved repetitions survive the export', async (t) => {
  const state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const w = await workspace(t, state);
  const events = [hookObservation('blocked'), hookObservation('blocked'), hookObservation('again'),
    hookObservation('release', 'clear', '2026-01-01T10:04:00Z')];
  await writeFile(artifactJoin(path.dirname(w.statePath), 'hook-events.jsonl'), events.map(JSON.stringify).join('\n') + '\n');
  const summary = await inspectFeedback(w.statePath);
  assert.equal(summary.minimal, true); assert.equal(summary.fixRounds, 0); assert.equal(summary.replans, 0);
  assert.equal(summary.analysisRequired, true); assert.equal(summary.hookInterventions.length, 1);
  assert.equal(summary.hookInterventions[0].occurrences, 2); assert.ok(summary.hookInterventions[0].resolvedAt);
  await assert.rejects(writeFeedback(w.statePath), /Analysis must be a JSON object/);
  const bad = hookDiagnosis(summary); bad.hooks[0].id = hookHash('invented');
  assert.throws(() => renderBlock(summary, bad), /Hook analysis must match/);
  const result = await writeFeedback(w.statePath, { analysis: hookDiagnosis(summary) });
  const output = await readFile(result.sessionOutputPath, 'utf8');
  assert.match(output, /Hook interventions: 2 \(1 episodes\)/); assert.match(output, /Resolution observed: Yes/);
  assert.match(output, /Fix rounds: 0/); assert.doesNotMatch(output, /Extra-round analysis|DEMO|eventId|subject/);
  await writeFeedback(w.statePath, { analysis: hookDiagnosis(summary) });
  assert.equal(await readFile(result.sessionOutputPath, 'utf8'), output);
  assert.equal(withoutFeedbackNotes(await readFile(w.statePath, 'utf8')), state);
});

test('single legitimate waits are informational; repeated waits require their own diagnosis', async () => {
  const state = finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z');
  const single = inspectState(state, { hookEvents: [hookObservation('one', 'agent-wait')] });
  assert.equal(single.analysisRequired, false); assert.match(renderBlock(single), /Agent wait observations: 1/);
  const repeated = inspectState(state, { hookEvents: [hookObservation('one', 'agent-wait'), hookObservation('two', 'agent-wait')] });
  assert.equal(repeated.analysisRequired, true); assert.equal(repeated.fixRounds, 0);
  assert.throws(() => renderBlock(repeated, diagnosis(repeated)), /each hook intervention or repeated agent wait/);
  assert.match(renderBlock(repeated, hookDiagnosis(repeated)), /Resolution observed: No/);
});

test('CLI inspect includes the journal and a corrupt journal cannot silently produce clean feedback', async (t) => {
  const w = await workspace(t, finish(await fixture('feedback-clean'), '2026-01-01T10:06:00Z'));
  const journal = artifactJoin(path.dirname(w.statePath), 'hook-events.jsonl');
  await writeFile(journal, JSON.stringify(hookObservation('blocked')) + '\n');
  const child = spawnSync(process.execPath, [SCRIPT_PATH, 'inspect', '--state', w.statePath], { encoding: 'utf8' });
  assert.equal(child.status, 0); assert.equal(JSON.parse(child.stdout).analysisRequired, true);
  await writeFile(journal, '{broken');
  await assert.rejects(writeFeedback(w.statePath));
  await assert.rejects(readFile(w.feedbackPath), { code: 'ENOENT' });
});


test('compact save receipts preserve readback, warnings and bindings without repeating inspected source arrays', () => {
  const detail = { phase: 'plan', occurrences: 3, source: 'observed source detail '.repeat(150) };
  const result = { ticket: 'PRIVATE', runId: 'run-1', stateHash: 'state-hash', outcome: 'Complete', minimal: false,
    feedbackReport: 'combined', readback: { tool: 'Read', file_path: '/run/workflow-feedback.md', instruction: 'Read the full saved Markdown.' },
    warning: 'A prior malformed marker was preserved', dashboardUpdated: false, reason: 'No existing dashboard',
    outputPath: '/run/implement-feedback.md', sessionOutputPath: '/run/workflow-feedback.md',
    collectionNotes: { validationFailures: 2 }, events: [{ kind: 'Fix', row: 4 }], guardrails: [{ row: 5 }],
    hookInterventions: [detail], agentWaits: [detail], hookAnalysis: [detail, detail], sourceCompounds: [detail] };
  const before = JSON.stringify(result), full = feedbackWriteReceipt(result), compact = feedbackWriteReceipt(result, { compact: true });
  assert.equal(JSON.stringify(result), before, 'presentation never mutates source evidence');
  assert.equal(full.hookAnalysis.length, 2); assert.equal(full.ticket, undefined);
  for (const key of ['runId', 'stateHash', 'outcome', 'minimal', 'feedbackReport', 'readback', 'warning', 'dashboardUpdated', 'reason', 'outputPath', 'sessionOutputPath', 'collectionNotes', 'events', 'guardrails']) assert.deepEqual(compact[key], full[key]);
  assert.deepEqual(compact.omitted_detail_counts, { hookInterventions: 1, agentWaits: 1, hookAnalysis: 2, sourceCompounds: 1 });
  assert.equal(compact.hookAnalysis, undefined); assert.equal(compact.ticket, undefined);
  assert.ok(JSON.stringify(compact).length < JSON.stringify(full).length / 4);
});

test('compact write cannot turn missing required diagnosis into a successful save', async t => {
  const f = await workspace(t, finish(await fixture('feedback-nonminimal')));
  const before = await readFile(f.statePath, 'utf8');
  const result = spawnSync(process.execPath, [SCRIPT_PATH, 'write', '--state', f.statePath, '--compact'], { encoding: 'utf8' });
  assert.equal(result.status, 1); assert.equal(result.stdout, ''); assert.ok(result.stderr.trim());
  await assert.rejects(readFile(f.feedbackPath), { code: 'ENOENT' });
  assert.equal(await readFile(f.statePath, 'utf8'), before);
});
