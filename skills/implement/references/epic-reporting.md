# Optional Epic launch metadata

This contract applies only to `--epic-launch REQUEST` or a run already carrying
`epic_launch`. Without it, perform no Epic lookup, binding or reporting action.
Standalone Implement behavior and every existing approval remain unchanged.

Strip `--epic-launch` and its argument before ticket/source parsing. It identifies
one reporting request, never a tracker destination or requirement source. The
launcher already supplies the slice and accepted context. Keep normal ticket
derivation from the slice filename and ordinary existing-run detection.

For a fresh launcher session, initialization inherits metadata automatically from
its ticket-scoped environment. If resuming startup without that environment,
reuse the supplied request's `attempt_id` and `session_id` and pass optional
`epic_launch: {request: ABSOLUTE_REQUEST, attempt_id, session_id}` to normal
`workflow.mjs init`. Missing/unreadable metadata disables reporting with a disclosed
limitation; never require the parent to exist before Implement can proceed.
Resume retains metadata in saved state and never backfills an unrelated run.

Follow normal autonomy selection: an explicit launch/user mode supplies the
answer; otherwise ask the usual Interactive / Step-by-step / Autopilot question
in this session. An omitted or null launch mode supplies no answer. Do not infer
autonomy from Epic preparation or treat launch approval as a mode selection.
Use the normal isolated-worktree choice/approval; show the launch's exact base
SHAs as `start_ref` in the repository preview. Any user changes follow ordinary
approval. Do not create branches, skip consent, publish or deliver because the
parent asked to launch a session. Repository selection and changes remain owned
by Implement. A scope/revision mismatch is reported to the Epic as needing
reconciliation, without blocking the child workflow.

Successful dashboard checkpoints automatically attempt outbound progress
reporting. No stage needs to invoke the reporter separately. Failures/timeouts
cannot change a workflow outcome or its next action; continue normally, with the
warning that the Epic view may be stale. Do not loop waiting for the parent or
retry tools merely to repair reporting. Independent delivery offers and explicit
delivery approvals remain unchanged.

## Explicit shared Epic execution boundary

Only a request carrying `execution.version: 1` uses this contract. Ordinary
`--epic-launch` remains optional reporting and retains every existing approval.
The shared runner supplies ticket-scoped `MIW_EPIC_EXECUTION`; initialization
validates it against the approved batch, exact repositories, branches and start
HEADs, then saves `epic_execution` and the inherited testing decision. An invalid
explicit execution binding stops before implementation. Unrelated inherited
metadata never opts a standalone run in.

For this route only, reuse the runner's applied keep-only repository selection
and artifact root. Do not allocate another worktree, rediscover scope, rename
branches, repeat setup consent, or re-default testing scope. On manual startup
recovery, pass `epic_execution: {version:1, request:ABSOLUTE_REQUEST, batch_id,
approval_hash, attempt_id, session_id}` from the original approved request; do not
invent a new binding. Preserve the normal startup context precheck and all stage
gates. New repositories/branches require stopping and renewed scope approval.

After normal Complete and evidence capture, before the ordinary delivery offer,
call `node <plugin>/scripts/epic-implementation.mjs shared-handoff --state STATE`.
Only a validated `defer_delivery: true` result replaces that offer. Report the
slice result and finish the bounded session. Do not commit, push, open a PR,
or wait for per-slice delivery: the Epic coordinator owns local checkpoint
commits after process exit. A failed handoff is a blocker, never an automatic
decline. Source/package/test/review gates and standalone delivery are unchanged.
