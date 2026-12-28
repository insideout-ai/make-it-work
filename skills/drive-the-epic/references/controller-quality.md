## Artifact quality checkpoints

New runs have `quality_review_version: 1`, `quality_pending`, `quality_history` and
`quality_accepted`. Complete `architecture`, `lld` and `slices` writes save a
candidate and return a quality-review action within the owning stage. Existing
user-review/completion routing happens only after a clean result. Draft LLD
checkpoints do not enter QA.

Event `quality-result` requires `review_binding`, `outcome: clean|blocked`, actual
`inspector: fresh-neutral|author-self-review|coordinator-fallback`, and a real
run-local Markdown `reference`. Fallback methods also require `limitation`. The
controller validates candidate/upstream binding before accepting the result,
checks and hashes the saved review record, rejects reused report paths and retains
each pass. At most two completed passes are allowed per attempt; candidate fixes
and stop/resume preserve the count. Two blocked passes stop the run; automated
revision cannot reset it. An actual user-directed revision can start a new attempt.

A clean HLD/LLD result opens its normal user review or recorded automatic
continuation. A clean backlog result opens follow-up or completes preparation.
Review result metadata is informational for stage binding; actual source/question
changes invalidate candidate review bindings. Review records supporting accepted
current artifacts are included in integrity checks. Revisions invalidate only the
applicable review/dependent set. There is no new visible dashboard stage, no
extra product interview and no change to standalone/legacy behavior.
