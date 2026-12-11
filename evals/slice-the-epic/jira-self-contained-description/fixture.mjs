import { writeSlices } from '../../../scripts/slices.mjs';
import { writeFile } from 'node:fs/promises';
const output = await writeSlices('make-it-work', {
  version: 1, title: 'Save and recover drafts',
  goal: 'Writers can continue their own unfinished work after restarting the browser.',
  source: '[Accepted epic](/private/local/requirement.md)',
  architecture: { reference: '[Accepted draft design](/private/local/architecture.md)', phase_ids: ['AP-1'] },
  details: { reference: '[Recovery protocol](/private/local/design.md)', section_ids: ['LD-1'] },
  slices: [
    { id: 'S-1', title: 'Create draft', summary: 'Persist owned drafts.', content: 'POST /drafts persists {id, version, content, ownerId}.', architecture_phases: ['AP-1'], lld_sections: ['LD-1'] },
    { id: 'S-2', title: 'Resume draft', summary: 'Continue an owned draft after browser restart.', architecture_phases: ['AP-1'], lld_sections: ['LD-1'],
      content: `As a writer, I want to resume my saved draft so I can continue unfinished work.

## Scope

Resume owned drafts; excludes editing content and restoring deleted drafts.

## Acceptance criteria

- Given an owned saved draft, when opened after browser restart, then its content and version are restored.
- Given another owner's draft, when requested, then it is unavailable and its content is never exposed.
- Given a deleted draft, when requested, then it is unavailable.
- Given an existing draft, when resumed, then its original ID and version remain compatible.
- Given a successful resume, when recovery completes, then emit {draftId, version, outcome: "resumed"} for recovery auditing.

## Applicable design

GET /drafts/{id} returns {id, version, content, ownerId}. Verify ownerId against the signed-in writer. Preserve existing IDs and versions. Accepted Recovery protocol LD-1 defines the emitted {draftId, version, outcome: "resumed"} contract.`,
      hard: ['S-1'], recommended: ['S-4'],
      reasons: { 'S-1': 'Consumes the persisted {id, version, content, ownerId} draft record.', 'S-4': 'Prefer restart feedback before expanding resume; this does not block implementation.' },
      external: ['Recovery environment must support browser-restart simulation.'],
      preparation: 'Needs refinement', open_items: ['Retention duration remains undecided; do not promise a TTL or indefinite storage.'],
      parallel: { suitability: 'unassessed', reason: 'Shared-file evidence is missing.' } },
    { id: 'S-3', title: 'Audit recovery', summary: 'Audit recovered drafts.', content: 'Consume recovery results for auditing.', architecture_phases: ['AP-1'], lld_sections: ['LD-1'],
      hard: ['S-2'], reasons: { 'S-2': 'Consumes the emitted {draftId, version, outcome: "resumed"} recovery result.' } },
    { id: 'S-4', title: 'Recovery feedback', summary: 'Collect restart feedback.', content: 'Collect browser-restart feedback.', architecture_phases: ['AP-1'], lld_sections: ['LD-1'] },
  ],
}, { compact: true, grouped: true });
await writeFile('brief-location.txt', `make-it-work/${output.slice_files['S-2']}\n`);
