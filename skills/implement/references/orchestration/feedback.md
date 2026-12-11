## Session evidence capture

After the eligible terminal checkpoint and dashboard refresh, follow [Session evidence capture](../feedback.md). Run `next_action.commands.capture` with the actual runtime transcript path, or reuse the hook's settled capture outcome. This deterministic step snapshots transcripts and run artifacts; it does not run feedback-on-session, inspect dashboard sources, dispatch an analysis agent or generate a retrospective report.

Capture runs only for completed runs and exhausted fix/review/replan limits. Preserve the terminal implementation result and approved package. A saved ZIP or disclosed failure settles capture; technical failures do not block completion or delivery. Existing settled legacy outcomes are reused.

Cost estimation remains automatic, bounded to fifteen seconds, after the archive outcome settles. Reuse saved results, honor `MIW_ESTIMATE_COST=0`, disclose warnings and never launch another calculation or archive pass solely for accounting.

Link the local ZIP and explain that its raw data requires deliberate review before optional sharing. Invite user comments once in chat except under Autopilot; do not wait for an answer. Follow the completion guide and preserve the normal optional delivery flow. Explicit standalone feedback analysis and maintainer ZIP review remain available on request.
