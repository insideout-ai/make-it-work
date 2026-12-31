---
name: implement
description: "Orchestrates the make-it-work pipeline for one ticket — context check → close-the-gaps → risk assessment → Lightweight implementation (low risk) or plan-the-work → execute (Planned, the above-low-risk default), with optional write-the-tests → execute (TDD) → review-the-code → final context sync — with saved, resumable workflow state, Step-by-step, Interactive, and unattended --autopilot modes, Lightweight → Planned escalation, capped fix/replan loops, and local end-of-run transcript ZIP capture. Never commits implementation changes, pushes, opens a PR, or uploads feedback. Use when taking a ticket from request to a reviewed, context-synced implementation in one run."
disable-model-invocation: true
hooks:
  PostToolUse:
    - matcher: '*'
      hooks:
        - type: command
          command: 'node "${CLAUDE_PLUGIN_ROOT}/skills/implement/scripts/startup-presentation.mjs"'
          timeout: 60
  PreToolUse:
    - matcher: '*'
      hooks:
        - type: command
          command: 'node "${CLAUDE_PLUGIN_ROOT}/skills/implement/scripts/startup-presentation.mjs"'
          timeout: 60
  Stop:
    - hooks:
        - type: command
          command: 'node "${CLAUDE_PLUGIN_ROOT}/skills/implement/scripts/startup-presentation.mjs"'
          timeout: 60
---

**Implement test-map mode policy:** For a caller with `test_map_policy_version: 1`,
follow [the test-map mode policy](../../docs/implement-test-map-policy.md) before
any mapping instructions below. Only TDD enables mapping; Lightweight/Planned
skip all map work without a replacement coverage task. Forward the policy to
all workers and reviewers. Existing runs and standalone defaults are unchanged.

**Fresh implementation routes:** Low risk defaults to Lightweight; Medium/High
risk defaults to Planned. TDD is an explicit choice (`--mode tdd` or chat), never
the risk-based default. Accept `--mode lightweight|planned|tdd`. For Planned,
read [Planned execution](../../docs/planned-execution.md) before planning,
execution or testing-related instructions. Its harness-owned verification
contract replaces TDD scope/readiness/preparation requirements. Do not apply
these new routes to historical runs or introduce migration/resume support.

**Final assessment:** Follow [Lightweight assessment policy](../../docs/lightweight-assessment-policy.md).
New Lightweight runs omit the additional post-change assessment by default.
Accept explicit `--assess-change` or chat requests without an extra routine prompt;
preserve the actual initial risk and every verification requirement. Saved runs
without the new policy and Planned/TDD retain their existing assessment behavior.

**TDD testing scope:** Before any testing-related work, read and follow [the shared testing-scope contract](../../docs/testing-scope.md). It overrides unconditional regression planning, baselines, suite runs and completion gates below. Propagate the saved choice to workers. New TDD plans/runs require this contract; do not resume artifacts from an older plugin version. For standalone review/strategy work without a TDD plan, retain the skill’s ordinary scope; a TDD caller supplies its saved testing scope.


# Implement

Display modes as **Step-by-step / Interactive / Autopilot**. Their saved IDs remain `guided` / `autonomous` / `autopilot` for helper calls, policies and Resume. Accept Guided and Autonomous as chat aliases, and use the current names in user-facing responses. Existing gates and permissions are unchanged.

For generated files under `make-it-work/`, follow the [artifact naming, Git protection, usage and timing contract](../../docs/artifact-observability.md). Use helper-returned paths; new runs use `miw-` filenames and existing runs retain their saved convention. Before manually writing a new Markdown/JSON artifact, resolve its actual output with `node "<base>/../../scripts/artifact-output.mjs" resolve --root <project-root> --directory <artifact-directory-relative-to-project> --name <logical-filename>` and write/link the returned `file`/`relative`. Literal filenames below identify logical roles; do not bypass this resolver by writing those examples directly.

**Grouped outputs:** For new runs, follow [Implement output layout](../../docs/artifact-observability.md#implement-output-layout). The controller returns `output_directories` for `artifacts/`, `reports/`, and `previews/`; keep state, dashboard, controls and handoff folders at the run root. Pass exact category output paths into every inline stage and worker. Logical filenames below do not imply root placement. Existing runs without the layout version stay flat.

Take one ticket through context check, refinement, risk assessment, the selected
Lightweight/Planned/TDD implementation route, documentation preparation, independent review, final context confirmation and
completion. Act as the parent orchestrator; use the existing stage skills for
their own reasoning. No mode waives refinement, review, final sync, evidence,
approval or completion gates. Implementation changes remain local and uncommitted.

`<base>` always means this Implement skill's directory, including inside its
references. Resolve sibling skills from `<base>/..`; do not substitute a cached
or similarly named plugin. Missing required resources are concrete blockers.

## Load required instructions

Read each required guide separately, preferably with the Read tool, rather than
combining several guides with shell/discovery output. For a large guide, read
adjacent, non-overlapping ranges until its complete required text is available.
If a result is truncated or persisted to another file, read the missing content
there instead of repeating the original full read or command.

Reuse complete, still-current instructions already loaded in this conversation.
Read again when required by an explicit loading gate, saved-resume/compaction
contract or changed source. Required repository skill-loading gates and full
artifact/report readbacks take precedence; this is not permission to skip them.
Follow each reference's loading trigger before opening its linked procedures.

Policy links describe conditional loading points, not an instruction to preload
future procedures during startup. Apply their summaries above throughout the run;
read their full procedures at these boundaries:

| Reference | Load its full procedure when |
| --- | --- |
| Implement test-map policy | Before actual mapping work under the saved TDD/legacy policy |
| Lightweight assessment policy | At startup for an explicit assessment request; otherwise before assessment work |
| Shared testing-scope contract | Before any TDD testing-related work, including Resume and Review preparation for saved TDD or supported legacy TDD runs; forward the contract and saved command inventory to fresh reviewers |
| Planned execution | After Planned is selected, before planning, execution or testing-related work |
| Controller stage-event, execution, testing, compaction and completion procedures | Before the named operation, as routed by the common controller guide |

This changes loading time only; preserve explicit startup flags, saved policies,
repository requirements and every approval/verification boundary.

**Context Check:** Load required project guidance and locate relevant files and
symbols. Carry multi-file source research into refinement before opening the
source bodies it needs. Follow the [Context Check procedure](references/orchestration/startup-fresh.md#context-check).

For a fresh run, finish worktree setup and write the input file first. Run
`workflow.mjs init` in its own Bash call with full stdout. Keep the command
free of pipes, truncation, redirection and chained commands.

## Start and resume

Only for an explicit `--epic-launch` input or saved `epic_launch` metadata, read
[optional Epic reporting](references/epic-reporting.md). Standalone runs bypass
this integration; parent tracking never gates Implement. A versioned shared Epic
execution request additionally uses that reference’s required startup/completion
boundaries; it never changes the implementation stage gates or grants publication.

For a fresh validation run of a completed single-repository implementation after
separately completed alignment with main, use the [guided revalidation route](references/revalidation.md).
Keep the same conversation and checkout, with a new artifact directory; do not
ask for another slash command or archive/overwrite the previous run.

Before any startup action, read and follow the complete
[startup/resume contract](references/orchestration/startup.md),
[controller contract](references/controller.md), and
[standing rules](references/orchestration/rules.md).
These preserve usage/flags, early context precheck, workspace/branch consent,
autonomy selection, publication consent, existing-run detection, resume hashes,
and legacy handling. After resolving existing runs and completing the read-only
early context precheck, fresh Step-by-step/Interactive runs offer **Use isolated
worktree (Recommended)** first, then name the actual current-checkout action:
**Create branch in current checkout** on base, or **Use current branch: <branch>**
on a suitable feature branch. Reuse explicit checkout choices; offer optional
branch naming in the existing selection/preview. Fresh Autopilot runs default to
isolated worktrees unless `--continue-here` or an explicit current-checkout choice
overrides it; do not ask a separate checkout-choice question. Worktree/branch
creation still requires the existing exact preview approval in every mode.
Resume keeps saved roots. For an explicit post-creation branch rename, follow
[pre-review branch renaming](references/branch-renaming.md); never rename Git
alone or suggest renaming before push. Code Review permanently locks the name.
For fresh worktrees with a configured `origin` in every selected repo, offer
**Use latest remote <base> (Recommended)** in the
initial creation question per [session worktrees](references/session-worktrees.md#use-latest-remote-base).
That choice fetches and refreshes the preview; creation still needs exact approval.
Label the return option **Change checkout choice**.
Show the full creation preview in chat;
keep the confirmation dialog short and plain text, without Markdown tables or
links. Apply the existing [autonomy-change](references/autonomy-changes.md),
[workflow-decision](references/workflow-decisions.md),
[activity](references/activity.md), [workspace](references/workspace.md), and
[ticket-scoped context discovery](references/context-discovery.md) contracts at
that contract's required point. Read [ticket publication](references/ticket-publication.md)
only for an explicit tracker destination or an existing publication journal.

For new controller runs use `workflow.mjs init`; the initializer loads
[the machine-readable defaults](assets/workflow-defaults.json), not this entry's
prose. Preserve every returned action, especially the immediate standalone
startup dashboard chat message before any subsequent tool and the continuation
into Context check. An active run continues until its documented human question,
approval, verified live-agent/background-task wait, stop or completion; do not end because code/tests pass.

The state file is authoritative. Keep existing run markers unchanged. Read
[legacy state/progress](references/orchestration/state-and-progress.md) and
[legacy transitions](references/orchestration/transitions.md) when a saved run
lacks the controller contract or its documented migration needs the old defaults;
do not load the legacy template on an ordinary new run.

For new runs, when refinement ends and the controller result carries a `compaction` next action, follow [compaction](references/compaction.md) before reading the planning guide or doing any planning work. Step-by-step and Interactive pause once there and show the compaction command, including Interactive with Autopilot queued; a run that started as Autopilot continues without pausing. A saved run with `compaction_version: 1` keeps [its offer before Write Tests](references/compaction-legacy.md).

## Execute the saved phase

Before the first stage (after Context check), read the complete
[stage integration contract](references/orchestration/stage-contract.md).
On Resume, read it before re-entering a stage. Startup and Context check keep
their own required repository guidance, approval and checkpoint rules; deferring
stage integration does not waive those rules or change inline/delegated placement.
Also read it before consuming a native delegate handback in any saved phase;
its repeated-report rules apply even when the run is terminal.

Read the complete guide for the current phase when it begins; for Plan, that is
after a due compaction pause has been settled. Load another guide
only when taking its documented route. The guides retain the existing phase
procedures; this relocation does not change inline/delegated execution placement. For an explicitly enabled `refinement_worker_version: 1` initial local Autopilot run, follow [the refinement worker route](references/refinement-worker.md) instead of reading the full close-the-gaps skill in the parent. New TDD runs dispatch write-the-tests in a fresh worker; other stage placements remain unchanged.

| Saved phase or operation | Required guide |
| --- | --- |
| Context check, startup question, resume | [Startup](references/orchestration/startup.md) |
| Refinement, risk assessment, spec approval | [Refinement](references/orchestration/refinement.md) |
| Lightweight implementation/fix | [Lightweight](references/orchestration/lightweight.md) |
| Plan, readiness, plan approval, requirements conflict | [Planning](references/orchestration/planning.md) |
| Write Tests (`write-tests`), preparation resume/blockers | [Planning and preparation](references/orchestration/planning.md), then the worker integration contract |
| Execute, completion-gate triage | [Execution](references/orchestration/execution.md) |
| Independent review and review preparation | [Review](references/orchestration/review.md) |
| Fix planning, escalation, loop-limit handling | [Fixes](references/orchestration/fixes.md), then the relevant planning/execution guide |
| Pre-review documentation/map authoring and ownership | [Documentation maintenance](references/orchestration/documentation-maintenance.md) |
| Final context confirmation, exceptional late corrections | [Final sync](references/orchestration/final-sync.md) |
| Final package and exact approval | [Final package](references/orchestration/final-package.md) |
| Terminal evidence capture, including eligible stops | [Feedback](references/orchestration/feedback.md) |
| Terminal summary and optional delivery offer/continuation | [Completion](references/orchestration/completion.md) |
| Requested repackaging/delivery after completed-run edits | [Post-package recovery](references/post-package.md) |

For `handoff_version: 1`, read [handoffs](references/handoffs.md) before the first
stage and route validated results through the controller. Never derive completion
or routing from prose alone when a versioned handoff is required. Keep phase,
plan/review versions, loop counters, repository scope, effective autonomy and
pending approvals bound to the exact accepted artifacts.

The main session owns workflow decisions, pending human input, activity,
dashboard updates and ticket publication. Inline stages retain their current
contract. Existing implementation/fix/review delegates return their actual work
and evidence; their summaries do not supply consent or complete a workflow.
Checkpoint the delegated assignment and last observed state before dispatch,
following [delegated activity](references/activity.md#delegated-work). Reconcile
actual live-agent and returned-result evidence before resuming or redispatching
interrupted work.

## Finalization

Complete routine documentation/map maintenance before freezing each independent
review target. A clean review precedes confirmation-only Final Sync and packaging.
Genuinely new late corrections follow the existing scope-refresh/re-review route;
Final Sync does not initiate a second routine authoring pass.
Step-by-step package approval and separate delivery authorization remain mandatory.
Run deterministic session evidence capture at eligible terminal checkpoints.
Reuse settled outcomes, disclose technical failures, and preserve completion and
delivery eligibility. Do not run an automatic retrospective or require a
feedback report. Invite optional user comments once except under Autopilot.

Read the completion guide before the terminal response. Preserve its required
links, assurance/verification qualifications, local-artifact notes and optional
delivery question. Commit/push/PR operations belong only to the separately
explicitly authorized delivery path; this workflow never performs them itself.

New completed runs automatically settle the user-owned
[`miw-post-implement` checkpoint](references/post-implement.md) after evidence/cost
finalization and before delivery. Missing skill is a silent no-op; never install
or generate it. Ordinary permissions apply, and code changes stale the package.
