# Writing readable workflow reports

Use this guide when producing review, test preparation, testing readiness,
implementation, change assessment, or session feedback reports, and HTML
dashboards and previews. Write for product managers, QA, and engineers who have
not followed the session. This is report presentation
guidance, not an additional workflow phase or approval.

Start with one or two short sentences explaining the report's purpose, what it
covers, and how to use it. For example: “This report shows which requirements
were checked. Read the recorded results and any missing checks before deciding
whether the work is ready.” Describe the report, without inferring its outcome.

Then include these four items, using an existing Summary section where available:

- **Outcome:** what happened, qualified to the scope actually checked.
- **What matters:** significant findings and their practical consequences.
- **Your next action:** a concrete decision/task, an optional suggestion, or
  “None required.” Distinguish what the workflow will handle from user action.
  When action is needed, identify who acts and where they should respond, using
  only the workflow's existing instructions. Do not add a decision or approval.
- **Verification and limitations:** failed, skipped, partial, unavailable, or
  unperformed checks that affect confidence. Keep these visible near the opening.

Use familiar terms and short paragraphs. Explain workflow jargon on first use:
for example, “expected red” means tests failed because the planned behavior is
not implemented yet. Describe findings as problem → consequence → recommended
correction, with source references and evidence in the detailed findings.
Explain terms such as acceptance criteria (requirements used to judge completion)
and regression checks (checks that existing behavior still works) where used.
Keep existing labels and add explanations beside them rather than renaming them.

Write explanations in the source report's writer or producing instructions.
Markdown previews preserve the source; they must not infer missing summaries.
For JSON previews, explain how to read known formats using static guidance. For
unknown formats, explain that the preview displays saved data without determining
an outcome. Preserve recorded values, including unknown and unavailable results.

Keep the full technical evidence after the opening: commands and actual results,
findings, exact paths/revisions, selection rationale, decisions, and limitations.
Use ordinary Markdown and keep details expanded. A concise opening is a reading
aid, never a substitute for evidence. Do not infer a summary from the first
sentence of a long record or invent an observation to fill a field.

Preparation is not implementation completion. A passing command does not prove
all acceptance criteria. A clean review does not prove passing tests. A complete
assessment describes assessment evidence, not a completed or safe delivery.
Accepted baseline failures remain failures; manual preparation exemptions remain
unverified. Recommendations are proposals unless their execution is evidenced.

Keep required headings, machine-readable labels, table columns, status values,
and outcome lines exactly as their producing procedure specifies. Use the
existing deterministic writers where provided; do not hand-edit their output.
Finish report text before its normal evidence hashing, sealing, or approval.
Do not add model calls, tests, report files, or approval steps merely to write a
summary. This change applies to fresh report production; do not backfill reports
from previous runs.
