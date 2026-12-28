#!/usr/bin/env node
// A maintainer invokes this locally; CI must never run it.
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { EVAL_ROOT, REPO_ROOT, validateEvalTree } from './validate.mjs';
import { runBatches } from './run-batches.mjs';
import { selectSuite, failureCategory } from './suite-policy.mjs';
import { gradeHeadlessCase } from './grade-headless.mjs';
import { contextMetrics } from './context-metrics.mjs';
import { caseTools, pluginEvalArgs, caseWorkingDirectory, caseFixturePluginArgs } from './run-suite-args.mjs';
import { beginSmoke } from './smoke-policy.mjs';
import { runCommand } from './run-command.mjs';
import { rmSync } from 'node:fs';

const argv = process.argv.slice(2);
const tier = argv[0];
const dryRun = argv.includes('--dry-run');
const pr = argv.find(arg => arg.startsWith('--pr='))?.slice(5);
const ready = argv.includes('--ready');
const retryFailed = argv.includes('--retry-failed');
const budgetArg = argv.find((arg) => arg.startsWith('--max-cost-usd='));
const caseBudgetArg = argv.find(arg => arg.startsWith('--case-budget-usd='));
const maxCaseBudget = caseBudgetArg ? Number(caseBudgetArg.split('=')[1]) : tier === 'smoke' ? 2 : Infinity;
const modelArg = argv.find((arg) => arg.startsWith('--model='));
const model = modelArg?.slice('--model='.length);
const judgeModelArg = argv.find((arg) => arg.startsWith('--judge-model='));
const judgeModel = judgeModelArg?.slice('--judge-model='.length);
const caseArgs = argv.filter((arg) => arg.startsWith('--case='));
const requestedCases = caseArgs.map((arg) => arg.slice('--case='.length));
const skills = argv.filter(arg => arg.startsWith('--skill=')).map(arg => arg.slice(8));
const shard = argv.find(arg => arg.startsWith('--shard='))?.slice(8);
const concurrencyArg = argv.find(arg => arg.startsWith('--concurrency='))?.slice(14);
let budget = budgetArg ? Number(budgetArg.split('=')[1]) : tier === 'critical' ? 20 : tier === 'full' ? 45 : 12;

if (!['smoke', 'critical', 'extended', 'full'].includes(tier) || !Number.isFinite(budget) || budget <= 0 ||
    (caseBudgetArg && (tier !== 'smoke' || !Number.isFinite(maxCaseBudget) || maxCaseBudget <= 0)) ||
    skills.some(skill => !skill) || (concurrencyArg !== undefined && (!/^[1-9]\d*$/.test(concurrencyArg) || (tier !== 'smoke' && Number(concurrencyArg) > 4))) || requestedCases.some((name) => !name) || model === '' || judgeModel === '' ||
    argv.some((arg, index) => index > 0 && arg !== '--dry-run' &&
      !arg.startsWith('--max-cost-usd=') && !arg.startsWith('--case-budget-usd=') && !arg.startsWith('--case=') && !arg.startsWith('--model=') &&
      !arg.startsWith('--judge-model=') && !arg.startsWith('--skill=') && !arg.startsWith('--shard=') && !arg.startsWith('--concurrency=') &&
      !arg.startsWith('--pr=') && arg !== '--ready' && arg !== '--retry-failed') ||
    (tier !== 'smoke' && (pr !== undefined || ready || retryFailed))) {
  process.stderr.write('Usage: node evals/run-suite.mjs <smoke|critical|extended|full> [--dry-run] [--case=NAME ...] [--skill=NAME ...] [--shard=I/N] [--concurrency=N] [--max-cost-usd=N] [--model=ID] [--judge-model=ID] [smoke: --pr=NUMBER --ready [--retry-failed] [--case-budget-usd=N]]\n');
  process.exit(64);
}

const { cases, suites, errors } = await validateEvalTree();
if (errors.length) {
  errors.forEach((error) => process.stderr.write(`ERROR: ${error}\n`));
  process.exit(1);
}
let selected;
try { selected = selectSuite({ cases, suites, tier, requestedCases, skills, shard }); }
catch (error) { process.stderr.write(error.message + '\n'); process.exit(64); }
if (tier === 'smoke' && !budgetArg) budget = selected.length * maxCaseBudget;
let concurrency = concurrencyArg ? Math.min(Number(concurrencyArg), selected.length) : tier === 'smoke' ? selected.length : tier === 'critical' ? Math.min(3, selected.length) : 1;
if (dryRun) {
  for (const item of selected) {
    const mode = suites.headless.includes(item.name) ? 'headless + automated grading' : 'plugin eval';
    process.stdout.write(`${item.skill}\t${item.name}\t${mode}\n`);
  }
  await new Promise(resolve => process.stdout.write(`${selected.length} cases; ${concurrency} concurrent; budget $${budget.toFixed(2)}${tier === 'smoke' ? `; per-case cap $${maxCaseBudget.toFixed(2)}` : ''}. No model invoked.\n`, resolve));
  process.exit(0);
}

const git = (...args) => spawnSync('git', ['-C', REPO_ROOT, ...args], { encoding: 'utf8' });
const before = { head: git('rev-parse', 'HEAD').stdout.trim(), status: git('status', '--porcelain').stdout };
const stamp = new Date().toISOString().replaceAll(/[:.]/g, '-');
const reportRoot = process.env.MIW_EVAL_REPORT_ROOT || path.join(EVAL_ROOT, 'results');
const reportDir = path.join(reportRoot, `${tier}-${stamp}`);
let smoke;
let releaseSmokeOnExit;
if (tier === 'smoke') {
  try {
    if (requestedCases.length || skills.length || shard) throw new Error('Smoke selection is automatic: first run covers the suite; --retry-failed selects only unresolved cases. Use full --case=NAME for development diagnostics.');
    if (before.status || !before.head) throw new Error('Commit the finished PR changes before its smoke run; the checkout must be clean.');
    if (process.env.MIW_EVAL_SOURCE_COMMIT && process.env.MIW_EVAL_SOURCE_COMMIT !== before.head) throw new Error('Smoke must run directly against its recorded source commit.');
    const common = git('rev-parse', '--path-format=absolute', '--git-common-dir');
    if (common.status !== 0) throw new Error('Cannot locate shared Git directory for smoke ledger.');
    smoke = await beginSmoke({ directory: path.join(common.stdout.trim(), 'miw-smoke'), pr, ready, retryFailed,
      names: selected.map(item => item.name), commit: before.head, report: reportDir });
    releaseSmokeOnExit = () => rmSync(smoke.lock, { recursive: true, force: true });
    process.on('exit', releaseSmokeOnExit);
    selected = selected.filter(item => smoke.selected.includes(item.name));
    concurrency = Math.min(concurrency, selected.length);
    if (!budgetArg) budget = selected.length * maxCaseBudget;
  } catch (error) { process.stderr.write(error.message + '\n'); process.exit(64); }
}

const auth = spawnSync('claude', ['auth', 'status', '--json'], { encoding: 'utf8' });
let loggedIn = false;
try { loggedIn = auth.status === 0 && JSON.parse(auth.stdout).loggedIn === true; } catch { /* fail closed */ }
if (!loggedIn) {
  process.stderr.write('Claude Code is not signed in for this shell. Run `claude auth login` interactively, then retry. No model run started.\n');
  process.exit(69);
}

await mkdir(reportDir, { recursive: true });
const version = spawnSync('claude', ['--version'], { encoding: 'utf8' });
if (version.status !== 0) throw new Error('Claude Code is not installed or available on PATH');
const summary = {
  pr, smokeLedger: smoke?.file, smokeAttempt: smoke ? (retryFailed ? 'retry-failed' : 'initial') : undefined,
  tier, requestedCases, skills, shard, selectedCases: selected.map(item => item.name), partialSelection: Boolean(requestedCases.length || skills.length || shard || retryFailed), startedAt: new Date().toISOString(),
  commit: process.env.MIW_EVAL_SOURCE_COMMIT || before.head,
  snapshotCommit: process.env.MIW_EVAL_SOURCE_COMMIT ? before.head : undefined,
  claudeVersion: version.stdout.trim(), budgetUsd: budget,
  ...(tier === 'smoke' ? { caseBudgetUsd: maxCaseBudget } : {}), concurrency, cases: [],
};
function command(binary, args, cwd, timeoutSeconds) {
  return runCommand(binary, args, { cwd, timeout: (timeoutSeconds + 30) * 1000 });
}

function promptConfig(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error('prompt.md has no frontmatter');
  const tools = match[1].match(/^allowed_tools:\s*\[([^\]]*)\]/m)?.[1]
    .split(',').map((tool) => tool.trim()).filter(Boolean) ?? [];
  const maxTurns = Number(match[1].match(/^max_turns:\s*(\d+)/m)?.[1] ?? 100);
  const timeoutSeconds = Number(match[1].match(/^timeout_seconds:\s*(\d+)/m)?.[1] ?? 1800);
  return { tools, maxTurns, timeoutSeconds, body: match[2].trim() };
}

async function runCase(item, remaining) {
  const caseReportDir = path.join(reportDir, item.name);
  await mkdir(caseReportDir, { recursive: true });
  const prompt = promptConfig(await readFile(path.join(item.dir, 'prompt.md'), 'utf8'));
  await writeFile(path.join(caseReportDir, 'input-prompt.md'), prompt.body + '\n');
  const tools = caseTools({ skill: item.skill, name: item.name, tools: prompt.tools, suites });
  const headless = suites.headless.includes(item.name);
  let result;
  let caseCost = 0;
  let status = 'failed';
  let detail = '';
  let subtype = '';
  let runtimeError = false;
  let graderError = false;
  let fixtureDir, workingDirectory;
  let contextMetricsReport = null;
  if (headless) {
    fixtureDir = await mkdtemp(path.join(os.tmpdir(), 'make-it-work-eval-'));
    if (item.scaffold) {
      const fixture = await command('bash', [path.join(item.dir, 'fixture.sh')], fixtureDir, 120);
      if (fixture.status !== 0) {
        await writeFile(path.join(caseReportDir, 'fixture-error.txt'), `${fixture.stdout}\n${fixture.stderr}`);
        return { name: item.name, skill: item.skill, mode: 'headless', costUsd: 0,
          status: 'failed', failureCategory: 'infrastructure', detail: 'fixture setup failed', fixtureDir };
      }
    }
    let fixturePluginArgs;
    try {
      workingDirectory = await caseWorkingDirectory(fixtureDir, suites.workingDirectories?.[item.name]);
      fixturePluginArgs = await caseFixturePluginArgs(fixtureDir, suites.fixturePlugins?.[item.name]);
    }
    catch (error) {
      return { name: item.name, skill: item.skill, mode: 'headless', costUsd: 0,
        status: 'failed', failureCategory: 'infrastructure', detail: `Invalid fixture directory configuration: ${error.message}`, fixtureDir };
    }
    const args = ['-p', prompt.body, '--plugin-dir', REPO_ROOT, ...fixturePluginArgs, '--allowedTools', ...tools,
      '--max-turns', String(prompt.maxTurns), '--max-budget-usd', remaining.toFixed(2),
      '--output-format', 'stream-json', '--verbose', ...(model ? ['--model', model] : [])];
    result = await command('claude', args, workingDirectory, prompt.timeoutSeconds);
    await writeFile(path.join(caseReportDir, 'transcript.jsonl'), result.stdout || '');
    await writeFile(path.join(caseReportDir, 'stderr.txt'), result.stderr || '');
    // Optional observations never change a behavioral verdict or fabricate zero usage.
    try {
      const metrics = contextMetrics(result.stdout || '', { instructionRoots: [REPO_ROOT] });
      await writeFile(path.join(caseReportDir, 'context-metrics.json'), JSON.stringify(metrics, null, 2) + '\n');
      contextMetricsReport = path.relative(REPO_ROOT, path.join(caseReportDir, 'context-metrics.json'));
    } catch { /* The summary's null report explicitly leaves telemetry unavailable. */ }

    try {
      const data = result.stdout.trim().split('\n').filter((line) => line.startsWith('{'))
        .map((line) => JSON.parse(line))
        .findLast((line) => line.type === 'result');
      if (!data) throw new Error('No final result in transcript');
      caseCost = Number(data.total_cost_usd ?? 0);
      subtype = data.subtype ?? '';
      runtimeError = Boolean(result.error || data.is_error);
      if (result.status === 0 && !data.is_error && !result.error) {
        const grading = await gradeHeadlessCase({
          graderDir: path.join(item.dir, 'graders'), transcript: result.stdout,
          fixtureDir, budgetUsd: Math.max(0, remaining - caseCost), judgeModel, userPrompt: prompt.body,
          evidenceFiles: suites.graderEvidenceFiles?.[item.name],
        });
        caseCost += grading.judgeCostUsd;
        graderError = grading.verdicts.some(entry => /^Grader error:/.test(entry.detail ?? ''));
        await writeFile(path.join(caseReportDir, 'grader-results.json'),
          JSON.stringify(grading, null, 2) + '\n');
        status = grading.passed ? 'passed' : 'failed';
        detail = grading.passed ? '' : grading.verdicts.filter((entry) => !entry.passed)
          .map((entry) => `${entry.name}: ${entry.detail}`).join('; ');
      } else detail = data.result || data.subtype || 'Claude returned an error';
    } catch (error) {
      runtimeError = true;
      detail = error.message || result.error?.message || `Claude exited ${result.status ?? 'without a status'}`;
    }
  } else {
    const args = pluginEvalArgs({ name: item.name, caseReportDir, remaining,
      tools, scaffold: item.scaffold, model, judgeModel });
    result = await command('claude', args, REPO_ROOT, prompt.timeoutSeconds);
    await writeFile(path.join(caseReportDir, 'runner-stdout.txt'), result.stdout || '');
    await writeFile(path.join(caseReportDir, 'runner-stderr.txt'), result.stderr || '');
    try {
      const data = JSON.parse(await readFile(path.join(caseReportDir, 'aggregate-result.json'), 'utf8'));
      caseCost = Number(data.costUsd ?? 0);
      subtype = data.partialReason ?? '';
      runtimeError = Boolean(result.error || data.partial);
      const evaluated = data.cases.find((entry) => entry.name === item.name);
      const arm = evaluated?.arms?.with?.[0];
      const votes = arm?.graders ?? [];
      const hardFailure = votes.some((vote) => !vote.passed &&
        evaluated.graders.find((grader) => grader.name === vote.name)?.type !== 'llm');
      const judgeFailure = votes.some((vote) => !vote.passed);
      status = result.status !== 0 || data.partial || !evaluated || !arm || arm.error ||
        arm.skippedPaidGraders || votes.length !== evaluated.graders.length || hardFailure ? 'failed' :
        judgeFailure ? 'failed' : 'passed';
      detail = data.partialReason === 'auth_failed' ? 'Claude Code authentication failed' :
        hardFailure ? 'Machine grader failed' : judgeFailure ? 'LLM grader failed' : '';
    } catch {
      runtimeError = true;
      detail = result.error?.message || `Eval exited ${result.status ?? 'without a report'}`;
    }
  }
  return { name: item.name, skill: item.skill, mode: headless ? 'headless' : 'plugin-eval',
    costUsd: caseCost, status, failureCategory: failureCategory({ status, subtype, detail, runtimeError, graderError }), detail, fixtureDir, workingDirectory,
    report: path.relative(REPO_ROOT, caseReportDir), contextMetricsReport };
}

process.stdout.write(`Running ${tier}: ${selected.length} cases, ${concurrency} concurrent, cost limit $${budget.toFixed(2)}.\n`);
process.stdout.write(`Reports: ${reportDir}\n`);
const run = await runBatches(selected, {
  concurrency, budget, maxCaseBudget, runCase,
  onStart: (item) => process.stdout.write(`→ ${item.name}\n`),
  onResult: async (entry, cost) => {
    summary.cases.push(entry);
    process.stdout.write(`  ${entry.name}: ${entry.status}; reported usage $${entry.costUsd.toFixed(2)}${entry.detail ? `; ${entry.detail}` : ''}\n`);
    await writeFile(path.join(reportDir, 'summary.json'), JSON.stringify({ ...summary, costUsd: cost }, null, 2) + '\n');
    if (smoke) await smoke.record(entry, before.head === git('rev-parse', 'HEAD').stdout.trim() && before.status === git('status', '--porcelain').stdout);
  },
});
const { cost } = run;
summary.stopped = run.stopped;
summary.failureCounts = Object.fromEntries(['unclassified', 'grader', 'infrastructure', 'budget'].map(category => [category, summary.cases.filter(entry => entry.failureCategory === category).length]));
summary.selectionComplete = !run.stopped && summary.cases.length === selected.length;
const after = { head: git('rev-parse', 'HEAD').stdout.trim(), status: git('status', '--porcelain').stdout };
summary.repoUnchanged = before.head === after.head && before.status === after.status;
summary.completedAt = new Date().toISOString();
summary.costUsd = cost;
await writeFile(path.join(reportDir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
if (smoke) {
  const passed = await smoke.finish(summary);
  process.removeListener('exit', releaseSmokeOnExit);
  await smoke.release();
  process.stdout.write(`PR #${pr} cumulative smoke: ${passed ? 'PASS' : 'UNRESOLVED'}. Ledger: ${smoke.file}\n`);
}
if (!summary.repoUnchanged) process.stderr.write('ERROR: Plugin checkout changed during the run. Inspect it before trusting results.\n');
const failed = summary.cases.filter((entry) => entry.status === 'failed').length;
process.stdout.write(`${summary.cases.length}/${selected.length} cases run; ${failed} failed; reported usage $${cost.toFixed(2)}.\n`);
if (failed || summary.stopped || summary.cases.length !== selected.length || !summary.repoUnchanged) process.exitCode = 1;
