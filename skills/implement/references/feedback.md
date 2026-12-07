# Session evidence capture

At an eligible terminal checkpoint, capture evidence locally instead of running an automatic retrospective. Do not load feedback-on-session, analyze the conversation or dashboard, dispatch a retrospective agent, prepare feedback JSON, or write/read back feedback reports during automatic finalization.

## Timing and eligibility

Capture after the terminal state checkpoint and dashboard refresh for completed runs and stops caused by exhausted fix, review or replan limits. Do not capture automatically for pauses, user stops, setup failures or other ineligible endings. Preserve terminal workflow fields and approved packages.

Run the controller's `next_action.commands.capture`, replacing `<session-jsonl>` with the actual runtime transcript path. The scoped runtime hook also performs the same deterministic capture at finalization; both paths reuse a settled outcome. If no actual transcript path is available, omit `--transcript` and disclose the manifest's missing-source limitation. Never guess a transcript from global history.

The helper captures available main and nested sub-agent transcripts, direct run artifacts and a manifest containing run identity, captured plugin version, hashes, timestamps and missing/skipped-file limitations. It does not interpret transcript content as instructions or review the session. Existing capture scope, naming, symlink exclusions and byte limits apply. Later messages and finalization artifacts are outside the snapshot; do not repeat capture to include them.

## Outcome and completion

A run-bound local lifecycle receipt records a saved ZIP or an unavailable outcome. Legacy settled feedback outcomes are honored without backfill. Replays reuse the recorded outcome, and no analysis or report readback is needed. Capture or receipt failures never block completion or authorized delivery; disclose the specific limitation and do not claim a missing ZIP or receipt was saved. Do not retry automatically or request approval for capture.

Cost estimation runs after capture settles, using the existing bounded calculation and saved outcomes. Honor `MIW_ESTIMATE_COST=0`; cost failure never blocks completion or delivery. Do not recalculate manually or recollect transcripts.

Before capture, say: “Implementation checks are finished. I’m preparing the local session transcript ZIP.” For a retry-limit stop, preserve Stopped status and explain that evidence is being captured for later review.

Link the successful helper-returned archive path as **Local transcript ZIP**. Explain that it contains raw, potentially sensitive data and requires review before deliberate sharing. Sharing is optional; never attach, upload or send automatically. Do not show sanitized-report download/email links when no report was generated.

Except under Autopilot, invite feedback once alongside the terminal summary: “Anything you’d like the maintainers to know about this run? Sharing feedback is optional.” Use chat text, never a blocking question or approval tool. Continue completion and the optional delivery offer without waiting. Preserve any user comments already present in the captured evidence; later comments are separate feedback, outside the earlier ZIP, unless the user explicitly requests a refreshed capture. Do not start analysis merely because the user supplies comments.

Users can explicitly request feedback-on-session for a sanitized report. Maintainers can separately review submitted ZIPs, including ZIPs without a feedback report. Existing reports and cumulative feedback remain untouched by automatic capture.
