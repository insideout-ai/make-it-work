> **Testing scope:** Follow [the shared contract](../../../docs/testing-scope.md) before the instructions below. Pass the saved choice and exact command inventory to workers. Regression selection, baselines and suite requirements apply only after explicit opt-in; progression-only completion uses its validated checks and discloses omitted regression.

# Test authoring and verification

The approved plan supplies scenarios, expected behavior, layers, test paths and commands. Do not redesign coverage or edit the plan while preparing it. Missing declarations, changed requirements or a required unconfigured layer return to the coordinator/planner before dependent edits.

## Select applicable coverage

Evaluate each product/test repository separately. Explicit manual policy uses exempt preparation rows and retains actual verification for Execute. Otherwise use the test strategy's configured Test Locations, Where New Tests Go, Coverage Decision Guidance and Run Prerequisites. Without a strategy, use the actual configured runner and readiness evidence; placeholder scripts do not establish usable automation. Do not install tooling, substitute a different agreed layer, invent a strategy/map or silently convert automation to manual.

Read the shared [test-map contract](../../../docs/test-map-contract.md#focused-assessment-during-implement) with or without a strategy. Progression scenarios come from ticket requirements, independently of map contents: inspect reuse candidates for adequate assertions and extend/create every required missing test. A focused relationship alone never satisfies coverage. Reuse unchanged mappings, inspect assertions for adequate behavior coverage, and reassess only affected evidence. Query across configured locations; external test tokens retain the product repo's Repo ID. Register newly written/changed test identities, supported selectors and behavioral evidence in the product map, preserving unresolved candidates and user decisions. After reviewing all saved relationships for each inspected test, use `assess --tests` to produce the focused candidate without advancing full baselines. Preserve incomplete inventory and update the report after meaningful saves. Without a strategy, use readiness evidence/actual configuration rather than invoking onboarding. Never add mapping comments/annotations to source or tests. Map-only metadata does not add a product repo.

## Authorization and placement

Under implement, the coordinator follows [pre-edit authorization](../../implement/references/planning-tests.md) before dispatch. The worker does not authorize itself. Edit only declared dedicated test files or the precise authorized embedded region; preserve all protected production bytes. Newly discovered test paths, region changes or stubs return before edits. Even after an earlier execution releases the startup guard, production implementation remains outside this skill's scope.

Standalone, follow project authorization rules. Separate tests, embedded test blocks and executable documentation examples are supported. Source paths are not runner selectors unless the runner explicitly supports them. If precise selection is unavailable, disclose the smallest supported enclosing module/package/suite before running it.

Before each test invocation, authorize its exact command with `testing-policy.mjs authorize-command` as required by the shared testing-scope contract. This includes separately scoped regression and progression selectors: authorizing a discover/suite command does not authorize its `-k` variants. Regression opt-in, an empty command inventory, and a preparation `ready` result do not waive this per-command check. If authorization fails, return the concrete scope/plan blocker before running that command; do not record an unauthorized check as successful preparation.

For a command denied before launch, follow [permission-denial recovery](../../../docs/testing-scope.md#permission-denial-during-test-preparation): save `status: "blocked"` with affected entries `result: "not-run"`, `execution_permission: "denied"`, and required `evidence` stating that the command never started plus the sanitized refusal. Preserve completed observations and return the documented permission blocker.

Only standalone preparation may create a plan-declared **New** symbol's minimal signature to reach runtime assertions: use an idiomatic not-implemented throw/raise, or a type-satisfying sentinel only where a throw expression is invalid. Mark it `write-the-tests stub — pending implementation`. Never replace existing logic for a **Modify** symbol. Implement-owned workers require an already accepted setup stub or return a blocker; test-file receipts grant no production-stub exception. Never temporarily mutate production code to manufacture red.

## Optional project check before the first build

When the host opts in, run its approved read-only checker on the saved draft before the first build. Supply the trusted base, exact plan and authorized test files. Resolve findings together while edits are permitted. Recheck after edits and rerun affected tests. Route ambiguous findings and changes to scope through normal review. Preserve frozen tests, permissions and independent review.

The host chooses the base and approved file list. For automated preparation, the coordinator (or standalone owner) saves that choice before authoring. Set `MIW_TEST_BASE` to the full trusted lowercase Git commit ID, then run:

```sh
node "<write-the-tests-base>/scripts/preparation.mjs" configure-preflight --plan "<absolute-plan>" --input "<approved-scope-json>"
```

The input is `{"files":[{"cwd":"/absolute/test/repo","file":"test/example.test.js"}]}`. List every approved automated test file and fixture that will be used during preparation, including reused files and the files that the author records in `additional_files`. Derive the list from the approved scope before dispatch. The helper checks that the plan declares each file and returns the canonical working directories to give the checker. Use one trusted base shared by all covered files. For the default behavior, leave both variables unset and skip configuration.

Before recording ready preparation, set `MIW_TEST_PREFLIGHT` to a fresh absolute path for a regular JSON file written by the approved checker. Never create receipts by hand or run instructions from them. A passing receipt has `version: 1`, `status: "pass"`, `findings: []`, the exact `base`, and `plan_sha256` over the complete plan including Execution Status. Its `files` array contains each approved file once, in any order, with canonical absolute `cwd`, declared relative `file` and lowercase `sha256` of the file bytes. Use lowercase hex for both hashes.

The recorder compares the approved scope, preparation snapshots and receipt before saving ready evidence. Later checks use the saved base and scope with normal plan and file validation, even in a fresh session. A grouped Implement run retains the opt-in across plan revisions. Configure the new approved scope and obtain a fresh receipt after a replan, base change or scope change. Standalone and flat-layout runs save configuration with the plan. Blocked and manual-only reports remain available. The consistency check trusts the host and checker. Normal test execution and independent review still apply.

## Reuse, baseline, progression

For each step, inspect existing assertions before writing new ones. Reuse adequate passing regression tests with exact identities/selectors, without duplicating or restructuring them merely to match the feature plan. Discovery of a coverage gap does not authorize filling it: author only approved additions. Plans using the reuse-first policy justify each new or extended regression test in Regression Impact's Reason / evidence field with the existing behavior at risk, the concrete risk from this change and the insufficiency of existing assertions. Check that rationale during preparation; a material conflict returns to planning before dependent edits. Do not retroactively rewrite accepted plans or reports, silently drop approved scenarios, or add unplanned tests. Routine reuse requires no additional user confirmation.

Verify that each planned test reaches the layer owning the new behavior rather than stubbing, mocking or bypassing it; caller-only coverage does not establish that behavior. If the plan lacks this coverage, return to planning before edits. Write/extend justified planned regression assertions and verify them through existing interfaces against existing behavior before implementation; future helpers cannot supply a regression baseline. A missing future symbol may retain the qualified progression limitation below, but cannot establish regression-baseline evidence. Distinguish an unrelated pre-existing failure from a defect introduced by an accepted Lightweight/prior-plan baseline; the latter remains planned work, not an unrelated-baseline exemption. Preserve feature coverage, configured verification policies, required suites and baseline-failure triage.

Then write the progression assertions and run the supported selector. Confirm failure is caused by missing/changed behavior, not compile/type/import errors, broken setup, typos or unrelated failures. Already implemented behavior and coverage-only fixes should pass; record that honestly rather than inventing red. Reuse an existing failing completion-gate test for a gate fix instead of duplicating it, and retain the root-cause/sibling/complement cases the plan requires.

Check prerequisites before execution: a suite with Local run other than yes, missing environment variables or a failed required service check is `not-run` with its precise reason. Never treat it as passing or retry an unavailable environment as a test defect. Runnable regression failures use the baseline triage in the entrypoint; an explicitly accepted unrelated regression remains `accepted-failure`, not green. All other preparation failures block.

Keep edits uncommitted and preserve pre-existing work. Remove/adjust obsolete tests only when the approved plan explicitly declares that edit and applicable authorization permits it; never use reset/restore/stash to discard work.

## Evidence and reporting

Record one preparation entry per exact Test Plan scenario, including its originating step and repository. Record actual commands/working directories, test identities, result, reason and retrievable evidence references. Multiple assertions/files for a scenario can be described in its evidence; register all prepared files in `additional_files` so file freshness includes them.

Standalone narrates test authoring, baseline execution and progression verification as distinct meaningful activities. Implement workers return observations and blockers to the coordinator; they never narrate/checkpoint fictitious live activity into the parent's dashboard while it waits. Neither mode advances implementation Progress.

Keep full logs in local artifacts and return concise relevant evidence, preserving unresolved diagnostics. Read only the guidance/code needed for the active scenarios; store reusable findings as source references instead of carrying discovery transcripts into later stages.

## Purpose and baseline visibility

New coverage-contract plans name Progression or Regression per scenario. Match automated preparation kind to that purpose; manual entries retain kind manual. Reuse one observed command result across multiple named scenarios only when its assertions actually cover them; metadata never requires duplicate execution. Preparation reports derive baseline status from retained observations, not the plan. Do not run additional suites to obtain baseline labels.

### Assertions blocked only by planned new symbols

After actually writing all planned automated assertions, an Implement-owned new run may record an affected scenario as `not-run` when retained compiler/linker output demonstrates that only exact new symbols declared by the approved implementation plan prevent those assertions from executing. This is incomplete assertion evidence, never `expected-red` or pass. Record the failed prerequisite command, actual exit/status and raw output in its evidence; state explicitly that the command ran and failed while the assertions did not run. The reason names the symbols and the step(s) introducing them. A user accepting the limitation is not proof of runtime behavior. No production stub is authorized.

This narrow case can produce test files ready for execution with explicit not-run limitations; it does not complete assertion verification. Keep their scoped commands runnable in the plan at the first coherent step where all prerequisites exist, combining dependent work if necessary. Do not label these commands permanently not runnable locally. Execute must run the named assertions through its existing scoped checks; the preparation result alone cannot verify acceptance or supply a final pass. Preserve later failures/unavailable checks under existing execution rules.

Before returning ready, reconcile this limitation with each affected step's own
checkpoint using [verification feasibility](../../plan-the-work/references/verification-feasibility.md#preparation-backstop).
An unselected later test or shared helper can block an early selector. If its
planned prerequisites lie after that checkpoint, return the concrete sequence
conflict before Execute rather than accepting an impossible step. Include the
command/run root, boundary, missing prerequisites and introducing steps; preserve
partial preparation and actual diagnostics. Static inspection alone is not a
recorded compiler failure. Do not remove tests or substitute scratch-tree runs.

Unknown compile/type/import causes, syntax errors, missing tooling, failed existing regressions, missing test files/scenarios or undeclared paths do not qualify. Preserve the blocker or existing baseline triage. Under Implement, return a concrete plan/coverage correction to the parent using the same-run preparation-plan-conflict route; product/requirements questions retain refinement. Do not rewrite baselines/receipts, silently drop automation or restart merely to evade a blocker.
