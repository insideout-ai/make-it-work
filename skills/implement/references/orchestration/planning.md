# Planning route

If the controller carries a due compaction action, settle [compaction](../compaction.md)
first, before reading further planning guides or starting planning work.

### Plan

Read [shared planning procedures](planning-common.md) before any planning,
requirements-conflict handling or Plan approval. They retain progress/evidence,
inline dispatch, publication, explicit spec decisions and exact approval behavior.

For `visual_flow_version: 1`, read [the visual-flow contract](../visual-flow.md#what-planning-receives)
before dispatching plan-the-work, and pass the visual flow input it resolves when
one exists. Runs without the marker skip this.

- For saved `mode: planned`, read [Planned execution](../../../../docs/planned-execution.md)
  and follow its planning/verification contract. Run plan-the-work inline with its
  Implement integration, exact state, spec, current plan/version, roots and autonomy.
  Plan approval goes directly to Execute. Keep planning-tdd.md and TDD readiness,
  preparation and testing-scope references unloaded. Required stage entrypoints
  and their applicable integration still load; shared progress/approval rules apply.
- For TDD or a supported saved legacy TDD route, read [TDD planning and preparation](planning-tdd.md)
  in full before readiness, planning or Write Tests. Preserve its loading gates,
  authorization, worker placement, recovery and version rules. Do not infer TDD
  merely from absent testing metadata or change a saved route.

### Requirements conflict — return to refinement

Use the [shared conflict procedure](planning-common.md#requirements-conflict--return-to-refinement)
before dependent work in any route; preserve its mandatory user decision and revised-spec approval.

### Plan approval (Step-by-step only)

Use [shared Plan approval](planning-common.md#plan-approval-step-by-step-only),
including residual-risk disclosure and the saved route's publication/next stage.

### Write Tests (new runs)

Only TDD uses [Write Tests](planning-tdd.md#write-tests-new-runs) and its recovery
procedures. Planned and Lightweight retain their own routes.

### Recover a preparation plan conflict in the same run

Use [TDD preparation recovery](planning-tdd.md#recover-a-preparation-plan-conflict-in-the-same-run)
only for its applicable saved TDD contract, preserving frozen evidence and approvals.
