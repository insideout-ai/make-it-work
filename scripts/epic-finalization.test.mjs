import { plannedFixture } from './test-support/planned.mjs';
import { regressionPlan } from '../evals/fixtures/testing-scope.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFinalInventory, slicePlanVerification } from './epic-finalization.mjs';

const target = (regression = false) => ({
  testing: regression ? { mode: 'progression-and-regression', source: 'user', via: 'chat', reason: 'Explicit Epic-wide regression request' }
    : { mode: 'progression-only', source: 'autopilot', via: 'policy', reason: 'Default progression scope' },
  repos: [{ path: '/api' }, { path: '/web' }],
  requirements: [{ id: 'S-1: API', purpose: 'Progression', automated: true }, { id: 'S-2: UI', purpose: 'Progression', automated: true },
    ...(regression ? [{ id: 'S-2: Existing behavior', purpose: 'Regression', automated: true }] : [])],
});
const inventory = () => ({ binding: 'target', commands: [
  { root: '/api', command: 'npm test', scope: 'progression-only', scenarios: ['S-1: API'], evidence: 'Inspected fixture script runs only the requested API case' },
  { root: '/web', command: 'npm test', scope: 'progression-only', scenarios: ['S-2: UI'], evidence: 'Inspected fixture script runs only the requested UI case' },
], manual: [] });
test('combined verification accepts equal command strings in distinct repos and rejects missing coverage or unknown roots', () => {
  assert.equal(validateFinalInventory(target(), 'target', inventory()).commands.length, 2);
  const missing = inventory(); missing.commands.pop();
  assert.throws(() => validateFinalInventory(target(), 'target', missing), /Missing combined/);
  const outside = inventory(); outside.commands[0].root = '/unapproved';
  assert.throws(() => validateFinalInventory(target(), 'target', outside), /outside approved/);
  const stale = inventory(); stale.binding = 'old';
  assert.throws(() => validateFinalInventory(target(), 'target', stale), /current target/);
});
test('regression opt-in is enforced and an enabled regression scenario must actually be covered', () => {
  const unauthorized = inventory(); unauthorized.commands[1].scope = 'regression';
  assert.throws(() => validateFinalInventory(target(), 'target', unauthorized), /Regression commands/);
  assert.throws(() => validateFinalInventory(target(true), 'target', inventory()), /Missing combined/);
  const enabled = inventory(); enabled.commands[1].scope = 'regression'; enabled.commands[1].scenarios.push('S-2: Existing behavior');
  assert.equal(validateFinalInventory(target(true), 'target', enabled).commands[1].scope, 'regression');
});
test('automated scenarios cannot silently become manual; declared manual work remains valid', () => {
  const manual = inventory(); manual.commands.pop(); manual.manual.push({ id: 'S-2: UI', procedure: 'Open the UI and observe the requested behavior' });
  assert.throws(() => validateFinalInventory(target(), 'target', manual), /substitute manual/);
  const allowed = target(); allowed.requirements[1].automated = false;
  assert.equal(validateFinalInventory(allowed, 'target', manual).manual.length, 1);
});

test('Epic finalization accepts Planned children without TDD inventories and keeps TDD contracts strict', () => {
  assert.deepEqual(slicePlanVerification(plannedFixture()), { commands: [], rows: [] });
  assert.throws(() => slicePlanVerification('# Missing TDD scope'), /scope|contract/i);
  assert.throws(() => slicePlanVerification(plannedFixture() + '\n**Test coverage contract:** 1'), /cannot be combined/);
  const tdd = regressionPlan('# TDD plan\n\n## Test Plan\n\n| Scenario | Type | File / command |\n| --- | --- | --- |\n| Save | Unit | test.js |\n');
  assert.equal(slicePlanVerification(tdd).rows[0].Scenario, 'Save');
});
