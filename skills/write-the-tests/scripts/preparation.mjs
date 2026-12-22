#!/usr/bin/env node
import { implementReportDirectory } from '../../../scripts/lib/implement-layout.mjs';
// Durable test-preparation evidence. It never executes commands or edits a plan.
import { planTestingScope, assertScopedCommand, regressionOmission } from '../../../scripts/lib/testing-scope.mjs';
import path from 'node:path';
import { assertProjectScope, checkProjectReceipt, configureProjectPreflight, preparationLock, projectPreflight } from './project-check.mjs';
import { scenarios as plannedScenarios, coverageSummary, coverageMarkdown, validateCoverage } from '../../../scripts/lib/test-coverage.mjs';
export { plannedScenarios };
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { readdir, realpath } from 'node:fs/promises';
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import { args, atomicWrite, cli, digest, fail, jsonInput, section, table, within, withLock } from '../../../scripts/lib/artifacts.mjs';
import { planImpact } from '../../implement/scripts/repo-impact.mjs';
import { planHash, parseSteps, declaresTestFile } from '../../../scripts/lib/plan.mjs';
import { reportOpening } from '../../../scripts/lib/report-opening.mjs';

function preparationOpening(data) {
  const count = result => data.entries.filter(entry => entry.result === result).length;
  const descriptions = {
    pass: 'Passing checks recorded during preparation',
    'expected-red': 'Tests failed as expected because the planned behavior is not implemented yet (expected red)',
    'accepted-failure': 'Known failing regression baselines retained by explicit decision',
    fail: 'Preparation failures',
    'not-run': 'Checks not run (assertions unexecuted; retain failed prerequisite commands separately)',
    exempt: 'Manual scenarios exempt from test preparation; not yet verified',
  };
  const limitations = data.entries.filter(entry => ['fail', 'not-run', 'accepted-failure', 'exempt'].includes(entry.result))
    .map(entry => `${entry.repo ?? 'manual'} / ${entry.scenario}: ${descriptions[entry.result]} — ${entry.reason}${entry.decision ? `; decision: ${entry.decision}` : ''}`);
  return reportOpening({
    purpose: 'This report explains which tests are prepared for the planned changes. Use it to see what is ready to run and what still needs attention; final implementation results come later.',
    outcome: data.status === 'blocked' ? 'Test preparation is blocked.' : data.status === 'not-applicable' ? 'Automated preparation does not apply; planned verification is manual.' : data.entries.some(entry => entry.result === 'not-run') ? 'Test files are prepared for execution; assertion evidence remains incomplete.' : 'Test preparation is ready for execution.',
    matters: Object.entries(descriptions).filter(([result]) => count(result)).map(([result, label]) => `${label}: ${count(result)} scenarios.`)
      .concat(data.entries.length ? [] : ['No scenario preparation evidence was recorded.']),
    action: data.status === 'blocked' ? 'Resolve the preparation blockers before execution.' : 'Continue through the existing execution and verification steps; preparation is not implementation completion.',
    limitations: ['These are preparation observations, not final acceptance results. Expected red is successful preparation, not a passing implementation.',
      ...(data.status === 'blocked' ? ['Preparation may be incomplete; missing scenarios remain unverified.'] : []), ...limitations],
  });
}

export const requiresPreparation = plan => /^\*\*Test preparation contract:\*\* 1\s*$/m.test(plan);
const text = (value, label) => {
  if (typeof value !== 'string' || !value.trim() || /[\r\n]/.test(value)) fail(`${label} must be a nonempty single line.`);
};
export function validatePreparation(data, plan) {
  if (data?.version !== 1 || data.plan_hash !== planHash(plan)) fail('Test preparation belongs to a different plan revision. Run write-the-tests.');
  if (!['ready', 'not-applicable', 'blocked'].includes(data.status) || !Array.isArray(data.entries)) fail('Invalid preparation status/entries.');
  validateCoverage(plan);
  const scope = planTestingScope(plan);
  const impact = planImpact(plan);
  const steps = parseSteps(plan), scenarios = plannedScenarios(plan), seen = new Set();
  for (const entry of data.entries) {
    if (impact && (!impact.repos.some(r => r.repo === entry.repo && r.classification !== 'context'))) fail('Test preparation cannot include context-only or unapproved repositories.');
    text(entry.scenario, 'Scenario');
    const identity = JSON.stringify([entry.repo ?? '', entry.scenario]);
    if (seen.has(identity)) fail('Duplicate preparation scenario.');
    seen.add(identity);
    if (!steps.some(step => step.number === entry.step)) fail('Preparation references an unknown step.');
    const scenario = scenarios.find(row => row.Scenario === entry.scenario && (!row.Repo || row.Repo === entry.repo));
    if (scenario?.Purpose && !/^Manual$/i.test(scenario.Type) && entry.kind !== scenario.Purpose.toLowerCase()) fail('Preparation kind disagrees with planned purpose.');
    if (!scenario) fail(`Preparation references an unknown scenario: ${entry.scenario}`);
    if (!['progression', 'regression', 'manual'].includes(entry.kind) || !['pass', 'expected-red', 'not-run', 'exempt', 'accepted-failure', 'fail'].includes(entry.result)) fail('Invalid preparation kind/result.');
    text(entry.reason, 'Preparation reason');
    if (entry.execution_permission !== undefined) {
      if (entry.execution_permission !== 'denied') fail('Invalid preparation execution permission.');
      if (entry.kind === 'manual' || entry.result !== 'not-run') fail('A permission-denied command requires automated not-run assertions.');
      if (data.status !== 'blocked') fail('A permission-denied preparation must be blocked.');
    }
    if (entry.result === 'accepted-failure') {
      text(entry.decision, 'Explicit baseline-failure decision');
      if (entry.kind !== 'regression') fail('Only a regression baseline can have an accepted failure.');
    }
    if (entry.result === 'expected-red' && entry.kind !== 'progression') fail('Only progression tests can have expected red.');
    if (entry.kind === 'manual') {
      if (!/^Manual$/i.test(scenario.Type) || entry.result !== 'exempt') fail('Manual preparation is exempt, never a verification pass.');
    } else {
      if (/^Manual$/i.test(scenario.Type) || entry.result === 'exempt') fail('Automated coverage cannot silently become manual/exempt.');
      assertScopedCommand(scope, entry.command, entry.scenario);
      for (const field of ['repo', 'file', 'cwd', 'command', 'evidence']) text(entry[field], `Preparation ${field}`);
      if (!path.isAbsolute(entry.cwd) || path.isAbsolute(entry.file)) fail('Use an absolute working directory and a repo-relative test file.');
      const step = steps[entry.step - 1];
      if (!Array.isArray(entry.additional_files ?? [])) fail('additional_files must be an array.');
      for (const file of [entry.file, ...(entry.additional_files ?? [])]) {
        text(file, 'Prepared file');
        if (path.isAbsolute(file) || !declaresTestFile(step, file)) fail('Prepared test file is not declared by its plan step.');
      }
    }
    if (entry.result === 'fail' && data.status !== 'blocked') fail('A failing preparation cannot be ready.');
  }
  if (data.status !== 'blocked') {
    for (const row of scenarios) if (!data.entries.some(entry => entry.scenario === row.Scenario && (!row.Repo || row.Repo === entry.repo))) fail(`Missing preparation for ${row.Scenario}.`);
    const automated = data.entries.some(entry => entry.kind !== 'manual');
    if ((data.status === 'not-applicable') === automated) fail('Not-applicable requires exclusively manual coverage.');
  }
  return data;
}

async function images(entries) {
  const files = new Map();
  for (const entry of entries.filter(entry => entry.kind !== 'manual')) {
    const root = await realpath(entry.cwd);
    for (const file of [entry.file, ...(entry.additional_files ?? [])]) {
      const absolute = await within(root, file);
      files.set(absolute, { cwd: root, file, sha256: digest(await readFile(absolute)) });
    }
  }
  return [...files.values()];
}
function stem(planPath) { return path.basename(artifactJoin(implementReportDirectory(planPath), path.basename(planPath, '.md') + '-tests-0.json')).slice(0, -6); }
export async function latestPreparation(planPath) {
  const prefix = stem(planPath);
  const names = (await readdir(implementReportDirectory(planPath))).filter(name => name.startsWith(prefix) && /^[1-9]\d*\.json$/.test(name.slice(prefix.length)));
  names.sort((a, b) => Number(b.slice(prefix.length, -5)) - Number(a.slice(prefix.length, -5)));
  return names.length ? path.join(implementReportDirectory(planPath), names[0]) : null;
}
export async function checkPreparation(planPath, { file, required = false, checkFiles = true } = {}) {
  const plan = await readFile(planPath, 'utf8');
  if (!required && !requiresPreparation(plan)) return { required: false, reason: 'Legacy plan retains its existing test evidence.' };
  const latest = await latestPreparation(planPath);
  if (!latest || file && path.resolve(file) !== latest) fail('Current test preparation missing. Run write-the-tests before execute.');
  const data = validatePreparation(JSON.parse(await readFile(latest, 'utf8')), plan);
  if (data.status === 'blocked') fail('Test preparation is blocked. Resolve it with write-the-tests before execute.');
  const preflight = await projectPreflight(planPath, plan, data.status);
  if (preflight && data.project_preflight_base !== preflight.base) {
    fail('Current preparation lacks a project test preflight for this base. Run write-the-tests.');
  }
  if (!Array.isArray(data.files) || data.files.length !== new Set(data.entries.filter(entry => entry.kind !== 'manual').flatMap(entry => [entry.file, ...(entry.additional_files ?? [])].map(file => path.resolve(entry.cwd, file)))).size) fail('Missing prepared-file snapshots.');
  if (preflight) assertProjectScope(preflight.files, data.files);
  if (checkFiles) {
    const current = await images(data.entries);
    if (JSON.stringify(current) !== JSON.stringify(data.files)) fail('Prepared test files changed. Run write-the-tests to refresh evidence.');
  }
  await readFile(await within(implementReportDirectory(planPath), data.report));
  return { required: true, ...data, file: latest, reportPath: path.join(implementReportDirectory(planPath), data.report) };
}
export async function recordPreparation(planPath, input) {
  const plan = await readFile(planPath, 'utf8');
  const data = validatePreparation(input, plan);
  return withLock(preparationLock(planPath), async () => {
    const previous = await latestPreparation(planPath);
    const number = previous ? Number(path.basename(previous).slice(stem(planPath).length, -5)) + 1 : 1;
    const base = stem(planPath) + number;
    const file = path.join(implementReportDirectory(planPath), base + '.json'), report = base + '.md';
    const saved = { ...data, files: await images(data.entries), report };
    // Only a successful check can set the binding, even when re-recording an older report.
    delete saved.project_preflight_base;
    const preflight = await projectPreflight(planPath, plan, data.status);
    if (preflight) {
      assertProjectScope(preflight.files, saved.files);
      await checkProjectReceipt(preflight, plan, saved.files);
      saved.project_preflight_base = preflight.base;
      if (await readFile(planPath, 'utf8') !== plan) fail('Plan changed during project test preflight.');
    }
    const lines = data.entries.map(entry => `- ${entry.scenario} (${entry.repo ?? 'manual'}, step ${entry.step}): ${entry.result} — ${entry.reason}${entry.decision ? `\n  Decision: ${entry.decision}` : ''}${entry.command ? `\n  Command: ${entry.command}\n  Run from: ${entry.cwd}\n  Test: ${entry.file}\n  Evidence: ${entry.evidence}` : ''}`);
    await atomicWrite(path.join(implementReportDirectory(planPath), report), `# Test Preparation\n\n${preparationOpening(data)}\n${planTestingScope(plan)?.mode === 'progression-only' ? regressionOmission + '\n' : ''}\n## Preparation details\n\nPlan: ${path.basename(planPath)}\n\nPlan revision: ${data.plan_hash}\n\nPreparation outcome: ${data.status}\n\nEarlier numbered preparation reports are historical.\n\n${coverageMarkdown(coverageSummary(plan, data))}\n${lines.join('\n\n')}\n`);
    await atomicWrite(file, JSON.stringify(saved, null, 2) + '\n');
    return { file, report: path.join(implementReportDirectory(planPath), report), status: data.status };
  });
}
cli(import.meta.url, async argv => {
  const o = args(argv, ['--plan', '--input', '--file', '--required', '--check-files']);
  if (!o.plan) fail('Usage: preparation.mjs configure-preflight|check|record --plan PLAN [--input JSON] [--required 1]');
  planTestingScope(await readFile(path.resolve(o.plan), 'utf8'), { required: true });
  if (o.command === 'configure-preflight') return configureProjectPreflight(path.resolve(o.plan), await jsonInput(o.input));
  if (o.command === 'record') return recordPreparation(path.resolve(o.plan), await jsonInput(o.input));
  if (o.command === 'check') return checkPreparation(path.resolve(o.plan), { file: o.file, required: o.required === '1', checkFiles: o['check-files'] !== '0' });
  fail('Unknown preparation command.');
});
