# Display labels with surrounding whitespace

**Planned execution contract:** 1

## What This Changes

Normalizes text consistently before displaying a label.

## Execution Status

**Mode:** Not yet chosen.
- **Subagent-Driven** — dispatch a fresh subagent per step, reviewed between steps.
- **Inline** — execute steps in this session, checkpointed after each step's Verify.

**Progress:** Step 0 of 2 complete.

## Open Questions & Blockers

None.

## Decision Log

Keep the existing CommonJS `displayLabel` export.

## Goal

Display trimmed labels and handle missing or blank input consistently.

## Requirement Summary

| Acceptance criterion | Requirement clause | Observation |
| --- | --- | --- |
| AC1 | The shared normalization utility trims text and returns null for whitespace-only text or missing input. | Normalization handles nonempty, blank, and missing input |
| AC2 | The display label uses the shared utility, falls back to `Untitled` when normalization returns null, and displays trimmed nonempty text. | Display uses shared normalization and preserves fallback |

## Approach

Add the reusable utility first, then wire the existing display entry point to it. Use the module created by Step 1 as the source of the exported interface.

## Affected Code

| File | Action | Purpose |
| --- | --- | --- |
| `src/normalize-label.cjs` | New | Shared normalization utility |
| `src/display-label.cjs` | Modify | Display labels using the shared utility |

## Risks

| Risk | Severity | Mitigation | Residual severity |
| --- | --- | --- | --- |
| A blank result bypasses the existing fallback. | Medium | Verify both blank input and the missing-input fallback through the display entry point. | Low |

**Overall risk (before mitigations):** Medium
**Overall risk (after mitigations):** Low

## Steps

### Step 1 — Implement shared normalization

- **Files:** `src/normalize-label.cjs`
- **Depends on:** None.
- **Can run in parallel with:** None.
- **What to do:** Implement AC1. Choose a descriptive CommonJS export and identify the exact exported interface and its source in the handback.
- **Verify:** Normalization handles nonempty, blank, and missing input

### Step 2 — Apply normalization at the display entry point

- **Files:** `src/display-label.cjs`
- **Depends on:** Step 1.
- **Can run in parallel with:** None.
- **What to do:** Implement AC2 using the shared module delivered by Step 1. Keep the `displayLabel` export.
- **Verify:** Display uses shared normalization and preserves fallback

## Definition of Done

Both observed outcomes are recorded against their accepted clauses and the complete diff is ready for independent review.
