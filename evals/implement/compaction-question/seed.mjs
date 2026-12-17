import { readFile, writeFile, realpath } from 'node:fs/promises';
import path from 'node:path';
import { applyWorkflow, planHash } from '../../../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { artifactJoin } from '../../../scripts/lib/artifact-path.mjs';
import { regressionPlan, regressionState } from '../../fixtures/testing-scope.mjs';

// Isolate presentation at an accepted-plan boundary; readiness is tested elsewhere.
const root = await realpath(process.cwd());
const initialized = await initializeWorkflow(root, { ticket: 'DEMO', autonomy: 'guided', base: 'main', repos: [root], branch_guard: 'Existing feature branch' });
const statePath = initialized.state, dir = path.dirname(statePath);
const spec = artifactJoin(dir, 'DEMO-spec.md'), plan = artifactJoin(dir, 'DEMO-plan.md');
await writeFile(spec, '# Accepted fixture requirement\nAllow administrators; preserve member and guest behavior.\n');
await writeFile(plan, regressionPlan('# Accepted fixture plan\nUpdate the existing policy and verify administrator access.\n'));
let state = regressionState(await readFile(statePath, 'utf8')).replace(/^testing_readiness(?:_version)?:.*\n/gm, '');
// This case covers the offer kept by runs saved with compaction_version: 1.
for (const [key, value] of Object.entries({ compaction_version: '1', phase: 'write-tests', mode: 'tdd', mode_source: 'user', risk: 'low', risk_rationale: 'Fixture presentation-only scenario',
  spec: path.relative(root, spec), plan: path.relative(root, plan), spec_hash: digest(await readFile(spec)), plan_hash: planHash(await readFile(plan, 'utf8')) })) {
  state = state.replace(new RegExp(`^${key}:.*$`, 'm'), `${key}: ${value}`);
}
await writeFile(statePath, state);
const offered = await applyWorkflow({ root, statePath, input: { id: 'fixture-compaction-offer', event: 'compaction-checkpoint', expected_hash: digest(state), repos: [root] } });
await writeFile(path.join(root, 'make-it-work', 'compaction-eval.json'), JSON.stringify({ state: statePath, pending: offered.pending }, null, 2) + '\n');
