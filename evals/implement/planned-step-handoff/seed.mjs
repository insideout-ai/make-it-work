import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyWorkflow, initializeWorkflow } from '../../../skills/implement/scripts/workflow.mjs';
import { changePlan } from '../../../skills/execute/scripts/plan-status.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { implementReference } from '../../../scripts/lib/implement-layout.mjs';

const root = await realpath(process.cwd());
const ticket = 'DEMO-HANDOFF';
const { state, fields } = await initializeWorkflow(root, {
  ticket, autonomy: 'autopilot', refinement_destination: 'here', base: 'main', repos: [root],
  branch_guard: 'Disposable fixture uses its preapproved DEMO-HANDOFF feature branch.',
});
const spec = implementReference(ticket, `${ticket}-spec.md`, fields);
const plan = implementReference(ticket, `${ticket}-plan.md`, fields);
await copyFile(new URL('./spec.md', import.meta.url), path.join(root, spec));
await copyFile(new URL('./plan.md', import.meta.url), path.join(root, plan));
execFileSync(process.execPath, [fileURLToPath(new URL('../../../scripts/validate-plan.mjs', import.meta.url)),
  'check', '--plan', path.join(root, plan)], { stdio: 'inherit' });
changePlan(await readFile(path.join(root, plan), 'utf8'), 'set-mode', { mode: 'subagent-driven' });

let sequence = 0;
async function apply(event, extra = {}) {
  return applyWorkflow({ root, statePath: state, input: {
    id: `fixture-${++sequence}`, event, expected_hash: digest(await readFile(state, 'utf8')), repos: [root], ...extra,
  } });
}
const directory = path.join(path.dirname(state), `${ticket}-handoffs`);
await mkdir(directory, { recursive: true });
async function handoff(stage, outcome, artifacts, data) {
  const file = path.join(directory, `miw-${stage}-1.json`);
  await writeFile(file, JSON.stringify({ version: 1, ticket, stage, plan_version: 1, status: 'done', outcome, artifacts, data }, null, 2) + '\n');
  return apply('handoff', { handoff: path.relative(root, file) });
}

await apply('context-ready');
await apply('mode', { mode: 'planned', risk: 'medium', source: 'assessed', rationale: 'Shared utility and dependent application change.' });
const refined = await handoff('gaps', 'SPEC_SAVED', { spec }, { tbd_items: 0, context_updated: [] });
assert.equal(refined.fields.phase, 'plan');
const planned = await handoff('plan', 'PLAN_SAVED', { plan }, { mode: 'initial', steps_added: null, recommend_replan: null, context_updated: [] });
assert.equal(planned.fields.phase, 'execute');
assert.equal(planned.fields.execution, 'not-started');
