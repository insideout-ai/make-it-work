---
name: write-the-tests
description: "Prepares the automated coverage specified by an implementation plan: reuses or writes tests, verifies expected progression failures and explicitly authorized regression baselines, and saves revision-bound preparation evidence. Use after plan-the-work and before execute, including preparation for replans and fix amendments. Does not decide requirements or implement production behavior."
---

**TDD testing scope:** Before any testing-related work, read and follow [the shared testing-scope contract](../../docs/testing-scope.md). It overrides unconditional regression planning, baselines, suite runs and completion gates below. Propagate the saved choice to workers. New TDD plans/runs require this contract; do not resume artifacts from an older plugin version. For standalone review/strategy work without a TDD plan, retain the skill’s ordinary scope; a TDD caller supplies its saved testing scope.


# Test Preparation

**Completion contract:** before claiming successful tests completion, reopen the
saved candidate and perform [bounded artifact quality review](../../docs/artifact-quality-review.md),
then save and link its review record in the final response. This applies in
Autopilot too; structural validation, writing the artifact and remembering its
contents do not substitute for review. Under Implement TDD, the coordinator owns
this review after the author returns candidate evidence, as defined in the
[integration guide](references/implement-integration.md#integrated-quality-review-ownership).
An author handback is not stage completion. Lightweight skips this stage. Existing
incomplete-draft/question waits remain waits rather than completed artifacts.

For impact-enabled Implement runs, read [repository impact](../implement/references/repository-impact.md). Check the saved assessment before preparation. Reuse required tests in verify repos without editing them, skip context repos, and return undeclared test edits for reassessment/replanning. Do not establish missing tooling in a verify repo.

Prepare the approved plan's tests. Keep production behavior unchanged and leave all edits uncommitted. The plan defines coverage; this skill supplies observed evidence. Never treat an import/type/setup error alone as valid progression red.

## Input and context

Usage: `/make-it-work:write-the-tests [TICKET-ID | path/to/plan.md] [--autopilot]`.

For a path, read that plan directly without contacting an issue tracker. Otherwise resolve the ticket from the argument or current branch, then find its saved plan under `make-it-work/<TICKET>/`, honoring the [artifact naming contract](../../docs/artifact-observability.md). With multiple plan revisions, use implement's supplied path or ask which current plan to prepare; do not guess from old chat. Missing ticket/plan is a blocker.

Read the plan, accepted spec and applicable repository guidance. Load only matching test strategy, domain/UC guidance and the conditional references required for the selected test placement. Read each activated guide fully. Keep task boundaries, edit restrictions and completion criteria prominent; use paths to additional evidence instead of copying exploratory conversation or broad code dumps.

The accepted spec controls requirements, the approved plan controls coverage/scope, and current source/test results supply observations. Never substitute an old plan, inferred summary or original ticket for accepted refinements. Return requirements conflicts to close-the-gaps and coverage/design conflicts to plan-the-work before dependent edits.

## When run by implement

Read [implement integration](references/implement-integration.md) before any work. It defines the fresh worker's scope and the coordinator's ownership. Standalone invocations do not create workflow state or a dashboard.

## Prepare coverage

Read [authoring and verification](references/authoring.md) before editing or running tests. Its procedures govern layer selection, reuse, placement, baseline checks, progression red, test-map updates, embedded tests and multi-repo placement. All output recording goes to preparation evidence, never back into the approved plan. An undeclared path or changed scenario returns to planning before edits.

Work step by step. Reuse valid existing tests, including tests from a previous run; inspect their assertions and recheck affected evidence. For already implemented baseline behavior, record a passing test rather than manufacturing red. Manual scenarios are exempt from preparation, not verified by this stage. Do not install tooling or downgrade an automated policy because a dependency is unavailable.

Standalone may create only plan-declared minimal new signatures needed for a runtime assertion failure, under the authoring guide. Implement workers receive no production-stub authorization from a test receipt: if such a stub is required and is not already present in the accepted setup baseline, return a blocker for the coordinator to resolve through the authorized execution/refinement route. Never widen an embedded-test region to include production logic.

Preserve the existing baseline-failure policy: interactive standalone runs ask whether to call out an unrelated failure and continue or stop; Autopilot records it and continues only with unaffected progression coverage, recording that observed regression as `accepted-failure` with its decision reference; it remains failed/unverified. Implement returns a baseline blocker to the coordinator for its existing triage. Failures caused by accepted prior implementation are work for the plan, not unrelated baseline failures.

## Integrated test review

After saving the test files, reopen their actual contents and compare
assertions, fixtures and mocks with the spec and plan as the author's own check.
Writing a heredoc, hashing a file or remembering its draft is not inspection;
do not claim a file was reopened without actually reading it.

During that same readback, check edited cases against applicable project test
rules. For a renamed or shared fixture, compare the value passed to the code
under test with the planned case, including sibling cases with identical
expected results. Distinct titles and passing counts can hide a duplicated
input. Group local fixes while edits are authorized, preserve selectors and
assertions, and refresh affected evidence after edits. Route any scope or
coverage change through the existing blocker procedure. Keep independent
review in place.

**Implement TDD worker:** record/check candidate preparation and return its paths,
changed files, actual checks and limitations to the coordinator. Do not dispatch a
reviewer or create a fallback quality-review record, even if nested agents are
available. The coordinator follows the integration guide for independent review,
corrections and the stage handoff; the worker never emits TESTS_PREPARED. Refresh
affected preparation evidence after authorized corrections before returning.

**Standalone:** after candidate preparation is checked and before successful
completion, follow [bounded artifact quality review](../../docs/artifact-quality-review.md)
for tests, including its fresh-reviewer discovery and disclosed author self-review
fallback. Save/link the record and refresh affected preparation after corrections.
Tool unavailability, not budget or convenience, permits that fallback.

In standalone mode, this session coordinates its own fresh reviewer after authoring.
Check the actual exposed tools and supported discovery: native `Task` and
`ListAgents` count alongside `Agent`. A missing alias does not establish that
reviewers are unavailable. Use the supported tool's actual schema to dispatch a
neutral reviewer or discover agent types; preserve any actual denial and honor it
under the shared fallback rules. A preparation `ready` result proves technical preparation
only; it does not complete this review. If budget or turns prevent the required
review, return a blocked handback with the candidate paths and remaining review,
rather than substituting author self-review or claiming successful completion.

For Implement manual-only plans, the coordinator reviews planned observations
through the integration guide without an authoring worker. Preserve exempt/unverified
status. Structural preparation success alone never resolves quality blockers.

## Save evidence and return

Follow [report-writing guidance](../../docs/report-writing.md) when supplying
scenario reasons and verification limitations. The existing writer adds the
readable opening; keep reasons factual and distinguish preparation from final
verification. Do not manually rewrite generated reports.

Use `scripts/preparation.mjs record --plan <absolute-plan> --input <json>` to create a numbered JSON evidence artifact and readable Markdown report. The helper returns actual paths and never edits the plan. Follow artifact-output resolution for manually written inputs/logs. Keep full diagnostic logs retrievable locally and return only relevant excerpts, unresolved errors and paths.

Input schema:

```json
{
  "version": 1,
  "plan_hash": "<planHash from scripts/lib/plan.mjs; excludes Execution Status>",
  "status": "ready",
  "entries": [{
    "scenario": "<exact Test Plan scenario>", "step": 1,
    "repo": "<repo ID>", "cwd": "/absolute/test/repo",
    "file": "test/example.test.js", "command": "<supported scoped command>",
    "kind": "progression", "result": "expected-red",
    "reason": "<observed missing behavior>", "evidence": "<retrievable log path or check reference>"
  }]
}
```

Kinds: `progression`, `regression`, `manual`. Results: `pass`, `expected-red`, `not-run` (reason required), `exempt` (manual only), `accepted-failure` (regression only, explicit `decision` reference required), `fail` (blocks preparation). Use `not-applicable` only when all planned scenarios are manual. A blocked report may contain partial entries; preserve it on interruption rather than claiming completion. The helper fingerprints prepared test files and rejects missing scenarios, undeclared test paths, changed plans/files and stale reports.

Run `scripts/preparation.mjs check --plan <plan> --required 1` before reporting success. Expected red means preparation succeeded, not implementation passed; `not-run` remains a verification limitation. Preparation never advances Execution Status.

Return `Preparation: <JSON path>`, `Report: <Markdown path>`, `Status: ready | not-applicable | blocked`, changed files and unresolved limitations. Standalone, report stage success or direct the user to execute only after **both** a successful preparation check and a completed CLEAN quality-review record covering the current candidate. Link the saved review record alongside the preparation reports. A reviewer's clean handback without that record is incomplete; save the actual review evidence and disposition before finishing. If review is pending or incomplete, return `Status: blocked`, retaining technical preparation readiness as a separate observation, and do not recommend execute. Under implement, the coordinator validates the candidate and owns review and the stage handoff; the worker does not modify workflow state, approvals, HTML or publication records.

Design references: [context-fundamentals](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering/blob/main/skills/context-fundamentals/SKILL.md), [context-degradation](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering/blob/main/skills/context-degradation/SKILL.md), [context-optimization](https://github.com/muratcankoylan/Agent-Skills-for-Context-Engineering/blob/main/skills/context-optimization/SKILL.md). These document design rationale; do not fetch them during routine test preparation.

### Assertions blocked only by planned new symbols

For Implement-owned new runs, tests actually written but prevented from executing solely by exact new symbols declared in the approved plan can retain `not-run` assertion evidence, with the actual failed prerequisite command disclosed separately. This is incomplete evidence, never successful expected-red or verified behavior. Apply the bounded conditions in [authoring](references/authoring.md#assertions-blocked-only-by-planned-new-symbols); unknown compile/setup failures still block.
