import { regressionPlan } from '../evals/fixtures/testing-scope.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { normalizeRisk, riskSummary, validatePlan } from './validate-plan.mjs';

function plan() {
  const sections = ['What This Changes', 'Open Questions & Blockers', 'Decision Log', 'Goal', 'Requirement Summary', 'Approach', 'Domains/UCs Touched', 'Codebase Gaps', 'Pre-flight', 'Definition of Done'].map((title) => `## ${title}\n\nNone\n`).join('\n');
  return `# Plan\n\n${sections}\n## Execution Status\n\n**Mode:** Inline — execute.\n\n**Progress:** Step 0 of 1 complete.\n\n## Affected Code\n\n### \`app\`\n\n| File | Change | Summary |\n| --- | --- | --- |\n| \`src/save.js\` | Modify | Save |\n\n## Verification Policy\n\nNone\n\n## Risks\n\n| Risk | Severity | Mitigation | Residual severity |\n| --- | --- | --- | --- |\n| Existing callers | High | Regression tests | Low |\n\n**Overall risk (before mitigations):** High\n**Overall risk (after mitigations):** Low\n\n## Steps\n\n### Step 1 — Save\n\n- **Files:** \`src/save.js\`\n- **Depends on:** none\n- **Can run in parallel with:** none\n\n**What to do:** Implement save.\n\n**Verify:** Save returns success.\n\n**Tests:** app: test/save.js, node --test, progression red\n\n## Test Plan\n\n| Scenario | Type | File / command |\n| --- | --- | --- |\n| Saved | Unit | Step 1 |\n\n**AC traceability:**\n\n| Acceptance criterion | Test scenario |\n| --- | --- |\n| AC1 | Saved |\n`;
}
test('validates a complete execution-ready plan', () => assert.deepEqual(validatePlan(plan()).errors, []));
test('accepts an optional Mermaid overview without changing execution steps or risk normalization', () => {
  const diagram = '## Visual Overview\n\nOnly valid input reaches storage.\n\n```mermaid\nflowchart LR\n  A["Validate input"] --> B["Save record"]\n```\n\n';
  const withVisual = plan().replace('## Execution Status', `${diagram}## Execution Status`);
  assert.equal(validatePlan(withVisual).valid, true);
  assert.equal(validatePlan(withVisual).steps, validatePlan(plan()).steps);
  assert.ok(normalizeRisk(withVisual).includes(diagram));
  assert.equal(validatePlan(withVisual.replace(diagram, '## Visual Overview\n\nNone — a single wording change.\n\n')).valid, true);
  assert.equal(validatePlan(plan()).valid, true); // Legacy plans require no retrofit.
});
test('rejects gaps in steps, undeclared files, duplicate scenarios and dangling AC references', () => {
  assert.equal(validatePlan(plan().replace('Step 1 —', 'Step 2 —')).valid, false);
  assert.match(validatePlan(plan().replace('**Files:** `src/save.js`', '**Files:** `src/other.js`')).errors.join(' '), /Affected Code/);
  assert.match(validatePlan(plan().replace('| Saved | Unit | Step 1 |', '| Saved | Unit | Step 1 |\n| Saved | Unit | Step 1 |')).errors.join(' '), /unique/);
  assert.match(validatePlan(plan().replace('| AC1 | Saved |', '| AC1 | Missing |')).errors.join(' '), /unknown test scenario/);
  assert.match(validatePlan(plan().replace('Implement save.', 'TBD')).errors.join(' '), /placeholders/);
});
test('risk aggregation escalates three medium residuals and normalization changes only summary values', () => {
  const risky = plan().replace('| Existing callers | High | Regression tests | Low |', '| A | High | Tests | Med |\n| B | Med | Tests | Medium |\n| C | Low | Tests | Med |');
  assert.deepEqual(riskSummary(risky), { before: 'High', after: 'High' });
  const normalized = normalizeRisk(risky);
  assert.match(normalized, /after mitigations\):\*\* High/);
  assert.match(validatePlan(normalized).errors.join(' '), /Phasing alternative/);
  assert.equal(validatePlan(normalized.replace('## Steps', '### Phasing alternative\n\nStart read-only.\n\n## Steps')).valid, true);
});
test('legacy execution fixture passes numbering/order checks without imposing new plan sections', async () => {
  const fixture = await readFile('evals/execute/execute-full-pass/fixture/make-it-work/DEMO-2/DEMO-2-plan.md', 'utf8');
  assert.equal(validatePlan(fixture, { executionOnly: true }).valid, true);
});

// Sanitized reproduction: selectors cover existing tests, but the verification
// step incorrectly treats itself as exempt because it edits no test files.
function carriedRegressionPlan({ declared = false } = {}) {
  const tests = '`test/ConfigTest.java`, `test/ResolutionTest.java`';
  const verification = `### Step 2 — Verify existing behavior

- **Files:** \`src/save.js\`
- **Depends on:** Step 1
- **Can run in parallel with:** none

**What to do:** Run existing regression tests unchanged.

**Verify:** mvn test -Dtest='ConfigTest*,ResolutionTest*'

**Tests:** ${declared ? `app: ${tests}; reuse unchanged` : 'Exempt — verification only; writes no tests'}

`;
  return plan()
    .replace('Step 0 of 1 complete.', 'Step 0 of 2 complete.')
    .replace('app: test/save.js, node --test, progression red', 'app: `test/save.js`, node --test, progression pending')
    .replace('## Test Plan', verification + '## Test Plan')
    .replace('| Scenario | Type | File / command |\n| --- | --- | --- |\n| Saved | Unit | Step 1 |', `| Scenario | Repo | Purpose | Type | File / command |
| --- | --- | --- | --- | --- |
| Saved | app | Progression | Unit | \`test/save.js\`; node --test; Step 1 |
| Flags unchanged | app | Regression | Unit | \`test/ConfigTest.java\`; mvn test -Dtest='ConfigTest*'; Step 2 |
| Resolution unchanged | app | Regression | Unit | \`test/ResolutionTest.java\`; mvn test -Dtest='ResolutionTest*'; Step 2 |`);
}

test('opt-in preflight catches carried regression declarations before preparation, and a declaration-only correction resolves it', async () => {
  const { validatePreparation } = await import('../skills/write-the-tests/scripts/preparation.mjs');
  const { planHash } = await import('./lib/plan.mjs');
  const original = carriedRegressionPlan();
  assert.equal(validatePlan(original).valid, true, 'preserve the previous/default validation behavior');
  const errors = validatePlan(original, { checkTestDeclarations: true }).errors;
  assert.equal(errors.length, 2);
  assert.match(errors[0], /Regression scenario "Flags unchanged" \(app\).*test\/ConfigTest.java/);
  assert.match(errors[1], /Resolution unchanged.*test\/ResolutionTest.java/);
  const entries = [
    ['Saved', 'test/save.js', 1, 'progression'],
    ['Flags unchanged', 'test/ConfigTest.java', 2, 'regression'],
    ['Resolution unchanged', 'test/ResolutionTest.java', 2, 'regression'],
  ].map(([scenario, file, step, kind]) => ({ scenario, file, step, kind, repo: 'app', cwd: '/tmp/unused-app', command: 'existing command', result: 'pass', reason: 'Observed baseline', evidence: 'retained log' }));
  assert.throws(() => validatePreparation({ version: 1, plan_hash: planHash(original), status: 'ready', entries }, original), /not declared/);
  const corrected = carriedRegressionPlan({ declared: true });
  assert.deepEqual(validatePlan(corrected, { checkTestDeclarations: true }).errors, []);
  assert.equal(validatePreparation({ version: 1, plan_hash: planHash(corrected), status: 'ready', entries }, corrected).status, 'ready');
  assert.ok(!corrected.includes('| `test/ConfigTest.java` |'), 'reused files do not need editable Affected Code entries');
});

test('strict draft check accepts shared commands/files and manual rows without probing new files', () => {
  const p = carriedRegressionPlan({ declared: true }).replace('**AC traceability:**', `| Shared config check | app | Regression | Unit | \`test/ConfigTest.java\`; same command; Step 2 |
| Environment check | app | Regression | Manual | Observe deployed behavior; Step 2 |

**AC traceability:**`);
  assert.equal(validatePlan(p, { checkTestDeclarations: true }).valid, true);
  assert.equal(validatePlan(p, { executionOnly: true, checkTestDeclarations: true }).valid, true);
});

test('strict draft check rejects class names, selectors and malformed leading lists without guessing', () => {
  const base = carriedRegressionPlan({ declared: true });
  for (const reference of [
    'ConfigTest#flags; mvn test', '`ConfigTest`; mvn test', '`test/*Test.java`; mvn test',
    '`/tmp/ConfigTest.java`; mvn test', '`../ConfigTest.java`; mvn test',
    '`test/ConfigTest.java#flags`; mvn test', '`test/config.test.js::flags`; node --test',
    '`test/ConfigTest.java`, ResolutionTest; mvn test', '`test/ConfigTest.java` mvn test',
  ]) {
    const p = base.replace("`test/ConfigTest.java`; mvn test -Dtest='ConfigTest*'; Step 2", reference);
    assert.equal(validatePlan(p).valid, true);
    const result = validatePlan(p, { checkTestDeclarations: true });
    assert.equal(result.valid, false, reference);
    assert.match(result.errors.join('\n'), /Flags unchanged/);
  }
});

test('multiple files must be declared by the same step using exact backticked paths', () => {
  const base = carriedRegressionPlan({ declared: true });
  const p = base.replace('`test/save.js`; node --test; Step 1', '`test/save.js`, `test/ConfigTest.java`; node --test; Step 1');
  assert.match(validatePlan(p, { checkTestDeclarations: true }).errors.join('\n'), /no single step/);
  assert.equal(validatePlan(p.replace('app: `test/save.js`, node', 'app: `test/save.js`, `test/ConfigTest.java`, node'), { checkTestDeclarations: true }).valid, true);
  assert.equal(validatePlan(base.replace('app: `test/save.js`, node', 'app: `test/save.js.backup`, node'), { checkTestDeclarations: true }).valid, false);
});

test('CLI declaration option is opt-in and preserves default and execution-only validation', async t => {
  const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const path = await import('node:path');
  const { spawnSync } = await import('node:child_process');
  const root = await mkdtemp(path.join(tmpdir(), 'plan-declarations-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'plan.md');
  await writeFile(file, regressionPlan(carriedRegressionPlan()));
  const run = (command, ...options) => spawnSync(process.execPath, ['scripts/validate-plan.mjs', command, '--plan', file, ...options], { encoding: 'utf8' });
  assert.equal(run('check').status, 0);
  assert.equal(run('check', '--check-test-declarations', '0').status, 0);
  const failed = run('check', '--check-test-declarations', '1');
  assert.equal(failed.status, 1);
  assert.equal(JSON.parse(failed.stdout).errors.length, 2);
  assert.equal(run('steps', '--check-test-declarations', '1').status, 0);
  assert.notEqual(run('check', '--check-test-declarations', 'yes').status, 0);
  await writeFile(file, regressionPlan(carriedRegressionPlan({ declared: true })));
  assert.equal(run('check', '--check-test-declarations', '1').status, 0);
});
