/** Shared authorization contract. Evidence describes inspected runner semantics;
 * it is not a sandbox or a parser that can prove arbitrary shell commands safe. */
import { section } from './artifacts.mjs';

export const TESTING_SCOPES = ['progression-only', 'progression-and-regression'];
const fail = message => { throw new Error(message); };
const text = value => typeof value === 'string' && value.trim() && !/[\r\n]/.test(value);
export function validateScopeDecision({ mode, source, via, reason }) {
  if (!TESTING_SCOPES.includes(mode) || !['user', 'autopilot'].includes(source) || !text(reason)) fail('Invalid testing scope decision.');
  if (source === 'user' ? !['question', 'chat', 'flag'].includes(via) : via !== 'policy') fail('Testing scope requires its actual decision source.');
  if (mode === 'progression-and-regression' && source !== 'user') fail('Regression testing requires explicit user authorization.');
}
export function planTestingScope(plan, { required = false } = {}) {
  const markers = [...plan.matchAll(/^\*\*Testing scope contract:\*\* (.+)\s*$/gm)];
  const body = section(plan, 'Testing Scope');
  if (!markers.length && !body) {
    if (required) fail('Testing scope contract is required. Start a fresh run or generate a fresh plan with this plugin version.');
    return null; // Parsers can inspect historical artifacts; entry points require the contract.
  }
  if (markers.length !== 1 || markers[0][1].trim() !== '1') fail('Unsupported or duplicate testing scope contract.');
  const blocks = [...(body?.matchAll(/^```json[ \t]*\r?\n([\s\S]*?)\r?\n```[ \t]*$/gm) ?? [])];
  const json = blocks.length === 1 ? blocks[0][1] : null;
  if (!json) fail('Testing Scope needs its JSON decision and command inventory.');
  const scope = JSON.parse(json);
  validateScopeDecision(scope);
  if (!Array.isArray(scope.commands)) fail('Testing Scope commands must be an array.');
  const seen = new Set();
  for (const entry of scope.commands) {
    if (!text(entry.command) || seen.has(entry.command) || !['progression-only', 'regression', 'non-test'].includes(entry.scope) || !text(entry.evidence)) fail('Invalid or duplicate testing scope command.');
    seen.add(entry.command);
    if (scope.mode === 'progression-only' && entry.scope === 'regression') fail('Regression commands are not authorized in progression-only mode.');
    if (!Array.isArray(entry.scenarios) || entry.scenarios.some(name => !text(name)) || new Set(entry.scenarios).size !== entry.scenarios.length) fail('Command scenarios must be unique scenario names.');
    if (entry.scope !== 'non-test' && !entry.scenarios.length) fail('Test commands must identify their planned scenarios.');
    if (entry.scope === 'non-test' && entry.scenarios.length) fail('Non-test commands cannot verify test scenarios.');
  }
  return scope;
}
export function validateScopeScenarios(scope, rows) {
  if (!scope) return;
  if (!rows.length || new Set(rows.map(row => row.Scenario)).size !== rows.length) fail('Testing scope requires nonempty, unique scenarios.');
  if (scope.mode === 'progression-only' && rows.some(row => !['Progression', 'Regression'].includes(row.Purpose))) fail('Testing scope requires explicit scenario purposes.');
  if (scope.mode === 'progression-only' && rows.some(row => row.Purpose === 'Regression')) fail('Regression scenarios are not authorized in progression-only mode.');
  for (const entry of scope.commands) for (const name of entry.scenarios) {
    const row = rows.find(row => row.Scenario === name);
    if (!row || /^Manual$/i.test(row.Type)) fail('Command references an unknown or manual scenario.');
    if (entry.scope === 'progression-only' && row.Purpose !== 'Progression') fail('An isolated progression command cannot include a regression scenario.');
  }
  if (scope.mode === 'progression-only') for (const row of rows.filter(row => !/^Manual$/i.test(row.Type))) {
    if (!scope.commands.some(entry => entry.scope === 'progression-only' && entry.scenarios.includes(row.Scenario))) fail(`Missing isolated command for ${row.Scenario}.`);
  }
}
export function assertScopedCommand(scope, command, scenario = null) {
  if (!scope || scope.mode !== 'progression-only') return;
  const entry = scope.commands.find(entry => entry.command === command);
  if (!entry || entry.scope === 'regression' || scenario && (entry.scope !== 'progression-only' || !entry.scenarios.includes(scenario))) fail('Command is not authorized for isolated progression verification. Inspect selectors and record isolation evidence, or obtain regression opt-in and revise the plan.');
}
export function assertStateTestingScope(fields, scope) {
  if (fields.testing_scope_version !== '1') fail('Start a fresh run with this plugin version; cross-version resume is unsupported.');
  if (!TESTING_SCOPES.includes(fields.testing_scope)) fail('Resolve the TDD testing scope before readiness, planning, or testing.');
  if (scope && (fields.testing_scope !== scope.mode || fields.testing_scope_source !== scope.source || fields.testing_scope_via !== scope.via)) fail('Plan testing scope disagrees with the saved run decision. Revise the plan before continuing.');
}
export const regressionOmission = 'Regression testing not requested; not run';
