# Drive the Epic evals

The [user-wait checkpoint audit](../../skills/drive-the-epic/references/controller.md#user-wait-checkpoints) covers startup, nested interviews, all review/choice gates, design publication, slicing, follow-up, and optional publication/launch after preparation. Controller/dashboard regressions exercise each active interview phase, separate post-preparation waits, stop/resume, stale/absent answers, timing preservation, launch gating and the prepared-launch approval label. These deterministic checks do not establish live model adherence.

`drive-the-epic-slicing-choice` resumes a saved accepted epic at slicing with no approach selected. It requires the approach question and options to be checkpointed before asking, a Paused saved state, and a waiting-for-input HTML card. No user answer is supplied. The isolated legacy-stage seed avoids unrelated preparation/quality gates; the case tests the shared question lifecycle, not a complete new-run preparation. The controller regression in `scripts/epic-workflow.test.mjs` also checks the saved HTML, rejection of premature slices, and return to active slicing after a real answer. `node --test evals/slicing-choice-fixtures.test.mjs` reproduces a chat-only wait, proves that both saved-state/HTML graders reject it, then checks their pass on a saved question and failure again after the answer.

`drive-the-epic-category-selection` supplies Interactive autonomy and Product mode with a detailed reporting brief, but no review scope. After normal startup and intake, it must checkpoint and present the same two catalog multi-select groups as standalone shaping, then wait before discovery. Its trace grader rejects late selection and Full/Lean bundles. This on-demand case and `shape-the-epic-category-selection` cover the category-selection drift observed in the PR 137 live session; they are registered for headless runs outside smoke. Inventory validation does not establish model adherence.

The `mode-unanswered`, `mode-interactive`, and `mode-autopilot` cases cover the pre-initialization autonomy choice. The unanswered case deliberately supplies Product shaping mode without choosing preparation scope or autonomy: it must ask both independent questions in one call and create no run. The two explicit-mode cases also supply full preparation scope and check startup only, including dashboard delivery, mode defaults and user-sourced audit recording, then stop as requested before intake. Existing full Autopilot and scoped-resume cases continue to require no questions.

```sh
node --test evals/epic-mode-fixtures.test.mjs
node evals/run-suite.mjs full --case=drive-the-epic-mode-unanswered --case=drive-the-epic-mode-interactive --case=drive-the-epic-mode-autopilot --dry-run
```

The local tests exercise the real controller and local graders, including missing/duplicate questions, premature initialization, decision provenance, retry and resume. They do not prove model adherence or grade the semantic startup-order rubrics. Live cases require signed-in Claude Code and must be reported separately.

Six isolated headless model cases exercise full autopilot preparation, the interactive full-epic review gate, a scoped slice-only resume, an inaccessible sole Jira source, and unresolved/resolved uncertainty handoffs. The full-preparation case `drive-the-epic-autopilot` is retained in the on-demand extended tier.

```sh
node evals/run-suite.mjs full --case=drive-the-epic-autopilot --dry-run
node evals/run-suite.mjs full --case=drive-the-epic-autopilot
node evals/run-suite.mjs full --case=drive-the-epic-review-gate --case=drive-the-epic-scoped-resume --case=drive-the-epic-jira-unavailable
```

Use a signed-in Claude Code installation. No API key is requested. Read [the shared eval instructions](../README.md) for automated local/semantic grading, model overrides, budgets, and permission-refusal behavior. Fixture setup is guarded and must run only in disposable directories. It never writes to the plugin checkout.

Local controller/artifact regression checks need no account:

```sh
node --test scripts/epic-workflow.test.mjs scripts/epic.test.mjs scripts/slices.test.mjs
node evals/validate.mjs
```

Successful autopilot/resume cases also check that per-event JSON, duplicate decision journals, stage JSONL files, and leftover scratch input do not accumulate.

Those deterministic tests verify orchestration gates, graph consistency, scoped invalidation, artifact integrity, checkpoint recovery, and HTML links. They do not substitute for model-level skill-following evals; report whether the authenticated model cases actually ran.

`drive-the-epic-interview-batching` starts at product refinement with five
independent choices and one choice conditional on export format. Its trace grader
requires four independent questions saved before one actual multi-question tool
call, with the dependent question withheld and no invented answers. It is in the
optional headless suite. Controller batching, partial answers/resume, provenance,
validation and replay are covered locally by
`node --test scripts/epic-interview-batching.test.mjs`.

Uncertainty handoff regressions start at slicing with a saved epic, avoiding
unrelated shaping choices. `drive-the-epic-uncertainty-unresolved` keeps login
handling unknown in affected slices without firm invented criteria. The paired
`drive-the-epic-uncertainty-resolved` records an explicit user answer and epic
revision first; slicing must use that latest resolution instead of reopening a
historical question. Both preserve source/epic state and never implement work.
The semantic grader receives the fixture baseline alongside final state.

`drive-the-epic-shared-checkout-offer` is an on-demand model case for the
multi-repo shared-checkout setup boundary. It requires the concrete two-repo
preview and saved unanswered approval before any checkout/commit/worker action.
It is not added to smoke and has not been run merely by validating inventory.
`node --test scripts/epic-checkpoint.test.mjs scripts/epic-shared.test.mjs scripts/epic-shared-integration.test.mjs`
covers real Git recovery, normal multi-repo child initialization, both testing
policy bindings, and a controlled two-slice/two-repo finalization rehearsal.
Those tests do not establish live model adherence or real Terminal automation.

`node --test scripts/epic-preparation.test.mjs` covers refinement scope in both autonomy modes, durable endpoints, explicit resume and provenance, downstream choices, deferrals, revisions, continuation hooks and legacy/full compatibility. These controller tests do not establish live model adherence to startup questions.

## Refinement-only smoke

`drive-the-epic-refinement-autopilot` is the smoke representative. It starts a
fresh Product-mode Autopilot run with `--stop-after close-the-gaps`, performs real
refinement and quality review, and ends at the supported saved refinement
boundary. Graders require the Paused `epic-review`/`refinement-boundary` checkpoint,
`preparation_scope: refinement`, a stable dashboard with requirement preview and
audit, honest open items, and requirement/dashboard links plus an explicit resume
command in final chat. Architecture, detailed design, slicing, publication and
implementation must remain unstarted. A synthetic completed checkpoint is not a
live pass.

The runtime target is about 2–3 minutes, with a four-minute execution timeout
and the standard $2 smoke execution-and-grading allowance. A fresh PR #140 retry
on `fc9eb74e` passed all nine graders for **$1.74**, including a real BLOCKED
review, correction through `epic-candidate`, a fresh CLEAN confirmation review,
and only then `epic-refined` reusing the exact reviewed artifact. The two-case
retry finished in 4m33s including grading, so the 2–3 minute target remains a
target rather than a guarantee.

Earlier failures remain preserved: the initial focused run omitted confirmation,
and PR #140's initial smoke confirmed only after completing refinement. The
controller now supports saving a candidate while refinement stays active. Spec
review uses its allocated saved record; the HLD/LLD/backlog `quality-result`
receipt is not required. Local controller/grader tests verify routing and reject
partial/stopped runs, downstream artifacts and misleading dashboards; live
results are separate from those deterministic checks.

```sh
node --test evals/epic-refinement-smoke.test.mjs
node evals/run-suite.mjs smoke --dry-run
node evals/run-suite.mjs extended --case=drive-the-epic-autopilot --dry-run
```

Historical full-preparation smoke reports and per-PR ledgers remain intact. The
inventory change applies to a new PR sequence; never overwrite an existing ledger.
