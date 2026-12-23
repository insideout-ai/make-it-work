**Planned route:** For `mode: planned`, follow [Planned execution](../../../../docs/planned-execution.md)
for planning and fix planning instead of the TDD procedures below. Preserve the common
controller, activity, workspace, approval and handoff contracts. Planned goes
from plan approval directly to Execute, including fixes/replans; no readiness,
testing-scope question or Write Tests applies. The compaction pause before
planning is shared with TDD and is settled before this guide is read.

**Compaction pause first:** If the controller's latest result carries `next_action.type: compaction`, stop reading here and settle [the pause](../compaction.md) before any planning work; return to this guide after the user continues.

> **Testing scope:** Follow [the shared contract](../../../../docs/testing-scope.md) before the instructions below. Pass the saved choice and exact command inventory to workers. Regression selection, baselines and suite requirements apply only after explicit opt-in; progression-only completion uses its validated checks and discloses omitted regression.

### Plan

For TDD, read [test-preparation controller procedures](../controller-testing.md) before readiness/planning or preparation. Planned retains its separate contract.

Before TDD planning (including reused inputs and escalation), confirm refinement's
[bounded review](../../../../docs/artifact-quality-review.md) covers the current spec.
Planning completes its integrated plan review before successful handoff/approval.
Keep review attempts local to skills; never increment final-review/fix counters.
For blocked/exhausted reviews use existing pending-input/stop handling and the
shared recovery procedure. Resume alone does not grant another attempt.


For `repo_impact_version: 1`, follow [repository impact](../repository-impact.md) before readiness. Pass its exact definition to planning and preserve the separation of editable repos, verification-only repos and context.


Read [shared progress and evidence](planning-common.md) before discovery, drafting or validation.

For a run whose state includes `testing_readiness` (all new runs), before invoking the planning stage read `<base>/references/testing-readiness.md` and follow it for every affected product repo. This also applies when a new run reuses a standalone plan and would enter Execute directly: enter Plan for readiness and resolve the plan's policy before execution. Setup occurs within Plan, with its own saved decision/checkpoints, rather than changing planning's write permissions. For `testing_readiness_version: 1`, begin the parent checkpoint before readiness work, wait for every actual delegate handback, reconcile and complete it, then run its `check` before invoking or resuming `plan-the-work`. A ready-looking file is not completion. Pass the readiness artifact, accepted setup baseline and exact state path to the stage. On replan check newly affected repos and retain prior choices. Older resumed runs without this field retain their existing behavior; never add it just to retrofit setup.

If planning discovers a required selected layer still needing setup and returns `Testing readiness required:`, stay in Plan and resolve that named capability through testing readiness before resuming the stage, passing the updated strategy and accepted baseline. Do not route it as a failing regression or accept a complete plan that silently substitutes another layer. Resume only after readiness succeeds or an explicit verification/scope decision resolves the gap; setup failures follow the readiness reference's stop policy rather than an automatic retry loop.

Read [shared inline dispatch and publication](planning-common.md) when authoring or returning a plan.

Read [shared requirements-conflict and approval procedures](planning-common.md) before handling a conflict or Plan approval.

### Write Tests (new runs)

New runs settle [the compaction pause](../compaction.md) before planning starts, so nothing is offered here. Only for a saved run with `compaction_version: 1`: before any test-edit authorization or worker dispatch, follow [its offer before Write Tests](../compaction-legacy.md) at the first accepted TDD plan, after applicable plan publication. A resolved or skipped checkpoint is not repeated on replans or fix rounds.

Runs with `test_writing_version: 1` enter `write-tests` after Plan approval (Step-by-step) or a completed plan (Interactive/Autopilot). Reused plans, replans and nonempty fix amendments follow the same route. Do not dispatch Execute until current preparation is accepted. Older saved runs retain existing routing and previously prepared tests; never backfill the marker merely on Resume.

The coordinator reads [the test-worker integration guide](../../../write-the-tests/references/implement-integration.md); the fresh worker reads the complete write-the-tests entrypoint and its applicable authoring guides. Keep those detailed authoring procedures out of the coordinator dispatch context. Complete/check readiness, then follow [test-edit authorization](../planning-tests.md) for exact planned test files before dispatch. Record the actual dispatch activity in chat and the activity checkpoint, then use a **fresh worker without inherited conversation history**. Pass the compact inputs specified by that guide. The coordinator alone owns state, approval, authorizations, dashboard activity and publication. Retain its dispatch description while waiting; do not fabricate worker milestones or heartbeats.

The author returns candidate preparation, not a completed quality review. The coordinator then owns [independent test review](../../../write-the-tests/references/implement-integration.md#integrated-quality-review-ownership): fingerprint current inputs, dispatch a fresh read-only reviewer as a sibling of the author, maintain the review record and handle any authorized correction/confirmation. Do not ask the author to nest a reviewer or create a redundant fallback review. Review manual-only scenarios through the same procedure without an authoring worker.

**Dispatch coverage summary:** derive counts from the accepted plan's Test Plan scenario rows (available through `plannedScenarios` in `write-the-tests/scripts/preparation.mjs`). Include the automated total and group by Purpose, with Type counts within each purpose, in the same narrated/checkpointed dispatch sentence. For example: "Dispatching a fresh test-writing worker to prepare 12 planned automated scenarios: 9 progression (7 Unit, 2 Component) and 3 regression (1 Unit, 2 Component)."

Count each scenario once; type subtotals must equal their purpose total and purpose totals must equal the automated total. Preserve declared types, omit zero-count types, and show a purpose with no scenarios as `0 progression` or `0 regression`. Counts describe planned coverage to prepare, including reusable tests, rather than new test cases or observed results. Recompute from current accepted inputs on every dispatch, including retries, replans and fix amendments; do not add historical preparation counts.

List any manual scenarios separately as `N manual scenarios (preparation exempt; not verified)`, outside the automated totals. For legacy rows without Purpose, report their type counts separately as purpose unspecified; never guess progression/regression. If scenario metadata cannot be read, state counts unavailable rather than inventing them. Use this existing activity entry for the dashboard and audit log; do not add a separate section or duplicate audit row. An all-manual preparation activity reports its manual count without claiming a worker dispatch.

On handback, accept the native author report through delegate-report.mjs. Validate `preparation.mjs check --plan <plan> --file <returned-json> --required 1`, then save the returned report paths through controller event `preparation-saved` (`preparation`: returned root-relative JSON path). This also accepts a validated blocked/partial report so the HTML links its evidence before the blocked handoff stops the run. Saving candidate preparation does not complete quality review. After corrections, check/save the refreshed preparation and reconcile current fingerprints with the completed review. Emit `tests`/`TESTS_PREPARED` with `report` and `preparation` artifacts only after the coordinator-owned review is CLEAN, its record is complete and current preparation validates; otherwise use the existing incomplete-review or blocked route and preserve the observed reason. The handoff routes to Execute only after validation. Baseline failures retain existing triage; a user-approved call-out must remain recorded as failed/unverified coverage, never a passing regression.

Before the first review and after a correction, verify the actual command evidence
using the [handoff evidence check](../../../write-the-tests/references/implement-integration.md#check-command-evidence).
The preparation helper checks freshness. Inspect the author's retained output
before treating the recorded command's result as established.

### Recover a preparation plan conflict in the same run

For a new TDD Write Tests run, a concrete coverage/declaration/sequence mistake consistent with the accepted spec uses a blocked `tests` handoff with `code: "PREPARATION_PLAN_CONFLICT"` and a precise `reason`. Preserve/save the partial preparation report first. Do not use this code for unknown requirements, unavailable tooling or an unrelated regression. Generic blockers still stop; requirements return to refinement and baseline failures retain their existing triage.

Apply the handoff through the controller. Step-by-step offers Replan/Stop; resolve the saved request with the real answer. If the developer already explicitly requested this replan, supply `choice: "replan", source: "user", via: "chat"` on that handoff rather than asking again about mechanics. Interactive/Autopilot replan only this bounded technical conflict within the existing two-replan budget. The controller retains the run, spec, existing tests, prior reports and resolved compaction; it freezes the current authorized test bytes while returning to Plan. Do not archive/reinitialize or hand-edit state.

During planning and plan approval, retained test bytes are frozen: no further test/production edits are authorized. Revise the plan at its new canonical version path, retain declarations for the carried test files (otherwise stop for an explicit scoped resolution), and reconcile readiness against current inputs. Use the existing plan approval. After approval, authorize each required test file through the normal helper, which selects a version-specific receipt and retains original pre-edit images. Do not copy a stale receipt, delete it, or register changed bytes as a new baseline. Pass the current plan and useful prior reports to a fresh test worker, reusing valid authored tests. Missing-symbol prerequisites follow the Write Tests policy below; restarting does not make missing symbols or forbidden production stubs available.

For all-manual plans, record one exempt manual row per planned scenario and status `not-applicable`, without dispatching an authoring worker; still route through Write Tests to retain truthful history. Lightweight skips the stage entirely. Mixed plans prepare automated coverage and retain manual scenarios as exempt, not verified.

A worker discovering new paths, unavailable required setup, a stub requirement or coverage/spec conflict returns before those edits. Resolve through the existing readiness/planning/refinement route; do not silently alter the approved plan. After changed approval inputs, redispatch with current references and retain earlier reports as history. No production stub edits are authorized by a test-file receipt.
