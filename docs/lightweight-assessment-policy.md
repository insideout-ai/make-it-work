# Optional final assessment for new Lightweight runs

New Implement runs save a JSON `change_assessment_policy` field with `version: 1`,
`full_requested: false`, `initial_risk: null` and `initial_rationale: null`.
Only initialization adds it. Never retrofit the field onto a saved run.
At accepted-spec routing, before first implementation/planning, the controller
captures the actual initial risk and rationale once. Fixes and later reassessment
retain that snapshot. An explicitly forced Lightweight route does not imply Low.

## Default and explicit requests

For a marked run still in Lightweight with `full_requested: false`, skip the
additional post-change assessment: no assessment preparation, scope capture,
analysis or assessor dispatch. Preserve initial risk selection, applicable checks,
documentation, independent review, package freshness and delivery approval.
Planned/TDD and escalation retain normal automatic assessment. A saved run without
this policy retains its existing assessment contract.

An explicit `--assess-change` on a fresh Implement invocation supplies
`assess_change: true` in initialization JSON. Strip the flag from the ticket input.
Do not add a routine question. For a later explicit request in a marked active run,
apply the existing workflow controller with the usual current hash/id/approved
repository roots and:

```json
{"event":"request-change-assessment","source":"user","via":"chat"}
```

Use `via: flag` for an explicit flag on an active marked run. This records the
request without advancing phase, clearing pending inputs or resetting counters.
It does not resolve an existing pause or authorize any other action. Legacy runs
already keep their automatic behavior; do not migrate them to record a request.
After completion, use the existing separate-assessment identifier/path and retain
historical package/approval bytes.

Requested assessment uses the normal exact-scope prepare/write/check process
after Final Sync. Rebuild and obtain required fresh approval if the request
changes an existing active package. No new review is required solely for an
informational request when reviewed source/validation have not changed.

## Reporting

Dashboard, package, audit and completion use the same policy-aware presentation:

- `Production risk: Low (initial)`, using the actual accepted initial rating;
  missing initial evidence displays `Not assessed`, never an invented Low.
- `Code complexity: Not assessed`, with neutral styling.
- Risk tooltip: `Based on the initial scope assessment. No post-change assessment
  was performed.` Include the saved initial rationale.

Intentional omission has presentation status `not-requested`; it is not a failed,
unavailable, stale or complete assessment. Create no canonical assessment report.
A deduplicated audit note references the saved workflow state as its policy
evidence. The package binds the policy so a later explicit request invalidates
its previous hash/approval when appropriate.

Real assessment evidence always takes precedence. Existing current/partial reports
show actual conclusions; stale, failed, damaged or deleted recorded reports retain
their existing qualifications. Never hide an actual failure behind initial badges.
Missing metrics stay partial and unsupported scope stays Unknown. Canonical report
formats, standalone readers and the HEAD-only read exception are unchanged.

Initial badges remain in final approval/completion only. They are historical scope
judgment, not proof of production safety or measured complexity. Higher-risk
discoveries retain normal reassessment/escalation. Invalid policy data fails
validation rather than silently enabling omission.

This removes informational work, not verification. Savings require end-to-end
measurement; helper tests do not establish agent adherence or time saved.
