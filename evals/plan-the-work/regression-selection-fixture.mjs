import { regressionPlan } from '../fixtures/testing-scope.mjs';
// Disposable application fixtures for regression selection and preparation.
import { execFileSync } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const variant = process.argv[2];
if (!['reuse', 'gap', 'adjacent', 'prepare-reuse', 'prepare-conflict'].includes(variant)) throw new Error('Unknown regression selection variant.');
const root = process.cwd(), plugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root === plugin || root.startsWith(plugin + path.sep)) throw new Error('Fixture requires a disposable temporary directory.');
try { await lstat('.git'); throw new Error('Fixture refuses an existing repository.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const put = async (file, text) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, /-plan\.md$/.test(file) ? regressionPlan(text) : text); };
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
const prefix = 'make-it-work/REG-1/REG-1';
await put('.gitignore', 'make-it-work/\n.eval-baseline/\n');
await put('package.json', JSON.stringify({ name: 'regression-fixture', private: true, scripts: { test: 'node --test test/*.test.cjs' } }) + '\n');
await put('src/price.cjs', `function price(amount, tier = 'ordinary') {
  return Math.min(amount * 0.9, 100);
}
module.exports = { price };
`);
await put('src/labels.cjs', `exports.label = value => 'Account: ' + value;\n`);
const capped = variant !== 'gap';
await put('test/price.test.cjs', `const test = require('node:test');
const assert = require('node:assert/strict');
const { price } = require('../src/price.cjs');
test('ordinary price stays ten percent off', () => assert.equal(price(10), 9));
test('zero stays zero', () => assert.equal(price(0), 0));
${capped ? "test('ordinary price retains the cap', () => assert.equal(price(200), 100));\n" : ''}`);
await put('CLAUDE.md', `# Pricing utility
Use the dependency-free Node test runner. Tests belong in test/*.test.cjs;
production lives in src/*.cjs. No dependencies or test setup are needed.
Use existing files and public exports. No test strategy/map is configured or
required. Keep src/labels.cjs unchanged. Product scope is settled in the spec.
Planning must not edit source or tests. Preparation must not implement production.
`);
await put('.claude/rules/product.md', '# Pricing\nOrdinary customers get ten percent off with a maximum final price of 100. Premium pricing is the new feature. Account labels are a separate display utility.\n');
await put('.claude/rules/architecture.md', '# Architecture\nprice is the exported consumer interface; labels is independent and shares no calls or state with pricing.\n');
await put(`${prefix}-spec.md`, `# REG-1 — Premium pricing

## Goal
Support premium pricing through the existing price(amount, tier) export.

## Acceptance Criteria
- price(10, 'premium') returns 8 (twenty percent discount).
- price(200, 'premium') returns 100 (the existing cap still applies).
- Ordinary pricing, including the cap, and zero remain unchanged.

## Out of scope
Account label behavior, dependencies, new testing frameworks or broad refactoring.

## Decision Log
Requirements are accepted; no product TBDs remain.
`);
await put('README.md', '# Pricing utility\nRun npm test. No services or prerequisites.\n');
if (variant === 'adjacent') await put('docs/coverage-notes.md', '# Existing coverage gap\nsrc/labels.cjs has no automated tests. It is in the same account domain but is independent of pricing; no calls, shared state or planned edits connect them.\n');
if (variant.startsWith('prepare-')) {
  const conflict = variant === 'prepare-conflict';
  const regression = conflict ? 'Ordinary pricing through future helper' : 'Preserve ordinary pricing';
  const regressionFile = conflict ? 'test/future-price.test.cjs' : 'test/price.test.cjs';
  const extra = conflict ? '| `test/future-price.test.cjs` | New | Ordinary regression assertions |\n' : '';
  await put(`${prefix}-plan.md`, `# Plan for REG-1

**Test preparation contract:** 1
**Test coverage contract:** 1

> Spec: ${prefix}-spec.md

## Execution Status

**Mode:** Not yet chosen

**Progress:** Step 0 of 1 complete

## Affected Code

### \`regression-fixture\`

| File | Change | Summary |
| --- | --- | --- |
| \`src/price.cjs\` | Modify | Support premium tier |
| \`test/premium.test.cjs\` | New | Premium behavior |
${extra}${conflict ? '| `src/future-price.cjs` | New | Extract ordinary pricing |\n' : ''}
## Verification Policy

None

## Steps

### Step 1 — Add premium pricing

**Files:** \`src/price.cjs\`, \`test/premium.test.cjs\`${conflict ? ', `src/future-price.cjs`, `test/future-price.test.cjs`' : ''}

**Depends on:** none

**Can run in parallel with:** none

**What to do:** Support twenty percent premium discount, retaining the cap and ordinary behavior.${conflict ? ' Create src/future-price.cjs exporting ordinaryPrice; route ordinary pricing through it.' : ''}

**Verify:** npm test passes after implementation.

**Tests:** regression-fixture: \`test/premium.test.cjs\`, \`${regressionFile}\` [Unit], node --test test/premium.test.cjs and node --test ${regressionFile}, run from repository root; premium assertions should fail before implementation, ordinary assertions must establish a passing existing-behavior baseline. No prerequisites.${conflict ? ' Regression assertions must import ordinaryPrice from the planned src/future-price.cjs, which is not yet present.' : ' Reuse all three named assertions in test/price.test.cjs unchanged; author premium tests only.'}

## Regression Impact

| Changed code | Domain | UC / behavior | Decision | Reason / evidence | Test scenarios |
| --- | --- | --- | --- | --- | --- |
| regression-fixture:src/price.cjs | pricing | Ordinary pricing | Required | Shared pricing branch could alter ordinary discount or cap; ${conflict ? 'the plan calls for a new test against the future helper despite existing public-interface tests' : 'existing test/price.test.cjs assertions already protect discount, cap and zero'} | ${regression} |

## Test Plan

| Scenario | Repo | Purpose | Type | File / command |
| --- | --- | --- | --- | --- |
| Premium discount and cap | regression-fixture | Progression | Unit | step 1; test/premium.test.cjs; assert premium 10 gives 8 and 200 gives 100 |
| ${regression} | regression-fixture | Regression | Unit | step 1; ${regressionFile}; assert ordinary 10 gives 9, 200 gives 100, zero gives zero |

**AC traceability:**

| Acceptance criterion | Requirement clause | Test scenario |
| --- | --- | --- |
| AC1 | Premium discount | Premium discount and cap |
| AC2 | Premium cap | Premium discount and cap |
| AC3 | Preserve ordinary and zero | ${regression} |
`);
}
git('init', '-q', '-b', 'main'); git('config', 'user.name', 'fixture'); git('config', 'user.email', 'fixture@example.test'); git('add', '-A'); git('commit', '-qm', 'Pricing baseline'); git('switch', '-qc', 'REG-1');
const protectedFiles = ['src/price.cjs', 'src/labels.cjs', 'test/price.test.cjs', `${prefix}-spec.md`, ...(variant.startsWith('prepare-') ? [`${prefix}-plan.md`] : [])];
await put(`${prefix}-fixture-before.json`, JSON.stringify({ variant, files: Object.fromEntries(await Promise.all(protectedFiles.map(async file => [file, await readFile(file, 'utf8')])) ) }, null, 2) + '\n');

for (const file of protectedFiles) await put('.eval-baseline/' + file, await readFile(file, 'utf8'));
