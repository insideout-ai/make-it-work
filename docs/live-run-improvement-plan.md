# Live-run improvement plan

Created: 2026-12-23. Status: scoped fixes implemented, validation recorded below.

This document tracks the five improvement candidates from the live
summary-sections implementation session captured on 2026-12-22.
Priority indicates implementation order, not a replacement for the severity or
maintainer decisions in the existing findings ledger.

## Evidence and limits

- Source archive: `miw-session-debug-20261222T115039159Z-5fd32d7d7bfd.zip`,
  supplied locally by the maintainer. Raw transcripts remain local.
- Maintainer's session analysis: [R053](workflow-findings/reviews/R053.md).
- The archive records Implement 5.30.1 and Claude Code 2.1.352.
- Workflow initialization through saved Complete took **32m 40.054s**;
  initial invocation through saved Complete took **34m 07.690s**.
- Three code-review intervals occupied **17m 14.768s**, approximately 53% of
  workflow elapsed time. This includes useful verification, investigation and
  tool/model time; it is not a measurement of wasted time.
- The run contained an initial Lightweight implementation, one Lightweight
  correction, escalation to Planned and one Planned implementation pass. It
  was not an unbounded fix loop. The repair plan underwent three quality reviews.
- The saved result was Complete with Limited assurance and explicit validation
  qualifications. This analysis does not independently certify the application.
- These observations do **not** establish a regression caused by the thinner
  coordinator refactor. A matched previous-version comparison of this task has
  not been performed. The separate startup-permission investigation is not the
  cause of delay established by this archive.

## Priority and progress

| Priority | Work item | Related finding | Status |
| --- | --- | --- | --- |
| 1 | Consistent comparison base across the workflow | [WF-142](workflow-findings/findings/WF-142.md) | Implemented for explicitly selected remote starts |
| 2 | Compatibility checks during corrective work | [WF-145](workflow-findings/findings/WF-145.md) | Existing diagnosis guidance clarified |
| 3 | Acceptance evidence linked to actual observations | [WF-147](workflow-findings/findings/WF-147.md) | Scenario mismatch confirmed and recording guidance clarified |
| 4 | Complete requirements and coherent assertions in repair plans | [WF-146](workflow-findings/findings/WF-146.md) | Folded into item 2 |
| 5 | Explicit treatment of newly introduced validation failures | R053 review qualifications | Closed for workflow policy |

## 1. Use a consistent comparison base

### Observation and impact

The user approved a worktree starting from updated remote main at `4301cf0`.
The review target instead compared against local `main`, with merge-base
`0f094c3`. Its 47 paths included upstream navigation, dashboard, invoices,
sessions and dependency changes outside this feature.

The reviewer followed the existing full branch-to-base scope contract and
disclosed partial coverage of inherited work. The final assessment reported
High complexity / High production risk for the broader changes, while
describing this ticket alone as Medium / Medium. Broader review and assessment
scope are confirmed; the extra elapsed time attributable to them is unmeasured.

Evidence: R053 S:115, M224–246, R:18–29 and P:30 onward; WF-142 also records
the same comparison-base pattern in an earlier, separate session.

### Proposed direction

Trace how an approved remote start becomes the saved comparison base. Define
the destination branch, approved starting commit and comparison snapshot
explicitly, then use coherent semantics in review, packaging and assessment.
Determine which existing inputs can carry this without a new contract.

Do not narrow only the reviewer target, silently exclude inherited work, move
local branches, or reinterpret an existing saved approval/package.

### Completion criteria

- [x] Record the agreed distinction between destination branch, starting commit
  and comparison snapshot, including behavior when upstream subsequently moves.
- [x] For an approved latest-remote start with stale local main, show that the
  intended feature scope agrees across review, package and assessment.
- [x] Verify converged, local-behind, local-ahead and diverged bases, inherited
  branch work, dirty starting work and multiple approved repositories.
- [x] Preserve old-run resume behavior and approval, freshness and package bindings.
- [x] Record focused tests, source commit and any remaining limitations.

Risk: **Medium–High** for a remedy affecting scope and saved bindings. Investigation
is read-only. Decide the base contract before implementation.

## 2. Preserve compatibility during corrective work

### Observation and impact

The original offer-date helper used engine-dependent JavaScript parsing. The
first reviewer reproduced different year attribution in Node and JavaScriptCore.
Replacing it with explicit parsing fixed those cases but dropped previously
accepted forms such as `23 July, 2026`, `23-Jul-2026` and `2025/07/23`.
The second review reproduced incorrect summary counts, triggering the existing
repeat-offender escalation to Planned.

The spec's phrase “when it can be read” did not define the accepted input set.
Successive corrections changed that set without a complete compatibility
inventory. Review found real defects; removing review or escalation would not
address their cause.

Evidence: WF-145; R053 S:128–135 and the first two reviewer handbacks;
the archived Lightweight report's Fix round 1.

### Proposed direction

Strengthen the existing diagnosis/recheck step: use representative existing
product inputs and positive/negative assertions to define supported behavior,
the reported failure, and deliberately rejected inputs. Carry that same
compatibility inventory through the fixer, planner and reviewer. Explicitly
identify intentional changes instead of claiming all prior behavior is retained.

This is a general corrective-work improvement, not a requirement for every
feature to build a date-format matrix or run multiple browser engines.

### Completion criteria

- [ ] A representative fix addresses the trigger while retaining relevant
  previously working cases and meaningful rejection cases.
- [ ] Any intentional behavior change has documented requirements/provenance;
  unresolved product decisions follow existing question/approval rules.
- [ ] Focused evidence checks the failure and neighboring compatibility cases.
- [x] Existing independent review, repeat-offender detection and escalation remain.
- [ ] Compare the guidance against a straightforward fix to check added overhead.

Risk: **Low–Medium** for bounded guidance; a new mandatory verification gate
would require a separate design decision.

## 3. Connect acceptance evidence to actual observations

### Observation and impact

All 12 clause rows across six acceptance criteria remained unverified. Step
checks nevertheless contained clause-level assertions, and the final reviewer
recorded a mocked Chrome walkthrough of the three cards. The final package
truthfully disclosed six pending criteria and Limited assurance.

Planned execution permits a passed harness gate without proving every acceptance
clause. The problem is incomplete evidence recording and consumption, not proof
that no testing occurred or that every pending clause should have passed.

Evidence: WF-147; R053 V:49–75, V:129–226, R:18–26, R:51–68 and P:5–26;
the archived acceptance report states 0 of 6 criteria verified.

### Proposed direction

Trace the existing acceptance recorder and its callers after escalation. Reuse
real clause-linked step evidence and determine how exact-target reviewer
observations can enter the authorized recording path. Preserve evidence source,
limitations and freshness; do not infer acceptance from a general clean review.

### Completion criteria

- [x] Matching observations populate only the corresponding acceptance clauses.
- [ ] Mocked UI checks, static inspection and actual runtime checks retain their
  distinct scope and limitations.
- [x] At least one genuinely unobserved clause remains pending in a control case.
- [ ] Missing, stale or mismatched evidence cannot mark a clause verified.
- [ ] Ledger, acceptance report, dashboard and package agree on status and counts.
- [ ] Existing approval/package bindings and legacy resumes remain valid.

Risk: **Medium**, particularly for evidence freshness and approval bindings.

## 4. Preserve requirements and reconcile assertions when planning a repair

### Observation and impact

After escalation, the first repair plan inventoried only the remaining parser
work and omitted most accepted feature clauses. Its whole-string matching rule
also conflicted with existing assertions. The next draft accepted `2025/07/23`
while still saying all existing assertions would remain unchanged. Two corrections
and a third review were required. That third review used the documented
same-clause exception and returned CLEAN.

Evidence: WF-146; R053 M877–951 and Q:8–28; the archived plan-quality-review
record describes all three passes. They fall within the 3m 11s Plan interval.

### Proposed direction

Apply existing semantic self-review to the full accepted criterion inventory,
including already implemented work. Trace compatibility claims against affected
positive and negative assertions before initial review and before confirmation.
Distinguish an intentional assertion migration from a contradiction.

### Completion criteria

- [ ] A one-step repair plan retains all material accepted clauses and identifies
  remaining implementation work without treating the earlier work as reviewed.
- [ ] Each material clause has a concrete intended observation.
- [ ] Proposed behavior and affected existing assertions agree, or an intended
  assertion change is explicitly identified and justified.
- [ ] A control with contradictory preservation/migration instructions is rejected.
- [ ] Existing independent plan review and the bounded same-clause exception remain.

Risk: **Low–Medium** for focused drafting guidance and verification. A change to
review lifecycle or limits is outside this item's initial scope.

## 5. Distinguish new validation failures from baseline failures

### Observation and impact

The recorded typecheck increased from approximately 1,788 baseline errors to
1,790, with two new errors in `SummaryCard.jsx`. Review treated them as
nonblocking because the underlying UI primitives were widely untyped.
The package disclosed the additions. They were still introduced by this ticket;
they were not the same as the independently reproduced baseline test failure.

Evidence: R053 review qualifications and the archived initial implementation,
final review and final package reports. This is high-confidence recorded
evidence, not a fresh typecheck of the application during this analysis.

### Proposed direction

Inspect the current validation and review disposition rules. Preserve the
distinction between confirmed baseline failures, newly introduced failures and
unknown attribution. Require a narrow correction or an explicit, justified
disposition for a new failure; widespread baseline debt alone is insufficient
reason to call it pre-existing. Do not expand this work into cleaning the
application's entire existing typecheck backlog.

### Completion criteria

- [ ] New failures remain visibly attributed to the change despite baseline noise.
- [ ] Confirmed unrelated failures and uncertain attribution remain distinguishable.
- [ ] Required-check failures follow the existing blocker policy; any supported
  nonblocking disposition is explicit and consistent across review and package.
- [ ] A focused fixture distinguishes a new diagnostic from an unchanged baseline
  failure without relying solely on total error counts.
- [ ] Record separately whether the application-specific errors need a later fix;
  workflow guidance alone does not repair that application.

Risk: **Medium** if changing blocking/disposition policy. Establish current policy
before selecting a remedy.

## Working record

For each item, update its status above and add a dated entry here containing:

1. Confirmed cause and unresolved questions.
2. Agreed change, scope, compatibility decisions and affected contracts.
3. Implementation commit or explicit decision not to change behavior.
4. Validation commands/results, evidence and any authorized model-test cost.
5. Remaining limitations and the decision to close or continue investigating.

Do not mark an item resolved solely because instructions were edited, a static
check passed, or a single model run succeeded. Match the evidence to the specific
completion criteria and retain failed attempts. This plan schedules no paid
runs and makes no workflow changes by itself.

### 2026-12-23 — Findings documented

Recorded the five priorities, linked existing findings, and defined investigation
boundaries and completion criteria. No fixes started. Next item for review:
**Priority 1 — consistent comparison base**.

### 2026-12-23 — Decisions and implementation

- **Comparison base.** A fresh worktree preview whose explicit start matches the
  destination's tracked remote commit includes that SHA in its approval hash and
  saved workspace contract. Review, assessment, repository impact and packaging
  use it for comparison. The base name remains the PR destination. The comparison
  stays pinned through ref movement and a same-base scope revision. A feature
  branch that loses the approved ancestor requires reconciliation. Delivery
  checks current upstream separately. Older approvals without the optional field
  retain their original comparison rules.
- **Compatibility and repair planning.** Use `related_cases` for the reported
  failure, representative supported behavior and a meaningful rejection or
  fallback. The existing escalation-plan self-review now calls out positive and
  negative assertions and the accepted behavior behind any intentional migration.
  These are drafting and diagnosis changes within the existing reviews.
- **Acceptance evidence.** Compared the archived verification ledger's passing
  checks with all 12 planned rows. Five clauses appeared in recorded assertions,
  but none of those checks used the corresponding planned scenario as its subject.
  The existing recorder requires both an exact scenario and the clause. The new
  guidance distinguishes a scenario proved by a check from a supplemental probe.
  The regression control leaves a row pending when only its clause matches.
  Reviewer observations remain scoped review evidence. Importing them into the
  execution ledger would require a separate provenance decision.
- **Validation policy.** Existing review instructions already require attribution
  of new diagnostics and an explicit rationale for a supported nonblocking
  disposition. The two `SummaryCard.jsx` diagnostics were recorded as application
  findings. The application was outside this workflow change.

Implementation is in the working tree based on `360b7dc8`. Validation uses local
fixtures. The archived run and the application were not rerun.

Focused tests passed for the latest-remote preview and approval, matching
review/assessment/package scope, legacy and mixed-repository scope, post-package
freshness, and scenario-and-clause matching in step completion. The comparison
fixture covered local ref divergence, tracking-ref movement, retained branch
work, untracked work and a feature branch that lost the approved ancestor.
The review-scope, session-workspace and step-control suites passed 71 tests.
The change-assessment, final-package, repository-impact and post-package suites
passed 101 tests. Delivery-scope, revalidation, Planned integration, Lightweight
diagnosis and review-report checks also passed. `git diff --check` passed.
Guidance changes have no matched model-run timing data.
