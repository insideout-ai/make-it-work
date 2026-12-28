# Implement context isolation

For the current selective-loading pilot, its preserved rules, static baseline
and runtime validation gate, see [Coordinator instruction loading](coordinator-instruction-loading.md).
The measurements below describe historical source snapshots, not this pilot.

## Objective and safety gate

Reduce parent-session instruction and output loading without changing workflow
functionality, user controls or completion standards. Functional safety takes
priority over the 50% instruction-volume reduction target. Runtime peak input,
static text estimates and cumulative token processing are separate measurements.

This work is based on the combined PR #97 (`2584a9d`) and PR #98 (`9147f18`)
integration snapshot `4a97614`. It belongs to a separate PR. Neither prerequisite
branch is changed. Reconcile their latest heads before final validation.

## PR #99 scope and follow-up

PR #99 prepares patch version 5.7.2. It contains the baseline repairs, equivalent
machine-readable state defaults, phase-specific instruction loading and local
context measurement. It preserves execution placement, all existing workflow
gates, terminal handoff formats and saved-run markers. No dispatch journal or
new delegation behavior is included.

Delegation belongs to a separate follow-up PR based on this checkpoint. Start
with explicit opt-in for new runs and refinement only. Keep the parent as the
sole dispatcher and owner of human questions, approvals, workflow state,
progress and external writes. Validate questions/resumption, interruptions,
unavailable workers, duplicate/stale results and guidance loading before
expanding to planning/readiness, execution or finalization. Existing unmarked
runs and standalone skills retain their original behavior. Functional safety
takes priority over the eventual instruction-volume target.

The historical PR #99 validation plan required complete deterministic, packaging,
smoke, critical and change-specific evals on its final committed source. This is
not the current release policy: only smoke is a required model-evaluation tier;
other tiers and focused model cases are on-demand only. See the current
[release checklist](eval-release-checklist.md). That historical plan included
Step-by-step/Autopilot, legacy resume, fix planning and full feedback coverage, with
scoped results and unresolved failures recorded in the PR and local release
record. A version bump does not authorize merging, publishing a release or
changing a directory submission.

## Baseline evidence and current progress

- Combined baseline: 672 deterministic tests passed; complete smoke 14/14 passed.
- Original critical run: 6/7 passed. Full TDD reached Complete, but temporary
  production mutation during fix planning violated the existing Modify-row
  planning boundary. Its failed verdict remains preserved.
- The grader also criticized permitted planning test edits and evidence-ledger
  writes. Clarification distinguishes those from the actual production mutation;
  it does not authorize mutation testing during planning.
- Focused repaired snapshot: execution success, failed-gate handling and feedback
  collection passed 3/3; complete repaired smoke passed 14/14 and critical passed
  7/7. All later refactor gates remain separately scoped.
- Logging now constructs the full canonical execution-mode payload. Standalone
  feedback explicitly requires supplied-input access, per-finding follow-up fields
  and complete saved-file readback even after the user skips further questions.
- A focused legacy fix-plan fixture exercises a coverage-only amendment against
  already-correct production behavior, followed by an explicit pre-execution pause.

Detailed reports and raw transcripts remain local under ignored `evals/results/`.
Passing samples do not guarantee all future model behavior. No delegation or
context-saving result is claimed before its own gate has passed.

## Extraction candidate evidence

The frozen extraction candidate `dd86187`, based on `166b7d7`, moves all 142,298
original prose characters into phase-specific references (with relative links
rebased), preserves hooks, and extracts all 52 initialization defaults unchanged.
Its entry file is 6,864 characters versus 143,507 before extraction. This is not
an equivalent percentage reduction in runtime context.

All 676 deterministic checks passed. Startup, queued autonomy and fix-plan
boundary model cases passed. Legacy resume initially received an incorrect
semantic failure: the first relative render command failed, but its absolute-path
fallback succeeded and the actual dashboard contained the completion row. The
original failure is retained. A direct artifact check and negative placeholder
control now protect that requirement; regrading the saved trace passed. No
workflow rule was relaxed to excuse the failed first command.

One startup sample's observed parent peak input, including cached input, fell
from 105,641 to 75,911 tokens (28.1%). The samples used the same reported model;
this does not establish a general reduction, total cost saving or remaining
context capacity. The complete candidate critical gate passed 7/7 (reported usage $9.22).
No execution placement or delegation is changed by extraction.

## Targeted compaction and context loading

New Implement runs save a once-per-run manual compaction boundary before initial
Write Tests. Step-by-step and Interactive offer Compact first / Continue after accepted
plan publication; Autopilot records a skip and continues. The recovery record and
saved pending input preserve continuation, not proof that `/compact` was executed.
Existing unmarked runs retain their behavior. That boundary is now the
[legacy contract](../skills/implement/references/compaction-legacy.md) for runs
saved with `compaction_version: 1`.

A reviewed two-day run showed the boundary came too late: about 70% of the
parent's replayed tokens were spent before the plan was accepted, and the offer
waited 75 minutes because the user had left. New runs (`compaction_version: 2`)
therefore pause once when refinement ends, before planning starts, for Planned
and TDD alike, and show the command at once without an offer. See the
[checkpoint contract](../skills/implement/references/compaction.md).

Startup instructions now have shared routing, a fresh-start guide and a Resume
guide. Measured against the preceding source, the original startup guide contained
48,673 characters. Shared plus fresh guidance contains 42,102; shared plus Resume
contains 17,953. These are static guide-text sizes, not runtime token or cost
savings. The relocation preserved the original instruction lines, except for the
legacy migration exclusion list extended to protect the new opt-in fields.

Refinement/planning surveys use the [bounded return contract](survey-handbacks.md):
detailed evidence stays in an artifact, while a summary targets 3,000 characters
with an explicit material-information exception. This target is not truncation.
Required project guidance, report readbacks, verification and independent review
remain binding. Execute/controller restructuring is deferred.

`contextMetrics(transcript)` in `evals/context-metrics.mjs` now also returns
`payloads`: returned-character totals and the largest observed instruction reads,
file reads, shell results and actual stage handbacks. It excludes diagnostic
request replays, child-only events and asynchronous launch acknowledgements, but
includes runtime-delivered system handbacks. External files are not counted unless
observably loaded. Shell results can contain instructions, so path-based categories
are an inventory aid rather than semantic attribution. Compare equivalent runs
for repeated investigation and correctness before claiming runtime savings.
