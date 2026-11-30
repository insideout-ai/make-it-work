# Audit-log readability review and implementation plan

Status: implemented; validation results are reported with the implementation handoff.

Scope: all user-facing audit logs across Implement and epic workflows. Raw diagnostic and machine-readable records keep their evidence. The proposed detail format is a short outcome, essential reason/action, and a named link to details; important limitations remain visible. The user clarified that longer explanations belong in existing reports, with a report link in the audit entry when useful. No new audit-details page is introduced.

## Findings from the existing fixes

- `8509cef` explains pre-change tests and their selection. It improves understanding, but the current readiness display includes purpose, selection, reasons, results, limitations, next steps, and a repeated verification caveat. Across repositories it can dominate the log. Preserve the useful selection explanation in the report and show a short result and material limitation in the row.
- `3ae0525` adds planned test coverage to dispatch activity. Preserve the coverage information, but distinguish planned scenarios from tests actually run and avoid repeating the same counts throughout an entry.
- `ccfacde` translates completion-test results into plain language. Preserve the distinction between command runs and test cases and its explanation of checks whose tests could not be identified. Add a direct event-appropriate report link when evidence supports one.
- The current assessment changes shorten successful ratings and remove the full rationale from the visible row while retaining history. Extend the same readability standard to partial, stale, and unavailable results. Keep a short explanation of why a qualification matters visible.
- Existing delivery decisions and saved-feedback entries already have useful plain-language summaries and named links. Use them as a starting point for consistency.

Review was based on source paths, existing tests, recent commits, and working-tree changes. It was not a visual review of a particular generated run or an inspection of every historical runtime message. The inventory below covers the event families found; execution must reconcile every actual emitter and fallback against it.

## Proposed writing standard

1. Start with the activity or outcome: “Review passed”, “Plan approved”, “Waiting for your answer”.
2. Aim for one short sentence, with a second sentence only for an essential reason, consequence, or action. Do not impose a hard character limit or truncate meaning.
3. Keep failures, missing evidence, stale or partial results, skipped checks, and required user action visible. Prefer a concrete consequence to a generic warning.
4. Use familiar terms: “requirements checked” rather than “verification ledger validated”; “tests to run could not be identified” rather than “unmapped”. Keep established product mode names where they matter.
5. Show a decision's source and meaningful scope in natural language. Automatic continuation must never read as user approval.
6. Replace paths, hashes, IDs, serialized data, and repeated explanations with meaningful detail links where supported. Keep relevant repository names, step numbers, rounds, versions, and counts needed to identify the event.
7. Preserve the distinction between upcoming activity, completed preparation, observed test results, implementation completion, and delivery.
8. Summarize from evidence for that event. Do not pull today's result into an earlier entry. Keep unfamiliar historical text available rather than guessing at its meaning.
9. Preserve every distinct recorded event and its order. Avoid duplication on refresh; do not hide repeated failed attempts merely to shorten the log.

## Case-by-case recommendations

Examples below illustrate wording, not actual results from a user run. Bracketed text requires recorded evidence.

| Event family | Current issue or review point | Suggested user-facing wording |
| --- | --- | --- |
| Start and phase transitions | Internal phase slugs remain in Implement From/To cells; free-form transition reasons vary. | “Started in Guided mode.” Use “Plan approval” and “Finalizing” consistently in phase labels. Include the branch outcome when material. |
| Activity and dispatch | Raw narrated sentences can contain long setup descriptions or several step titles. | “Implementing steps 2–3. 1 of 5 steps verified.” Keep meaningful step context in details. Upcoming work stays in the present tense. |
| Questions and answers | Controller text can expose input IDs and pending-input markers. | “Waiting for your answer: [short question]” and “You chose [choice] for [scope].” Preserve the original question and answer in accessible details. |
| Permissions, autonomy, and approvals | Several decisions are translated already, but terminology and scope prose vary. | “You approved delivery for [scope].” / “Autopilot selected [choice].” / “Ticket updates declined for this run.” Only use each when supported. |
| Tests before changes | Helpful but lengthy multi-paragraph readiness content per row. | “Tests before changes passed for 2 repositories. View test report.” For a mixed result: “Tests before changes failed in [repo]. Review the existing failures before planning.” |
| Test preparation | Exposes `not-applicable`, progression/regression terminology, and report-driven status text. | “Tests prepared: 8 feature scenarios and 5 regression scenarios planned. Implementation has not been verified.” For a blocked result, include the recorded short reason and next action. |
| Completion tests | Recent wording is clearer; counts and incomplete test selection must stay accurate. | “Completion tests passed. 3 commands ran; 1 requested check could not be matched to tests. View test report.” Preserve skipped counts and NO RESULT where applicable. |
| Requirements verification | Current text retains “ledger”, outcome tokens, and “Gate”. A validated record is not necessarily proof every requirement passed. | “Requirements verification checked. View verification report.” Add a passed/failed/manual/unverified breakdown only when supported by the recorded evidence. Do not relabel the existing non-unverified count as passed requirements. |
| Review | Review results inherit transition reasons and may expose outcome codes. | “Review passed.” / “Review found 2 issues to fix. View review report.” Include unresolved decisions and scope limitations when recorded. |
| Fix attempts and fix rounds | Full failure/cause/next/expected/prior-result text is concatenated, sometimes for every finding. | “Fix attempt 2 for step 3: [short problem and revised approach]. View diagnosis.” Preserve why the previous attempt failed in durable event-specific details. |
| Replanning and mode escalation | Must preserve causal evidence without repeating all finding text. | “Replanning because [failed assumption]. View replan details.” / “Switched to TDD because [reason].” |
| Stops, limits, and interruptions | Guardrail text, timestamps, agent dispatch details, and references can obscure the required action. | “Review interrupted before a report was returned. Review must run again.” / “Stopped after the retry limit. [Required next action].” Do not invent an automatic restart. |
| Change assessment | Successful ratings are being shortened; unsuccessful cases still fall back to longer raw text. | “Complexity: Low · Production risk: Medium · Partial assessment. [Material limitation]. View assessment report.” Stale results must be marked stale. |
| Final package and delivery decisions | Package and approval summaries are already translated. Verify all naming versions and distinguish ready/approved/delivered. | “Final package ready. View package.” / “You approved delivery for [scope].” Only recorded commits, pushes, and PR results establish delivery. |
| Ticket publication | A journal-registration event currently exposes bookkeeping; permission and publication outcomes must remain distinct. | “Ticket update tracking enabled for this run.” This must not imply permission or a successful ticket update. Actual outcomes should name what was published or why it was skipped. |
| Feedback and transcript archive | Saved outcomes have links, but unavailable archives can show codes such as `ARCHIVE_FAILED`. | “Session feedback saved. Read feedback.” / “Session archive unavailable: [plain reason]. Feedback remains saved.” Keep the sensitivity notice on saved raw transcript downloads. |
| Cost and elapsed timing | Cost results can expose an evidence filename; timing rows list all categories inline. | “Estimated cost: ~$0.42 (partial). View cost details.” / “Implementation took about 12 minutes. View timing details.” Preserve partial coverage and unavailable reasons. |
| Epic history and decisions | Epic display constructs `event: status` and prints Source/Scope/Reference metadata. Revision text can contain serialized scope arrays. | “Epic saved; waiting for your review.” / “You accepted the epic for slicing.” / “Autopilot continued to slicing without user approval.” / “Revising slices S-1 and S-2: [reason].” |
| Epic completion and publication | Distinguish preparation completion from implementation and publication; retain unresolved readiness. | “Prepared 5 slices; 2 still need refinement. Implementation has not started.” Actual publication outcomes remain separate. |
| Historical or unfamiliar entries | Exact-format matches receive special treatment; unmatched entries fall back to raw text. | Translate recognized supported formats consistently. Preserve unrecognized content safely, identify unavailable details, and avoid claiming a universal legacy rewrite. |

## Source map for implementation

| Area | Primary source paths |
| --- | --- |
| Implement presentation, phase labels, legacy fallbacks | `skills/implement/scripts/render-status.mjs` (`displayOutcome`, `renderReadinessResult`, `renderAuditOutcome`, `renderAuditRows`) |
| Note and decision evidence, refresh behavior | `skills/implement/scripts/audit-notes.mjs`, `workflow-decisions.mjs`, `dashboard-checkpoint.mjs` |
| Transitions, pending input, review outcomes | `skills/implement/scripts/workflow.mjs`, `handoff.mjs`, `pending-input.mjs` |
| Test readiness, preparation, completion | `skills/implement/scripts/testing-readiness.mjs`, `skills/write-the-tests/scripts/preparation.mjs`, `scripts/regression.mjs` |
| Requirements verification and fix evidence | `skills/implement/scripts/verification.mjs`, `lightweight-fix.mjs`, `skills/execute/scripts/step-control.mjs` |
| Assessment and final package | `skills/implement/scripts/assessment-audit.mjs`, `final-package.mjs` |
| Publication and delivery | `skills/implement/scripts/ticket-publication.mjs`, `workflow-decisions.mjs`; trace delivery decision callers during emitter inventory |
| Feedback, archive, cost, timing | `skills/implement/scripts/feedback-progress.mjs`, `feedback-finalization.mjs`, `implementation-cost-core.mjs`, `activity-timing.mjs`, `scripts/lib/activity-timing.mjs` |
| Epic presentation and history | `scripts/epic-dashboard.mjs`, `scripts/epic-workflow.mjs`, `scripts/epic.mjs`; shaped-epic Decision log is also a user-facing review surface |
| Authoring guidance | `skills/implement/references/activity.md`, `references/orchestration/state-and-progress.md`, `fixes.md`, `transitions.md`, `skills/drive-the-epic/SKILL.md`, `skills/shape-the-epic/SKILL.md`, `docs/artifact-observability.md` |

## Work sequence

1. **Confirm the inventory and wording contract.** Enumerate each emitter, supported presentation format, fallback, status variant, and available detail destination. Include legacy/manual producers and prose in shaped-epic Decision logs. Record an explicit disposition for each: already clear, rewrite, shorten with details, or preserve as unfamiliar history. Reuse current fixes after reviewing their final state; concurrent working-tree edits must be preserved.
2. **Make routine Implement entries consistent.** Apply the standard to phase labels, activity, questions/answers, decisions, preparation, test results, requirements verification, assessments, and package entries. Keep technical evidence intact. Use a consistent presentation approach rather than adding isolated wording exceptions indefinitely. Choose code structure during implementation.
3. **Handle exceptions and recovery.** Cover mixed repository outcomes, missing evidence, fix/replan diagnoses, retry/guardrail stops, lost reviews, unavailable feedback/archives, and partial cost/timing. Preserve causal history even when reports are overwritten. If no durable detail destination exists, retain the necessary explanation in the entry until one is available; never silently drop it.
4. **Align epic workflows and authoring guidance.** Replace raw event names and metadata-heavy sentences with product wording. Retain question/answer history, decision source/scope, unresolved readiness, and the distinction between preparation and implementation. Respect the existing requirement that epic dashboard sections remain visible without collapse controls; prefer linked reports for detail.
5. **Verify representative full logs.** Review wording and visual density across complete Implement and epic runs, including mixed results and long histories. Check narrow and wide screens, report navigation, missing reports, and both filename conventions. Document any unsupported historical forms explicitly.

## Validation and completion criteria

- Extend the existing renderer tests with representative business outcomes: success/failure/no-result, mixed repositories, manual and skipped checks, stale/partial/unavailable assessments, approval versus defaults, lost reviews, fix retries, and unknown historical entries.
- Verify event-specific links and naming compatibility. A historical event must not show the latest report's result as its own; show a detail-unavailable qualification if the original evidence cannot be recovered.
- Verify safe display of arbitrary question, reason, repository, and finding text. Never turn untrusted content into executable markup or unsafe links.
- Verify saved history, IDs, timestamps, approval scope, counters, and refresh/resume deduplication remain correct. Audit prose is consumed by feedback and recovery logic; display changes must not weaken those consumers.
- Use existing producer/integration tests when a producer or evidence reference changes. Run the relevant Implement/Execute/regression and epic test suites, then required repository checks for the actual change. Do not rerun production tests simply to validate copy.
- Visually inspect representative generated dashboards. The first scan must expose the outcome, material limitation, and required action without opening details. Check links on offline local dashboards.
- Completion requires a reviewed disposition for every inventoried event family and supported variant, passing relevant checks, and no implementation, permission, completion, or delivery behavior changes caused by the wording work.

The companion `audit-log-readability-refined.md` contains the business requirements and Gherkin acceptance criteria. An unrelated `ticket-refined.md` already exists and was preserved.
