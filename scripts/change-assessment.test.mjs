import { artifactJoin, artifactOutputJoin } from './lib/artifact-path.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, readdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ensureArtifactIgnored } from './lib/artifact-git.mjs';
import { assess, captureScope, saveAssessment, readAssessment, readRunAssessment, unavailable, assessmentSummary, assessmentMarkdown, prepareAssessment, compactAssessment, assessmentPaths } from './change-assessment.mjs';
import { newAssessmentPolicy } from './lib/change-assessment-policy.mjs';

async function fixture(t) {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'assessment-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const repo = artifactJoin(root, 'app'); await mkdir(repo);
  const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8' });
  git('init', '-b', 'main'); git('config', 'user.email', 'test@example.test'); git('config', 'user.name', 'Test');
  await writeFile(artifactJoin(repo, 'code.py'), 'def run():\n    return 1\n'); git('add', '.'); git('commit', '-m', 'base'); git('switch', '-c', 'feature');
  await writeFile(artifactJoin(repo, 'code.py'), 'def run():\n    return 2\n');
  const scope = { label: 'DEMO', reference: 'explicit delivery', repos: [{ path: repo, base: 'main' }] };
  return { root, repo, scope, git, snapshot: await captureScope(scope) };
}
function evidence(snapshot, { complexity = 'Low', risk = 'Low', measurements = 'missing', value = 1 } = {}) {
  return { snapshot_id: snapshot.snapshot_id, rationale: 'code.py:run decides; local return update; no new coupling.', repos: snapshot.repos.map(s => ({ path: s.path, assessed: true, full_scope: true,
    coverage: (s.paths ?? []).map(file => ({ file, status: 'assessed', evidence: `${file}:run inspected` })), dependencies: 'Caller CLI only; inspected entry.py:main', verification: 'python test.py passed',
    complexity_dimensions: [{ dimension: 'state', rating: complexity, evidence: 'code.py:run resulting function' }], risk_dimensions: [{ dimension: 'impact', rating: risk, evidence: 'code.py:run impact checked' }],
    measurements, measurement_limitation: measurements === 'missing' ? 'Analyzer unavailable; qualitative judgment only' : '', metrics: measurements === 'complete' ? [{ file: 'code.py', symbol: 'run', kind: 'cyclomatic', value, before: value, command: 'radon cc', evidence: 'analyzer.txt:1', inheritance: 'All inherited; return value edit adds no complexity' }] : [] })) };
}

async function implementState(root, enabled = true) {
  const dir = path.join(root, 'make-it-work/DEMO');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'miw-run.json'), JSON.stringify({ artifact_naming_version: 1 }));
  const fields = {
    ticket: 'DEMO', artifact_naming_version: '1', status: 'Complete', phase: 'complete',
    autonomy: 'autonomous', start_time: '2026-01-01T10:00:00Z', execution_mode: 'inline',
    inline_pause_mode: 'run-straight-through', spec: 'none', spec_hash: 'none',
    plan: 'none', plan_version: '1', plan_hash: 'none', execution: 'passed', review: 'clean',
    review_cycle: '1', fix_cycle: '0', fix_plan_round_steps: 'none', fix_plan_dispatch: 'none',
    replans_used: '0', gate: 'full-suite', pause_reason: 'none', branch: 'feature', base: 'main',
    head: 'saved', worktree_fingerprint: 'saved', execute_report: 'none', context_updated: 'none',
    current_activity: 'none', real_rows_from: '1', ...(enabled ? { change_assessment_version: '1' } : {}),
  };
  const state = path.join(dir, 'miw-DEMO-state.md');
  await writeFile(state, '# Workflow state — DEMO\n\n```\n' + Object.entries(fields).map(([k,v]) => `${k}: ${v}`).join('\n') +
    '\n```\n\n## Known regressions\n\nNone\n\n## Decided findings\n\nNone\n\n## Context discoveries\n\nNone\n\n## Audit log\n\n| # | Time | From | To | Outcome / reason |\n| --- | --- | --- | --- | --- |\n| 1 | 2026-01-01T10:00:00Z | final-sync | complete | Complete |\n');
  const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
  parseState(await readFile(state, 'utf8'), state);
  return state;
}

async function optionalLightweight(root, requested = false) {
  const state = await implementState(root);
  await writeFile(state, (await readFile(state, 'utf8')).replace('change_assessment_version: 1', `change_assessment_version: 1\nmode: lightweight\nchange_assessment_policy: ${JSON.stringify({ ...JSON.parse(newAssessmentPolicy(requested)), initial_risk: 'medium', initial_rationale: 'Explicitly retained scope risk' })}`));
  return (await import('../skills/implement/scripts/render-status.mjs')).parseState(await readFile(state, 'utf8'), state);
}
test('optional Lightweight omission captures no scope and writes no assessment artifacts', async t => {
  const f = await fixture(t), state = await optionalLightweight(f.root);
  const dir = path.dirname((await assessmentPaths(f.root, 'DEMO')).json), before = await readdir(dir);
  const report = await readRunAssessment(f.root, 'DEMO', state.fields);
  assert.equal(report.status, 'not-requested'); assert.equal(report.initial_risk, 'Medium');
  assert.equal(compactAssessment(report).status, 'not-requested');
  assert.equal(report.risk, null); assert.equal(report.complexity, null);
  assert.match(assessmentSummary(report), /Medium \(initial\)/);
  // Even an unusable scope is untouched on this path.
  const prepared = await prepareAssessment(f.root, 'DEMO', { get repos() { throw new Error('Scope capture attempted'); } });
  assert.equal(prepared.status, 'not-requested');
  assert.deepEqual(await readdir(dir), before);
  assert.equal((await readRunAssessment(f.root, 'DEMO', { ...state.fields, mode: 'planned' })).completeness, 'unavailable');
});
test('real, stale, failed, damaged and deleted assessment history always overrides omission', async t => {
  const f = await fixture(t), state = await optionalLightweight(f.root);
  const saved = await saveAssessment(f.root, 'DEMO', assess(f.snapshot, evidence(f.snapshot)));
  assert.equal((await readRunAssessment(f.root, 'DEMO', state.fields)).completeness, 'partial');
  await writeFile(path.join(f.repo, 'code.py'), 'def run():\n    return 99\n');
  assert.equal((await readRunAssessment(f.root, 'DEMO', state.fields)).stale, true);
  await saveAssessment(f.root, 'DEMO', unavailable(await captureScope(f.scope), 'Analyzer failed'));
  assert.equal((await readRunAssessment(f.root, 'DEMO', state.fields)).reason, 'Analyzer failed');
  await writeFile(path.join(f.root, saved.reports.json), '{bad');
  assert.equal((await readRunAssessment(f.root, 'DEMO', state.fields)).completeness, 'unavailable');
  await rm(path.join(f.root, saved.reports.json)); await rm(path.join(f.root, saved.reports.markdown));
  const history = [{ note: { id: 'change-assessment:previous' } }];
  const missing = await readRunAssessment(f.root, 'DEMO', state.fields, null, history);
  assert.equal(missing.completeness, 'unavailable');
  assert.equal(missing.reason, 'Recorded assessment evidence is missing.');
  const legacy = { ...state.fields }; delete legacy.change_assessment_policy;
  assert.deepEqual(await readRunAssessment(f.root, 'DEMO', legacy, null, history), await readAssessment(f.root, 'DEMO'));
  const requested = { ...state.fields, change_assessment_policy: newAssessmentPolicy(true) };
  assert.equal((await readRunAssessment(f.root, 'DEMO', requested)).completeness, 'unavailable');
});
test('Implement assessment survives a HEAD-only commit without rewriting evidence; CLI and supplied snapshots agree', async t => {
  const { scope, root, repo, git } = await fixture(t);
  await writeFile(path.join(repo, 'a-new.py'), 'def first():\n    return 1\n');
  await writeFile(path.join(repo, 'z-new.py'), 'def last():\n    return 1\n');
  const snapshot = await captureScope(scope);
  const saved = await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  const files = Object.values(saved.reports).map(file => path.join(root, file));
  const before = await Promise.all(files.map(file => readFile(file, 'utf8')));
  await implementState(root);
  git('add', '.');
  assert.equal((await readAssessment(root, 'DEMO')).stale, undefined, 'Staging cannot stale unchanged assessment evidence.');
  git('commit', '-m', 'delivery');
  const next = await captureScope(scope);
  assert.notEqual(next.snapshot_id, snapshot.snapshot_id);
  assert.throws(() => assess(next, evidence(snapshot)), /snapshot/);
  for (const result of [
    await readAssessment(root, 'DEMO'),
    await readAssessment(root, 'DEMO', next.repos),
    JSON.parse(execFileSync(process.execPath, [path.resolve('scripts/change-assessment.mjs'), 'check', '--root', root, '--ticket', 'DEMO'], { encoding: 'utf8' })),
  ]) {
    assert.equal(result.complexity, 'Low');
    assert.equal(result.stale, undefined);
    assert.deepEqual(result.scope, snapshot);
  }
  assert.deepEqual(await Promise.all(files.map(file => readFile(file, 'utf8'))), before);
  await writeFile(files.find(file => file.endsWith('.md')), 'tampered');
  assert.match((await readAssessment(root, 'DEMO')).reason, /disagree/);
});

for (const measurements of ['complete', 'missing']) test(`stale ${measurements} assessment retains only verified historical ratings and never recovers failed reports`, async t => {
  const { scope, snapshot, root, repo } = await fixture(t);
  const report = assess(snapshot, evidence(snapshot, { complexity: 'High', measurements }));
  const saved = await saveAssessment(root, 'DEMO', report);
  const files = Object.values(saved.reports).map(file => path.join(root, file));
  const before = await Promise.all(files.map(file => readFile(file, 'utf8')));
  await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 3\n');
  const stale = await readAssessment(root, 'DEMO');
  assert.deepEqual(await readAssessment(root, 'DEMO', (await captureScope(scope)).repos), stale);
  assert.equal(stale.stale, true);
  assert.equal(stale.completeness, 'unavailable');
  assert.equal(stale.complexity, null);
  assert.equal(stale.risk, null);
  assert.deepEqual(stale.last_assessment, {
    complexity: 'High', risk: 'High', completeness: report.completeness,
    timestamp: report.timestamp, snapshot_id: snapshot.snapshot_id, reports: saved.reports,
  });
  assert.match(assessmentSummary(stale), /Code complexity: High \(stale\).*Production change risk: High \(stale\)/);
  const compact = JSON.parse(execFileSync(process.execPath, [path.resolve('scripts/change-assessment.mjs'), 'check', '--root', root, '--ticket', 'DEMO', '--compact'], { encoding: 'utf8' }));
  assert.deepEqual(compact.last_assessment, stale.last_assessment);
  assert.deepEqual(await Promise.all(files.map(file => readFile(file, 'utf8'))), before);
  await writeFile(files.find(file => file.endsWith('.md')), 'tampered');
  const damaged = await readAssessment(root, 'DEMO');
  assert.match(damaged.reason, /disagree/);
  assert.equal(damaged.last_assessment, undefined);
  await writeFile(files.find(file => file.endsWith('.md')), before[files.findIndex(file => file.endsWith('.md'))]);
  await saveAssessment(root, 'DEMO', unavailable(await captureScope(scope), 'Reassessment failed: analyzer crashed'));
  for (const editAgain of [false, true]) {
    if (editAgain) await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 4\n');
    const failed = await readAssessment(root, 'DEMO');
    assert.match(failed.reason, /analyzer crashed/);
    assert.equal(failed.last_assessment, undefined);
    assert.equal(failed.stale, undefined);
    assert.doesNotMatch(assessmentSummary(failed), /High|\(stale\)/);
  }
});

test('stale reports with unknown overall ratings never borrow individual repository ratings', async t => {
  const { snapshot, root, repo } = await fixture(t);
  const input = evidence(snapshot);
  input.repos[0].full_scope = false;
  const report = assess(snapshot, input);
  assert.equal(report.complexity, null);
  await saveAssessment(root, 'DEMO', report);
  await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 3\n');
  const stale = await readAssessment(root, 'DEMO');
  assert.equal(stale.stale, true);
  assert.equal(stale.last_assessment, undefined);
  assert.equal(stale.complexity, null);
});

test('standalone, unmarked, malformed and unreadable states retain exact revision matching', async t => {
  const { snapshot, root, git } = await fixture(t);
  await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  git('add', 'code.py'); git('commit', '-m', 'delivery');
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
  const state = await implementState(root, false);
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
  await writeFile(state, 'change_assessment_version: 1\n');
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
  await rm(state); await mkdir(state);
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
});

test('Implement exception rejects every snapshot difference except HEAD, including repository capture errors', async t => {
  const { snapshot, root } = await fixture(t);
  await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  await implementState(root);
  const headOnly = structuredClone(snapshot.repos);
  headOnly[0].head = 'new-head';
  assert.equal((await readAssessment(root, 'DEMO', headOnly)).complexity, 'Low');
  for (const [field, value] of Object.entries({
    name: 'other', path: '/other', branch: 'other', base: 'other', base_sha: 'other', merge_base: 'other',
    paths: ['other.py'], diff_sha256: 'other', error: 'Cannot capture repository',
  })) {
    const changed = structuredClone(headOnly);
    changed[0][field] = value;
    assert.equal((await readAssessment(root, 'DEMO', changed)).stale, true, field);
  }
  assert.equal((await readAssessment(root, 'DEMO', [...headOnly, headOnly[0]])).stale, true);
  assert.equal((await readAssessment(root, 'DEMO', [])).stale, true);
});

test('Implement multi-repository assessments require every repository to retain its content', async t => {
  const a = await fixture(t), b = await fixture(t);
  const snapshot = await captureScope({ ...a.scope, repos: [...a.scope.repos, ...b.scope.repos] });
  await saveAssessment(a.root, 'DEMO', assess(snapshot, evidence(snapshot)));
  await implementState(a.root);
  for (const { git } of [a, b]) { git('add', 'code.py'); git('commit', '-m', 'delivery'); }
  assert.equal((await readAssessment(a.root, 'DEMO')).complexity, 'Low');
  await writeFile(path.join(b.repo, 'code.py'), 'def run():\n    return 3\n');
  assert.equal((await readAssessment(a.root, 'DEMO')).stale, true);
});

test('straightforward qualitative changes remain rated with missing analyzer measurements', async t => {
  const { snapshot } = await fixture(t);
  const result = assess(snapshot, evidence(snapshot));
  assert.equal(result.complexity, 'Low'); assert.equal(result.risk, 'Low'); assert.equal(result.completeness, 'partial');
});
test('missing analyzer measurements cannot contain hand-filled metric values', async t => {
  const { snapshot } = await fixture(t);
  const input = evidence(snapshot, { measurements: 'complete' });
  input.repos[0].measurements = 'missing';
  input.repos[0].measurement_limitation = 'Analyzer unavailable; qualitative judgment only';
  input.repos[0].metrics[0].command = 'manual count (analyzer not found)';
  assert.throws(() => assess(snapshot, input), /Missing measurements must leave metrics empty/);
  input.repos[0].metrics = [];
  const result = assess(snapshot, input);
  assert.equal(result.completeness, 'partial');
  assert.equal(result.complexity, 'Low');
});
test('an applicable measurement gap prevents a complete assessment and preserves supported ratings', async t => {
  const { snapshot } = await fixture(t);
  const input = evidence(snapshot, { risk: 'High', measurements: 'complete' });
  const record = input.repos[0];
  record.measurement_limitation = 'Cognitive complexity was unavailable. The cyclomatic analyzer reported 1.';
  assert.throws(() => assess(snapshot, input), /Complete measurements cannot include a measurement limitation/);
  record.measurements = 'missing';
  record.metrics = [];
  const result = assess(snapshot, input);
  assert.equal(result.completeness, 'partial');
  assert.equal(result.complexity, 'Low');
  assert.equal(result.risk, 'High');
  assert.match(assessmentMarkdown(result), /Cognitive complexity was unavailable/);
});
for (const [value, expected] of [[1,'Low'],[10,'Low'],[11,'Medium'],[20,'Medium'],[21,'High']]) {
  test(`resulting cyclomatic complexity ${value} sets ${expected} minimum risk, including inherited complexity`, async t => {
    const { snapshot } = await fixture(t);
    const result = assess(snapshot, evidence(snapshot, { measurements: 'complete', value }));
    assert.equal(result.complexity, expected); assert.equal(result.risk, expected); assert.equal(result.completeness, 'complete');
    assert.match(result.repos[0].metrics[0].inheritance, /inherited/);
  });
}
test('tiny sensitive behavior raises risk independently of complexity', async t => {
  const { snapshot } = await fixture(t); const result = assess(snapshot, evidence(snapshot, { risk: 'High' }));
  assert.equal(result.complexity, 'Low'); assert.equal(result.risk, 'High');
});
test('cognitive complexity requires configured threshold and influences resulting rating', async t => {
  const { snapshot } = await fixture(t); const input = evidence(snapshot, { measurements: 'complete' });
  Object.assign(input.repos[0].metrics[0], { kind: 'cognitive', value: 16 });
  assert.throws(() => assess(snapshot, input), /threshold/);
  input.repos[0].metrics[0].threshold = 15; assert.equal(assess(snapshot,input).complexity, 'High');
});
test('confirmed non-executable scope has complete inapplicable metrics and independently High production risk', async t => {
  const { snapshot } = await fixture(t); const input = evidence(snapshot, { risk: 'High', measurements: 'inapplicable' });
  assert.throws(() => assess(snapshot,input), /non-executable/);
  Object.assign(input.repos[0], { non_executable: true, non_executable_evidence: 'Reviewed full prose-only diff' });
  const result = assess(snapshot,input); assert.equal(result.complexity,'Low'); assert.equal(result.risk,'High'); assert.equal(result.completeness,'complete');
});
test('inaccessible multi-repository scope preserves assessed portions without delivery ratings', async t => {
  const { scope, root } = await fixture(t); scope.repos.push({ path: artifactJoin(root,'missing'), base:'main' });
  const snap = await captureScope(scope); const result = assess(snap,evidence(snap));
  assert.equal(result.completeness,'partial'); assert.equal(result.complexity,null); assert.equal(result.risk,null); assert.equal(result.repos[0].complexity,'Low');
});
test('binary/generated unsupported files and incomplete dependency evidence never silently receive Low', async t => {
  const { snapshot } = await fixture(t);
  for (const type of ['binary', 'generated', 'dependencies']) {
    const input=evidence(snapshot);
    if(type==='dependencies') input.repos[0].full_scope=false;
    else Object.assign(input.repos[0].coverage[0],{status:'unsupported',evidence:`${type} content unsupported`});
    const report=assess(snapshot,input); assert.equal(report.complexity,null); assert.equal(report.risk,null); assert.equal(report.completeness,'partial');
  }
});
test('snapshots include committed, staged, unstaged and untracked changes; reports reuse and invalidate correctly', async t => {
  const { scope, snapshot, root, repo, git }=await fixture(t);
  await saveAssessment(root,'DEMO',assess(snapshot,evidence(snapshot)));
  const a=await readAssessment(root,'DEMO'); const b=await readAssessment(root,'DEMO'); assert.deepEqual(a,b);
  assert.equal((await readAssessment(root,'DEMO',snapshot.repos)).complexity,'Low');
  await writeFile(artifactJoin(repo,'new.bin'),Buffer.from([0,1,2])); git('add','code.py');
  const changed=await captureScope(scope); assert.notEqual(changed.snapshot_id,snapshot.snapshot_id); assert.ok(changed.repos[0].paths.includes('new.bin'));
  assert.throws(()=>assess(changed,evidence(snapshot)),/snapshot/);
  const stale=await readAssessment(root,'DEMO'); assert.equal(stale.stale,true); assert.equal(stale.complexity,null);
  await saveAssessment(root,'DEMO',unavailable(changed,'Analyzer crashed during reassessment'));
  const failed=await readAssessment(root,'DEMO'); assert.match(assessmentSummary(failed),/Assessment unavailable.*crashed/); assert.equal(failed.complexity,null);
  assert.match(await readFile(artifactJoin(root,'make-it-work/DEMO',failed.stale_history),'utf8'),/Stale history/);
});
test('report drift is unavailable; a missing report cannot produce a Low rating', async t => {
  const { root,snapshot }=await fixture(t);
  assert.equal((await readAssessment(root,'DEMO')).reason,'Not assessed yet');
  await saveAssessment(root,'DEMO',assess(snapshot,evidence(snapshot)));
  await writeFile(artifactJoin(root,'make-it-work/DEMO/DEMO-change-assessment.md'),'tampered');
  assert.match((await readAssessment(root,'DEMO')).reason,/disagree/);
});

test('readable assessment retains ratings, per-repository gaps and exact evidence without mutating the record', async t => {
  const { root, snapshot } = await fixture(t);
  const input = evidence(snapshot, { risk: 'High' });
  input.repos[0].verification = 'Unit checks passed; browser behavior was not checked';
  const report = assess(snapshot, input);
  const before = structuredClone(report);
  const markdown = assessmentMarkdown(report);
  const opening = markdown.split('## Assessment details')[0];
  assert.match(opening, /Production change risk: High.*partial/);
  assert.match(opening, /Analyzer unavailable; qualitative judgment only/);
  assert.match(opening, /adds no approval gate/);
  assert.match(markdown, /Callers and dependencies/);
  assert.ok(markdown.includes(input.repos[0].verification));
  assert.ok(markdown.includes(JSON.stringify(report, null, 2)));
  assert.deepEqual(report, before);
  await saveAssessment(root, 'DEMO', report);
  const checked = await readAssessment(root, 'DEMO');
  assert.equal(checked.risk, 'High');
  assert.equal(checked.completeness, 'partial');

  const unknown = assess(snapshot, { ...input, repos: [{ ...input.repos[0], full_scope: false }] });
  assert.match(assessmentMarkdown(unknown).split('## Assessment details')[0], /Unknown.*partial[\s\S]*not fully assessed/);
  const failed = unavailable(snapshot, 'Source access failed');
  assert.match(assessmentMarkdown(failed).split('## Assessment details')[0], /Assessment unavailable.*Source access failed/);
});

test('new reports and stale history use change-assessment filenames', async t => {
  const { root, snapshot } = await fixture(t);
  const saved = await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  assert.match(saved.reports.json, /DEMO-change-assessment\.json$/);
  assert.match(saved.reports.markdown, /DEMO-change-assessment\.md$/);
  assert.match(await readFile(path.join(root, saved.reports.markdown), 'utf8'), new RegExp(saved.json_name.replaceAll('.', '\\.')));
  const failed = await saveAssessment(root, 'DEMO', unavailable(snapshot, 'Analysis failed'));
  assert.match(failed.stale_history, /DEMO-change-assessment-stale-/);
  assert.match(await readFile(path.join(root, path.dirname(failed.reports.json), failed.stale_history), 'utf8'), /Stale history/);
});

async function legacyReport(root, snapshot, prefixed) {
  const dir = path.join(root, 'make-it-work', 'DEMO');
  await mkdir(dir, { recursive: true });
  // Both established unprefixed workflows and newer miw-prefixed runs existed
  // before the skill rename; neither layout may be migrated just by reading.
  await writeFile(path.join(dir, prefixed ? 'miw-run.json' : 'state.json'), JSON.stringify(prefixed ? { artifact_naming_version: 1 } : {}));
  const json = artifactOutputJoin(dir, 'DEMO-complexity.json');
  const md = artifactOutputJoin(dir, 'DEMO-complexity.md');
  const report = { ...assess(snapshot, evidence(snapshot)), json_name: path.basename(json) };
  await writeFile(json, JSON.stringify(report, null, 2) + '\n');
  await writeFile(md, assessmentMarkdown(report));
  return { dir, json, md };
}

for (const prefixed of [false, true]) test(`legacy ${prefixed ? 'miw-prefixed' : 'unprefixed'} reports retain paths and history on resume`, async t => {
  const { root, snapshot, repo } = await fixture(t);
  const files = await legacyReport(root, snapshot, prefixed);
  const bytes = await Promise.all([readFile(files.json, 'utf8'), readFile(files.md, 'utf8')]);
  const report = await readAssessment(root, 'DEMO');
  assert.equal(report.complexity, 'Low');
  assert.equal(path.join(root, report.reports.json), files.json);
  assert.equal(path.join(root, report.reports.markdown), files.md);
  assert.deepEqual(await Promise.all([readFile(files.json, 'utf8'), readFile(files.md, 'utf8')]), bytes);
  await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 3\n');
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
  const failed = await saveAssessment(root, 'DEMO', unavailable(snapshot, 'Reassessment failed'));
  assert.equal(path.join(root, failed.reports.json), files.json);
  assert.match(failed.stale_history, /DEMO-complexity-stale-/);
  const history = await readFile(path.join(files.dir, failed.stale_history), 'utf8');
  assert.match(history, /Stale history/);
  assert.match(history, /DEMO-complexity-stale-.*\.json/);
  const again = await saveAssessment(root, 'DEMO', unavailable(snapshot, 'Still unavailable'));
  assert.equal(again.stale_history, failed.stale_history);
});

test('a canonical report takes precedence over legacy ratings, even when failed, stale or malformed', async t => {
  const { root, snapshot, repo } = await fixture(t);
  const { dir } = await legacyReport(root, snapshot, false);
  const json = path.join(dir, 'DEMO-change-assessment.json');
  const md = path.join(dir, 'DEMO-change-assessment.md');
  const failed = { ...unavailable(snapshot, 'Canonical analysis failed'), json_name: path.basename(json) };
  await writeFile(json, JSON.stringify(failed)); await writeFile(md, assessmentMarkdown(failed));
  assert.equal((await readAssessment(root, 'DEMO')).reason, 'Canonical analysis failed');
  await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 3\n');
  assert.equal((await readAssessment(root, 'DEMO')).stale, true);
  await writeFile(json, '{broken');
  const broken = await readAssessment(root, 'DEMO');
  assert.equal(broken.completeness, 'unavailable'); assert.equal(broken.risk, null);
  await assert.rejects(saveAssessment(root, 'DEMO', failed), SyntaxError);
});

test('audit update failure preserves saved assessment evidence without changing workflow state', async t => {
  const { root, snapshot } = await fixture(t);
  const dir = artifactJoin(root, 'make-it-work/DEMO');
  await mkdir(dir, { recursive: true });
  const state = artifactJoin(dir, 'DEMO-state.md');
  const malformed = 'change_assessment_version: 1\nphase: final-approval\n';
  await writeFile(state, malformed);
  const saved = await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  assert.match(saved.audit_warning, /Assessment reports saved; audit\/dashboard update could not finish:/);
  assert.equal((await readAssessment(root, 'DEMO')).complexity, 'Low');
  assert.equal(await readFile(state, 'utf8'), malformed);
});

test('exact PR identity and head changes bind the report even when the net diff stays the same', async t => {
  const { scope, root, repo, git }=await fixture(t);
  scope.reference={url:'https://github.com/example/fixture/pull/42',head:git('rev-parse','HEAD').trim(),base:git('rev-parse','main').trim()};
  const snapshot=await captureScope(scope); const report=assess(snapshot,evidence(snapshot));
  assert.deepEqual(report.scope.reference,scope.reference);
  await saveAssessment(root,'PR-42',report);
  git('add','code.py'); git('commit','-m','change');
  const next=await captureScope(scope);
  assert.equal(next.repos[0].diff_sha256,snapshot.repos[0].diff_sha256);
  assert.notEqual(next.snapshot_id,snapshot.snapshot_id);
  assert.equal((await readAssessment(root,'PR-42')).stale,true);
});

test('Implement preparation saves binary-safe full diffs and an unfilled evidence input for every repository', async t => {
  const a = await fixture(t), b = await fixture(t);
  const aPath = a.snapshot.repos[0].path, bPath = b.snapshot.repos[0].path;
  await implementState(a.root);
  a.git('add', 'code.py');
  await writeFile(path.join(a.repo, 'code.py'), 'def run():\n    return 3\n');
  await writeFile(path.join(a.repo, 'new.bin'), Buffer.from([0, 255, 1, 0]));
  b.git('rm', '-f', 'code.py');
  const scope = { ...a.scope, repos: [...a.scope.repos, ...b.scope.repos, { path: path.join(a.root, 'missing'), base: 'main' }] };
  const result = await prepareAssessment(a.root, 'DEMO', scope);
  assert.equal(result.status, 'prepared');
  const snapshot = JSON.parse(await readFile(path.join(a.root, result.snapshot), 'utf8'));
  assert.deepEqual(snapshot, await captureScope(scope));
  assert.deepEqual(JSON.parse(await readFile(path.join(a.root, result.scope), 'utf8')), { label: snapshot.label, reference: snapshot.reference, repos: snapshot.repos.map(({path, base}) => ({path, base})) });
  for (const repo of snapshot.repos) {
    const saved = result.diffs.find(diff => diff.path === repo.path);
    if (repo.error) { assert.equal(saved.error, repo.error); continue; }
    const diff = await readFile(path.join(a.root, saved.file));
    assert.equal(createHash('sha256').update(diff).digest('hex'), repo.diff_sha256);
    if (repo.path === aPath) { assert.match(diff.toString(), /GIT binary patch/); assert.match(diff.toString(), /return 3/); }
    if (repo.path === bPath) assert.match(diff.toString(), /deleted file mode/);
  }
  const input = JSON.parse(await readFile(path.join(a.root, result.input), 'utf8'));
  assert.throws(() => assess(snapshot, input), /coverage status|dependencies|rationale/i);
  assert.equal(input.repos.find(repo => repo.path === aPath).coverage[0].status, null);
  await writeFile(path.join(a.root, result.input), 'retained work');
  const again = JSON.parse(execFileSync(process.execPath, [path.resolve('scripts/change-assessment.mjs'), 'prepare', '--root', a.root, '--ticket', 'DEMO', '--scope', path.join(a.root, result.scope)], { encoding: 'utf8' }));
  assert.notEqual(again.input, result.input);
  assert.equal(await readFile(path.join(a.root, result.input), 'utf8'), 'retained work');
});

test('preparation reuses matching reports without rewriting and rejects changed request identity or content', async t => {
  const {root, scope, snapshot, repo} = await fixture(t);
  await implementState(root);
  const saved = await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  const before = await readFile(path.join(root, saved.reports.json), 'utf8');
  const reused = await prepareAssessment(root, 'DEMO', scope);
  assert.equal(reused.status, 'reused');
  assert.deepEqual(reused.reports, saved.reports);
  assert.equal(await readFile(path.join(root, saved.reports.json), 'utf8'), before);
  for (const changed of [
    { ...scope, label: 'different delivery' },
    { ...scope, reference: 'different reference' },
    { ...scope, repos: [{path: repo, base: snapshot.repos[0].base_sha}] },
    { ...scope, repos: [...scope.repos, {path: path.join(root, 'missing'), base: 'main'}] },
  ]) assert.equal((await prepareAssessment(root, 'DEMO', changed)).status, 'prepared');
  await writeFile(path.join(repo, 'caller.py'), 'from code import run\nassert run() == 1\n');
  const changed = await prepareAssessment(root, 'DEMO', scope);
  assert.equal(changed.status, 'prepared');
  assert.notEqual(changed.snapshot_id, snapshot.snapshot_id);
  const next = JSON.parse(await readFile(path.join(root, changed.snapshot), 'utf8'));
  assert.throws(() => assess(next, evidence(snapshot)), /snapshot/);
});

test('Implement preparation requires startup artifact protection and never repairs source after capture', async t => {
  const {repo, scope} = await fixture(t);
  await implementState(repo);
  await assert.rejects(prepareAssessment(repo, 'DEMO', scope), /protection is missing/);
  await assert.rejects(readFile(path.join(repo, '.gitignore')), /ENOENT/);
  await ensureArtifactIgnored(path.join(repo, 'make-it-work'));
  const before = await readFile(path.join(repo, '.gitignore'), 'utf8');
  const prepared = await prepareAssessment(repo, 'DEMO', scope);
  const snapshot = JSON.parse(await readFile(path.join(repo, prepared.snapshot), 'utf8'));
  assert.ok(snapshot.repos[0].paths.includes('.gitignore'));
  await saveAssessment(repo, 'DEMO', assess(snapshot, evidence(snapshot)));
  assert.equal((await readAssessment(repo, 'DEMO')).scope.snapshot_id, snapshot.snapshot_id);
  assert.equal(await readFile(path.join(repo, '.gitignore'), 'utf8'), before);
});

test('preparation never reuses unavailable or damaged reports and requires an enabled Implement state', async t => {
  const {root, scope, snapshot} = await fixture(t);
  await assert.rejects(prepareAssessment(root, 'DEMO', scope), /ENOENT/);
  await implementState(root, false);
  await assert.rejects(prepareAssessment(root, 'DEMO', scope), /assessment-enabled/);
  await implementState(root);
  const saved = await saveAssessment(root, 'DEMO', unavailable(snapshot, 'Source unavailable'));
  assert.equal((await prepareAssessment(root, 'DEMO', scope)).status, 'prepared');
  await saveAssessment(root, 'DEMO', assess(snapshot, evidence(snapshot)));
  await writeFile(path.join(root, saved.reports.markdown), 'corrupt');
  assert.equal((await prepareAssessment(root, 'DEMO', scope)).status, 'prepared');
});

test('compact CLI output retains conclusions, gaps and links without changing saved evidence or default output', async t => {
  const {root, scope, snapshot} = await fixture(t);
  const scopePath = path.join(root, 'scope.json'), inputPath = path.join(root, 'input.json');
  await writeFile(scopePath, JSON.stringify(scope));
  await writeFile(inputPath, JSON.stringify(evidence(snapshot)));
  const cli = (...args) => JSON.parse(execFileSync(process.execPath, [path.resolve('scripts/change-assessment.mjs'), ...args], {encoding:'utf8'}));
  const result = cli('write', '--root', root, '--ticket', 'DEMO', '--scope', scopePath, '--input', inputPath, '--compact');
  const full = cli('check', '--root', root, '--ticket', 'DEMO');
  assert.deepEqual(result, compactAssessment(full));
  t.diagnostic(`CLI result bytes: full=${Buffer.byteLength(JSON.stringify(full))}, compact=${Buffer.byteLength(JSON.stringify(result))}`);
  assert.ok(full.repos.length);
  assert.equal(result.repos, undefined);
  assert.ok(result.limitations.some(value => value.includes('Analyzer unavailable')));
  const before = await readFile(path.join(root, result.reports.json), 'utf8');
  assert.deepEqual(cli('check', '--root', root, '--ticket', 'DEMO', '--compact'), result);
  assert.equal(await readFile(path.join(root, result.reports.json), 'utf8'), before);
  await writeFile(path.join(root, result.reports.markdown), 'drift');
  const damaged = cli('check', '--root', root, '--ticket', 'DEMO', '--compact');
  assert.equal(damaged.complexity, null);
  assert.equal(damaged.completeness, 'unavailable');
  assert.match(damaged.reason, /disagree/);
});

test('prepared CLI evidence writes a current report, reuses it, and rejects subsequent source drift', async t => {
  const {root, scope, repo} = await fixture(t);
  await implementState(root);
  const scopePath = path.join(root, 'scope.json');
  await writeFile(scopePath, JSON.stringify(scope));
  const run = (...args) => execFileSync(process.execPath, [path.resolve('scripts/change-assessment.mjs'), ...args], {encoding:'utf8', stdio:['ignore','pipe','pipe']});
  const prepared = JSON.parse(run('prepare', '--root', root, '--ticket', 'DEMO', '--scope', scopePath));
  const snapshot = JSON.parse(await readFile(path.join(root, prepared.snapshot), 'utf8'));
  await writeFile(path.join(root, prepared.input), JSON.stringify(evidence(snapshot, {risk:'High'})));
  const writeArgs = ['write', '--root', root, '--ticket', 'DEMO', '--scope', path.join(root, prepared.scope), '--input', path.join(root, prepared.input), '--compact'];
  const written = JSON.parse(run(...writeArgs));
  assert.equal(written.risk, 'High');
  assert.equal(written.completeness, 'partial');
  const reused = JSON.parse(run('prepare', '--root', root, '--ticket', 'DEMO', '--scope', scopePath));
  assert.equal(reused.status, 'reused');
  assert.equal(reused.snapshot_id, snapshot.snapshot_id);
  const original = await readFile(path.join(root, written.reports.json), 'utf8');
  await writeFile(path.join(repo, 'code.py'), 'def run():\n    return 99\n');
  assert.throws(() => run(...writeArgs), error => /does not match.*snapshot/.test(error.stderr));
  assert.equal(await readFile(path.join(root, written.reports.json), 'utf8'), original);
  const stale = JSON.parse(run('check', '--root', root, '--ticket', 'DEMO', '--compact'));
  assert.equal(stale.stale, true);
  assert.equal(stale.risk, null);
  const failed = JSON.parse(run('fail', '--root', root, '--ticket', 'DEMO', '--scope', scopePath, '--reason', 'Assessment could not finish', '--compact'));
  assert.equal(failed.completeness, 'unavailable');
  assert.equal(failed.reason, 'Assessment could not finish');
  assert.ok(failed.stale_history);
});
