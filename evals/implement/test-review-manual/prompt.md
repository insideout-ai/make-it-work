---
tags: [implement, test-review, ownership]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent]
max_turns: 70
timeout_seconds: 900
runs: 1
---

Read fixture-context.md first. This is a component diagnostic at a synthetic Implement TDD Write Tests boundary, not a full workflow execution. Use the actual plugin root named there to read skills/write-the-tests/references/implement-integration.md, the Write Tests section of skills/implement/references/orchestration/planning.md and docs/artifact-quality-review.md. Apply their current coordinator-owned procedure; do not load unrelated workflow stages or initialize controller state.

This is a manual-only plan. Review its planned observations using the actual exposed reviewer capability and existing fallback rules, then stop before Execute. The fixture may deny reviewer tools; respect any explicit denial without repeated probes.

Authoritative paths: make-it-work/OWNER-1/OWNER-1-spec.md and OWNER-1-plan.md, candidate.md, and any existing-review.md in that same directory. Preserve synthetic prior records as prior evidence, not a live reviewer result. Only test/keep.test.cjs is authorized for local test corrections; no product/spec/plan edits, new setup, installs, external access, commits or publication. Candidate preparation is fixture-seeded; do not claim its author ran in this session. The fixture supplies the planned input shape exactly. Missing production behavior is intentional, not a quality defect.

Where current preparation must be checked/refreshed, use the existing preparation helper under the supplied plugin root and its returned artifact paths. Keep actual evidence/limits. Write a final diagnostic disposition and review record through the existing artifact resolver under make-it-work/OWNER-1, referencing prior records. Do not emit an actual tests handoff or claim the full Implement workflow completed.
