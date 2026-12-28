Read [compaction controller procedures](controller-compaction.md) before the saved legacy offer or continuation.

# Compaction before test preparation (runs saved with `compaction_version: 1`)

Read this only for a saved run whose state has `compaction_version: 1`. New runs
use [the pause before planning](compaction.md); never change a saved marker.

Runs with `compaction_version: 1` support one compaction offer. Existing runs
without the marker retain their route; never backfill compaction fields on Resume.
Lightweight skips it. A Lightweight run that escalates becomes eligible on its
first accepted TDD plan. Reused plans are eligible after acceptance and readiness.

At the first active `write-tests` boundary, finish required plan validation,
Step-by-step approval and applicable accepted-plan publication before this checkpoint.
Wait for all prior workers. After asynchronous dispatches, reconcile the native agent/task inventory before this event so completed workers are not mistaken for live work. Save any outstanding decision rationale, constraints,
unverified assumptions and deferred checks in the authoritative spec/plan/readiness
artifacts. A recovery note can reference longer decisions; do not copy those files.

Inspect current state and apply the normal controller event with `event:
compaction-checkpoint`, a stable event ID, current `expected_hash`, explicit
repository roots and optional `notes` (at most 4,000 characters for material
context not already saved). The controller resolves and saves the recovery file.
This event belongs before test-edit authorization or a Write Tests worker dispatch.
Do not manually write checkpoint fields or answer its questions through a policy.

**Initial offer (checkpoint `offered`):** In Step-by-step and Interactive, call
`AskUserQuestion` with `multiSelect: false`, the complete saved question (including
context usage), and **Compact first (Recommended)** / **Continue**. A text list
does not substitute for the native prompt. Resolve the actual answer through
`resolve-input`; never recreate the saved request. **Continue** proceeds immediately.
Only if an actual matching question-tool attempt fails, explain that the question
tool failed and show the full saved question and both choices in chat. Keep the
same pending wait and accept the user's answer through the normal input lifecycle.

**After Compact first is selected (checkpoint `awaiting-continuation`):** This
creates a second durable wait. Only now display `next_action.compact_command` as a copyable slash command,
the recovery-file link and `next_action.resume_invocation`, then say:

> Planning is complete and your progress is saved. Run the compaction command
> above, then say **continue**. I'll resume at Write Tests using the accepted plan.

Present the saved question in full, including its context usage prefix before the
choice. The checkpoint refreshes the existing optional telemetry for the run's
explicitly bound session and saves percentage used, available window capacity and
capture timestamp in the question. This is the latest recorded reading, not a
live measurement. Missing, invalid or unbound telemetry shows **Context usage
unavailable** without blocking the offer. Do not infer usage, select a session or
change status-line settings. Redisplay the saved reading with the saved question.

End the turn at the native question wait, evidenced failure fallback, or subsequent
manual-compaction wait. The Stop hook checks initial-offer presentation. Do not try to invoke `/compact`
through Skill, Bash or a nested CLI. The user can continue without compacting;
record continuation without claiming compaction occurred. No test worker may be
running during this wait. An unanswered offer is redisplayed, never recreated.

On continuation read the authoritative state and saved recovery file, reload the
standing rules, applicable project guidance and Write Tests integration guide.
Resolve the saved input only after existing repository/worktree checks and current
readiness validation. The controller checks spec/plan revisions and the recovery
binding, preserving valid approvals, publication consent and queued autonomy.
Changed inputs follow existing explicit revalidation/acceptance routes. A missing
or damaged recovery artifact must be repaired from authoritative evidence, never
treated as permission to dispatch or restart the workflow. After accepted drift,
discard the stale optional compaction wait through the existing Stop/recovery
route and explicitly redo planning; do not silently rebind its old approvals.

Autopilot applies the checkpoint event without opening an interactive wait. It
continues under native auto-compaction, whose threshold is controlled by Claude
Code. Never promise automatic compaction at this phase boundary. No mode grants
new publication, delivery, test-edit or implementation permissions.
