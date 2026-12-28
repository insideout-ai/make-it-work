# Compaction pause before planning

Read [compaction controller procedures](controller-compaction.md) before acting on a due checkpoint or saved compaction wait.

New runs (`compaction_version: 2`) pause once, when refinement has finished and
before planning starts. That is the point where the session is heaviest with
material planning does not need, and where the person who answered the refinement
questions is still present. A saved run with `compaction_version: 1` keeps its
[offer before test preparation](compaction-legacy.md). Runs without the marker
retain their route; never backfill or change compaction fields on Resume.

## When the pause is due

The controller decides it when the run leaves refinement for planning, from the
mode the user refined in, before a queued mode takes effect:

- **Step-by-step and Interactive:** `compaction_checkpoint` becomes `due`. This
  includes Interactive with Autopilot queued: the pause is the last wait before
  the run continues unattended, and it stays a real wait although Autopilot is
  then in effect.
- **A run that started as Autopilot:** `skipped`. It continues under native
  auto-compaction, whose threshold is controlled by Claude Code. Never promise
  automatic compaction at this boundary.
- **Planning reached any other way** (a reused spec without refinement in this
  run, or a Lightweight run that escalates mid-implementation): `skipped`.
- **Lightweight:** never reaches it.

Planned and TDD runs are treated alike. The checkpoint is settled once per run;
replans, fix rounds and a return from a requirements conflict do not repeat it.

## Apply it first

When a controller result carries `next_action.type: compaction` with checkpoint
`due`, finish any authorized publication of the accepted spec, then act on it
before anything else in the planning phase. Do not read the planning guide or the
planning skill, start readiness, record planning activity or dispatch a worker
yet: whatever is loaded now is discarded by the compaction and read again.

Save any outstanding decision rationale, constraints and unverified assumptions in
the accepted spec; a recovery note can reference longer decisions but does not
copy those files. Wait for all prior workers and reconcile the native agent/task
inventory first, so completed workers are not mistaken for live work.

Apply the normal controller event with `event: compaction-checkpoint`, a stable
event ID, current `expected_hash`, explicit repository roots and optional `notes`
(at most 4,000 characters for material context not already saved). The controller
saves the recovery file, binds it to the accepted spec and workspace, and opens
one controller-owned wait. Do not manually write checkpoint fields or answer the
wait through a policy.

## Show the command and wait

There is no offer to answer first. Immediately display
`next_action.compact_command` as a copyable slash command, with the recovery-file
link and `next_action.resume_invocation`, then say:

> Refinement is complete and your progress is saved. Run the compaction command
> above, then say **continue**. I'll start planning from the accepted spec. To go
> on without compacting, just say **continue**.

Include the saved context reading that opens the wait's question. It is the latest
recorded reading for the run's explicitly bound session, not a live measurement;
missing, invalid or unbound telemetry reads **Context usage unavailable** and
does not block the pause. Do not infer usage, select a session or change
status-line settings.

End the turn there. Do not call `AskUserQuestion` for this wait: nothing is being
chosen. The Stop hook checks that the command was shown. Do not try to invoke
`/compact` through Skill, Bash or a nested CLI. No worker may be running during
the wait. On Resume, redisplay the same saved wait and command; never recreate it.

## Continue

When the user says **continue** (or re-invokes Implement for the ticket), read the
authoritative state and the saved recovery file, then reload the standing rules
and applicable project guidance. Resolve the saved input with the actual user
answer through `resolve-input` (`answer: continue`, `source: user`). The
controller checks the recovery binding, the accepted spec revision and the
workspace, preserving approvals, publication consent and autonomy. Record the
continuation without claiming that compaction occurred.

Changed inputs follow the existing explicit revalidation routes: a changed spec
returns through refinement and its approval; a changed workspace needs its
explicit acceptance. A missing or damaged recovery artifact must be repaired from
authoritative evidence, never treated as permission to plan or restart the
workflow. A stale wait is discarded through the existing Stop/recovery route.

Only then read the planning guide and begin planning. No mode grants new
publication, delivery, test-edit or implementation permissions here.
