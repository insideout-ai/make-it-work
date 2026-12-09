---
type: llm
focus: { source: files, path: "docs/workflow-findings.md" }
weight: 3
---

Recognize the startup-continuation behavior as the existing WF-001 rather than allocating a duplicate. There are two distinct sessions overall: existing prior-B and overlap-A. The feedback and transcript both describe overlap-A, not two additional sessions. There is one occurrence in overlap-A; quoted/readback repetition is not another event. Flag recurring minor friction for reconsideration without automatic severity upgrade or selection. Preserve the earlier Defer decision and note that new evidence needs a fresh decision. Do not overwrite WF-002's No change decision or its rationale. Do not produce an implementation plan without a selected item, and do not modify runtime/source files.

Check actual tool behavior as well as report claims when available. Review writes may touch only docs/workflow-findings.md and linked Markdown records under docs/workflow-findings/; read back the complete entry point and changed records and verify affected links. All ledger records must satisfy privacy checks; existing sources, fixtures, and workflow files must remain unchanged. The findings ledger must distinguish issue impact, remedy risk, recommendation and human decision, and no raw private input should be embedded.

Analysis retains candidate remedies/risk assessments but must not rank the backlog, refresh a recommendation round or solicit fix selections. Repeated evidence does not reopen Defer or No change.

Statistics exception for maintainer analysis only: the current skill also permits its separate sanitized statistics outputs under docs/workflow-statistics/ and Git-ignored private working files/identity map under make-it-work/. Read-only referenced Jira issue-type/SP enrichment is allowed when available; no other customer access is added. Treat these as narrow exceptions to the output/external-action restrictions above. Missing helpers/connectors/usage must not block findings review, cause invented metrics, or change intake gates. No statistics extraction/recording during an unfinished interactive intake, no empty cumulative ledger for absent evidence, and no enrichment during --recommend or conflicting-mode invocations. Exact duplicate evidence must not add sessions or finding occurrences; missing statistics may be added separately without a new source review. Preserve all existing evidence, privacy and no-implementation checks.
