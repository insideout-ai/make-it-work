# Resume an existing run

Read with shared [startup routing](startup.md) and standing rules. Do not initialize a new run or load fresh-start procedures unless the user chooses that route.

## Compaction continuation

For a saved `kind: compaction` input, follow [compaction](../compaction.md): redisplay the saved wait with its command. For a run with `compaction_version: 1`, follow [its legacy offer](../compaction-legacy.md) instead: redisplay the same offer if unanswered, or the saved continuation instructions if compaction was selected. Read the saved recovery artifact before answering continuation. Do not infer approval, actual compaction or completion from a compacted summary. The user may say **continue** or re-invoke Implement for the ticket.

## Resume

When resuming Final Sync, confirm the existing reviewed snapshot without editing
repository files or repeating documentation/map maintenance. Retain and deduplicate
deferred documentation disclosures in Context discoveries and the final package
(or completion for older runs). Existing drift and validation blockers still apply.

If `ticket_publication` names a journal, read it using the publication reference before any further tracker write. Retain consent and successful-operation IDs; reconcile interrupted writes rather than replaying them. Missing/`none` stays local without another consent offer unless the user explicitly asks to enable publication. Publication permission decisions are resume-transparent under the workflow-decision contract; use the checkpoint helper's `resume` result when identifying the last work row. Publication failures never bypass the workspace/resume checks below.

Compare the current `branch`, `head`, `worktree_fingerprint`, `spec_hash`, and `plan_hash` against the state file.

After the normal resume checks, resume [initial Jira Complexity publication](../ticket-publication.md#initial-jira-complexity) if the run is still at its first accepted-spec checkpoint before downstream activity. Reconcile an uncertain attempt from Jira even if the run has moved on. Use `jira_complexity_version` and `initial_complexity_spec_hash` only as originally saved by the controller.

When saved artifacts include `Requirement Sources`, restore those inputs and
their decisions under [the source contract](../../../../docs/requirement-sources.md).
Do not silently replace accepted requirements with newly supplied/changed source
content. Material changes use existing refinement/reapproval routes; compatible
background and unchanged saved inputs require no new approval. Do not retrofit
source sections or refetch all sources for historical runs.

An explicit mode-change request queues the selection before the saved-mode rules below; the old invocation flag cannot overwrite it or cause a mode-mismatch stop. Effective autonomy remains unchanged until the next phase transition. Without such a request, retain the existing flag-mismatch behavior. For Resume's last-row classification, run `dashboard-checkpoint.mjs resume --state <state-path>` and use `last_work_row`, per the workflow-decision contract. When its output includes `lost_delegate`, a review agent was dispatched for the current cycle but never returned a report or handoff; the helper has already recorded an `Interrupted:` audit row. Tell the user plainly that the review agent dispatched at `dispatched_at` ended without reporting and that review will run again, then follow the mid-`review` bucket below. Never present that review as still running. It ignores explicitly transparent same-phase decisions and legacy autonomy/publication rows; other decisions still preserve interruption evidence. Keep all other interruption checks. Once a clean resume is established, do not offer another mode choice when this message already selected it. If there is no new selection, retain the saved mode, including any mode applied at an earlier phase boundary; retain its queued selection separately.

- **Paused on `Slack refinement pending`, with nothing else changed** → this takes precedence over the buckets below. Show one line saying the run is waiting on the Product Manager's Slack replies, then resume as Close the gaps → Resuming a Slack pause describes. Changes inside `make-it-work/` (such as the user answering the questions file by hand) don't count as changes. Anything else changed → the last bucket below.
- **Nothing changed, and the last work row returned by the checkpoint helper closed its phase** (that row's `From` differs from its `To`; other same-phase decision rows still never count as closing a phase) → show one line (current phase and autonomy level), offer to change the autonomy level in Step-by-step or Interactive, then continue at `phase`. If `--autopilot` was supplied without an explicit chat mode-change request, continue only when the saved autonomy is `autopilot`; otherwise stop rather than changing its mode. If the saved autonomy is `autopilot`, retain it and continue without asking, even when the current invocation omitted the flag. This bucket never applies while `phase: context-check`, even when its one logged row (`start → context-check`) technically has `From ≠ To` — that row only records *entering* Context Check, and Context Check's own mandatory follow-on orchestration (the reuse/redo prompt and the closing row) may not have run yet; a `phase: context-check` state always falls to the next bucket instead.
- **Interrupted mid-`context-check`, mid-`close-the-gaps`, mid-`review`, or mid-`final-sync`, with nothing else changed** → these phases are safe to repeat: tell the user, then re-run that phase from its start. For `context-check` specifically, "from its start" means re-entering Start check #6 at its "run Context check" bullet and continuing through it exactly as a New run would — the reuse/redo prompt and the explicit closing row/phase-update — since that orchestration lives in Start, not in a `## Phases` subsection of its own. Keep the saved autonomy; only a legacy state still reading `autonomy: pending` needs Choose autonomy before rerunning Context check, then a same-phase decision row recording the choice and a dashboard refresh.
- **Anything changed, or the run was interrupted mid-`plan`, mid-`fix-plan`, mid-`execute`, or mid-`lightweight`** (the phase started but has no closing log row) → list exactly what differs, then ask; when the current autonomy is `autopilot`, stop rather than choosing among Resume anyway, Redo, or Start over:
  - **Resume anyway** — re-record the fingerprints and continue. For an interrupted execute, run `execute` again; it resumes from its own Progress line. For an interrupted `lightweight`, dispatch it again with the same operation; the subagent continues from the changes already in the working tree.
  - **Redo the affected phase** — the earliest phase whose artifact changed; code changed outside the workflow → execute (Lightweight mode: lightweight).
  - **Start over** — a new run for this ticket.

An early-replan row (`review → plan` or `fix-plan → plan`) is an ordinary replan entry: it is logged in the same checkpoint that bumps `replans_used` and `plan_version`, so a state with `phase: plan` and that row last resumes at `plan` in replan mode, never as a stale fix-plan round. An `Escalation:` row into `plan` is likewise logged in the checkpoint that applies its side effects, and resumes at `plan` in initial mode with the escalation baseline. An interruption before the row was logged leaves `phase: fix-plan` (or `review`) with the counters untouched; it takes the buckets above, and the early-replan triggers are re-checked on re-entry.

Ask this in both interactive autonomy levels. Never assume a changed repository is still safe to resume.

**Legacy-schema migration:** before applying any of the three outcomes above, check whether the state file's raw field block is missing the `real_rows_from` key entirely (it predates this feature). If so, add it — along with any other field-block key introduced by this feature or an earlier one that the file is missing, each at its template default **except `test_map_policy_version`, `test_map_baseline`, `change_assessment_version`, `refinement_worker_version`, `handoff_version`, `final_package_version`, `verification_version`, `acceptance_evidence_version`, `review_scope_version`, `review_context_version`, `review_checks_version`, `feedback_evidence_version`, `adaptive_version` and its fields, `testing_readiness`, `testing_readiness_version`, `ticket_publication`, `testing_summary`, and `plugin_version`, `compaction_version`, `compaction_checkpoint`, and `compaction_recovery`** — and set `real_rows_from` to one more than the state file's current Audit-log row count at this moment (every row already logged is legacy; every row logged from here on is real). Never add these opt-in markers to an existing run: an older run continues with its original handoffs and completion path, and an old run without `plugin_version` remains explicitly unattributed rather than being backfilled with the currently installed version. This is the only migration Resume performs; it never touches a file that already has the key.

---


**Resume at Write Tests:** keep the saved plan revision, accepted scope and completed preparation artifacts. Validate the latest report before reuse; redispatch missing/affected work in a fresh worker, without copying the earlier chat. An interrupted worker does not imply completion. Follow planning.md; the coordinator owns activity, authorization and transitions.
