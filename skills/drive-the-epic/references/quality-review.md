Read [quality controller procedures](controller-quality.md) before a complete HLD, LLD or backlog candidate or review action.

# Bounded Epic artifact quality review

Apply only to `quality_review_version: 1`. Product refinement retains its existing
spec review; do not run another copy of it here. Standalone and legacy skills
retain their existing review contracts.

A completed HLD, LLD or backlog save returns `next_action.kind: quality-review`.
The candidate is saved, but user approval/completion is not yet available. Keep
the current owning stage; do not invent a separate user approval or declare the
backlog ready. The returned `review_binding` identifies the exact candidate and
its semantic inputs. Read current state before acting and use the saved candidate,
not a remembered draft. Activity and refresh do not invalidate the binding.

Read [bounded artifact quality review](../../../docs/artifact-quality-review.md)
and its HLD/LLD/Backlog checklist. Use its neutral fresh-reviewer prompt, ownership,
recording, correction and two-completed-pass limit. Supply accepted upstream
requirements/designs, exact candidate/supporting files, actual source decisions,
explicit deferrals, applicable project guidance and all prior records. Do not
select a plugin-specific reviewer, invoke review-the-code or substitute the author
when a neutral fresh reviewer is available. Dispatch through the actual available
Agent/Task mechanism using general-purpose (or its host equivalent), without the
author's reasoning. Missing optional repository context is a disclosed limitation,
not a requirement to onboard repositories or invent implementation evidence.

Narrate/checkpoint the review assignment through the parent activity event before
dispatch, then dispatch in a separate tool call. Only the parent writes state and
review records. Reviewers are read-only. Allocate a unique Markdown record in the
parent run using artifact-output allocate; retain its actual path for the attempt.
Record the stage, binding, inspected input paths/hashes, pass number, actual
inspector method, blockers/advisories, corrections and disposition. A review
record must be written from actual findings. Never manufacture CLEAN from a
successful writer, structural validation, the author's confidence or a prior
review of different inputs. Keep each pass's record immutable.

After the actual result, submit `quality-result` with unique `id`, saved
`review_binding`, `outcome: clean|blocked`, actual `inspector: fresh-neutral`,
and the record's run-local `reference`. When fresh tooling is actually unavailable,
use `author-self-review` or `coordinator-fallback` and a nonempty `limitation`
disclosing the host evidence and real inspection method. Convenience is not
unavailability. Do not falsely label a fallback independent.

CLEAN opens the existing whole-document user review (or the recorded automatic
continuation in Autopilot). For a backlog it routes to the existing question-review
offer or final completion. Human acceptance is still separate from semantic QA.

BLOCKED preserves findings and returns correction work in the same stage. Correct
compatible local defects together, save the updated candidate with the latest
`stage_binding`, and obtain one fresh confirmation review. Resaving a candidate
preserves the completed-pass count. Explicitly deferred product/technical questions
are allowed when visible, scoped and excluded from firm promises; they are not a
reason to repeatedly interview the user. Contradictory or narrowed user requirements
require actual product resolution through existing revision/question flows;
architecture/LLD conflicts return to their owning stage. Never silently change
requirements to obtain CLEAN. New product questions discovered in technical review
must use the existing classification and explicit-deferral policy.

Two blocked passes stop automatic correction. Preserve the exhausted attempt and
report the blockers; an actual user-directed revision is required to start again.
Stop/resume never resets the count. Missing/stale candidate files or changed upstream
inputs invalidate old review results. Reconcile through the normal revision route,
not by attaching a new binding to an old report. Unchanged accepted HLD/LLD reviews
remain valid through slice-only revisions. Required review evidence must remain
available and unchanged. The parent rejects missing records and reused report paths.

Autopilot performs the same bounded QA without inventing approval or answers. An
exhausted review stops the run. Do not capture a completion ZIP, publish the backlog
or announce preparation complete while QA is pending or blocked.

For grouped Epic runs, allocate each immutable review record beneath the returned
`next_action.report_directory` (`reports`). Return its full run-relative path in
`quality-result.reference`; never reduce it to a basename. Existing flat runs
keep their current review destinations.
