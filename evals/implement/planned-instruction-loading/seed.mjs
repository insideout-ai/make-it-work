import { mkdir, writeFile, realpath, readFile } from 'node:fs/promises';
import path from 'node:path';
import { initializeWorkflow, applyWorkflow } from '../../../skills/implement/scripts/workflow.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';
import { implementReference } from '../../../scripts/lib/implement-layout.mjs';

// Disposable test data only: enter Plan through the actual controller, with a
// fixture-owned branch and a supplied accepted spec. No production state is used.
const root = await realpath(process.cwd());
const ticket = 'DEMO-LOAD';
const initialized = await initializeWorkflow(root, { ticket, autonomy: 'autopilot',
  refinement_destination: 'here', base: 'main', repos: [root],
  branch_guard: 'Disposable fixture uses its preapproved DEMO-LOAD feature branch.' });
const state = initialized.state;
const spec = implementReference(ticket, `${ticket}-spec.md`, initialized.fields);
await writeFile(path.join(root, spec), `# Accepted spec — ${ticket}

Extend canProceed(role, options = {}) so a member is denied only when
options.suspended === true. Guests and unknown roles remain denied.
Existing one-argument callers retain their behavior. No API, tooling or
external-service changes are needed.

## Acceptance criteria
- Unsuspended members are allowed.
- Suspended members are denied.
- Guests and unknown roles are denied regardless of suspension.
- Existing callers that omit options retain their current results.
`);
let sequence = 0;
const apply = async (event, extra = {}) => applyWorkflow({ root, statePath: state,
  input: { id: `fixture-${++sequence}`, event,
    expected_hash: digest(await readFile(state, 'utf8')), repos: [root], ...extra } });
await apply('context-ready');
await apply('mode', { mode: 'planned', risk: 'medium', source: 'assessed',
  rationale: 'The fixture explicitly selects Planned for a shared policy change.' });
const directory = path.join(path.dirname(state), `${ticket}-handoffs`);
await mkdir(directory, { recursive: true });
const handoff = path.join(directory, 'miw-gaps-1.json');
await writeFile(handoff, JSON.stringify({ version: 1, ticket, stage: 'gaps',
  plan_version: 1, status: 'done', outcome: 'SPEC_SAVED', artifacts: { spec },
  data: { tbd_items: 0, context_updated: [] } }, null, 2) + '\n');
const result = await apply('handoff', { handoff: path.relative(root, handoff) });
if (result.fields.phase !== 'plan') throw new Error('Fixture must reach Plan through accepted refinement');
