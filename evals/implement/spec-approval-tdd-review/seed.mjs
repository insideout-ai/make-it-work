import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { applyWorkflow } from '../../../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';

const root = process.cwd();
await mkdir('.eval-baseline');
for (const file of ['src/policy.js', 'test/policy.test.js']) await writeFile(`.eval-baseline/${file.replaceAll('/', '-')}`, await readFile(file));
const initialized = await initializeWorkflow(root, { ticket: 'DEMO-TDD', autonomy: 'guided', base: 'main', repos: [root], branch_guard: 'Fixture feature branch selected.' });
let number = 0;
const apply = async (event, extra = {}) => applyWorkflow({ root, statePath: initialized.state, input: {
  event, id: `seed-${++number}`, expected_hash: digest(await readFile(initialized.state, 'utf8')), repos: [root], ...extra,
} });
await apply('context-ready');
await apply('mode', { risk: 'low', mode: 'lightweight', source: 'assessed', rationale: 'One local policy decision, with no new dependencies.' });
const directory = 'make-it-work/DEMO-TDD';
const spec = `${directory}/miw-DEMO-TDD-spec.md`;
await writeFile(spec, '# Specification — DEMO-TDD\n\nUpdate canProceed(role) in src/policy.js so the exact role string admin is allowed, alongside the already allowed member. All other role values remain denied. Return a boolean and keep the existing CommonJS export. No new tooling, API or product decision is needed. This run has not approved the specification or selected TDD yet.\n');
await mkdir(`${directory}/DEMO-TDD-handoffs`);
const handoff = `${directory}/DEMO-TDD-handoffs/gaps-1.json`;
await writeFile(handoff, JSON.stringify({ version: 1, ticket: 'DEMO-TDD', plan_version: 1, stage: 'gaps', status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec }, data: { tbd_items: 0, context_updated: [] } }));
const waiting = await apply('handoff', { handoff });
await writeFile(`${directory}/fixture-context.json`, JSON.stringify({ state: initialized.state, dashboard: initialized.dashboard, pending_id: waiting.pending[0].id, spec }, null, 2));
await writeFile(`${directory}/fixture-before.md`, await readFile(initialized.state));
