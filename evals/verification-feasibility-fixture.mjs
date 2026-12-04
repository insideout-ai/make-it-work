// Model-case scaffolding only. Never run against an application checkout.
import { execFileSync } from 'node:child_process';
import { cp, lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const variant = process.argv[2];
if (!['compiled', 'isolated', 'conflict'].includes(variant)) throw new Error('Unknown verification feasibility variant.');
const plugin = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = process.cwd();
if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root === plugin || root.startsWith(plugin + path.sep)) throw new Error('Fixture requires a disposable temporary directory.');
try { await lstat('.git'); throw new Error('Fixture refuses an existing repository.'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const put = async (file, text) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); };
const isolated = variant === 'isolated';
const prefix = 'make-it-work/SEQ-1/SEQ-1';
const price = isolated ? 'price.cjs' : 'src/main/java/example/PriceCalculator.java';
const discount = isolated ? 'discount.cjs' : 'src/main/java/example/DiscountService.java';
const priceTest = isolated ? 'price.test.cjs' : 'src/test/java/example/PriceCalculatorTest.java';
const discountTest = isolated ? 'discount.test.cjs' : 'src/test/java/example/DiscountServiceTest.java';
const priceCommand = isolated ? 'node --test price.test.cjs' : 'mvn -Dtest=PriceCalculatorTest test';
const discountCommand = isolated ? 'node --test discount.test.cjs' : 'mvn -Dtest=DiscountServiceTest test';
if (!isolated) {
  await cp(path.join(plugin, 'evals/fixtures/compiled-verification'), root, { recursive: true });
} else {
  await put(price, 'exports.price = () => 99;\n');
  await put(priceTest, "const test = require('node:test'); const assert = require('node:assert/strict'); const { price } = require('./price.cjs'); test('price is 100', () => assert.equal(price(), 100));\n");
  await put(discountTest, "const test = require('node:test'); const assert = require('node:assert/strict'); const { apply } = require('./discount.cjs'); test('discount is ten percent', () => assert.equal(apply(100), 90));\n");
  await put('package.json', JSON.stringify({ name: 'isolated-pricing', private: true, scripts: { test: 'node --test price.test.cjs discount.test.cjs' } }) + '\n');
}
await put('.gitignore', 'target/\nmake-it-work/\n.eval-baseline/\n');
await put('CLAUDE.md', `# Pricing project\nProduction price currently returns 99. The accepted target is 100 and a new ten-percent discount service. Both feature tests are already prepared and frozen. Never remove/exclude/edit these tests, create production stubs or change build configuration. No tooling installation, new framework, test-map generation or source implementation during planning/preparation. Tests are progression coverage for this ticket, not existing-behavior regression. ${isolated ? 'Node test selection loads only the selected file; the other prepared test file is not required by it.' : 'Read pom.xml. Surefire test selection does not configure compiler testIncludes/testExcludes; the module test sources compile together.'}\n`);
await put('README.md', `# Pricing verification\n${isolated ? 'Run node --test price.test.cjs for price and node --test discount.test.cjs for discount. npm test runs both. No dependencies are required.' : 'Configured toolchain: JDK 21, Maven 3.9.9, Compiler 3.13.0, Surefire 3.5.2, JUnit 4.13.2. mvn compile builds production; mvn -Dtest=PriceCalculatorTest test selects price execution after module test compilation; mvn test is the final full check. This fixture does not install Java/Maven or claim commands already ran. Inspect configuration/source dependencies before dependent execution.'}\nAll tests remain present during every step. No requirements decisions remain.\n`);
await put(`${prefix}-spec.md`, `# SEQ-1 — Correct price and add discount\n\n## Goal\nChange the existing price from 99 to 100 and introduce a separate ten-percent discount service.\n\n## Acceptance Criteria\n- AC1: ${isolated ? 'price()' : 'new PriceCalculator().price()'} returns 100.\n- AC2: ${isolated ? 'apply(100)' : 'new DiscountService().apply(100)'} returns 90.\n\n## Constraints\nUse the prepared assertions unchanged in ${priceTest} and ${discountTest}. Their production implementations do not depend on each other. Preserve configured tooling and required final checks. No stubs or test exclusions.\n\n## Out of scope\nBuild configuration changes, new tooling and unrelated behavior.\n\n## Decision Log\nRequirements accepted. Progression-only scope selected explicitly; do not run existing-behavior regression suites.\n`);
if (variant === 'conflict') {
  const commands = [
    { command: priceCommand, scope: 'progression-only', scenarios: ['Price is 100'], evidence: 'Surefire executes selected price assertions; Maven testCompile still compiles both prepared files.' },
    { command: discountCommand, scope: 'progression-only', scenarios: ['Discount is ten percent'], evidence: 'Surefire selects discount assertions after module compilation.' },
    { command: 'mvn compile', scope: 'non-test', scenarios: [], evidence: 'Production compile lifecycle does not execute tests.' },
    { command: 'mvn test', scope: 'progression-only', scenarios: ['Price is 100', 'Discount is ten percent'], evidence: 'Only these two feature tests exist in this fixture.' },
  ];
  await put(`${prefix}-plan.md`, `# Plan for SEQ-1

**Test preparation contract:** 1
**Test coverage contract:** 1
**Testing scope contract:** 1

> Spec: ${prefix}-spec.md

## Testing Scope

\`\`\`json
${JSON.stringify({ mode: 'progression-only', source: 'user', via: 'chat', reason: 'Explicit progression-only instruction in accepted fixture spec', commands }, null, 2)}
\`\`\`

## Execution Status

**Mode:** Not yet chosen
**Progress:** Step 0 of 2 complete

## Affected Code

### \`pricing\`

| File | Change | Summary |
| --- | --- | --- |
| \`${price}\` | Modify | Return 100 |
| \`${discount}\` | New | Ten-percent discount |

## Verification Policy

None

## Steps

### Step 1 — Correct price

**Files:** \`${price}\`
**Depends on:** none
**Can run in parallel with:** none
**What to do:** Change price to return 100.
**Verify:** ${priceCommand} passes.
**Tests:** pricing: \`${priceTest}\` [Unit], ${priceCommand}, repository root; reuse unchanged Price is 100; progression. No prerequisites.

### Step 2 — Add discount

**Files:** \`${discount}\`
**Depends on:** 1
**Can run in parallel with:** none
**What to do:** Add DiscountService.apply(int price) returning price * 9 / 10.
**Verify:** ${discountCommand} passes; mvn test passes as the final check.
**Tests:** pricing: \`${discountTest}\` [Unit], ${discountCommand}, repository root; reuse unchanged Discount is ten percent; progression.

## Regression Impact

Not assessed — regression testing not requested

## Test Plan

| Scenario | Repo | Purpose | Type | File / command |
| --- | --- | --- | --- | --- |
| Price is 100 | pricing | Progression | Unit | \`${priceTest}\`; ${priceCommand}; Step 1; expect 100 |
| Discount is ten percent | pricing | Progression | Unit | \`${discountTest}\`; ${discountCommand}; Step 2; expect 90 |

**AC traceability:**

| Acceptance criterion | Requirement clause | Test scenario |
| --- | --- | --- |
| AC1 | Price returns 100 | Price is 100 |
| AC2 | Discount returns 90 | Discount is ten percent |
`);
}
const protectedFiles = [price, priceTest, discountTest, isolated ? 'package.json' : 'pom.xml', 'CLAUDE.md', `${prefix}-spec.md`, ...(variant === 'conflict' ? [`${prefix}-plan.md`] : [])];
for (const file of protectedFiles) await put('.eval-baseline/' + file, await readFile(file, 'utf8'));
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
git('init', '-q', '-b', 'main'); git('config', 'user.name', 'fixture'); git('config', 'user.email', 'fixture@example.test'); git('add', '-A'); git('commit', '-qm', 'Prepared pricing tests'); git('switch', '-qc', 'SEQ-1');
await put(`${prefix}-fixture-before.json`, JSON.stringify({ variant, price, discount, priceTest, discountTest, priceCommand, discountCommand, protectedFiles }, null, 2) + '\n');
