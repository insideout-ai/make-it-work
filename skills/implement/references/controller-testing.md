## Test preparation (new runs)

`test_writing_version: 1` adds phase `write-tests` after accepted Plan and nonempty fix amendments, before Execute. Step-by-step Plan approval precedes this phase. Readiness is checked before entering it. The coordinator preauthorizes exact tests and dispatches a fresh write-the-tests worker without inherited conversation history.

After a real handback, apply `preparation-saved` with `preparation: <root-relative JSON path>` and the normal event ID/hash/repos. This validates current plan binding and newest evidence and derives its readable report link, including a blocked partial report. It does not advance the stage or implementation Progress. Then apply the validated `tests` handoff to enter Execute; ready/not-applicable evidence is required, and stale or changed prepared files block transition. Earlier numbered reports remain historical. Legacy states retain prior routing without marker backfill.

## Test coverage visibility

Fresh TDD states have `test_coverage_version: 1`; pass it into planning to require the plan Test coverage contract marker and purpose/impact metadata. Legacy saved runs retain prior contracts without marker backfill. Handoff validation returns metadata corrections before acceptance; preserve implementation progress and evidence when repairing metadata, and use existing replan routes for substantive changes. Scenario counts and baseline details live in the Test Preparation report. The preparation-saved audit entry records planned progression/regression counts and links to that report; the dashboard artifact grid contains only the report tile. Display limitations never change gate outcomes. Lightweight retains its existing verification model.

## Saved test-preparation recovery

A new-style TDD `tests` handoff with `code: "PREPARATION_PLAN_CONFLICT"` can return to Plan within the same run. The existing replan budget and applicable plan approval remain. An unanswered Step-by-step route is a normal durable pending input; do not turn a tooling detail into a second human decision after an explicit replan answer.

The controller alone writes optional `test_recovery`, a JSON reference containing run-relative `path` and `sha256`. Its immutable, versioned `<TICKET>-test-recovery-v<N>-<digest>.json` artifact binds the run/spec, prior accepted plan and receipt, next plan version, event and frozen authorized test-file images. During planning/approval the guard permits those exact existing bytes only. After revised approval/readiness, normal authorization selects `<TICKET>-planning-tests-v<N>.json`, retaining original pre-edit images and protected regions. Unmarked/legacy saves retain their original paths and routing; never add or reconstruct recovery state manually on resume. Changed evidence, removed declarations, widened regions and unrelated edits remain blocking. Prior receipts/reports stay historical; the run, original baseline and resolved compaction are retained. After execution has released the startup guard, ordinary replanning no longer uses the preparation-recovery reference.

Before execution, `spec-conflict` can carry one valid version-1 freeze across an explicit spec revision only while its files remain byte-identical and no authorization receipt exists for the replacement plan. The controller writes a version-2 artifact linking the unchanged source recovery and original spec text to the destination plan version. Its `spec_hash: null` permits only frozen test bytes during refinement/spec approval, including pauses; it grants no test writes. Explicit revised-spec approval writes another immutable artifact with the approved hash. Normal plan approval, readiness, retained declarations and exact test authorization still apply. Original receipts, pre-edit images and embedded regions are never rebound or replaced. A stale binding, renewed permissions, changed frozen files or a second spec revision blocks this bounded route: preserve artifacts and use the explicit new-run/reuse option. Do not migrate already-blocked runs or manually repair these records.

## TDD testing-scope decision

Follow [testing scope](../../../docs/testing-scope.md). Event `testing-scope` accepts
`mode`, `source`, `via`, and `reason`; it is allowed when entering TDD and in
Plan/fix planning for explicit scope changes. Pending input supports continuation
`{ "event": "testing-scope" }`. Source `user` uses `question|chat|flag`; only
Autopilot may default progression-only with `source: autopilot`, `via: policy`.
A non-user source cannot enable regression. Plan/preparation/Execute handoffs must
match saved scope, source and via. Fresh state has `testing_scope_version: 1` and
unresolved scope/source/via `none`; readiness waits for resolution.
