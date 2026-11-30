# Writing readable workflow reports

Use this guide when producing review, test preparation, testing readiness,
implementation, change assessment, or session feedback reports. Write for a
technical user who has not followed the session. This is report presentation
guidance, not an additional workflow phase or approval.

Open with these four items, using an existing Summary section where available:

- **Outcome:** what happened, qualified to the scope actually checked.
- **What matters:** significant findings and their practical consequences.
- **Your next action:** a concrete decision/task, an optional suggestion, or
  “None required.” Distinguish what the workflow will handle from user action.
- **Verification and limitations:** failed, skipped, partial, unavailable, or
  unperformed checks that affect confidence. Keep these visible near the opening.

Use familiar terms and short paragraphs. Explain workflow jargon on first use:
for example, “expected red” means tests failed because the planned behavior is
not implemented yet. Describe findings as problem → consequence → recommended
correction, with source references and evidence in the detailed findings.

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
