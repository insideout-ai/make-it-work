#!/usr/bin/env node
import { artifactOutputJoin, artifactResolve } from './lib/artifact-path.mjs';
// Semantic evidence is supplied by assess-change; snapshot/rating policy is deterministic.
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from './lib/artifact-io.mjs';
import { access, realpath, rename } from 'node:fs/promises';
import path from 'node:path';
import { implementRunFor } from './lib/implement-layout.mjs';
import { fileURLToPath } from 'node:url';
import { snapshotDeliveryRepo } from './lib/delivery-scope.mjs';
import { reportOpening } from './lib/report-opening.mjs';
import { assertArtifactIgnored } from './lib/artifact-git.mjs';
import { writeSet } from './lib/artifacts.mjs';
import { skipsFinalAssessment, initialAssessmentPresentation } from './lib/change-assessment-policy.mjs';

const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const fail = message => { throw new Error(message); };
const levels = ['Low', 'Medium', 'High'];
const max = values => values.some(v => v == null) || !values.length ? null : levels[Math.max(...values.map(v => levels.indexOf(v)))];
const text = (value, label) => { if (typeof value !== 'string' || !value.trim()) fail(`${label} requires evidence.`); return value; };
export const RUBRIC = 'conservative-v1';
export async function captureScope(scope) {
  return (await captureScopeWithDiffs(scope)).snapshot;
}
async function captureScopeWithDiffs(scope, retainDiffs = false) {
  text(scope.label, 'Scope label');
  if (!Array.isArray(scope.repos) || !scope.repos.length) fail('Explicit repository and base scope required.');
  const repos = [];
  const diffs = new Map();
  const seen = new Set();
  for (const item of scope.repos) {
    const root = artifactResolve(text(item.path, 'Repository'));
    if (seen.has(root)) fail('Duplicate assessment repository.');
    seen.add(root);
    text(item.base, 'Base');
    try {
      const { diff, ...snapshot } = await snapshotDeliveryRepo(root, item.base, {
        name: item.name, comparison_base_sha: item.comparison_base_sha,
      });
      repos.push(snapshot);
      if (retainDiffs) diffs.set(snapshot.path, diff);
    } catch (error) {
      repos.push({ path: root, base: item.base, error: error.message,
        ...(item.name !== undefined ? { name: item.name } : {}),
        ...(item.comparison_base_sha !== undefined ? { comparison_base_sha: item.comparison_base_sha } : {}) });
    }
  }
  repos.sort((a, b) => a.path.localeCompare(b.path));
  const snapshot = { label: scope.label, reference: scope.reference ?? null, repos };
  return { snapshot: { ...snapshot, snapshot_id: hash(snapshot) }, diffs };
}

// Preparation is for initialized Implement runs only. Standalone/PR commands
// retain their existing behavior; never repair source ignore rules this late.
export async function prepareAssessment(root, ticket, scope) {
  const files = await assessmentPaths(root, ticket);
  const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
  const statePath = artifactOutputJoin(root, 'make-it-work', ticket, `${ticket}-state.md`);
  const { fields, audit } = parseState(await readFile(statePath, 'utf8'), statePath);
  if (fields.ticket !== ticket || fields.change_assessment_version !== '1') fail('Preparation requires an assessment-enabled Implement run.');
  if (skipsFinalAssessment(fields)) {
    const current = await readRunAssessment(root, ticket, fields, null, audit);
    if (current?.status === 'not-requested') return current;
  }
  await assertArtifactIgnored(path.join(root, 'make-it-work'));
  const workspace = fields.workspace_version === '1' ? JSON.parse(fields.workspace_contract) : null;
  if (workspace?.repos.some(repo => repo.comparison_base_sha) && Array.isArray(scope.repos)) {
    scope = { ...scope, repos: await Promise.all(scope.repos.map(async item => {
      const { path: repoPath, base } = item;
      const canonical = await realpath(artifactResolve(text(repoPath, 'Repository'))).catch(error => {
        if (error.code !== 'ENOENT') throw error;
        return null;
      });
      const selected = workspace.repos.find(repo => repo.root === canonical);
      if (selected && base !== selected.base) fail('Assessment base branch differs from the approved destination.');
      return { path: repoPath, base, comparison_base_sha: selected?.comparison_base_sha,
        name: workspace.repo_naming_version === 1 ? selected?.id : undefined };
    })) };
  }
  const { snapshot, diffs } = await captureScopeWithDiffs(scope, true);
  const current = await readAssessment(root, ticket, snapshot.repos);
  const sameRequest = current.scope?.label === snapshot.label && hash(current.scope?.reference ?? null) === hash(snapshot.reference);
  if (sameRequest && current.completeness !== 'unavailable') return { status: 'reused', ...compactAssessment(current) };

  // Deliberately invalid until the agent supplies inspection and measurements.
  // In particular, no path is pre-labelled assessed and no rating defaults Low.
  const input = { snapshot_id: snapshot.snapshot_id, rationale: '', limitations: [], repos: snapshot.repos.map(repo => repo.error
    ? { path: repo.path, assessed: false, reason: repo.error }
    : { path: repo.path, assessed: true, full_scope: false,
      coverage: repo.paths.map(file => ({ file, status: null, evidence: '' })),
      dependencies: '', verification: '', complexity_dimensions: [], risk_dimensions: [],
      measurements: null, metrics: [], measurement_limitation: '' }) };
  let outputs;
  const allocation = await writeSet(files.dir, `${ticket}-assessment-inputs-${snapshot.snapshot_id.slice(0, 12)}`, name => {
    outputs = { scope: `${name}-scope.json`, snapshot: `${name}-snapshot.json`, input: `${name}-evidence.json`,
      diffs: snapshot.repos.map((repo, i) => ({ path: repo.path, ...(repo.error ? { error: repo.error } : { file: `${name}-repo-${i + 1}.diff` }) })) };
    return {
      [outputs.scope]: JSON.stringify({ label: snapshot.label, reference: snapshot.reference, repos: snapshot.repos.map(repo => ({ path: repo.path, base: repo.base,
        ...(repo.comparison_base_sha !== undefined ? { comparison_base_sha: repo.comparison_base_sha } : {}),
        ...(repo.name && repo.name !== path.basename(repo.path) ? { name: repo.name } : {}) })) }, null, 2) + '\n',
      [outputs.snapshot]: JSON.stringify(snapshot, null, 2) + '\n',
      [outputs.input]: JSON.stringify(input, null, 2) + '\n',
      ...Object.fromEntries(outputs.diffs.filter(repo => repo.file).map(repo => [repo.file, diffs.get(repo.path)])),
    };
  });
  const relative = file => path.relative(root, path.join(path.dirname(allocation.files[0]), file));
  return { status: 'prepared', snapshot_id: snapshot.snapshot_id,
    scope: relative(outputs.scope), snapshot: relative(outputs.snapshot), input: relative(outputs.input),
    diffs: outputs.diffs.map(repo => repo.file ? { ...repo, file: relative(repo.file) } : repo) };
}

export function compactAssessment(report) {
  const result = {};
  for (const key of ['status', 'initial_risk', 'initial_rationale', 'complexity', 'risk', 'completeness', 'rationale', 'reason', 'stale', 'last_assessment', 'stale_history', 'reports', 'audit_warning']) {
    if (report[key] !== undefined) result[key] = report[key];
  }
  if (report.scope) result.snapshot_id = report.scope.snapshot_id;
  result.limitations = [...new Set([...(report.limitations ?? []), ...(report.repos ?? []).flatMap(repo => [
    ...(repo.reason ? [`${repo.path}: ${repo.reason}`] : []),
    ...(repo.measurement_limitation && repo.measurements === 'missing' ? [`${repo.path}: ${repo.measurement_limitation}`] : []),
    ...(repo.full_scope === false ? [`${repo.path}: relevant scope was not fully assessed.`] : []),
    ...(repo.coverage ?? []).filter(item => item.status === 'unsupported').map(item => `${repo.path} / ${item.file}: ${item.evidence}`),
  ])])];
  return result;
}
function dimensions(items, name) {
  if (!Array.isArray(items) || !items.length) fail(`${name} dimensions required.`);
  return items.map(item => {
    if (!levels.includes(item.rating)) fail(`Invalid ${name} rating.`);
    return { dimension: text(item.dimension, name), rating: item.rating, evidence: text(item.evidence, name) };
  });
}
export function assess(snapshot, input) {
  if (input.snapshot_id !== snapshot.snapshot_id) fail('Assessment evidence does not match the delivery snapshot.');
  if (!Array.isArray(input.repos) || input.repos.length !== snapshot.repos.length) fail('Evidence must account for every repository.');
  if (input.limitations !== undefined && (!Array.isArray(input.limitations) || input.limitations.some(item => typeof item !== 'string'))) fail('Limitations must be a list of evidence gaps.');
  const limitations = [...(input.limitations ?? [])];
  const repos = snapshot.repos.map(snap => {
    const matches = input.repos.filter(r => r.path === snap.path);
    if (matches.length !== 1) fail('Evidence must identify each repository exactly once.');
    const record = matches[0];
    if (snap.error || record.assessed === false) return { path: snap.path, complexity: null, risk: null, completeness: 'unavailable', reason: snap.error ?? text(record.reason, 'Unassessed scope') };
    const coverage = record.coverage;
    if (!Array.isArray(coverage) || coverage.length !== snap.paths.length || snap.paths.some(file => coverage.filter(c => c.file === file).length !== 1)) fail('Coverage must account for every changed path.');
    for (const item of coverage) {
      if (!['assessed', 'unsupported'].includes(item.status)) fail('Invalid coverage status.');
      text(item.evidence, 'File coverage');
    }
    text(record.dependencies, 'Relevant callers/dependencies');
    text(record.verification, 'Verification evidence');
    const complexity_dimensions = dimensions(record.complexity_dimensions, 'complexity');
    const risk_dimensions = dimensions(record.risk_dimensions, 'risk');
    if (!['complete', 'missing', 'inapplicable'].includes(record.measurements)) fail('Measurement availability required.');
    const metrics = record.metrics ?? [];
    if (record.measurements === 'complete' && typeof record.measurement_limitation === 'string' && record.measurement_limitation.trim()) {
      fail('Complete measurements cannot include a measurement limitation. Use measurements: missing, move partial observations into qualitative evidence, and leave metrics empty.');
    }
    if (record.measurements === 'missing' && metrics.length) fail('Missing measurements must leave metrics empty; retain manual or incomplete analysis as qualitative evidence and measurement_limitation, not analyzer values.');
    if (record.measurements === 'inapplicable' && record.non_executable !== true) fail('Inapplicable metrics require confirmed non-executable scope.');
    if (record.non_executable === true) text(record.non_executable_evidence, 'Non-executable confirmation');
    if (record.measurements === 'complete' && !metrics.length) fail('Complete measurements require analyzer results.');
    const metricRatings = [];
    for (const metric of metrics) {
      for (const key of ['file', 'symbol', 'command', 'evidence', 'inheritance']) text(metric[key], `Metric ${key}`);
      if (!snap.paths.includes(metric.file)) fail('Metrics must describe changed functions.');
      if (!['cyclomatic', 'cognitive'].includes(metric.kind) || !Number.isFinite(metric.value) || metric.value < 0) fail('Invalid analyzer measurement.');
      if (metric.kind === 'cognitive' && (!Number.isFinite(metric.threshold) || metric.threshold <= 0)) fail('Cognitive complexity requires the configured threshold.');
      metricRatings.push(metric.kind === 'cyclomatic' ? (metric.value <= 10 ? 'Low' : metric.value <= 20 ? 'Medium' : 'High') : metric.value > metric.threshold ? 'High' : 'Low');
    }
    if (record.measurements === 'missing') text(record.measurement_limitation, 'Missing measurements');
    const covered = record.full_scope === true && coverage.every(c => c.status === 'assessed');
    const complexity = covered ? record.non_executable === true ? 'Low' : max([...complexity_dimensions.map(d => d.rating), ...metricRatings]) : null;
    const risk = covered ? max([complexity, ...risk_dimensions.map(d => d.rating)]) : null;
    return { ...record, complexity_dimensions, risk_dimensions, metrics, complexity, risk,
      completeness: covered && record.measurements !== 'missing' ? 'complete' : 'partial' };
  });
  const usable = repos.some(r => r.completeness !== 'unavailable');
  return { version: 1, rubric_version: RUBRIC, timestamp: new Date().toISOString(), scope: snapshot,
    complexity: max(repos.map(r => r.complexity)), risk: max(repos.map(r => r.risk)),
    completeness: repos.every(r => r.completeness === 'complete') ? 'complete' : usable ? 'partial' : 'unavailable',
    rationale: text(input.rationale, 'Deciding rationale'), limitations, repos };
}
export function assessmentMarkdown(report) {
  const limitations = [...report.limitations];
  const repositories = report.repos.map(repo => {
    if (repo.completeness === 'unavailable') {
      limitations.push(`${repo.path}: not assessed — ${repo.reason}`);
      return `### ${repo.path}\n\nAssessment unavailable: ${repo.reason}`;
    }
    if (!repo.full_scope) limitations.push(`${repo.path}: relevant scope was not fully assessed.`);
    if (repo.measurements === 'missing') limitations.push(`${repo.path}: ${repo.measurement_limitation}`);
    const unsupported = repo.coverage.filter(item => item.status !== 'assessed');
    limitations.push(...unsupported.map(item => `${repo.path} / ${item.file}: ${item.evidence}`));
    const dimensions = [...repo.complexity_dimensions.map(item => `Code complexity — ${item.dimension}: ${item.rating}. ${item.evidence}`),
      ...repo.risk_dimensions.map(item => `Production risk — ${item.dimension}: ${item.rating}. ${item.evidence}`)];
    return `### ${repo.path}\n\nCode complexity: ${repo.complexity ?? 'Unknown'}; production change risk: ${repo.risk ?? 'Unknown'}; evidence: ${repo.completeness}.\n\n` +
      dimensions.map(item => `- ${item}`).join('\n') +
      `\n\n**Callers and dependencies:** ${repo.dependencies}\n\n**Verification evidence:** ${repo.verification}\n\n**Changed paths:**\n\n` +
      repo.coverage.map(item => `- \`${item.file}\`: ${item.status} — ${item.evidence}`).join('\n') +
      `\n\n**Measurements:** ${repo.measurements}${repo.measurements === 'missing' ? ` — ${repo.measurement_limitation}` : ''}\n\n` +
      repo.metrics.map(metric => `- \`${metric.file}\` / ${metric.symbol}: ${metric.kind} ${metric.value}${metric.threshold ? ` (configured threshold: ${metric.threshold})` : ''}. ${metric.inheritance}\n  Command: \`${metric.command}\`; evidence: ${metric.evidence}`).join('\n');
  });
  const opening = reportOpening({
    purpose: 'This report assesses how difficult the changes are to understand and how they could affect the running system. Use the ratings with their supporting evidence and gaps when planning the work.',
    outcome: assessmentSummary(report),
    matters: [report.rationale],
    action: report.completeness === 'complete' ? 'None required by this informational assessment.' : 'Consider the evidence gaps below before relying on the ratings. This assessment adds no approval gate.',
    limitations: [...new Set(limitations), ...(report.completeness !== 'complete' ? ['Assessment evidence is incomplete; unknown values do not mean low risk.'] : []),
      'Assessment completeness describes the assessment evidence, not implementation correctness or acceptance verification.'],
  });
  return `# Change assessment — ${report.scope.label}\n\n${opening}\n## Assessment details\n\n${repositories.join('\n\n')}\n\n## Evidence and exact revisions\n\nSnapshot: ${report.scope.snapshot_id}\n\nTimestamp: ${report.timestamp}; rubric: ${report.rubric_version}\n\n[JSON report](./${report.json_name})\n\n\`\`\`json\n${JSON.stringify(report, null, 2)}\n\`\`\`\n`;
}
export function assessmentSummary(report) {
  if (report.status === 'not-requested') return `Code complexity: Not assessed · Production risk: ${report.initial_risk ? `${report.initial_risk} (initial)` : 'Not assessed'} · Post-change assessment not requested`;
  if (report.stale && report.last_assessment) return `Code complexity: ${report.last_assessment.complexity} (stale) · Production change risk: ${report.last_assessment.risk} (stale) · current assessment unavailable — ${report.reason}`;
  if (report.completeness === 'unavailable') return `Assessment unavailable — ${report.reason ?? report.rationale}. Code complexity: Unknown · Production change risk: Unknown · unavailable`;
  return `Code complexity: ${report.complexity ?? 'Unknown'} · Production change risk: ${report.risk ?? 'Unknown'} · ${report.completeness}`;
}
export async function assessmentPaths(root, ticket) {
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(ticket)) fail('Unsafe assessment identifier.');
  const runDir = artifactOutputJoin(root, 'make-it-work', ticket);
  const dir = implementRunFor(path.join(runDir, 'probe.json')) ? path.join(runDir, 'reports') : runDir;
  const paths = suffix => {
    const stem = `${ticket}-${suffix}`;
    return { dir, stem, json: artifactOutputJoin(dir, `${stem}.json`), md: artifactOutputJoin(dir, `${stem}.md`) };
  };
  const current = paths('change-assessment');
  // Established assessments retain their names, keeping historical package links
  // valid. Never mask stale, failed or malformed current reports with legacy data.
  for (const candidate of [current, paths('complexity')]) {
    try { await access(candidate.json); return candidate; }
    catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return current;
}
async function atomic(file, content) {
  const tmp = `${file}.${randomUUID()}.tmp`;
  await writeFile(tmp, content); await rename(tmp, file);
}
export async function saveAssessment(root, ticket, report) {
  const files = await assessmentPaths(root, ticket);
  await mkdir(files.dir, { recursive: true });
  let previous;
  try { previous = JSON.parse(await readFile(files.json, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (previous && previous.completeness !== 'unavailable') {
    const history = `${files.stem}-stale-${hash(previous).slice(0, 16)}`;
    await atomic(artifactOutputJoin(files.dir, `${history}.json`), JSON.stringify(previous, null, 2) + '\n');
    await atomic(artifactOutputJoin(files.dir, `${history}.md`), '# Stale history — not a current assessment\n\n' + assessmentMarkdown({ ...previous, json_name: path.basename(artifactOutputJoin(files.dir, `${history}.json`)) }));
    report.stale_history = implementRunFor(path.join(files.dir, 'probe.json')) ? path.relative(root, artifactOutputJoin(files.dir, `${history}.md`)) : path.basename(artifactOutputJoin(files.dir, `${history}.md`));
  } else if (previous?.stale_history) report.stale_history = previous.stale_history;
  report.json_name = path.basename(files.json);
  const markdown = assessmentMarkdown(report);
  await atomic(files.md, markdown);
  await atomic(files.json, JSON.stringify(report, null, 2) + '\n');
  const result = { ...report, reports: { json: path.relative(root, files.json), markdown: path.relative(root, files.md) } };
  // Only an assessment-enabled Implement run at its final boundary gets audit/UI
  // updates. Standalone and legacy assessments remain report-only.
  const statePath = artifactOutputJoin(root, 'make-it-work', ticket, `${ticket}-state.md`);
  let stateMarkdown;
  try {
    stateMarkdown = await readFile(statePath, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return result;
    result.audit_warning = `Assessment reports saved; workflow state could not be read: ${error.message}`;
    return result;
  }
  try {
    if (/^change_assessment_version:\s*1\s*$/m.test(stateMarkdown)) {
      const { parseState, generateDashboard } = await import('../skills/implement/scripts/render-status.mjs');
      const { checkpointAssessment } = await import('../skills/implement/scripts/assessment-audit.mjs');
      if (await checkpointAssessment(statePath, parseState(stateMarkdown, statePath))) await generateDashboard(statePath);
    }
  } catch (error) {
    result.audit_warning = `Assessment reports saved; audit/dashboard update could not finish: ${error.message}`;
  }
  return result;
}
// Keep exact revision evidence intact. Only an assessment-enabled Implement
// state permits a HEAD-only difference when reading that run's assessment.
async function implementContentMatches(files, ticket, saved, current) {
  const withoutHeads = ({ snapshot_id, repos, ...scope }) => ({
    ...scope, repos: repos.map(({ head, ...repo }) => repo),
  });
  if (![saved, current].every(scope => scope.repos.length && scope.repos.every(repo =>
    !repo.error && typeof repo.head === 'string' && repo.head.length > 0))) return false;
  if (hash(withoutHeads(saved)) !== hash(withoutHeads(current))) return false;
  try {
    const statePath = artifactOutputJoin(implementRunFor(path.join(files.dir, 'probe.json'))?.directory ?? files.dir, `${ticket}-state.md`);
    const markdown = await readFile(statePath, 'utf8');
    const { parseState } = await import('../skills/implement/scripts/render-status.mjs');
    const { fields } = parseState(markdown, statePath);
    return fields.ticket === ticket && fields.change_assessment_version === '1';
  } catch {
    // Missing, unreadable and malformed state all retain exact matching.
    return false;
  }
}
// Presentation only: never create a canonical report or capture a Git snapshot
// for an intentionally omitted assessment. Actual report/history always wins.
export async function readRunAssessment(root, ticket, fields, snapshots = null, audit = []) {
  if (fields.change_assessment_version !== '1') return null;
  if (skipsFinalAssessment(fields)) {
    const files = await assessmentPaths(root, ticket);
    let found = audit.some(row => row.note?.id.startsWith('change-assessment:'));
    for (const file of [files.json, files.md]) {
      try { await access(file); found = true; }
      catch (error) { if (error.code !== 'ENOENT') found = true; }
    }
    if (!found) return initialAssessmentPresentation(fields);
  }
  const report = await readAssessment(root, ticket, snapshots);
  if (fields.change_assessment_policy !== undefined && report.reason === 'Not assessed yet' && audit.some(row => row.note?.id.startsWith('change-assessment:'))) return { ...report, reason: 'Recorded assessment evidence is missing.' };
  return report;
}
export async function readAssessment(root, ticket, snapshots = null) {
  try {
    const files = await assessmentPaths(root, ticket);
    const report = JSON.parse(await readFile(files.json, 'utf8'));
    if (report.version !== 1 || report.rubric_version !== RUBRIC) fail('Unsupported assessment report.');
    if (await readFile(files.md, 'utf8') !== assessmentMarkdown(report)) fail('Markdown and JSON reports disagree.');
    const reports = { json: path.relative(root, files.json), markdown: path.relative(root, files.md) };
    // A failed assessment stays unavailable even if the tree changes again. Do
    // not borrow ratings from archived history or replace its concrete failure.
    if (report.completeness === 'unavailable') return { ...report, reports };
    const current = snapshots ? { ...report.scope, repos: snapshots.map(({ diff, diff_file, ...r }) => r).sort((a,b) => a.path.localeCompare(b.path)) } : await captureScope(report.scope);
    const id = snapshots ? hash({ label: current.label, reference: current.reference, repos: current.repos }) : current.snapshot_id;
    if (id !== report.scope.snapshot_id && !await implementContentMatches(files, ticket, report.scope, current)) {
      const rated = ['complete', 'partial'].includes(report.completeness) && [report.complexity, report.risk].every(rating => levels.includes(rating));
      return { completeness: 'unavailable', complexity: null, risk: null, stale: true, reason: 'Delivery snapshot changed; reassessment required.',
        ...(rated ? { last_assessment: { complexity: report.complexity, risk: report.risk, completeness: report.completeness,
          timestamp: report.timestamp, snapshot_id: report.scope.snapshot_id, reports } } : {}),
        stale_history: implementRunFor(path.join(files.dir, 'probe.json')) ? path.relative(root, files.md) : path.basename(files.md) };
    }
    return { ...report, reports };
  } catch (error) {
    return { completeness: 'unavailable', complexity: null, risk: null, reason: error.code === 'ENOENT' ? 'Not assessed yet' : error.message };
  }
}
export function unavailable(snapshot, reason) {
  return { version: 1, rubric_version: RUBRIC, timestamp: new Date().toISOString(), scope: snapshot,
    completeness: 'unavailable', complexity: null, risk: null, reason, rationale: reason, limitations: [reason], repos: [] };
}
async function main(args) {
  const command = args.shift(), options = {};
  while (args.length) {
    const key = args.shift();
    if (key === '--compact') { options.compact = true; continue; }
    if (!['--scope', '--input', '--root', '--ticket', '--reason'].includes(key) || !args.length) fail('Invalid assessment option.');
    options[key.slice(2)] = args.shift();
  }
  if (!['prepare', 'snapshot', 'write', 'fail', 'check'].includes(command)) fail('Use prepare|snapshot|write|fail|check.');
  if (options.compact && !['write', 'fail', 'check'].includes(command)) fail('--compact applies to write|fail|check.');
  if (command === 'check') {
    const result = await readAssessment(options.root, options.ticket);
    return options.compact ? compactAssessment(result) : result;
  }
  const scope = JSON.parse(await readFile(options.scope, 'utf8'));
  if (command === 'prepare') return prepareAssessment(options.root, options.ticket, scope);
  const snapshot = await captureScope(scope);
  if (command === 'snapshot') return snapshot;
  const report = command === 'fail' ? unavailable(snapshot, text(options.reason, 'Failure reason')) : assess(snapshot, JSON.parse(await readFile(options.input, 'utf8')));
  const result = await saveAssessment(options.root, options.ticket, report);
  return options.compact ? compactAssessment(result) : result;
}
if (process.argv[1] && artifactResolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then(r => console.log(JSON.stringify(r))).catch(e => { console.error(e.message); process.exitCode = 1; });
