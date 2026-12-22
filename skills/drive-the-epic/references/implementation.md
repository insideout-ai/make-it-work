Read [implementation controller procedures](controller-implementation.md) before applicable post-preparation launch/tracking or batch operations.

# Optional sequential implementation sessions

Read this only after preparation completes or when the user explicitly requests
implementation launch/tracking for a completed Epic. This is opt-in and runs one
implementation at a time. Parallel launch is deferred. Sequential Autopilot batches use the explicit opt-in below.
New runs with `implementation_execution_version: 1` offer shared-checkout execution after either preparation mode. Older Autopilot runs retain their no-offer policy; an explicit later request can opt in.

## Shared-checkout Autopilot (new runs)

This is the recommended batch route for `implementation_execution_version: 1`.
It creates one Epic branch/worktree per selected repository, keeps child artifacts
in a batch-specific folder under the Epic run, reuses the checkout set across
fresh slice sessions, and commits validated local checkpoints. Multi-repo support
is included. Preparation remains Complete; implementation has separate progress.
Existing separate-worktree requests and legacy saved runs retain their contracts below.

If the user already requested implementation, save `implementation-intent` with
`source: user`, `choice: shared-autopilot`, and the actual `reference`. Do not ask
for the mode again; the concrete setup approval below is still required. An explicit
instruction not to implement uses `choice: skip` and suppresses the offer, including
in preparation Autopilot. Never infer either choice from silence or preparation mode.

After evidence/publication settle, reconcile and resolve repositories and local
bases read-only. Prepare with `batch-prepare --root PROJECT --run RUN --input JSON`:

```json
{"execution":"shared-checkout","checkout":"isolated","repos":[{"root":"/absolute/api","base":"main"},{"root":"/absolute/web","base":"main"}]}
```

Default `checkout: isolated` starts each Epic worktree at the displayed local base
SHA and preserves source checkouts. Explicit `checkout: current` requires clean,
non-base feature branches; it never switches or stashes existing work. Repository
names must be distinct safe identifiers. This route starts unattempted slices;
it never silently adopts historical implementation attempts.

Implement children choose their route normally: Low defaults to Lightweight,
Medium/High to Planned. Planned leaves testing to the harness; automatic inherited
TDD defaults do not constrain it. Actual user testing instructions remain binding.
For children selecting TDD and the separate Epic combined-verification stage,
the default testing decision is progression-only, sourced from Autopilot policy.
For actual regression opt-in supply `testing: {mode: progression-and-regression,
source: user, via: chat|question|flag, reason: ACTUAL_USER_INSTRUCTION}`. Reuse that
decision in every child and finalization; never infer regression authorization.

Show the complete returned preview in chat before asking: ordered slices, blockers,
all source/destination paths, Epic branches, base/start SHAs, inherited current-branch
commits when present, testing scope, local checkpoint commits, and manual publication
handoff. Save the exact question with `scope: post-preparation`,
`site: implementation-batch-choice`, and options **Run all slices in Autopilot /
Launch one slice / Not now**. Save its real answer before acting. A prior request
selects the route but does not approve unseen checkout operations.

- **Run all slices in Autopilot:** `batch-start` with the saved `approval_hash`,
  `source: user`, `via: question|chat`, and actual answer `reference`. This exact
  approval covers displayed checkout setup and local commits, not publication.
- **Launch one slice / Not now:** cancel the prepared batch with the actual answer
  provenance. Launch one slice then follows the unchanged single-slice flow below.

`batch-start` saves approval and returns `approved: true`, `started: false`, the
batch ID and the exact `batch-run` command. Immediately execute that command through
the current drive-the-epic session's command tool. There is no terminal selection,
new terminal window or manual paste step. Keep monitoring the same process until
completion or a saved blocker; when the command tool yields a process handle,
continue using that handle rather than launching again. Approval alone does not
mean the coordinator has started. Use the dashboard and saved slice artifacts for
progress; command output is available through the current tool process.

If execution is blocked by the host, report the concrete failure and save a Paused
batch through the controller's progress operation with the actual reason. Do not
open another terminal or bypass runtime permissions. After an uncertain launch,
inspect the coordinator lock/PID and saved sessions before any retry. Never start
a second coordinator. The coordinator creates/reconciles approved checkouts once
and holds repository/branch ownership. It starts bounded fresh
Implement Autopilot sessions with normal runtime permissions, inherited testing
policy, and an applied keep-only repository selection. It never adds a per-slice
checkout question or supplies an answer to an unrelated mandatory question.

Implement retains its ordinary stage gates and leaves changes uncommitted. After
verified completion and process exit, the coordinator checks the package, validates
all repositories, journals commit intent, commits only validated paths with normal
Git hooks, and records all-repository receipts. A partial commit or changed tree
blocks dependent launches. Completed local receipts and ancestry unlock dependencies
without delivery or origin. Earlier slice packages become historical evidence;
they are never presented as current delivery packages after later changes.

### Shared recovery and finalization

`batch-status`, `batch-pause`, `batch-cancel`, and `batch-resume` retain their explicit
user-decision requirements. After `batch-resume` saves the real decision, execute
its returned coordinator command in the current session and monitor it exactly
as for startup. Pause/cancel prevents future launches and preserves work;
it never kills a worker, rolls back commits, stashes, or deletes a worktree. A stopped
or incomplete worker is never retried automatically. Owner locks are retained while
work is unresolved. Inspect the saved PID/session before removing a stale process
lock; never remove a live lock. Changed scope/base needs a new reviewed operation.

For a saved slice requiring real input, inspect its pending question and process.
After the previous process has exited, use `shared-resume-session --request REQUEST
--input JSON` with `source: user`, `via: chat|question`, the actual `reference`,
`previous_process_exited: true`, and `message` containing the actual user response or
remediation. It resumes the same bounded session, never a replacement. Only for a confirmed
never-created startup session with no workflow state, `session_exists: false`
explicitly restarts that same reserved session ID; never infer this after an
uncertain launch. Then run the
saved coordinator command in the current session and monitor that process; do not
call `batch-start` again or fabricate a child answer.
A hook failure after Complete instead uses batch resume to reconcile the existing
checkpoint intent; do not reopen the completed child or duplicate its commits.

After every approved slice has a full checkpoint, a fresh independent finalization
worker reruns the combined progression scenarios (plus authorized regression),
reviews complete diffs and cross-repository contracts, and writes one Epic package.
It uses `finalize-prepare`, `finalize-inventory`, `finalize-check`, and
`finalize-result`; their returned bindings and paths are authoritative. Freeze an
explicit per-repository command inventory with inspected selector evidence. All test
commands run through `finalize-check`; unrun/failed checks cannot become passing.
Retain original qualifications, pending acceptance evidence, browser limitations and
open nits. A failed finalizer pauses rather than fixing code or restarting itself.
Use `finalize-resume --root PROJECT --run RUN --input JSON` with the same real-user
provenance, process-exit confirmation and remediation fields to resume its saved
session, then explicitly resume the batch. Never duplicate a finalizer whose exit
is uncertain.

Completion means all slices checkpointed and combined validation recorded. Link the
combined package and report publication as **manual handoff / not published**. Review
its outgoing checkpoint history and obtain separate authorization before manual
push/PR actions. Do not invoke Deliver on a stale slice package, create an empty
replacement commit, merge, deploy, or automatically clean up worktrees. Automated
Epic publication is deferred; standalone Implement/Deliver remain unchanged.

## Legacy separate-worktree batch offer

After evidence and optional publication settle, reconcile and resolve repository/base
scope read-only as below. On resume inspect `batch-status` and reuse an existing
Prepared preview and its approval hash rather than creating a duplicate. Call `batch-prepare --root PROJECT --run RUN --input JSON`
with `{"repos":[{"root":"/absolute/repo","base":"main"}]}`. This saves a versioned
preview without starting implementation. Show its ordered queue, first eligible
slice, blocked slices/reasons, Autopilot mode, repository/base SHAs and isolated
worktree intent. Explain that prerequisite changes must be delivered into the
selected base before dependent slices become eligible; checkout approvals and
hard stops still require user input.

Save the exact question using Epic `question` with `scope: post-preparation`,
`site: implementation-batch-choice`, and single-select options **Run eligible slices
in Autopilot / Launch one slice / Not now**, then present it. Save the actual
`answer` with its pending ID before acting. A saved preview or silence is not consent.

- **Run eligible slices in Autopilot:** call `batch-start` with `approval_hash`
  from the preview, `source: user`, `via: question|chat`, and the actual answer
  `reference`. Execute its returned coordinator command immediately in the current
  session and monitor that process, following the run-here contract above. Each
  eligible slice runs as a fresh bounded Implement Autopilot child in the same
  process tree, with required checkout approval. No terminal windows are opened.
- **Launch one slice:** `batch-cancel` with the actual answer provenance, then use
  the existing single-slice preview/launch flow below. Do not inherit Autopilot
  merely from displaying the batch option.
- **Not now:** `batch-cancel` with the actual answer provenance; finish preparation.

The coordinator reconciles checkpoints every five seconds, selects the next
eligible unattempted slice in saved order, and runs only one implementation at a
time. It waits on saved mandatory input, pauses on a stopped child, reconciliation
failure, uncertain launch or changed scope/base, and never retries/replaces an
attempt automatically. Child session exit is not completion. It can continue
independent work while dependent slices remain blocked; when no eligible work
remains it pauses with blocker details. It reports **All slices implemented** only
when every approved slice has a current reconciled Complete result. It never
commits, merges, publishes, or supplies delivery consent.

The parent launches and monitors the coordinator through its current command tool;
it must not end its turn merely after showing the command. Only the coordinator
schedules slices. If a bounded worker exits with saved mandatory input or incomplete
work, pause the batch, report the blocker and retain the original session for
explicit recovery. Never supply approval on the user's behalf. Reporter failures remain
non-blocking to Implement. Coordinator failure pauses future launches without
modifying the child. `batch-status` returns saved batch and attempt state.
`batch-pause` requires an explicit user decision and pauses future launches while preserving running work.
`batch-resume` requires the saved approval hash and actual explicit user decision
and reuses the unchanged scope. Changed bases/slices require `batch-cancel` and a
fresh `batch-prepare` preview and approval. Cancellation stops future launches and
preserves running work. Completed batches are retained in history on a new preview.

Batch start and resume always run here on supported hosts. If the current command
tool cannot execute the coordinator, save/report the concrete blocker using the
same contract above. The coordinator holds a per-epic process lock; after
interruption inspect its PID and named sessions before explicitly removing a stale lock and resuming. Never
remove a live lock or start a duplicate. Saved dashboard status is not liveness
proof. The coordinator command includes the batch ID to reject obsolete commands.

Preparation remains Complete throughout. Preparation Autopilot and legacy runs
keep their existing offer policy; an explicit later batch request can opt in.
Standalone shaping and slicing do not offer batch execution.

## Select and approve

Use `<plugin>/scripts/epic-implementation.mjs` for all operations. It returns
actual paths; do not construct filenames. Controller state remains authoritative.
First run `reconcile --root PROJECT --run RUN`. A missing checkpoint is unknown,
not completion. Show any existing attempt, warnings and dashboard. Resume a known
session rather than starting a duplicate. Never answer its questions from here.

Resolve repository roots and local base branches read-only from confirmed
architecture scope or the current repository. If scope is missing in a workspace,
use find-the-repos read-only discovery; the child still owns scope and checkout
approval. If the base is ambiguous, ask rather than guess. No fetching, switching,
merging or committing is authorized by launch preparation.

Checkpoint any missing repository/base or slice selection through the parent's
`question` with `scope: post-preparation`, then save its real `answer` before
preparing a launch. This displays the user wait without reopening preparation. After Autopilot
preparation, include `reference` citing the user's explicit later launch request.

Call `eligible --root PROJECT --run RUN --input JSON` with
`{"repos":[{"root":"/absolute/repo","base":"main"}]}`. Use the returned
recommended eligible slice, following saved implementation stages. Recommended
dependencies are preferences; hard prerequisites block. Every hard prerequisite
must have a current completed run and package-linked delivery commits included
in the selected local base revisions. A delivery merge receipt can establish
squash-merge identity; otherwise ordinary commit ancestry is required. Missing
proof blocks launch; explain how to merge/update separately. Never treat manual
assertion, a clean review or a Complete label alone as inclusion evidence.

For an eligible slice, call `prepare` with the same repository input plus
`slice_id` and optional `mode: interactive|guided|autopilot`. Supply a mode only
when the user explicitly chose it for this implementation launch; do not inherit
preparation autonomy or infer a selection from the recommendation. Otherwise omit
it: the request records `mode: null` and Implement asks its normal autonomy
question in the new session. Do not add a parent-side mode question.
Existing attempts need explicit replacement selection (`replace: true`), never
automatic overwrite. The helper reserves a unique attempt and returns its request,
preview, approval hash and terminal command. Show slice, `mode_label` (including
**Choose in new session** when deferred), repository/base
SHAs and isolated-worktree intent in chat. Ask **Launch session / Choose another
slice / Not now** using the structured question tool. Do not add a separate
initial permission round before this concrete preview. For choosing another,
cancel this prepared request, ask for a slice and prepare its preview.

After `prepare` succeeds and before asking, save that exact launch question and
options through `question` with `scope: post-preparation` and
`site: implementation-launch`. Use the exact option labels **Launch session**,
**Choose another slice**, and **Not now**. New runs validate that a current
prepared attempt exists before accepting this checkpoint. Save the real `answer`
using its returned pending ID before launch/cancel or another selection. The
prepared attempt is also shown as Waiting for launch approval in the
implementation table. A prepared request or chat-only question is not approval.

New Interactive runs carry `implementation_handoff_version: 1`. After evidence
capture settles, controller output and the capture result return
`next_action.kind: offer-implementation`. Follow it in the same turn. The Stop
guard requires a saved and presented batch choice, an actual saved interim
question (such as missing repository/base scope), or a recorded concrete blocker.
A generic closing offer or manual Implement command does not satisfy this check.
An interim answer resumes the offer; answering the launch choice finishes the
offer without authorizing any operation beyond that answer. Keep preparation
Complete throughout. A revised completion requires a fresh offer. Older runs
retain their saved behavior; Autopilot does not acquire an automatic offer.

When an external failure or lack of eligible work prevents preparing the offer,
save `implementation-handoff-blocked` through the Epic controller with concrete
`text` and an evidence `reference`, then report that outcome. Missing user input
uses a saved question instead. Optional evidence/cost failures do not block the
offer. Do not record a blocker merely to bypass the launch choice.

Launch with `launch --request REQUEST --input JSON`, supplying
`approval_hash`, `source: user`, `via: question|chat`, and the actual answer
`reference`. Missing or changed approval fails. Not now uses `cancel` with the
same user provenance. Silence never launches or cancels. An explicit request for
several slices receives a sequential-only explanation; do not start parallel runs.

## New session and normal Implement behavior

Launch opens a macOS Terminal window with interactive Claude Code, the exact
plugin installation and selected slice/context. The session uses normal Implement
worktree setup and exact approval. The launch preview's immutable base SHAs must
be passed as `start_ref` in the existing checkout preview; no source checkout is
switched. Launch approval never supplies checkout approval or delivery consent.

For single-slice launches, the user interacts directly in the new window. The parent may finish its turn
after reporting the launch and dashboard links. Do not pretend to supervise it,
keep polling it, relay its questions or promise automatic continuation. For single-slice launches, on return reconcile and offer the next eligible slice using the same preview procedure.

If automatic launch is unavailable, show the helper-returned command for a real
interactive terminal. Terminal automation failure is **Launch unconfirmed**: a
window might already exist. Reconcile/inspect the named session before retrying.
An attempt without a bound run can be explicitly cancelled after the user confirms
that no implementation is running; a bound run retains normal Implement recovery.
The helper returns a resume command for interrupted pre-initialization sessions.
Preserve the original `--epic-launch` input when completing their startup.

## Tracking and revisions

Implement's optional reporter projects saved checkpoints into the Epic and
regenerates its HTML without an active parent conversation. The caller waits at
most two seconds; failure only emits a warning. On timeout the worker stops before
its next write, allowing an in-flight atomic save to release its lock. The reporter never schedules implementation; only an explicitly approved batch has a coordinator. `reconcile` retries missed observations from bound implementation state.
If initialization never bound, inspect the session or explicitly run `sync
--state ACTUAL_STATE` for its original linked state; do not guess from a nearby run.

Implementation status, current stage/activity, pending input, last update,
dashboard/package links and delivery appear separately from preparation.
The timeline keeps Prepared complete and adds an optional Implement slices circle
with the same current-slice completion count as the table. Its label jumps to the
implementation section; the active slice links to its child dashboard when known.
It shows saved launch/input waits, interruption and reconciliation separately.
Shared batches turn green only after all slices, local checkpoints and combined
Epic validation/package complete; publication remains a separate manual handoff.
No recent checkpoint means unknown freshness, not a crashed session. Session exit
is separate from a Complete workflow. A launch that changes its approved repository
scope still reports progress, but needs reconciliation before dependent launches.

Revisions preserve attempts and mark affected results/hard dependents as needing
reconciliation. Do not stop a running implementation or re-approve stale results.
The first release does not adopt an old result against a changed scope; explicitly
prepare a replacement after the old run is terminal. Retired attempts remain
history. Preparation timing, evidence and publication remain separate.
