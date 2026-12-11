# Focused technical follow-up

For parent state `refinement_version: 1`, enter after the accepted combined follow-up choice in `architecture-followup`, even when there are no spikes. Read [the grouped refinement contract](../../drive-the-epic/references/refinement.md). Receive open technical question IDs, current product answers, HLD/LLD context and scoped research needs. Review evidence before asking tradeoff questions; preserve deferrals and actual answer provenance. Route LLD changes through design-the-details with its normal review, and product gaps back through the parent product round. Save question/results through the parent, then return the outcome for `followup-architecture-complete`. Do not invoke legacy spike completion events or require a full design when architecture was skipped. The remaining legacy spike procedure applies only without that marker.

In both current and legacy parent rounds, follow the parent's
[interview batching](../../drive-the-epic/references/interview-batching.md), which
overrides one-at-a-time questioning: ask independent choice questions together in
batches of up to four, with dependent questions in later waves.


Enter only when drive-the-epic supplies an accepted spike-resolution choice and its current round. Receive the accepted Epic, targeted spike IDs and objectives/completion evidence, existing architecture when present, documentation, source references, saved answers and decisions, run directory, mode and controller path.

Review the supplied evidence first. Use the architecture skill's document-reuse and adaptive-interview reasoning to identify unresolved decisions behind the spikes. Do not repeat documented facts or answered questions. Ask answerable questions using the batching policy above, with meaningful alternatives and deferral; persist each batch or separate open-text question and actual answers through the parent's existing `question`/`answer` events in phase `spike-resolution`. Record evidence-derived facts with references as scoped `decision` events using `source: policy`; user answers retain user provenance. The completion summary is a workflow observation, not a claim that the user supplied or approved every fact. Resume at the pending question using the same saved context.

Return resolved decisions with their sources, the spike IDs they resolve or affect, remaining evidence needs, and any necessary product/design changes. Answering all questions does not prove feasibility: experiments, benchmarks, unavailable external evidence and deferred questions remain unresolved, with the decision/evidence each retained spike must produce. Do not perform implementation or experiments as part of this interview.

If an answer changes accepted architecture, tell the parent to use `revise` scope `architecture` (or `repositories` for changed scope), update the design's decisions, open items and phases, and obtain the normal complete-document review. Product changes return through shaping. Reuse unchanged repository confirmations and supporting-document evidence. The round survives these transitions and resumes after `architecture-ready`; do not ask settled questions again. If architecture was skipped, resolve the focused questions without forcing a new full design or repository-confirmation cycle. Record the resulting decisions in the parent journal.

When all answerable questions are covered, give the parent the outcome summary so it can submit `spike-resolution-complete` and invoke slice-the-epic again. This skill does not re-slice, publish, initialize a nested run, offer a second round, or maintain another journal. Autopilot never enters this interactive mode.
