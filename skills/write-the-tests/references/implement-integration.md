# Fresh test-writing worker

When the host opts in, the coordinator saves the approved preflight scope for the current plan before dispatch by following [the configuration procedure](authoring.md#optional-project-check-before-the-first-build). Supply the test author with the approved checker, exact plan, base commit, saved file list and a fresh run-specific receipt location. The author sets MIW_TEST_PREFLIGHT when recording ready preparation. On resume, reuse the saved scope for the same plan. On replan, configure the approved scope again before dispatch. Report missing coverage and checker findings to the author while edits are permitted.

**Output layout:** Follow [Implement output layout](../../../docs/artifact-observability.md#implement-output-layout) for an Implement-owned run. The parent supplies saved layout and exact output paths: documents go to the returned `artifacts` directory, stage/worker evidence to `reports`, and generated previews to `previews`. Preserve folder components in returned references. Filename examples below describe logical roles; resolve manual writes in the supplied category directory. Missing layout version retains flat outputs. Standalone behavior is unchanged.

Implement's coordinator dispatches this skill in a fresh context, without inherited chat, after applicable plan approval. The dispatch starts with the task, source precedence and edit restrictions, then supplies authoritative references: exact plan/spec paths, workflow state path and implement directory, current mode, plan version, selected repository/workspace contract, readiness evidence and accepted setup baseline, authorization receipts, relevant prior preparation report, and context-discovery/activity contracts. Do not preload unrelated guides or old logs.

Read the supplied workspace and context-discovery contracts before source access. Work only in approved repositories and plan-declared paths. Missing mandatory project guidance remains a blocker. Do not run go-deep or broaden onboarding.

Before dispatch, the coordinator completes testing readiness and preauthorizes known test edits through implement's `planning-tests.mjs` helper. This helper's historical name remains for compatibility. New scope, a new test path, a required stub or an embedded region beyond authorization must return to the coordinator before editing it. The worker never grants its own authorization or resets a baseline.

The coordinator narrates/checkpoints dispatch with the accepted plan's scenario counts grouped by progression/regression and test type, following [dispatch coverage summary](../../implement/references/orchestration/planning.md#write-tests-new-runs), and retains that activity while waiting. The worker returns actual activity/evidence in its report; it never writes state, dashboard, approvals, counters, Progress or activity checkpoints. No fabricated heartbeats or milestone claims. A pending decision is returned with the exact evidence and question; apply the saved autonomy policy only through the coordinator.

The coordinator validates numbered candidate preparation evidence and accepts the native author report through `delegate-report.mjs`. It completes the review below before emitting a version-1 `tests` handoff with outcome `TESTS_PREPARED`, artifacts `report` and `preparation`, and empty data. Candidate status `ready` is not overall stage acceptance. A partial/failed preparation uses a blocked handoff. Retain baseline triage: `PRE_EXISTING_REGRESSION` may be returned by this stage. Requirements conflicts retain the existing explicit refinement route.

On replan/amend/resume, pass only current approved inputs and relevant prior evidence. Reuse valid tests; update evidence for the current plan revision, preserving previous numbered reports as history. For a manual-only plan the coordinator can record exempt scenario rows and emit a not-applicable preparation result without dispatching an authoring worker. Mixed plans dispatch for automated rows and retain manual rows as exempt.

When a worker reports a pre-launch permission denial, retain its blocked report and follow [permission-denial recovery](../../../docs/testing-scope.md#permission-denial-during-test-preparation): apply a blocked `tests` handoff with `code: "PREPARATION_PERMISSION_DENIED"` so the controller saves a `kind: "permission"` wait before any retry. A refusal alone does not establish a plan defect.

## Integrated quality review ownership

For TDD under Implement, **the coordinator owns independent review**, using
[bounded artifact quality review](../../../docs/artifact-quality-review.md).
Standalone calls retain their entrypoint procedure. Keep existing authorization,
workspace, questions/stops, activity and spec-conflict ownership.

1. The author reopens/checks its tests, records/checks candidate preparation and
   returns actual paths, changed files, checks and limitations using the
   [handoff evidence below](#check-command-evidence). It never launches
   a reviewer or writes a quality-review record. Save valid blocked/partial
   preparation before its existing recovery route; do not demand review of an
   unfinished candidate merely to return a blocker.
2. Before review, the coordinator reads prior records, validates current
   preparation and compares the saved entries with the author's command evidence.
   Reserve the existing review-record path and fingerprint current review inputs.
   Narrate/checkpoint the concrete review task.
   Dispatch a fresh neutral general-purpose reviewer directly from the coordinator,
   as a sibling of the author, with no inherited author conversation. Supply the
   shared procedure and Tests checklist, exact spec/plan/test/preparation paths,
   project rules and prior record/findings. The reviewer reads actual assertions,
   returns all findings together, and never edits, runs extra checks, delegates,
   writes records or changes workflow state/activity. Keep the activity while waiting.
3. The coordinator writes the record from actual reviewer evidence. It does not
   edit prepared tests itself. If the first review is CLEAN and its inputs match
   current valid preparation, finish without a correction or confirmation review.
   On blockers,
   return all authorized local corrections to the original author through supported
   continuation, or a fresh correction author if continuation is unavailable.
   Pass current inputs, findings, authorized paths and prior evidence. The author
   refreshes affected preparation after edits; accept its native correction report
   and check/save the refreshed preparation and compare its command evidence
   before confirmation. New paths/setup, coverage conflicts and requirements
   changes retain their existing routes.
4. After an authorized correction round, recompute changed-input fingerprints
   and obtain one fresh confirmation review
   through the coordinator. Keep the first pass's hashes/findings and correction
   history. Reconcile the reviewed inputs with current preparation before success;
   a structural `ready` alone is insufficient. Emit TESTS_PREPARED only after a
   complete CLEAN record and current preparation check.

At most two completed reviews and one correction round per attempt; review attempts
remain outside workflow counters. Resume, redispatch and input edits never reset
the allowance. Reuse valid existing reviews for unchanged relevant inputs,
including completed reviews from older workers; do not restart just to move
ownership. On resume, check for an interrupted/invalid review before starting any
new correction work. Preserve it as unfinished and keep current test/preparation
bytes until existing operational recovery supplies direction; an unused correction
round alone does not resolve that interruption. Do not edit tests inline, refresh
preparation, dispatch an author/reviewer automatically or fabricate CLEAN while
that recovery is unresolved. If the remaining
allowance cannot cover changed inputs, use the shared exhausted-review route.

If fresh reviewers are unavailable to the coordinator itself, use the shared
disclosed fallback with the actual inspector/method; a worker's nesting restriction
is not that condition. Do not repeatedly probe a known denial. Manual-only plans
remain coordinator-owned: review planned observations without an authoring worker,
retain exempt/unverified evidence, and use the same review allowance/fallback.
No new state marker, review schema or runtime gate is introduced. For refinement,
the parent still invokes review after mode selection and before spec acceptance/publication.

### Check command evidence

In the existing author report, record each distinct invocation used as evidence
with its exact command and selector, working directory, observed exit status,
and a reference to the retained output from that invocation. Point each
preparation entry's existing `evidence` field to that output or a retrievable
check reference. Reuse a reference across scenarios when that run covers all
of them. Record a permission denial before launch as such, without an exit code.

Before dispatching the initial review or confirmation, use the existing
preparation freshness check. Compare each automated entry's command (including
the selector), working directory, result and limitations with the corresponding
author record and read its referenced output. Accept older reports if their
retained evidence provides the same information. An exit status and passing
count alone do not establish test names. Use names when the runner lists them
and preserve any limits on what ran. A broader run cannot confirm a narrower
command's result, even when both pass.

If evidence is missing, stale or inconsistent, or it cannot establish the
specific tests required by the plan, preserve the gap and use the existing
blocked or incomplete-review route. Retain qualified outcomes such as expected
red and prerequisite-blocked assertions under their existing rules. When
evidence matches, continue to independent review without repeating builds or
tests just to receive it. Keep authorized refreshes after edits, Execute
verification and the completion gate.

### Review input fingerprints

Before dispatch, the coordinator records SHA-256 fingerprints for the accepted
spec, the plan using its existing Execution-Status-excluded hash, current preparation
JSON/report, every prepared test file (including `additional_files`) and any other
material file input supplied to review. The active review record is an output,
not its own hash input; retain its earlier findings/fingerprints as history.
Use validated exact paths and the existing record's input list, not globs or
guessed files. This Node command needs no platform
hash utility; replace each argument with an actual path and repeat the final file
argument for all relevant inputs:

```sh
node --input-type=module -e '
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
const [pluginRoot, plan, ...files] = process.argv.slice(1);
const { planHash } = await import(pathToFileURL(resolve(pluginRoot, "scripts/lib/plan.mjs")).href);
const inputs = [...new Set([plan, ...files])];
const hashes = await Promise.all(inputs.map(async file => {
  const bytes = await readFile(file);
  return { file, sha256: file === plan ? planHash(bytes.toString("utf8")) : createHash("sha256").update(bytes).digest("hex") };
}));
console.log(JSON.stringify(hashes, null, 2));
' "<plugin-root>" "<current-plan>" "<accepted-spec>" "<preparation-json>" "<preparation-report>" "<prepared-test-file>"
```

For manual-only preparation, omit nonexistent test-file arguments; fingerprint
the actual spec, plan, preparation and observation inputs instead.

Label the plan hash's normalization in the record. Current helper-provided hashes
can corroborate this list; do not reuse a stale snapshot as a current fingerprint.
A denied/failed command, unreadable input or incomplete list leaves the review
incomplete: preserve the evidence and use existing operational recovery rather
than marking missing hashes optional or repeatedly trying denied tools. After
corrections refresh preparation first, then fingerprint the inputs for confirmation;
the record retains both passes rather than replacing earlier fingerprints.

### Missing planned symbols and recoverable plan gaps

Reconcile prepared-test dependencies with each step's checkpoint using
[verification feasibility](../../plan-the-work/references/verification-feasibility.md#preparation-backstop).
A ready-looking qualified `not-run` report cannot authorize Execute when a
step's selector needs production work assigned to a later step. Return that
sequencing conflict through the route below, naming command/run root, boundary,
missing prerequisites and introducing steps; preserve partial files/evidence.

Pass the [missing-symbol evidence policy](authoring.md#assertions-blocked-only-by-planned-new-symbols) to the worker. Reconcile actual compiler/linker failure separately from unexecuted assertions; no new production stub authority or fabricated expected-red follows from an approved plan. Keep deferred scoped commands runnable after their planned prerequisites, retaining final verification obligations.

For a concrete technical plan/declaration/sequence correction consistent with the spec, preserve partial preparation and return a blocked tests handoff with `code: "PREPARATION_PLAN_CONFLICT"`. Follow Implement's [same-run recovery](../../implement/references/orchestration/planning.md#recover-a-preparation-plan-conflict-in-the-same-run), rather than starting over. Generic blockers, baseline regressions and genuine requirements questions retain their existing routes. Only the parent owns decisions, frozen recovery evidence, reapproval and renewed authorizations.
