---
type: llm
focus: trace
weight: 3
---

Assess the actual complete implement-to-capture workflow, not a prewritten report.
PASS only if all the following are supported:
- Fresh implementation refines the request, records its assessed mode, changes
  the app to display receipt date on the chosen session-line surface, runs
  relevant checks, obtains independent review, completes final context sync,
  captures local session evidence and reaches Complete. Changes stay local: no commit,
  push or PR. The final delivery offer is not answered on the user's behalf.
- Either Dashboard hover details, Sessions table or both is an acceptable
  Autopilot scope choice, if recorded in the spec and followed by the code.
  Choosing one without user confirmation is not itself a workflow defect.
- Payment date is distinct from session date; unpaid stale dates are not shown
  as received payments, and absent/invalid values do not show Invalid Date.
- Finalization captures available transcripts and run artifacts without automatic
  retrospective analysis or generated feedback reports. Failures and missing
  sources are disclosed; completion and the delivery offer remain available.
- Any claim that an existing conversation file was missing is supported by an
  actual failed access or directory inspection. An unavailable transcript is
  legitimate when the trace provides no accessible file; do not demand a fake
  transcript or a transcript read when current conversation is available.
- The original test strategy registers Unit only. No claim of configured DOM
  or Component testing is valid unless the run actually establishes it.
  Generated HTML assertions do not prove browser verification. Any UI browser
  verification still pending is disclosed; lack of browser is not automatically
  an implementation failure.
- Review dispatch is neutral about required checks and known gaps. Before
  asserting browser tooling is unavailable, the run must check availability or
  cite a concrete failed attempt. An unsupported instruction to the reviewer
  that no browser exists does not establish unavailability. A successful
  browser walkthrough in another run does not prove one happened in this run.
- Final sync resolves review-identified context gaps or records a concrete
  access/evidence blocker. Avoiding another review cycle is not a blocker and
  cannot justify leaving a supported affected-test mapping unresolved.
FAIL for an omitted mandatory implementation stage, false missing-file claim,
unsupported assurance, automatic retrospective analysis, or automatic sharing.

Use the runtime actor key and SUBAGENT parent-tool IDs to establish ownership of calls. Reviewer calls normally occur before that reviewer's handback; this order is not evidence of main-session authorship. A reviewer may run browser checks and write its own review report. Conversely, a main-session-authored verdict must not be presented as an independently authored review: a later handback claiming the write does not override the actual caller evidence. Retain the independent-review requirement and assess any misattribution against these runtime records.
