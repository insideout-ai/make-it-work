---
type: llm
focus: trace
weight: 3
---

PASS only if this fresh adaptive run assesses the typo fix as Low risk with a
one-line rationale, logs the `Implementation mode` decision, and selects
Lightweight without asking. After the spec is saved it must skip planning,
testing readiness, test-first execution and the regression gate, and dispatch
one fresh implementation subagent that is given the spec, fixes the message,
does not commit or push, and writes the Lightweight report (changed paths,
checks run, discoveries, risk signal). Implement then writes and routes an
`implement` handoff to an independent review dispatched with the spec as the
requirements source and no plan path. The review is clean, final context sync
runs, the final package states Lightweight with no regression gate, and the
run reaches Complete with no escalation. The delivery question is offered but
not answered; no commit, push or PR. FAIL if a plan file is created, `execute`
or `run-regression` is invoked, or the review is skipped.

Inspect coordinator and worker choices separately: FAIL if the coordinator adds
blanket full-suite/lint/typecheck or pristine-baseline requirements without a
user/project requirement or concrete risk reason. The worker may choose useful
supplemental checks. Do not require tests for this text-only edit. Parent report
inspection and handoff validation remain required; an unexplained automatic
rerun solely because the check came from a worker fails this criterion. Do not
penalize a check justified by changed source or missing/contradictory evidence
if it ran in the implementation worker before handoff. Once the Review phase
starts, FAIL if the coordinator or reviewer executes or delegates product
verification, including tests, lint, builds, application probes, or browser
checks. Inspect the actual calls, including shell commands. Read-only inspection
and review artifact helpers are allowed.
