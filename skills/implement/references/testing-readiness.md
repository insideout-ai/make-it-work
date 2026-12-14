> **Testing scope overrides:** Follow [testing scope](../../../docs/testing-scope.md) first. Resolve the choice before readiness. Progression-only readiness uses non-test tooling checks, records any deferred test baseline as `not-run`, and must not run existing suites to establish setup.

# Testing readiness before planning

**Repository impact:** when `repo_impact_version: 1`, first read [repository impact](repository-impact.md) and complete its assessment before begin/setup. It overrides the all-approved-product policy requirement: include change/verify product repos only. Context repos skip readiness entirely; verify repos reuse existing tooling or report a gap, without automatic setup, strategy generation or a manual autonomy-default.


Record the user's testing setup, strategy scope and automated/manual verification choices under [workflow-decisions.md](workflow-decisions.md), including the affected repos and selected policy, before setup or dependent planning begins. Automatic Interactive/Autopilot defaults keep their actual source; unavailable tooling or unanswered prompts never imply manual-verification consent. The only automatic manual choice is the missing-strategy/absent-tooling branch below, resolved before planning; it is never a fallback after an automated failure.

Run inside `implement`'s Plan phase, before invoking `plan-the-work`, and before entering Execute with a reused standalone plan. A Lightweight run never enters Plan and skips readiness; an escalation into Plan runs it as usual. The branch guard, workflow state, dashboard and spec already exist. Read the spec to identify affected product repos; inspect only relevant test locations. This is setup owned by the orchestrator, outside planning's read-only investigation. Keep the dashboard in Plan while doing it.

**Focused mapping in every autonomy mode:** follow [the shared mapping contract](../../../docs/test-map-contract.md#focused-assessment-during-implement). Do not automatically invoke `define-test-strategy` or `go-deep`. Reuse an existing strategy; when absent, keep commands, prerequisites and destinations in this readiness report. Save only relationships established by inspected assertions/code/docs, using the helper's focused assessment mode; leave unassessed inventory incomplete. Declare actual map/report edits as the accepted setup baseline for planning. Missing UC/domain vocabulary leaves product mapping pending. Never generate a strategy or CLAUDE.md pointer just to create a map. Explicitly requested full onboarding remains separate. The initial Context check's rules remain unchanged.

## Parent-owned completion barrier

For a fresh run with `testing_readiness_version: 1`, the parent runs
`node "<implement-base>/scripts/testing-readiness.mjs" begin --state "<exact-state-path>"`
before readiness work or delegation. Keep the returned report path; replans use
versioned paths. A retry reuses the pending/completed checkpoint. If another
readiness pass is actually needed in the same plan version, use `begin --restart 1`
before dispatching it. Retain existing verification choices unless they changed.

Only the parent begins/completes this checkpoint. A readiness delegate may update
its assigned report and setup/strategy/map files, but must not call these mutation
commands, edit the workflow state, or launch dependent planning. Pass that rule
and the report schema below to the delegate. Wait for **all actual handbacks**;
a file saying ready or a running agent's progress message is not a handback.
Reconcile actual commands/results, limitations, selected layers and any conflicting
claims before sealing the report. Do not run `plan-the-work`, draft progression
tests, or dispatch a planning agent while readiness is pending. Independent
read-only inspection may continue; dependent planning must wait. Use the verified
Plan wait, never a fake pause, sleeps or polling to bypass this order.

The startup hook refuses direct `begin`/`complete` helper calls while a current
Plan/fix-plan delegate is still running. This also prevents restarting readiness
under a running planner. Keep each helper call in its own Bash invocation. Once
all handbacks are reconciled, the parent runs:

`node "<implement-base>/scripts/testing-readiness.mjs" complete --state "<exact-state-path>"`

Completion hashes the report, binds it to the run, spec, plan version and approved
scope, updates only the readiness pointer, and records a Result. It never advances
the phase, approves a plan or changes loop counters. Then run `check` with the same
state path before invoking/resuming planning; pass that path to the planner so it
also checks at entry. Pending/stale readiness returns `Testing readiness required:`
to the parent, rather than starting work or inventing an external blocker. Test
authorization, plan handoff, entry into Execute and packaging independently check
the completion proof. A normal complete retry repairs audit/rendering without
recounting. No new human approval is introduced.

Keep this completed report as the **before-planning** evidence. New progression
red tests do not invalidate the observed baseline, and must not be used to rewrite
it as a setup failure. A report/policy change invalidates the checkpoint; reconcile
it through readiness rather than restamping a hash. Historical saved runs without
the marker retain their existing policy; never add it on Resume.

## Inspect and choose

During the existing scoped tooling inspection, follow
[verification feasibility](../../plan-the-work/references/verification-feasibility.md#establish-the-boundary)
to distinguish what each relevant command compiles/type-checks/loads from which
assertions it runs. Retain the command, working directory, boundary, supporting
configuration paths and uncertainties in the readiness report for the planner.
Reuse inspection/results already available; this adds no baseline run or report
schema requirement and does not establish that future step checkpoints pass.

For a configured CI check, inspect its actual invocation and selection boundary,
including changed-file arguments, and the runtime/toolchain it requires. A task
name alone does not establish that the default command is scoped or runnable.
Retain the supported command/run directory, configuration evidence and any
remaining uncertainty; do not automatically narrow stronger project requirements.
Reuse available inspection and results without adding a mandatory baseline run
or repository-wide discovery.

Follow [activity.md](activity.md) throughout this Plan-phase work: narrate and checkpoint before inspecting setup, refreshing the strategy/map, establishing tooling and verifying it. Pass the resolved `implement` directory and activity contract into nested inline skills. If any work is delegated, the parent saves its description before dispatch and retains it while waiting; subagents must not write workflow activity or dashboards. After a result arrives, save the actual next activity before continuing.

Keep timing evidence in the readiness report under `## Timing`: record actual start/end timestamps and elapsed time separately for strategy/map inventory, baseline execution, and environment troubleshooting. Use observed clock/command timings; mark unavailable measurements as `not captured` rather than estimating them from message counts. Keep the map scoped to affected behavior and reuse unchanged entries.

Check the recorded runner's prerequisites before a baseline attempt. After a definitive missing-credentials or package-access failure, record `not-run` and the concrete blocker promptly; do not repeat equivalent build commands unless credentials, configuration or cache availability changed. A distinct diagnostic may establish the cause, but it is not another verification pass. Bound long-running commands with an available timeout mechanism; do not assume a platform has the `timeout` executable. These limits do not waive required setup tests, change verification policy, or mark acceptance verified.

For each affected repo, inspect its strategy when present, relevant external test locations, and actual manifests, runner config, test files and CI. A missing strategy is not a blocker. Neither a `none` row nor a stale strategy overrides newly configured tooling during this readiness check. Lint, type checking, builds and placeholder test scripts do not constitute testing infrastructure. An existing QA repo can provide the usable setup even when the product repo's own row is `none`; retain that arrangement.

Reuse Strategy Decisions, the Status in Layers and Where New Tests Go, Coverage Decision Guidance and Recommended Setup when forming the setup proposal. Identify the selected layers needed for the ticket's changed behavior, not merely whether some runner exists. A selected `planned` component layer required by a UI change is a readiness gap even when unit tests already run. Resolve that layer's prerequisites through the setup flow below, retaining the chosen destination and existing runner where suitable. Deferred or unrelated future layers do not expand this ticket's setup; revisit a deferral explicitly if the requirement now needs it. Legacy rows without Status keep their configured-only interpretation. When invoking DTS, pass the ticket scope, prior strategy/readiness decisions and caller autonomy so its discussion does not repeat resolved questions on refresh. A planned destination alone never makes a layer ready or changes the automated/manual verification policy.

### Missing strategy in Interactive or Autopilot

This branch overrides the strategy generation and setup instructions below only when the strategy is absent and the caller is Interactive or Autopilot. Respect explicit user/project verification requirements and saved choices first. An existing strategy (including `none` or planned layers) keeps the existing readiness flow. Step-by-step also keeps that flow and its setup choice.

Do bounded discovery from relevant manifests, runner configuration, real tests, CI and documented external test locations. Do not inventory unrelated repos, invoke full onboarding, generate a strategy, or install tooling automatically here. Focused map/report metadata may be saved for tests whose assertions and relationships were actually inspected; discovery or execution alone is insufficient.

- **Usable automation exists:** retain its runner and record exact commands, run roots, prerequisites and test destinations in the readiness report for planning. Select `automated | configured`. Run the existing baseline under the normal limits and retain actual failures or unavailable results; these are not absent tooling and cannot select manual by default. Continue planning without a generated strategy; pass any focused map and its unresolved inventory alongside readiness evidence.
- **No usable setup exists:** select `manual | autonomy-default`, with setup/status `manual` and baseline `not-applicable`. Record inspected paths, absence of real tooling, caller autonomy and rationale before planning. Use the ordinary decision checkpoint/log, site `testing-readiness`; when using `autonomy-policy.mjs`, pass `testing_context: {"strategy":"missing","tooling":"absent"}` with stable `manual` and `automated` option IDs. This selects manual only in this branch; do not label the default user consent.

For an automatic manual choice include this evidence table in the readiness report (one row per default-manual repo); preserve it and the original autonomy on resume even if the current chat mode changes:

```markdown
## Default verification evidence

| Repo | Autonomy | Strategy | Tooling | Evidence |
| --- | --- | --- | --- | --- |
| example-api | autopilot | missing | absent | Inspected package.json, CI and relevant test paths; no real runner or documented external suite |
```

Do not use this branch to replace an existing automated policy after failures or denied installation. Manual execution still requires the observed scenarios described below; do not generate a strategy or a new empty map when no automated tests were inspected. Write the existing readiness report/policy and complete the parent checkpoint, then proceed directly to Handoff to planning. Recommend strategy onboarding only in the completion note.

### Existing strategy or Step-by-step readiness

- **Usable tooling exists:** retain it. Inspect the maintained test map per `../../../docs/test-map-contract.md`; reuse unchanged relationships rather than repeating full semantic discovery. Inspect only candidate tests for ticket-required behavior and maintain their focused mappings under the shared contract. Reuse existing strategy decisions and update affected factual commands/configuration only when needed; do not run full strategy onboarding. Record configured layers/commands even if the first tests have yet to be written. If required selected layers remain planned, use the next branch for those missing capabilities. Do not install a redundant second framework or require unrelated suites to pass here; existing regression failures follow planning's baseline policy.
- **No usable setup, or a required selected layer needs setup:** read the repo's Recommended Setup if present and `../../define-test-strategy/references/recommend-initial-setup.md`. Produce the repo-specific proposal for the missing capabilities, using the ticket's relevant behaviors and selected layers as the initial scope. Existing automated layers stay in place. In Step-by-step mode ask once with **Set up automated tests (Recommended)** / **Use manual verification**. In Interactive or Autopilot choose minimal automated setup without asking, unless the user already explicitly selected manual verification for this repo/run. Log that default with its rationale; Autopilot uses site `testing-readiness` and the ordinary decision-log schema. Reuse an explicit project instruction requiring manual verification as a user policy, naming its path.

Write `make-it-work/<TICKET>/<TICKET>-testing-readiness.md` before setup changes. Include evidence, proposal, selected mode, decision source and reason per repo, and a setup status (`pending`, `ready`, `manual`, or `blocked`). Set the state's `testing_readiness` to this path. Checkpoint the choice as a same-phase decision row and regenerate the dashboard before installing/configuring anything. On resume, inspect actual files and the saved decision; do not repeat successful setup or silently change a recorded manual choice. Newly affected repos on replan receive their own readiness check.

## Explain tests before changes

For every new readiness report, including the missing-strategy and manual paths,
start with a plain-language explanation: these checks identify existing failures
before implementation so they can be distinguished from failures introduced by
the change. They do not verify the new feature or establish complete regression
coverage. Avoid using “baseline” as the only explanation to the user.

Record why the tests were selected **when selecting them**, then update the
observed result after execution. Include this table under `## Tests before changes`,
exactly one row per verification-policy repo:

| Repo | Behavior | Tests | Why these tests | Selection evidence | Result | Limitations |
| --- | --- | --- | --- | --- | --- | --- |
| example-ui | Add payment details to session rows | Existing Sessions-page Unit and Component tests | These tests exercise the row display that the spec changes | Spec AC1; test-strategy commands; inspected assertions in sessions.test.tsx | 24 tests passed before implementation | Payment details have no existing tests; planned coverage is still needed |

The example is illustrative; use only observed scope and results. `Behavior`
names the relevant spec behavior. `Tests` names the actual selected suites/files
and whether selection is focused or the whole repository suite. `Why these tests`
connects that selection to the affected behavior. If a whole suite is run because
no reliable selector exists, say that rather than claiming it is focused.
`Selection evidence` cites the spec and the strategy, map relationships or actual
assertions inspected to support that choice; runner configuration alone does not
prove behavior coverage. Keep the command, working directory, prerequisites and
observed output in the report's detailed evidence. `Result` records actual counts
and outcomes when available; say counts were not captured otherwise, never infer
test counts from file counts or a successful exit. Retain failed, skipped and
unrun checks. `Limitations` names missing coverage/access, or `None` when no
additional limitation was observed; never claim exhaustive coverage.

Use concise plain text in all cells (escape literal pipes). For manual policy,
use `Tests: No automated tests selected`, explain the recorded policy in `Why
these tests`, and `Result: Not run — manual verification selected`; retain the
policy's source and future manual scenarios in the report. Missing/failed tooling
must retain the existing failure policy. Before completing readiness, the parent
reconciles this explanation with the actual commands and handbacks and the
`Readiness results` table. The helper copies the recorded explanation into the
audit entry; the dashboard shows the purpose, selection, reason, result,
limitations and report link without JSON paths or hashes. Older reports without
this section remain valid and disclose that the selection reason was not recorded;
do not invent it, rerun tests or rewrite sealed history just to populate the UI.

## Establish a minimal automated setup

Use the repo's package manager/runtime and lockfile conventions. Add only dependencies, runner config, scripts and a real test of relevant existing behavior needed to establish the chosen initial layer. Avoid production changes to make setup pass. Use a built-in runner when it actually fits the source/runtime, rather than choosing it solely to avoid installation.

Run the exact recorded command and confirm a nonempty, non-skipped behavior test actually executed and passed for each newly established required layer. Then update readiness evidence with the exact setup changes and actual result. If a strategy already exists, promote only verified corresponding planned layer/destination rows to configured and update affected Test Locations, commands, globs and prerequisites, preserving unrelated decisions and planned/deferred layers. Without a strategy, keep these facts in readiness rather than creating one. Maintain only inspected tests through focused assessment; do not invoke full onboarding. Confirm every required selected layer is configured and readiness (plus the strategy, if present) names its actual command rather than a proposal or `none`. A proposal alone never activates a layer. Record setup files, strategy/map metadata, executed command, actual result and final `ready` status in the readiness artifact; refresh affected map registrations/evidence after setup, and never add mapping annotations to source/tests; refresh `head` and `worktree_fingerprint`. These changes are intentional workflow changes, so pass their paths to planning as the accepted baseline rather than demanding a clean worktree or discarding them.

If setup cannot be established, record the concrete reason. Step-by-step and Interactive may ask **Use manual verification** / **Stop**. Autopilot checkpoints `Stopped` with remediation unless manual verification was already explicitly authorized. A denied installation, unavailable service, broken runner, or failed real test is not permission to silently downgrade verification or repeatedly try different frameworks. Keep a partial setup listed as partial; active strategy entries must still reflect actual configuration. Do not commit setup changes.

After editing an existing strategy's setup facts, run `node "<plugin-root>/scripts/test-strategy.mjs" check --file "<repo>/.claude/skills/test-strategy/SKILL.md"` under the existing consistency contract. Preserve selected-layer/destination/guidance agreement and explicit user decisions; focused maintenance does not authorize pointer registration or full onboarding.

## Manual verification

Record manual mode from a user's choice, explicit project policy, or the missing-strategy/absent-tooling Interactive or Autopilot default above. A failed or unavailable configured automated suite never selects this default. If the strategy is missing, retain the inspected inventory/proposal in readiness; do not generate strategy metadata or a new empty map for manual-only work. Planning must provide executable manual scenarios with setup, actions and expected observations for each relevant AC and regression path. Execution must perform them and record observed results; source inspection alone is not a manual behavior check. Unavailable access or an unperformed scenario stops execution with the missing evidence; it never counts as verified.

## Handoff to planning

Write the report's opening using [report-writing guidance](../../../docs/report-writing.md).
Start by explaining that this report checks whether the testing setup is ready
for planning, and that its commands and gaps guide the implementation plan.
Explain whether testing is ready for planning, what failed or remains unavailable,
and any actual user decision needed. Readiness is not acceptance verification.
Place this prose before the required tables; preserve their headings, columns,
values and selection evidence unchanged. Finish the report before sealing readiness.

Before completing the report on any path, follow **Explain tests before changes**
above and reconcile its selection explanation with the observed results.

Pass the readiness artifact, setup baseline file paths, and this table (one row per affected product repo) to `plan-the-work`:

```markdown
## Verification Policy

| Repo | Mode | Decision | Reason |
| --- | --- | --- | --- |
| example-api | automated | configured | Existing runner, strategy refreshed |
| example-ui | manual | user | User deferred tooling setup for this run |
```

For checkpoint-enabled runs, the same report must include this machine-readable
results table, exactly one row per policy repo:

```markdown
## Readiness results

| Repo | Status | Setup | Baseline | Evidence |
| --- | --- | --- | --- | --- |
| example-api | ready | existing | pass | npm test: actual baseline passed; strategy/map refreshed |
| example-ui | manual | manual | not-applicable | User explicitly deferred setup; decision recorded above |
```

Automated Status is `ready` only when the readiness work has finished; `pending`
and `blocked` cannot be sealed. Setup is `existing` or `established`; Baseline is
`pass`, `fail` or `not-run`. Record the actual command/result or concrete reason
in Evidence. An existing configured runner may have a known failing or locally
unavailable baseline: retain that fact and its normal planning baseline policy,
never relabel it passing. Newly established setup requires a real nonempty passing
behavior test, so its Baseline must be `pass`. Manual rows use Status/Setup
`manual` and Baseline `not-applicable`, with the explicit user/project policy or the recorded missing-strategy autonomy default.
These results establish readiness to plan, not acceptance verification or a green
regression gate. The helper checks schema, scope and freshness; the parent must
verify the evidence and reconcile it with the actual delegate report.

`Mode` is `automated` or `manual`. `Decision` is `configured`, `user`, `project-policy`, or `autonomy-default`; manual permits `user`, `project-policy`, or the bounded `autonomy-default` above. The latter requires `## Default verification evidence`; existing-strategy and failure fallbacks still require an explicit user/project decision. Include the actual decision/policy reference in Reason. Recommendations and pending setup cannot be recorded as automated readiness.

Require the same table in the plan, and check it with `node "<implement-base>/scripts/testing-policy.mjs" check --plan <plan-path> --required`. Replans and fix plans retain the choices unless the user changes them or newly affected repos require setup. For a reused plan, add/resolve this policy before execution, update the plan hash, and apply the normal Step-by-step plan approval. Existing resumed runs without readiness/policy keep their legacy gate behavior; do not retrofit setup during execution.

Execution runs the full suites for automated repos and all manual scenarios for manual repos. An all-manual plan returns `VERIFIED_MANUALLY`, with automated gate `none`, after evidence validation. A mixed plan still requires its automated gate to PASS and its manual evidence to be complete. Failure or unavailability of a planned automated suite follows existing gate failure/no-result handling; it never converts the repo to manual mode automatically.
