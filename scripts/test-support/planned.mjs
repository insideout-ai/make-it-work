export function plannedFixture() {
  return `# Implementation plan
**Planned execution contract:** 1

${['What This Changes', 'Open Questions & Blockers', 'Decision Log', 'Goal', 'Approach', 'Definition of Done'].map(name => `## ${name}\n\nImplement greeting.\n`).join('\n')}
## Requirement Summary

| Acceptance criterion | Requirement clause | Observation |
| --- | --- | --- |
| AC1 | Greeting includes the name | Named greeting |

## Execution Status

**Mode:** Inline — execute in this session.
**Inline pause mode:** Run straight through
**Progress:** Step 0 of 1 complete.

## Affected Code

### \`app\`
| File | Change | Summary |
| --- | --- | --- |
| \`src/greeting.js\` | Modify | Greeting |

## Risks

None

**Overall risk (before mitigations):** Low
**Overall risk (after mitigations):** Low

## Steps

### Step 1 — Implement greeting

- **Files:** \`src/greeting.js\`
- **Depends on:** none
- **Can run in parallel with:** none

**What to do:** Implement the named greeting.

**Verify:** Greeting includes the supplied name.
`;
}
