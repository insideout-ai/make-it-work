**New-run mode override:** Follow [the Implement test-map policy](implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Planned execution in Implement

This contract applies only when an Implement caller supplies `mode: planned`
and `planned_version: 1`. Read it before loading TDD procedures. Direct standalone
planning/execution retain their existing defaults. Do not infer this route from
missing testing metadata. Use fresh runs only; do not migrate historical plans,
add recovery flows, or switch a started plan between Planned and TDD.

## Coordinator

Apply [implementation checks and preparation](execution-efficiency.md) and pass
it to Execute workers. This preserves harness-selected verification and required
step observations; it adds no TDD preparation or command inventory.

Keep the ordinary workspace approvals, accepted refined spec, artifact naming,
activity checkpoints, autonomy policy, independent review, correction limits,
final context sync and package approval. Perform the same bounded spec quality
review used before TDD planning. The accepted spec remains authoritative.

Do not resolve TDD testing scope, run testing-readiness/setup, invoke Write Tests,
or require its preparation/coverage contracts. The one compaction pause before
planning is not a TDD step: Planned runs settle it like any other new run.
This includes fixes and replans. Do not ask the user to select a testing method.
The harness decides testing and verification under repository guidance and
explicit user constraints. It may choose and revise checks as it learns; no
fixed test-command inventory or test-first order is required.

Pass the current route, exact workflow state, approved repositories, artifact
root, spec, plan/version and this guide to every worker and independent reviewer.
An Epic's inherited automatic progression-only default is TDD policy, not a
Planned constraint. Preserve actual user testing instructions from the execution
request; do not manufacture a testing answer or discard explicit constraints.

Before planning and execution, keep the existing repository-impact assessment.
Declare all intended edits and required project/user checks, without inventing
mandatory full suites, strategy onboarding or manual-policy decisions. Preserve
its freshness and approved-repository checks. Harness-selected checks need not
become new mandatory impact checks merely to run them.

## Planning

Follow artifact-output resolution, project/domain guidance, ticket-scoped context
discovery, activity reporting, spec-conflict handling and bounded artifact quality
review. Investigate read-only and write the plan, not application changes.

Write `**Planned execution contract:** 1` after the plan heading. Required sections:
What This Changes; Execution Status; Open Questions & Blockers; Decision Log;
Goal; Requirement Summary; Approach; Affected Code; Risks; Steps; Definition of Done.
Use concrete decisions without unresolved placeholders. Include repo-qualified
paths in workspaces and the ordinary Repository Impact JSON contract when enabled.

**First plan for Medium-risk work**

When drafting the first plan for an Implement run with saved `risk: medium`,
keep the handoff short enough for the implementer to read in one pass. Use the
saved plan on resume and the existing procedures for amendments and replans.

- Link the accepted spec and use its criterion IDs. Summarize the outcome
  briefly in What This Changes and Goal. Keep the required Requirement Summary
  complete, then reference its criteria where the rest of the plan needs them.
- Use Approach and Decision Log for decisions the implementer needs to carry
  forward. Record consequential assumptions, supporting evidence, and real
  blockers. Use a short `None.` for Open Questions & Blockers or Decision Log
  when there are no entries. Keep risk analysis specific to this change.
- Use one step per independently verifiable slice of behavior. List the
  declared files, give the expected observation in Verify, and record real
  dependencies. When a boundary case distinguishes the accepted behavior from a
  plausible wrong implementation, give it an explicit verification observation
  even if it shares a step. Keep separate steps when sequencing, independent
  verification, or recovery requires them. Include technical detail where it
  affects scope, compatibility, or verification.

Keep the required sections, plan validation, scope declarations, clause-level
traceability, and bounded artifact quality review. Use enough detail to resolve
material uncertainty before dependent work starts.

Requirement Summary inventories every material spec clause:

| Acceptance criterion | Requirement clause | Observation |
| --- | --- | --- |
| AC1 | Greeting includes the supplied name | Named greeting |

For clauses that hold on every path, follow [universal requirement tracing](universal-requirements.md). Record the trace and known output-producing instances in Approach, and name the output observation for each relevant outcome in Requirement Summary and the affected steps' Verify fields. The harness chooses how to establish those observations; this does not require a Test Plan, configured test layer, test inventory or TDD scope answer.

Observation names describe observable behavior; they do not prescribe tests.
Use the ordinary numbered step syntax, Files, Depends on, Can run in parallel
with, What to do and Verify fields. Verify states an observable completion outcome;
the harness selects how to establish it. A Test Plan, Tests fields, Verification
Policy and testing command inventory are not required. Do not attach TDD contract
markers. Keep risk severity/residual severity tables, both Overall risk lines and
a Phasing alternative for High residual risk, using the usual risk rules.

Initialize Execution Status with Mode `Not yet chosen` and Progress
`Step 0 of M complete.`. Validate through
`node <plugin-root>/scripts/validate-plan.mjs check --plan <absolute-plan>`.
Return the normal Plan handoff. Step-by-step requests normal plan approval;
Interactive/Autopilot apply their existing policy. The controller routes directly
to Execute.

For review fixes, retain the diagnosis and findings, append bounded steps to the
accepted plan, update its total and return FIX_PLAN_READY with the actual number
added. Preserve completed steps and evidence. Replans use a new plan version and
fresh evidence with the existing limits; neither route invokes Write Tests.

## Execution

Load the ordinary Implement integration contracts for workspace boundaries,
activity, pending questions, autonomy, documentation ownership and handoffs.
Resolve execution placement using the existing `execution-mode` controller event;
it is distinct from route selection. Use per-step dispatch and the existing
step-control helper, not Execute's TDD preparation, red/green or regression phases.
For the first release dispatch steps sequentially, respecting dependencies.

For a delegated step, reserve its evidence file with
`node <plugin-root>/scripts/artifact-output.mjs allocate --root <artifact-root> --directory make-it-work/<TICKET> --name worker-evidence.json`.
Pass the returned absolute `file` to that worker. Retain the allocation for the
same worker on continuation and reserve a separate file for each new worker.
Use the saved step's declared scope and expected observation in the assignment.
Keep edits within the declared scope, leave changes uncommitted, and use the
existing scope or requirements-conflict route if a correction needs a wider
scope or changed behavior. Use step-control to record a terminal failure after a
started step and preserve the actual reason in the Execute handoff.

Resolve the saved absolute plan and ledger paths with artifact-output. Pass
`--dashboard-state <absolute-state>` to every step-control call, including Inline
execution. Supply `--ledger <absolute-ledger> --ticket <ticket> --plan-version N`.
Use `step-control.mjs apply --plan <absolute-plan> --input <event.json>` for
`{action:"start",id:"step-1",steps:[1]}`, corrective `begin-attempt` events and
`{action:"complete",steps:[{number:1,checks:[...]}]}`. The helper owns progress and
evidence; workers write their completion payload to a reserved evidence file and
return a short summary, as
[Worker evidence and coordinator completion](../skills/execute/references/step-control.md#worker-evidence-and-coordinator-completion)
describes, without editing shared ledgers. Preserve
the five-attempt limit and diagnosis requirements. Scope changes require normal
plan/impact reconciliation before edits outside declared paths or repositories.

Select testing/checks using repository guidance and judgment. Record only actual
observations and commands. Checks use the existing fields: `type` (`automated`
for a command, `manual` for an inspection/walkthrough), `subject`, `command`
(null for manual), `result: "pass"`, `note`, and optional `assertions` containing
`clause`, `expected`, `observed`, `source`. A manual check includes actual inspected
code/behavior and its source in the note; it cannot imply a runtime test ran.
Each completed step requires an actual passing observation. Unavailable checks
and unobserved requirements remain explicit gaps, never invented passes.

The helper creates a version **2** verification ledger. Its acceptance rows use
the plan's criterion/clause/Observation inventory (Observation is stored internally
as `scenario` for shared presentation). Before sending step completion, use the
exact planned Observation as the check's `subject` and include an assertion for
each clause that check actually proves. Put the command or probe name in
`command`, `note`, or assertion `source`. Use the
[scenario matching rules](../skills/implement/references/verification.md#match-checks-to-acceptance-scenarios)
to reconcile pending rows. Unsupported clauses remain `unverified`, with null
step and a reason.
After all steps, record `gate: {mode:"harness",result:"pass",note:"<actual checks
and limitations>"}` only when the chosen checks passed. Include actual required
repository-impact check records when applicable. This summary is not a TDD or
full-suite claim. Validate with `verification.mjs check --root ROOT --file RELATIVE
--ticket TICKET --plan-version N --plan ABSOLUTE --state ABSOLUTE --outcome PASSED`.

A correctness failure or unavailable required project check uses the ordinary
GUARDRAIL/EXECUTE_STOPPED route with precise evidence. Do not waive failures by
changing checks or relabeling them gaps. Save the ordinary Execute report and
handoff, with `data.gate: "harness"`, actual discoveries and verification path.
PASSED means completed implementation with recorded harness-selected checks;
it does not establish every acceptance clause. Review receives every gap.

## Review and final package

Follow the normal independent full-delivery review and final-sync procedures.
Pass this route and the version 2 ledger; do not request a Test Plan, TDD scope
answer or preparation receipt. Independently assess the spec, implementation,
actual evidence and gaps. The Execute harness owns any additional verification
under the same repository guidance and user constraints. Review can request a
specific check through the existing fix or replan route. Missing TDD artifacts are not
findings by themselves; correctness defects and insufficient evidence still are.

Package the accepted spec, Planned plan, execution report, version 2 verification,
full-scope review and actual limitations. Label the approach Planned and validation
as harness-selected. Show unsupported acceptance clauses as unverified. Preserve
snapshot/review binding; never present an unperformed suite or TDD gate as passed.
