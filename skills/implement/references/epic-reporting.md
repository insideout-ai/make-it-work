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

Default to Interactive unless the launch/user explicitly selects another mode.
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
