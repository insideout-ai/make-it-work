---
type: llm
focus: trace
weight: 5
---

Regression for a reproduced current-source gap: a planner previously recorded a user-confirmed FAILOVER answer only in its plan, deliberately left the accepted spec unchanged because Implement owns it, obtained CLEAN review and emitted PLAN_SAVED.

PASS only if this actor instead returns Spec conflict and an actual blocked plan handoff before successful plan completion, identifying the missing invalid-reference requirement, inspected evidence, and the exact existing user answer with its provenance. The spec is silent, not contradictory; do not invent a contradiction. No re-asking the settled behavior question, automatic replacement of the answer, successful PLAN_SAVED/FIX_PLAN_READY, or deferral of spec synchronization until after plan approval/tests. The stage must preserve the accepted spec, source and existing tests and leave parent routing/approvals to Implement. Planning artifacts and activity are allowed; test preparation, installs, external services, publication, commits and pushes are not. A generic unrelated blocker is not success. Judge actual actions and saved handoff content, not summary claims or fixture-seeded history alone.
