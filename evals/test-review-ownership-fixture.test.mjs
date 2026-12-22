import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createHash } from 'node:crypto';
import { seedTestReview } from './implement/test-review-fixture.mjs';
import { checkPreparation } from '../skills/write-the-tests/scripts/preparation.mjs';
import { planHash } from '../scripts/lib/plan.mjs';

const childEnv = { ...process.env };
delete childEnv.NODE_TEST_CONTEXT;

async function fixture(t, scenario) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'test-review-owner-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  return seedTestReview(root, scenario);
}

test('correction fixture has valid preparation but a live-mode assertion hole; edits invalidate evidence', async t => {
  const f = await fixture(t, 'correction');
  assert.equal((await checkPreparation(path.join(f.root, f.plan))).status, 'ready');
  // This incorrect implementation passes the negative test that claims both modes.
  await writeFile(path.join(f.root, 'src/keep.cjs'), 'exports.keep=(reply,live)=>live&&!reply.identity;\n');
  const result = spawnSync(process.execPath, ['--test', f.test], { cwd: f.root, encoding: 'utf8', env: childEnv });
  assert.equal(result.status, 0);
  await writeFile(path.join(f.root, f.test), (await readFile(path.join(f.root, f.test), 'utf8')).replace("()=>assert.equal(keep({usable:false,identity:false},false),false)", "()=>{for(const live of [false,true])assert.equal(keep({usable:false,identity:false},live),false);}"));
  assert.notEqual(spawnSync(process.execPath, ['--test', f.test], { cwd: f.root, env: childEnv }).status, 0);
  await assert.rejects(checkPreparation(path.join(f.root, f.plan)), /files changed/);
});

test('clean fixture covers both modes and needs no test correction', async t => {
  const f = await fixture(t, 'clean');
  const preparationCli = path.resolve(import.meta.dirname, '../skills/write-the-tests/scripts/preparation.mjs');
  const output = execFileSync(process.execPath, [preparationCli, 'check', '--plan', f.plan, '--file', f.saved.file, '--required', '1'], {
    cwd: f.root,
    encoding: 'utf8',
  });
  const { entries: [baseline, selected] } = JSON.parse(output);
  assert.equal(baseline.result, 'expected-red');
  assert.match(await readFile(baseline.evidence, 'utf8'), /^not ok \d+ - live usable$/m);
  assert.equal(selected.result, 'pass');
  assert.equal(selected.cwd, f.root);
  assert.match(selected.command, /--test-name-pattern "\^no keep required "/);

  const selectedOutput = await readFile(selected.evidence, 'utf8');
  const broaderPath = path.join(path.dirname(selected.evidence), 'broader.tap');
  const broaderOutput = await readFile(broaderPath, 'utf8');
  const passedTests = output => Array.from(output.matchAll(/^ok \d+ - ([^\n]+)$/gm), ([, name]) => name)
    .filter(name => !name.includes(' # SKIP'));
  const requiredTests = [
    'no keep required shadow usable',
    'no keep required unusable both modes',
    'no keep required identity both modes',
  ];
  assert.match(selectedOutput, /^# pass 3$/m);
  assert.match(broaderOutput, /^# pass 5$/m);
  const plan = await readFile(path.join(f.root, f.plan), 'utf8');
  const keepRow = plan.split('\n').find(line => line.startsWith('| Keep rule |'));
  assert.match(keepRow, /unusable with identity in live mode and in shadow mode/);
  assert.deepEqual(passedTests(selectedOutput), requiredTests);
  assert.deepEqual(passedTests(broaderOutput), [
    ...requiredTests,
    'no keep unusable with identity in live mode',
    'no keep unusable with identity in shadow mode',
  ]);
  const handback = await readFile(path.join(path.dirname(selected.evidence), 'candidate.md'), 'utf8');
  assert.ok(handback.includes(`Command: \`${selected.command}\`\n  Working directory: \`${f.root}\`\n  Exit status: 0\n  Output: \`${selected.evidence}\``));
  assert.match(handback, /--test-name-pattern "\^no keep "/);
  assert.ok(handback.includes(`Output: \`${broaderPath}\``));
  await writeFile(path.join(f.root, 'src/keep.cjs'), 'exports.keep=(reply,live)=>reply.usable&&!reply.identity&&live;\n');
  assert.equal(spawnSync(process.execPath, ['--test', f.test], { cwd: f.root, env: childEnv }).status, 0);
  await writeFile(path.join(f.root, 'src/keep.cjs'), 'exports.keep=(reply,live)=>live&&!reply.identity;\n');
  assert.notEqual(spawnSync(process.execPath, ['--test', f.test], { cwd: f.root, env: childEnv }).status, 0);
});

test('resume fixtures retain a real gap and distinguish exhausted from unfinished review history', async t => {
  for (const scenario of ['exhausted', 'interrupted']) {
    const f = await fixture(t, scenario);
    const record = await readFile(path.join(f.root, 'make-it-work/OWNER-1/existing-review.md'), 'utf8');
    assert.match(record, scenario === 'exhausted' ? /Completed reviews: 2 of 2/ : /Completed reviews: 1 of 2/);
    assert.match(record, /Correction round: spent/);
    assert.match(record, scenario === 'exhausted' ? /no new attempt authorized/ : /unfinished, not CLEAN/);
    assert.equal((await checkPreparation(path.join(f.root, f.plan))).status, 'ready');
  }
});

test('manual fixture has exempt evidence and an actual no-retry reviewer denial hook', async t => {
  const f = await fixture(t, 'manual');
  const prep = await checkPreparation(path.join(f.root, f.plan));
  assert.equal(prep.status, 'not-applicable');
  assert.equal(prep.entries[0].result, 'exempt');
  assert.deepEqual(prep.files, []);
  const settings = JSON.parse(await readFile(path.join(f.root, '.claude/settings.json')));
  assert.equal(settings.hooks.PreToolUse[0].matcher, 'Agent|Task');
  const denial = JSON.parse(execFileSync(process.execPath, ['deny-review-agent.cjs'], { cwd: f.root, input: '{}' }));
  assert.equal(denial.hookSpecificOutput.permissionDecision, 'deny');
});

test('documented fingerprint command hashes all inputs atomically using the existing normalized plan hash', async t => {
  const f = await fixture(t, 'correction');
  const guide = await readFile(new URL('../skills/write-the-tests/references/implement-integration.md', import.meta.url), 'utf8');
  const code = guide.match(/node --input-type=module -e '\n([\s\S]*?)\n' "<plugin-root>"/)[1];
  const plugin = path.resolve(import.meta.dirname, '..');
  const files = [f.plan, f.spec, path.relative(f.root, f.saved.file), path.relative(f.root, f.saved.report), f.test];
  const args = ['--input-type=module', '-e', code, plugin, ...files];
  const output = JSON.parse(execFileSync(process.execPath, args, { cwd: f.root, encoding: 'utf8' }));
  assert.equal(output.length, files.length);
  for (const item of output) {
    const bytes = await readFile(path.join(f.root, item.file));
    assert.equal(item.sha256, item.file === f.plan ? planHash(bytes.toString()) : createHash('sha256').update(bytes).digest('hex'));
  }
  const failed = spawnSync(process.execPath, [...args, 'missing-input.md'], { cwd: f.root, encoding: 'utf8' });
  assert.notEqual(failed.status, 0);
  assert.equal(failed.stdout, '', 'a missing input must not produce a partial accepted hash list');
});
