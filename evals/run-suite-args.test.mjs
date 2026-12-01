import { artifactJoin } from '../scripts/lib/artifact-path.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync, execFileSync } from 'node:child_process';
import { caseTools, pluginEvalArgs, caseWorkingDirectory, caseFixturePluginArgs } from './run-suite-args.mjs';
import { chmod, mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('dry-run starts every selected smoke case concurrently and leaves full sequential', () => {
  const script = new URL('./run-suite.mjs', import.meta.url);
  const smokeCount = JSON.parse(readFileSync(new URL('./suites.json', import.meta.url), 'utf8')).smoke.length;
  for (const [args, expected] of [
    [['smoke'], new RegExp(`${smokeCount} cases; ${smokeCount} concurrent;`)],
    [['smoke', '--case=deliver-no-package', '--case=rr-full-pass'], /2 cases; 2 concurrent;/],
    [['full'], /\d+ cases; 1 concurrent;/],
  ]) {
    const result = spawnSync(process.execPath, [script.pathname, ...args, '--dry-run'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, expected);
  }
});

test('paid smoke refuses manual subsets before Claude authentication or invocation', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'smoke-cli-guard-'));
  try {
    const log = path.join(directory, 'calls');
    const mock = path.join(directory, 'claude');
    await writeFile(mock, '#!/bin/sh\nprintf called >> "$SMOKE_CLI_LOG"\nexit 99\n');
    await chmod(mock, 0o755);
    const result = spawnSync(process.execPath, [new URL('./run-suite.mjs', import.meta.url).pathname,
      'smoke', '--pr=123', '--ready', '--case=deliver-no-package'], {
      encoding: 'utf8', env: { ...process.env, PATH: `${directory}:${process.env.PATH}`, SMOKE_CLI_LOG: log },
    });
    assert.equal(result.status, 64);
    assert.match(result.stderr, /selection is automatic/);
    await assert.rejects(readFile(log), { code: 'ENOENT' });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('scripted skills get only their declared helper tools while unrelated cases retain their own tools', () => {
  const suites = { requiredToolsBySkill: { 'slice-the-epic': ['Read', 'Bash'] }, extraTools: { example: ['Write'] } };
  assert.deepEqual(caseTools({ skill: 'slice-the-epic', name: 'example', tools: ['Write'], suites }), ['Write', 'Read', 'Bash']);
  assert.deepEqual(caseTools({ skill: 'other', name: 'other-case', tools: [], suites }), []);
});

test('omits --allow-tools when a case has no allowed tools', () => {
  const args = pluginEvalArgs({ name: 'negative-control', caseReportDir: '/tmp/report',
    remaining: 2, tools: [], scaffold: false });
  assert.equal(args.includes('--allow-tools'), false);
  assert.deepEqual(args.slice(-2), ['--max-cost-usd', '2.00']);
});

test('leaves the case model to plugin eval when none is given', () => {
  const args = pluginEvalArgs({ name: 'deliver-no-package', caseReportDir: '/tmp/report',
    remaining: 2, tools: [], scaffold: false });
  assert.equal(args.includes('--model'), false);
});

test('passes an explicit case model through', () => {
  const args = pluginEvalArgs({ name: 'deliver-no-package', caseReportDir: '/tmp/report',
    remaining: 2, tools: [], scaffold: false, model: 'claude-sonnet-5-5' });
  assert.equal(args[args.indexOf('--model') + 1], 'claude-sonnet-5-5');
});

test('passes an explicit judge model through', () => {
  const args = pluginEvalArgs({ name: 'find-the-repos-happy-path', caseReportDir: '/tmp/report',
    remaining: 2, tools: [], scaffold: false, judgeModel: 'claude-sonnet-5-5' });
  assert.equal(args[args.indexOf('--judge-model') + 1], 'claude-sonnet-5-5');
});

test('passes allowed tools and scaffold for a Bash-enabled case', () => {
  const args = pluginEvalArgs({ name: 'implement-autopilot-full', caseReportDir: '/tmp/report',
    remaining: 5, tools: ['Read', 'Bash'], scaffold: true });
  assert.deepEqual(args.slice(-4), ['--allow-tools', 'Read', 'Bash', '--scaffold']);
});


test('headless workdir starts inside the selected repo and rejects traversal, files and escaping links', async (t) => {
  const root = await mkdtemp(artifactJoin(os.tmpdir(), 'eval-working-directory-'));
  const outside = await mkdtemp(artifactJoin(os.tmpdir(), 'eval-working-directory-outside-'));
  t.after(() => Promise.all([rm(root, { recursive: true, force: true }), rm(outside, { recursive: true, force: true })]));
  const child = artifactJoin(root, 'connector-app');
  await mkdir(child); await writeFile(artifactJoin(root, 'file.txt'), 'text');
  await symlink(outside, artifactJoin(root, 'escape'));
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: child });
  assert.equal(await caseWorkingDirectory(root), await realpath(root));
  const cwd = await caseWorkingDirectory(root, 'connector-app');
  assert.equal(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trim(), await realpath(child));
  for (const invalid of ['', '../outside', '/tmp', 'connector-app/../../outside', 'connector-app\\..\\outside', 'file.txt', 'escape', 'missing']) {
    await assert.rejects(caseWorkingDirectory(root, invalid));
  }
});

test('fixture plugins use repeatable CLI flags and reject missing or escaped directories', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'fixture-plugins-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const name of ['feature-dev', 'other']) {
    await mkdir(path.join(root, name, '.claude-plugin'), { recursive: true });
    await writeFile(path.join(root, name, '.claude-plugin/plugin.json'), JSON.stringify({ name }));
  }
  await symlink(os.tmpdir(), path.join(root, 'escape'));
  assert.deepEqual(await caseFixturePluginArgs(root), []);
  assert.deepEqual(await caseFixturePluginArgs(root, ['feature-dev', 'other']),
    ['--plugin-dir', path.join(await realpath(root), 'feature-dev'), '--plugin-dir', path.join(await realpath(root), 'other')]);
  for (const relative of ['..', '/tmp', 'escape', 'missing', '.']) {
    await assert.rejects(caseFixturePluginArgs(root, [relative]));
  }
});

test('critical, skill filters and shards dry-run without authentication or model calls', () => {
  const script = new URL('./run-suite.mjs', import.meta.url).pathname;
  for (const args of [['critical'], ['extended', '--shard=1/4'], ['full', '--skill=execute', '--concurrency=2']]) {
    const result = spawnSync(process.execPath, [script, ...args, '--dry-run'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr); assert.match(result.stdout, /No model invoked/);
    if (args.includes('--skill=execute')) assert.doesNotMatch(result.stdout, /^implement\t/m);
  }
  for (const args of [['full', '--skill=unknown'], ['full', '--shard=0/4'], ['full', '--concurrency=0'], ['full', '--concurrency=5'], ['full', '--skill='], ['full', '--shard=']]) {
    const result = spawnSync(process.execPath, [script, ...args, '--dry-run'], { encoding: 'utf8' });
    assert.notEqual(result.status, 0);
  }
});
