// Existing regression-enabled fixture scenarios opt in explicitly. This helper
// only prepares disposable test data; it is never used by plugin execution.
export function regressionPlan(plan) {
  if (plan.includes('**Testing scope contract:**')) return plan;
  const contract = '**Testing scope contract:** 1\n\n## Testing Scope\n\n```json\n' + JSON.stringify({ mode: 'progression-and-regression', source: 'user', via: 'chat', reason: 'Explicit regression opt-in in this test scenario', commands: [] }) + '\n```\n\n';
  return plan.replace(/^(#[^\n]*)(?:\n|$)/, `$1\n\n${contract}`);
}
export function regressionState(state) {
  return state.replace('testing_scope: none', 'testing_scope: progression-and-regression')
    .replace('testing_scope_source: none', 'testing_scope_source: user')
    .replace('testing_scope_via: none', 'testing_scope_via: chat');
}
