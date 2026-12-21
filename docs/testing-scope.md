# TDD testing scope

This contract takes precedence over unconditional progression/regression selection,
baseline, full-suite and completion-gate instructions in the consuming skills.
It applies to fresh Implement runs and newly generated standalone plans. Upgrading
the plugin starts a fresh run; do not migrate or resume older paused runs/plans.
Read-only historical parsers do not grant permission to continue an older run.

Planned and Lightweight do not use this TDD questionnaire. For a fresh Interactive
run that queues Autopilot after refinement, resolve an explicitly selected TDD
route's scope before the refinement handoff applies that queue. A later explicit
request to select TDD resolves any missing scope as part of that user request
before planning; do not infer an answer from the queued switch.

## Resolve before testing readiness or planning

When TDD is selected (including escalation from Lightweight), before readiness,
planning or any test command, ask once:

**What testing scope should this TDD run use?**

- **Progression only (default)** — test the requested new or changed behavior.
- **Progression + regression** — also plan, prepare and run regression checks,
  including the current workflow's required full suites.

Step-by-step and Interactive wait for the answer unless the user already gave an
explicit scoped instruction. Silence is not an answer. Autopilot constructs the
same choices but records `progression-only` with source `autopilot`, via `policy`.
Neither choosing TDD, approving a plan, project tooling nor choosing Autopilot
supplies regression authorization. Standalone planning resolves this choice too;
later standalone stages consume it without re-asking.

Implement uses the existing blocking `await-input` / `resolve-input` lifecycle.
Use choice IDs `progression-only` and `progression-and-regression`, with pending
continuation `{ "event": "testing-scope" }`. An already supplied chat answer or
Autopilot default uses controller event `testing-scope` directly:

```json
{
  "id": "testing-scope-1", "event": "testing-scope",
  "mode": "progression-only", "source": "user", "via": "question",
  "reason": "User selected progression only"
}
```

Supply the usual expected state hash. This records `testing_scope_version: 1`,
`testing_scope`, `testing_scope_source`, and `testing_scope_via` in workflow state
and the existing decision audit. The state starts unresolved (`none`). Resolve it
when entering TDD, before readiness. Do not ask during Lightweight execution.
Reuse the choice on same-version resume, compaction, replans and fix amendments.
Pass the saved choice to every worker, including review. Workers return requests
for scope changes to the coordinator rather than authorizing themselves.

## Plan and command contract

Before preparation edits, any Execute dispatch or reviewer-run test command, run
`node "<plugin-root>/skills/implement/scripts/testing-policy.mjs" check --plan <plan>`.
This requires the current scope contract and validates purposes/command declarations
before side effects. Before launching each test command or verification wrapper,
write `{ "command": "<exact command>", "scenario": "<scenario name>" }` to a
local JSON input and call
`node "<plugin-root>/skills/implement/scripts/testing-policy.mjs" authorize-command --plan <plan> --input <json>`.
Use the scenario name for tests, omit it for non-test build/lint checks. Only run
the exact command after authorization succeeds, from the approved plan's working
directory. An unknown or combined command is a scope decision, not permission to
retry with a broader command. This checks the reviewed inventory; it cannot prove
that mislabeled shell scripts are isolated. Compare the returned scope with the saved run choice when
Implement owns the work. Run the plan validator before planning handoff as usual.

A successful preflight returns `authorized: true` for testing scope and
`execution_permission: "not-checked"`. It neither requests runtime permission
nor runs the command. Follow the execution tool's normal permission checks.

### Permission denial during test preparation

If the execution tool denies a preparation command before launch, retain the
exact command, absolute working directory and sanitized refusal in the numbered
preparation report. Set the report's `status: "blocked"` and affected automated
entries to `result: "not-run"`, `execution_permission: "denied"`. The required
`evidence` must state that the command never started and include the sanitized
permission refusal; it must not claim assertion output. Preserve completed
observations and prior reports. Other qualified `not-run` cases retain their
existing rules.

For an Implement-owned run, return a blocked `tests` handoff with
`code: "PREPARATION_PERMISSION_DENIED"`. Include the retained report paths,
command, working directory and sanitized reason in `reason` (blocked handoffs
cannot carry `artifacts`). The coordinator applies that handoff through the
workflow controller. It creates a saved blocking input with `kind: "permission"`
and pauses in `write-tests`, including in Autopilot. Resolve it through
`resolve-input`: `retry` resumes preparation after the user reports permission or
the relevant environment changed; `stop` retains the evidence and stops. An
answer authorizes resuming preparation, not command execution: the execution
tool still checks permission normally. Standalone preparation returns the blocked
report and requests direction from the user.

After a user or policy refusal, do not retry the same invocation in this worker
or another until permission or the relevant environment changes. A worker that
cannot display a permission prompt may hand control to the coordinator to use
the normal permission flow; that limitation is not a user or policy refusal.
Do not change wrappers or drop required checks to work around a denial. If the
plan needs a different command, use normal plan correction and validate the
replacement against the saved scope. A command that actually ran and failed
still follows normal failure handling. This recovery route covers test
preparation; Execute and reviewer-run commands retain their existing blocker
routes and must not claim results for commands that never started.

Every new TDD plan carries `**Testing scope contract:** 1` after its header and a
`## Testing Scope` section with JSON of this shape (use actual choices/commands):

```json
{
  "mode": "progression-only",
  "source": "user",
  "via": "question",
  "reason": "User selected progression only; workflow decision testing-scope-1",
  "commands": [{
    "command": "node --test --test-name-pattern='new discount rule' test/checkout.test.js",
    "scope": "progression-only",
    "scenarios": ["New discount rule"],
    "evidence": "Inspected runner and scripts: selector executes only the named new test; existing checkout cases are skipped"
  }]
}
```

Copy decision source/via unchanged. Regression mode requires `source: user` and an
actual explicit instruction or answer in `reason`; automatic choices cannot opt in.
A command's scope is `progression-only`, `regression` (including combined commands),
or `non-test` (build/lint/type checks that do not execute tests). Use exact command
strings, deduplicated, with inspected runner/script evidence. Test commands name
exact automated Test Plan scenarios; non-test commands have `scenarios: []`.
In progression-only plans inventory all automated verification commands. Every
automated progression scenario needs an isolated command. Preparation and execution
must use those exact commands; verify runner semantics before launching them.
This is an auditable declaration, not proof that arbitrary shell text is isolated.
Independent test/code review must compare it with actual scripts, selectors,
fixtures and test identities. Do not relabel a suite as progression-only.

Progression tests specify the requested new/changed behavior, including reproduction
of the bug being fixed. Rerunning these current-task tests throughout red/green,
refactoring and final verification remains authorized. Existing tests directly
specifying requested behavior may be reused with an isolated selector. Other
existing-behavior tests are regression, regardless of file location. Normal
fixtures/hooks for the selected test do not by themselves constitute a separately
executed regression scenario; inspect them for hidden suite invocations.

With progression only:

- Do not select, author, baseline, or execute regression scenarios, automated or
  manual. All Test Plan purposes are `Progression`.
- Write `Not assessed — regression testing not requested` in Regression Impact.
  Do not trace domains/UCs solely to select regression or invent excluded rows.
  Continue dependency analysis needed to implement the requested change; report
  discovered risks without expanding testing scope.
- Readiness uses non-test tooling/configuration checks. Defer progression red to
  Write Tests. Do not run an existing behavior baseline just to establish readiness;
  record Baseline `not-run` with that reason even for newly established tooling.
- Limit setup scripts, preparation, step Verify, final checks, manual walkthroughs
  and reviewer-run commands to scope. Inspect wrappers and build/test hooks.
- If no supported selector isolates progression, explain which existing tests the
  command would execute and ask **Enable regression for this run** / **Stop**.
  Enabling regression returns to planning to revise scope and coverage before the
  combined command runs. Autopilot stops with this concrete reason. Never silently
  widen scope, treat unrun checks as passing, or substitute manual verification.

With regression enabled, retain current selection justification, reuse-first
coverage, pre-change baselines, required full suites and failure routing. Manual
regression scenarios are authorized too. The opt-in does not authorize unrelated
product work or automatic fixes outside the existing rules.

## Completion and changes of scope

For progression-only automated/mixed completion, do not invoke `run-regression`.
Validate every required named progression scenario against actual passing step
checks, plus the existing acceptance/manual evidence requirements. Reuse retained
results valid for the final implementation; otherwise rerun only authorized
commands. Record gate mode `progression-only`, result `pass`, and a factual note;
return `PASSED` only after validation. No `full_suites` entries are allowed. For
repository-impact plans, keep actual scoped/manual `gate.checks`; require purpose
`Progression` on assessed checks and reject `full` checks. A changed repo no longer
requires a full suite under progression-only scope.

All-manual progression plans retain `none` / `manual-accepted` and
`VERIFIED_MANUALLY` after actual observations pass. Describe intentional omission of
regression separately from availability of automated progression verification.

Every preparation/completion summary, dashboard and final package discloses
**Regression testing not requested; not run** when selected. A passing progression
gate does not establish regression coverage. Keep assurance Limited for omitted
regression. Preserve any historical observations and their actual purpose/results.

An explicit later scope change returns to Plan/fix planning under the existing
revision, approval and evidence-invalidation rules; record the new scope before
revising the plan. Never reuse stale preparation or completion evidence. The
controller rejects conflicting plan/run scope. Do not repeat the choice merely
because another stage starts or a new risk is observed; report the risk, and offer
opt-in only when it creates a concrete testing decision.

Directly invoking `run-regression` authorizes that invocation. It does not change
an Implement run's saved scope; an audited inline call must match that run's opt-in.
Missing scope metadata in an old plan/run is a fresh-run/fresh-plan error, never an
implicit regression default or a migration invitation.
