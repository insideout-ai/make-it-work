# Workflow findings

Compact current ledger. Detailed evidence and historical records are linked below. Recommendations do not authorize changes. Issue impact, remedy risk, human decisions, delivery and verification remain separate.

[Review statistics](workflow-statistics/summary.md) are maintained separately, with anonymous ticket/session identities, labeled SP assumptions and explicit timing coverage. Statistics do not add finding occurrences.

[Browse findings by workflow](workflow-findings/workflows/index.md): [Implement](workflow-findings/workflows/index.md#implement) · [Drive the Epic](workflow-findings/workflows/index.md#drive-the-epic) · [Shared](workflow-findings/workflows/index.md#shared) · [Other workflows](workflow-findings/workflows/index.md#other-workflows) · [Unknown](workflow-findings/workflows/index.md#unknown). Classification separates observed impact from ownership; the 2026-12-10 backfill changes no occurrences, decisions or historical rankings. Current recommendation rounds use separate Implement, Drive the Epic and Shared shortlists.

## Current overview

Latest selected implementation: **D099 — read-only Final Sync / deferred disclosure** (2026-12-21). Final Sync does not edit repository source/tests/docs/maps; nonblocking context gaps are recorded and disclosed in the existing PR draft/package/completion. Conflicting reviewer and maintenance guidance aligned; genuine defects, invalid verification and snapshot drift retain existing protections. **48 distinct affected checks plus three strict validations pass** across suites/targeted reruns; initial fixture failures corrected, no paid model adherence/savings evidence. No controller/schema/counter change, new occurrence or ranking; merged via [PR #159](https://github.com/insideout-ai/make-it-work/pull/159), merge commit `b2f4f8ed`. Exact isolated snapshot: 27 focused checks, three strict validations and 302-case inventory pass; prior 18/18 PR smoke retained. WF-012 structural Defer and prior implementations retained. [Decision, implementation, risks and rollback](workflow-findings/decisions/D099.md).

Latest source review **R053 — Lightweight repair escalated to Planned** (2026-12-22). 5.30.1 saved Complete / Limited assurance in **32m40s gross controller time** after three code reviews and three checks of the repair plan. User reports more time than expected. The observed slowdown relative to R052 concentrates after first review entry, with insufficient evidence of a version-caused regression. New Minor **WF-145–147** cover compatibility rework, repair-plan corrections and missing clause evidence. [Review and comparison](workflow-findings/reviews/R053.md)

Prior source review **R052 — Lightweight completion and faster observed run** (2026-12-22). Formal 5.30.0 restart saved Complete / Limited assurance with a single review, no fix/replan, and post-change assessment omitted as configured. **8m08s partial gross controller elapsed and $3.76 incomplete captured API-equivalent subtotal**, both below R050 and R051. User reports a good experience that felt faster and cheaper. Browser acceptance and production build remain unverified. New Minor **WF-142–144** cover stale local comparison scope, conflicting regression summary, and statistics manifest filtering. Existing WF-055/057/071/125 evidence updated, prior decisions retained. [Review and measurements](workflow-findings/reviews/R052.md)

Prior source review: **R051 — final-sync correction and context pressure** (2026-12-21), captured/inspected 5.29.0. Complete / Limited-assurance local result. Five late documentation corrections correctly triggered review cycle 2 (**2m17s gross**); routine final sync is confirmation-only, genuine new gaps remain an exception. **WF-049 now four confirmed sessions**; captured preparation still missed discoverable wording despite existing ownership guidance. **WF-025 now two**: parent input/cache grew **87k → 265k before implementation dispatch → 346k near completion**; later screenshot shows **9% left / compaction at delivery preparation**. Large instruction loads and retained aborted-attempt history contribute; no per-read token attribution or context-caused wrong answer proved. WF-071 now three established sessions, **D090 Defer retained**; WF-055 seven-session lower bound. WF-012 cap-specific count/Defer unchanged. **9m51.749s partial gross controller interval**, $5.71 incomplete observed API subtotal; cumulative four sessions/$23.03, 0 tickets/SP or measured net time. Existing implementations/decisions retained; no new IDs, ranking or source fixes. [Evidence, candidates, risks and statistics](workflow-findings/reviews/R051.md).

Latest selected local implementation: **D098 — optional final Lightweight assessment** (2026-12-21), after explicit plan/badge/opt-in choices and 80-check baseline. New marked Lightweight runs skip additional assessment by default, showing actual **Production risk: Low (initial)** and neutral **Code complexity: Not assessed**. Explicit requests, real report warnings, package approval binding and legacy/Planned/TDD behavior preserved. **237 distinct affected checks + two strict validations pass**; unreleased, native adherence and estimated 45–60-second saving unmeasured. No new customer occurrence/ranking/statistics change. [Decision, tests, risks and rollback](workflow-findings/decisions/D098.md).

Latest selected evaluation: **D097 — compact review example, stop** (2026-12-21). First paired agent trial: baseline 4/4 graders pass; candidate 3/4 with documentation-reconciliation/order failure. Preparation **44.13s → 42.30s**, combined **96.12s → 96.97s**; no qualifying benefit. **$1.63419672 reported usage**, no second pair/retry. Candidate not adopted; existing WF-141 local fix and D096 investigation preserved. Synthetic pilot, no new source-session occurrence, ranking or review-statistics change. [Evidence, limitations and disposition](workflow-findings/decisions/D097.md).

Latest selected investigation: **D096 — reviewer-supplied assessment evidence** (2026-12-21), explicit Investigate complete. Existing evidence format/recapturing writer supports a reviewer sidecar with parent saving after Final Sync; ordinary review report alone insufficient. **34 assessment tests + four selected package cases pass**, four disposable transfer/guard scenarios pass, initial path-alias fixture failure retained. Candidate change **Medium risk**; no implementation/paid evaluation, new occurrence/ranking/statistics change or established net savings. About 45s child/64s activity is opportunity only; reviewer work can absorb it. [Conclusion, evidence, interfaces and limits](workflow-findings/decisions/D096.md).

Latest selected implementation/investigation: **D095 — Lightweight report paths and review preparation** (2026-12-21). WF-141 bounded guidance fix implemented locally; **26 existing tests plus three final disposable layout cases pass**, harness setup failures retained. New reports use returned canonical paths; saved resume/fix paths preserved. WF-125 selected follow-up complete: 64.688s pre-dispatch decomposed, one argv retry confirmed; compact existing-field example remains a candidate, further Fix unselected. Assessment scheduling/runtime unchanged; no measured speedup, native-agent adherence claim, new occurrence or ranking. [Decision, evidence, risks and rollback](workflow-findings/decisions/D095.md).

Latest source review: **R050 — Lightweight timing and recovered restart** (2026-12-21), captured 5.28.0, inspected 5.29.0 at ba59382d. Saved Complete / Limited-assurance package; **12m10s gross controller interval**, excluding setup/aborted attempt. Lightweight **3m31s**, Review **2m57s** (65s before dispatch), packaging/assessment **2m07s**; opportunity windows, not measured savings. New Minor **WF-141** report-path mismatch; WF-125/126 now two established sessions, WF-055 six-session lower bound; WF-071 two, D090 Defer retained. Reviewer 68-pass rerun claim lacks a matching captured execution; actual parent/worker tests retained. One attachment/session, 0 tickets/SP, **$5.40 observed API-equivalent subtotal**, incomplete; cumulative three sessions/$17.32. No fixes, ranking or selections. [Evidence, candidates, risks and statistics](workflow-findings/reviews/R050.md).

Latest bounded implementation: **WF-139 single-charge command recovery / WF-140 CI-boundary guidance** (2026-12-14), explicitly selected after the Medium-risk narrowed plan. Optional approved command-only handoff installs the new impact definition with one replan/version, retaining the cap and normal fresh certification. Legacy events unchanged; no automated-check waiver or broad progress reuse. **1,544/1,544 helper/controller tests passed**; three strict plugin validations passed. Evaluation harness ledger-format failure repaired with six affected checks passing; 222 distinct harness passes across the sequence, one opt-in Maven skip. Selected for [draft PR #141](https://github.com/insideout-ai/make-it-work/pull/141); unmerged/unreleased; native-agent behavior unverified. No new source session, occurrence or ranking. [Implementation, checks and rollback](workflow-findings/findings/WF-139.md#selected-bounded-implementation--2026-12-14) · [Guidance scope](workflow-findings/findings/WF-140.md#selected-bounded-guidance--2026-12-14).

Latest source review: **R049 — required-check correction stopped at the replan cap** (2026-12-14), captured 5.21.3. Four of seven steps verified; work preserved, completion/delivery unfinished. New Major **WF-139**: one command correction encounters the guardrail and impact-definition replan charges; Minor **WF-140**: a scoped validation declaration retained a whole-repository default. WF-093 gains an uncounted preparation-compatibility supplement; prior decisions retained. One artifact ZIP plus relayed user feedback, no transcript/raw flow logs; current 5.23.5 static mechanism inspected, no reproduction. Cost/SP unavailable (expired Jira authentication); 75h00m48s gross calendar span includes multi-day waits. Statistics unchanged because extraction supports no session records. Restart/reuse outcome unobserved. No fix, ranking or selection. [Evidence, candidates and limits](workflow-findings/reviews/R049.md).

Latest investigation batch: **D094 — remaining 63 examined** (2026-12-10), after explicit Proceed. **49 bounded investigations complete; 14 remain evidence-limited/pending**, with per-item missing evidence retained. **58 deterministic checks passed**. Current pre-review branch-renaming, base-drift diagnosis/revalidation, map-backed test identity and opt-in declaration checks narrow historical gaps. WF-133 live evaluation could not start because shell Claude Code is unauthenticated; no model run or cost. No new Fix selected; no source fixes, plans, new occurrences or reranking. [All outcomes, evidence limits and actual checks](workflow-findings/decisions/D094.md).

Latest selected investigations: **D093 — five investigations complete** (2026-12-10), in order WF-096, WF-039, WF-075, WF-077 and WF-135 after explicit Proceed. Current Epic continuation controls pass; Implement side questions clear continuation association. Revised-spec certification reset is retained; safe broad reuse unproved. Question-format duplication reproduces, canonical input retains distinct blockers/readiness. Sibling-correction and integrated preview behavior need focused evaluation coverage. **17 final deterministic checks passed**, including two branches in one disposable characterization; initial harness setup failure retained. All five Investigate complete / Fix unselected. No new occurrence, plan or implementation. [Evidence, candidate risks and limits](workflow-findings/decisions/D093.md).

Latest source review: **R048 — completed Epic preparation with revision and handoff friction** (2026-12-10), captured 5.21.4. Five Prepared slices and CLEAN final backlog review; no implementation in scope. New Minor **WF-136–138**: repeated repository confirmation after product revisions, contradictory prerequisites in the handoff, and trailing docs inconsistent with same-commit maintenance. **WF-075/135 now two sessions each**; correction recovered, preview omission recurred. **66m54s gross preparation**, including 47m47s recorded waits; **$7.89 observed captured API-equivalent subtotal**. Cumulative statistics: 2 sessions/$11.92, 0 tickets/SP. All 82 captured hashes verified; selective semantic coverage, user feedback skipped, final evidence capture/cost/handoff beyond snapshot. No fixes, ranking or selections. [Evidence and limits](workflow-findings/reviews/R048.md).

Latest source review: **R047 — completed Epic preparation with recovered readiness blocker** (2026-12-10), captured 5.21.4. Three Prepared slices and a CLEAN final backlog review; no implementation in scope. New Minor **WF-134**: empty unconfirmed array creates a false blocker and unchanged-content reapproval; **WF-135**: required slicing preview absent from chat. WF-096 now four historical sessions; WF-077 two. **104m24s gross preparation**, including 93m42s recorded waits; **$4.03 observed captured API-equivalent subtotal**, 0 associated tickets/SP. All 42 captured member hashes verified; selective semantic coverage, separate user feedback skipped, final capture/cost/handoff beyond snapshot. No fixes, ranking or selections. [Evidence and limits](workflow-findings/reviews/R047.md).

Latest selected local mitigation: **WF-089 credential reporting** (2026-12-09). Descriptive names, truthful scan scope/counts and final saved-text checking added to existing planning/Execute procedures; no new scans or gates. All **1,185 helper/controller tests** pass; the eval harness passes 190 with one optional Maven fixture skipped, and three strict plugin checks pass. Three fixture-control tests pass. Final focused reporting components pass **2/2** with explicit readback context; earlier implicit-readback failures remain documented, so automatic full-workflow adherence is unproven. **$1.54104058** aggregate model usage within the $6 cap. Low risk for the selected wording-only change; broader enforcement unselected. Prepared for a 5.21.4 draft PR, smoke pending; unmerged/unreleased and no recurrence increment. [Implementation, diagnostic failures, evidence and rollback](workflow-findings/findings/WF-089.md#selected-bounded-reporting-implementation--2026-12-09).

Latest explicit selection: **WF-133 — one focused agent-behavior evaluation** (2026-12-08). Investigate whether actual chat contains the full creation preview/link before the short approval question; skill instructions unchanged initially. Subsequent explicit Proceed authorized implementation: focused grader added to the existing Autopilot startup case, 35/35 local harness tests passed and 265-case inventory validated. Live model evaluation unrun; no adherence fix claimed. [Decision and implementation](workflow-findings/decisions/D092.md).

Latest explicit decision: **WF-066 — Defer further changes** (2026-12-08). Retain D088 guidance and three passing focused model cases. Revisit a confirmed patched run that hides a required action/error and causes meaningful recovery work. R046 recovered its parser error; exact patched installation and incorrect advancement are unestablished. Historical counts/evidence and broader enforcement risk retained; no plan or implementation. [Decision](workflow-findings/decisions/D091.md).

Latest explicit decision: **WF-071 — Defer further enforcement** (2026-12-08). Revisit when Claude Code exposes reliable pre-initialization invocation detection. D073 investigation remains complete; existing rules already forbid the omission, and no safe enforcement discriminator is established. Historical impact/counts and Unknown enforcement risk retained. No plan or implementation. [Decision](workflow-findings/decisions/D090.md).

Latest source review: **R046 — recovered formal Lightweight run** (2026-12-08), captured 5.21.1. Initial direct edits bypassed the explicit Implement workflow; user requested a formal run, edits were reverted and staged work recovered through a current **Limited-assurance package**. Full suite 222 passing tests; reviewer independently passed 23. New Minor **WF-133**: full creation preview/link absent from chat before the short approval question; genuine branch/start-point approval retained. WF-071/066 gain qualified supplements with unchanged existing recurrence lower bounds and decisions. All 37 captured manifest hashes verified; selective semantic coverage, user perspective skipped, completion result/delivery outside capture. No source fix or reranking. [Evidence, limits and candidates](workflow-findings/reviews/R046.md).

Latest selected investigation: **WF-128 — D089** (2026-12-07), complete within supplied evidence. The first reviewer identified and coordinator disclosed the probe limit; broad sibling spec/goal wording survived the correction and fed later claims. Mocked failure tests establish handling/order, not wrong-secret detection; real crypto-provider failures remain possible. Existing rules already cover consistency; bounded example/evaluation candidate Low–Medium risk. **Three existing deterministic fixture checks passed**, not model-prevention evidence. Fix unselected, no runtime change or PR amendment. [Evidence, uncertainties and candidate](workflow-findings/decisions/D089.md).

Latest selected fix: **WF-131 compaction cost attribution, added to PR #133** (2026-12-07). Compaction now preserves attribution state during startup lookup and ongoing scanning; unrelated commands/tickets retain their boundaries. **53/53 targeted cost checks passed**, including twelve new cases (seven reproduced baseline failures). Actual patched estimator on the supplied archive matches independent totals: **558 requests/$56.8985834**, all five token categories equal. Pushed as `06cbee7` in [PR #133](https://github.com/insideout-ai/make-it-work/pull/133); its isolated checkout also passed 53/53 cost checks. Saved estimates remain historical; no automatic rewrite, merge, release or native-host claim. Medium attribution risk retained. [Selection, evidence, compatibility and rollback](workflow-findings/findings/WF-131.md#selected-implementation-and-validation--2026-12-07). Prior decisions and recommendation order preserved.

Latest source review: **R044 full-transcript supplement** (2026-12-07), same C04/5.21.0 pilot; no added session. Successful delivery and poor-value feedback retained. Recorded-token estimate **$55.36 through archive snapshot** (about 92m33s including terminal feedback; Complete about 88m), **$76.30 whole capture**, versus saved **$20.69**. New Minor **WF-131**: compaction cuts off later cost attribution; exact 197-request/five-token-category match includes **68 child requests**, contradicting “zero child cost.” **WF-128 corrected:** the first spec reviewer identified the probe limit, but downstream assurance/docs still overclaimed protection; Major retained for the supported gap/rework. WF-129/130 and proportionality evidence strengthened. Thirteen children, 677 unique response IDs; selective semantic coverage, no billing or measured avoidable-time claim. [Evidence, arithmetic, corrections and risks](workflow-findings/reviews/R044.md#full-transcript-and-corrected-cost-supplement--2026-12-07). The subsequently supplied 442-line report adds F14/cost summaries and is indexed as the same C04 source; its zero-child-cost and every-review-missed interpretations remain corrected. Prior decisions and N011 historical order retained; needs refresh, no further fix selection.

Latest selected local implementation: **WF-049 documentation ownership before review** (2026-12-07). One shared authoring procedure owns routine docs/maps before every target freeze; Final Sync confirms retained evidence, with explicit correction/re-review only for genuinely new gaps. Worker/parent ownership and supporting guides are aligned; runtime schemas, phases, counters and snapshot/approval safeguards remain unchanged. Four focused fixture checks passed; evaluation coverage is 178 distinct passes across the initial run and targeted ledger-navigation repair, one toolchain skip. Strict validation and the 261-case inventory passed. The full helper/controller suite passed **1,163/1,163** checks with no skips or failures. Paid reproductions ($4.51 total) preceded this change and do not prove post-change adherence or time savings; no further model calls. [Implementation, failures, confidence and rollback](workflow-findings/findings/WF-049.md#pre-review-documentation-ownership--2026-12-07). WF-012's cap/reopen deferral remains; no publication or reranking.

Latest perspective update: **R040 B01 question-burden feedback** (2026-12-07). User values early ticket-gap resolution but reports excessive later questions in planning, tests and execution. Focused evidence includes a planning scope decision, external-access recovery, execution-mode choice and review confirmations; not all are established avoidable. Supplements Minor WF-065, retaining one established session plus uncounted B01 evidence and D052's completed investigation; no new findings, recurrence, fix selection or ranking. [Feedback, candidate and risks](workflow-findings/reviews/R040.md#b01-user-feedback-supplement--2026-12-07).

Latest perspective update: **R040 B06 timing/proportionality feedback** (2026-12-07). User reports under 30 minutes with plain Claude versus over five hours with the workflow, 10–14 minutes labelled coding per Execute pass, and about $48 estimated cost. Transcript supports six unchanged steps re-verified after spec revision and a fresh 198-file review after two documentation edits; reviewer reports 21 task paths fully read and 177 inherited paths skimmed. Network failure, sleep and overnight gaps preclude treating calendar elapsed as active overhead. Successful approved local completion and thorough useful review remain supported. Supplements Major WF-039 and Minor WF-012/117; no new findings or occurrence increments. WF-012 remains Deferred; prior investigations and fix selections are unchanged. [Evidence, comparative limits and remedy risks](workflow-findings/reviews/R040.md#b06-user-feedback-supplement--2026-12-07). N011 remains needing refresh; no ranking or implementation.

Latest source review: **R043 — successful Lightweight run and phase-duration feedback** (2026-12-05), captured 5.21.0. User confirms expected outcome. Review **5m40s** includes **2m33s preparation** and **2m58s independent reviewer**; Finalizing is **at least 3m54s** through capture, including informational assessment and terminal feedback. The full test rerun took 4.68s. New Minor WF-125–127 cover proportionality/authoring friction, an overstated implementation test summary recovered by review, and a reviewer correction omitted from saved review/package. WF-042/055/066 gain qualified supplements without changing lower-bound counts or prior decisions. Snapshot ends at feedback save; final duration/cost/delivery unobserved. [Timing, necessity assessment, evidence and limits](workflow-findings/reviews/R043.md). N011 remains needing refresh; no ranking, fix selection or source changes.

Latest WF-066 validation: **D088, 2026-12-05** — the approved focused Claude checks finished with **3/3 fresh cases passing** at `7e6baba`, after a terminal-gate grader correction and a real failed-start sequencing correction. Initial failures and separate regrading remain preserved. **$3.75102343 aggregate reported usage**, including grading/regrading, below the approved $6 cap. Follow-up local checks: 37 fixture/grading and four selected checkpoint cases passed. Focused criteria are supported; peripheral cleanup/prose deviations prevent a universal adherence claim. [Results, exact budget and limitations](workflow-findings/decisions/D088.md).


Latest selected local implementation: **WF-121 — D087** (2026-12-04). Exact reviewed-package/current assessment now recommends Revalidate or a user-approved Skip, with Unknown/mandatory/new-failure guards. Skip creates a separate Limited-assurance package requiring fresh package and delivery approvals in every mode; old results remain historical. Original run and ordinary revalidation stay intact. **12 distinct new helper cases have passing evidence**, including final follow-ups; the broad suite's one mixed-version failure passed on rerun. Harness baseline 169 passed / one skipped, plus three passing scaffolds; strict plugin checks passed. Three semantic model cases remain unrun. Risk Medium; subsequently pushed as `9a5e005` in [draft PR #132](https://github.com/insideout-ai/make-it-work/pull/132), version 5.21.0; clean install passed, smoke pending. [Scope, failed attempts and limits](workflow-findings/decisions/D087.md). Prior investigation [D086](workflow-findings/decisions/D086.md) remains historical.

Latest source review: **R042 — coverage improvement and operator feedback** (2026-12-04), captured 5.19.4. Coverage rose 83.5% → 97.55% with 801 passing tests in captured evidence; a fresh Lightweight run recovered post-completion cleanup packaging. Four new Minor findings WF-121–124 cover completed-run cleanup recovery, branch rebinding/naming, source-local strategy availability and accepted-plan authorization mismatch. WF-027 gains residual authoring-path evidence outside D057's delivery-only fix; WF-055/105 gain qualified supplements without increasing historical lower bounds. Later manual push is reported beyond capture. Selective semantic coverage; no source fixes, ranking or selections. [Evidence, feedback and limits](workflow-findings/reviews/R042.md). N011 needs refresh; historical order retained.

Latest completed investigations: **WF-048 — D084**, then **WF-066 — D085** (2026-12-04), explicitly selected and executed under N011. WF-048's maintenance-refresh snapshot rejection is reproduced; WF-066's invalid-type completion rejection preserves state, while caller pipelines can mask exit status. **20 substantive focused cases passed** (10 disposable characterizations, 10 existing checks). No Fix selected or implementation plan prepared; WF-055 remains unselected. Historical counts unchanged. [WF-048 results](workflow-findings/decisions/D084.md) · [WF-066 results](workflow-findings/decisions/D085.md).

Latest bounded recovery fix: **WF-108 — D083** (2026-12-04), selected for PR #131 after controller reproduction. Preserve unchanged frozen tests and original authorization evidence across one explicitly approved spec revision. Original working-tree validation: **1,121/1,121 helper/controller and 162/162 harness checks passed**, plus a final **3/3 focused rerun**. No already-stale run migration, new paid smoke run or release. [Scope, evidence and rollback](workflow-findings/decisions/D083.md).

Latest targeted change: **WF-107 multi-source requirements and authorized review corrections** (2026-12-04), selected after investigation and implemented locally. Source decisions are retained through refinement/resume; user-requirement conflicts pause before dependent edits, including Autopilot. **162/162 harness and 85/85 targeted helper checks passed**, with final **11/11 overlapping fixture checks** after grader strengthening. Ten new behavioral cases are on-demand and unrun; this addition is selected for PR #131 without a native-host prevention claim. [Selection, evidence and limits](workflow-findings/findings/WF-107.md#selected-local-implementation--2026-12-04). Existing recommendation rankings are unchanged.

Latest evidence supplement: **R040 B02 cost/recovery analysis** (2026-12-04), same archived session, no new occurrence. Recorded-token API-equivalent estimate **$82.90**; **$15.14** of worker activity associated with owner-decision correction (WF-107), **$4.72** with compilation-sequencing recovery (WF-033). These are recovery-associated costs, not proven avoidable spending. Main conversation cost **$27.89** and cumulative context usage supplement WF-025; direct step-8 error evidence strengthens WF-066. Context attribution and run-versus-session metric scope are retained as [investigation candidates](workflow-findings/observations.md#r040-b02--cost-and-restart-investigation-candidates-2026-12-04), without duplicate confirmed findings, reranking or fix selections. [Method, attribution and limits](workflow-findings/reviews/R040.md#b02-cost-and-recovery-supplement--2026-12-04).

Latest perspective update: **R040 B02 user-feedback supplement** (2026-12-04). User reports Autopilot reached PR creation in a huge session, while work remains incomplete pending E2E tests and validation; a possible part 2 has not been supplied. Controller Complete and approved delivery remain workflow milestones. No new findings, session counts, decisions or ranking. [Feedback and outcome limits](workflow-findings/reviews/R040.md#b02-user-feedback-supplement--2026-12-04).

Latest source review: **R041 — 5.19.6 live session, release assessment Yes** (2026-12-04). Exact-package approval and passing progression/build evidence are preserved. Three new Minor findings WF-118–120 cover delayed reconciliation of a Verify shortfall, generated report churn and readiness wording; five existing Minor findings gain a new C01 occurrence. No release blocker established. Snapshot ends during feedback write, before automatic cost/final summary/delivery. No source fixes, reranking or release action. [Evidence and bounded coverage](workflow-findings/reviews/R041.md).

Latest local implementation: **WF-115 bounded automatic cost finalization implemented and validated — D082** (2026-12-03). The runtime attempts the existing estimator after feedback/archive settlement, waits at most ten seconds, reuses results and returns nonblocking failure warnings; delivery fallback runs before its lock. **1,050/1,050 helper/workflow and 143/143 harness checks passed**, plus focused failure cases and strict plugin validation. Cost code commit `5a871cd` prepared for PR 130; 277 targeted checks also passed on its isolated source. Maintainer records are selected for the same draft PR; hosted CI/smoke remain separate. No native-host session or original S outcome verified. WF-064 artifact proposal and WF-116 remain No change. [Implementation, validation and rollback](workflow-findings/decisions/D082.md).

Latest focused investigation (2026-12-03): **WF-115 cost-trigger review complete**. Confirmed instruction-dependent triggering, early-call/delivery ordering exposure and a reproduced orphan-lock-before-snapshot recovery hole; **15/15 existing cost tests passed** plus disposable probes. Original S cause remains unknown. No Fix selected. WF-064 artifact proposal and WF-116 remain No change. [Evidence and coverage limits](workflow-findings/decisions/D081.md#focused-cost-trigger-review--2026-12-03).

Latest explicit decision (2026-12-03): **No change for WF-116**; no failed continuation was identified in the supplied transcript, and existing resume support is retained. Report and investigation remain historical; no further work selected. [Decision](workflow-findings/decisions/D081.md#maintainer-decision--recovery-report-2026-12-03).

Latest explicit decision (2026-12-03): **No change for the WF-064 artifact-duplication/size proposal** after D081; meaningful user impact was not demonstrated. Earlier reported reading-burden evidence and D052 history remain intact. Other four findings remain unchanged. [Decision scope](workflow-findings/decisions/D081.md#maintainer-decision--artifact-duplication-2026-12-03).

Latest selected investigation: **D081 completed within available evidence** (2026-12-03) for WF-114/115/116/064/117. Generic review wording, narrow recovery scope and packet/diff bulk surfaces are established; original cost-reminder timing, failed continuation and full artifact inventory remain unresolved. **60/60 focused helper tests and two pure probes passed** on the existing dirty 5.19.5 tree. All five Investigate decisions are complete at this boundary; no Fix selected or implemented. [Results and limitations](workflow-findings/decisions/D081.md). N009 remains stale; no reranking.

Previous perspective update: R032 user-feedback supplement (2026-12-03), same previously reviewed S archive. Four new Minor user-reported findings/suggestions WF-114–117 cover worker-task visibility, cost omission until prompted, recovery discoverability and early workflow suitability; WF-064 gains artifact-specific reported evidence with inventory/session linkage unconfirmed. Successful local completion and earlier safeguards remain supported. No new source session, ranked shortlist, fix selection or implementation. [Feedback, corroboration and limits](workflow-findings/reviews/R032.md#user-feedback-supplement--2026-12-03). N009 remains in need of refresh.

Latest source boundary: R040 (2026-12-02), six-entry folder batch: three new evidence groups and three exact historical duplicates. Completed/recovered work remains supported with disclosed verification limits. Seven new findings: two Major (Autopilot reversed an owner decision; stale recovery blocked a revised-spec plan handoff) and five Minor (step-total correction, plan notation, repeated deferred question, docs/base rework and final-approval checkpoint order). Five existing findings receive supplemental evidence without increasing historical distinct-session counts. [Combined review, hashes and bounded coverage](workflow-findings/reviews/R040.md). Overall user perspective was unavailable at original intake; the B02 supplement now qualifies the outcome as awaiting E2E tests and validation. B06 now has a timing/proportionality supplement (2026-12-07); B01 now has positive refinement and later-question-burden feedback (2026-12-07); actual corrections and approvals are attributed separately. Prior decisions/delivery qualifications are preserved. N009 needs refresh; no ranking or fix selection in this review.

Latest delivery: 5.19.5 PR 129 ready for review (D076), head 767c20a; smoke 17/17 cumulative, CI 1011/1011 helpers and 134/134 eval-harness checks, clean installation passed. Prior delivery: WF-034 implemented in D064, pushed in D066; D067 records passing exact-head CI and 3/3 focused model checks separately from cumulative 17/17 smoke. WF-057 D065 and D080 investigations are complete; D077 Fix selection retained. The earlier chat plan needs host-aware revision; no implementation. Other historical delivery statements are not newly verified.

[Source identity index](workflow-findings/reviews/index.md) · [Decision and plan index](workflow-findings/decisions/index.md) · [Recommendation history](workflow-findings/recommendations/index.md) · [Uncertainties and no-change observations](workflow-findings/observations.md) · [Historical overview](workflow-findings/historical-overview.md)

Latest investigations: [D078 — WF-066](workflow-findings/decisions/D078.md) and [D079 — WF-055](workflow-findings/decisions/D079.md) completed in selected order. Existing rules cover the caller behaviors; no shared bad example or runtime remedy was established. Four focused deterministic tests passed. No further Fix selected; WF-057 remains selected; later D080 qualifies its remedy.

Latest WF-057 investigation: [D080 — Host loading and hook feasibility](workflow-findings/decisions/D080.md). Current controlled host probes reproduce original-copy loading after native worktree entry. Immediate Skill hook output lacks a resolved path; Desktop/main-checkout fallback is not universally a mismatch. Earlier recovery plan needs revision; no automatic enforcement established.

### Latest workflow shortlists — N013, 2026-12-10

**Needs refresh after D093/D094 and R050–R053.** Rankings below remain the historical recommendation snapshot. Current investigation outcomes and remaining evidence limits are in the decision summary and D093/D094; Fix unselected. No new ranking is performed here.

Through **R048 / all 138 findings**, including saved supplements and decisions through D092. Inspected checkout **5a8fe3bb6877105529caff0286fd3703f97901e5**, manifest **5.21.4**, with pre-existing local edits preserved. Historical counts establish sessions, not users, prevalence or post-fix persistence. No original inputs, customer repositories or external material reopened; no statistics enrichment, tests, occurrences, selections or plans.

#### Implement

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-055 — Fix bounded worker command examples** | Minor | Medium: fewer command retries | 5-session lower bound; later overlap unresolved, current model persistence unknown | Low examples; preserve permitted tools and literal arguments | Repeated recoveries after D079; no common runner defect established | D079 complete; Fix unselected |
| 2 | **WF-048 — Fix bounded Final Sync maintenance refresh** | Minor | Medium: restore documented completion route | 4 J/P/S/AA; AA on 5.11.0, older overlap unknown | High: shared snapshot, approval and resume guards | D084 reproduces rejection, including unchanged assessments; predicate remains | D084 complete; Fix unselected |
| 3 | **WF-039 — Investigate residual revised-spec re-verification** | Major | High: identify safely avoidable repeated work; savings unmeasured | 2 established F/H; B06 supplement, overlap unresolved; post-remedy equivalence unknown | Low investigation; eventual reuse Medium–High for evidence freshness | B06 records six unchanged steps rechecked; compare residual sequence beyond D061 | D033/D061 complete; follow-up and Fix unselected |

#### Drive the Epic

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-134 — Fix empty-list readiness interpretation** | Minor | Medium: remove false blocker and duplicate approval | 1 C06, captured 5.21.4 | Medium: preserve real blockers, legacy values and approval routing | Current controller/renderer mismatch caused reapproval of unchanged content | Undecided |
| 2 | **WF-077 — Investigate canonical question references** | Minor | Medium: reduce repeated blocker reading | 2 T/C06; common cause incompletely confirmed | Low investigation; remedy Medium to preserve distinct blockers/readiness | Recurring duplicate formulations; exact-string merging cannot resolve identity | Undecided |
| 3 | **WF-135 — Investigate slicing-preview adherence** | Minor | Medium: restore promised decision context | 2 C06/C07, captured 5.21.4; no wrong choice established | Low investigation; guidance/evaluation Low–Medium, runtime Unknown | R048 repeats omission despite loaded preview rule; evaluate actual chat order | Undecided |

#### Shared

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-096 — Investigate continuation gaps alongside existing local hook** | Minor | High: reduce idle gaps and recovery prompts | 4 Y07/Y10/AA/C06; no workflow split; AA on 5.11.0 | Low investigation; runtime Unknown: preserve pauses/live workers, avoid duplicate dispatch | R047 side-question stall; R048 startup continuation worked, universal prevention unproved | Undecided; local hook work separate |
| 2 | **WF-075 — Investigate sibling-clause correction consistency** | Minor | Medium: reduce correction/review churn | 2 S/C07 across Implement and Epic; corrected before acceptance | Low investigation; behavioral remedy Medium to preserve product authority | R048 repeats stale sibling wording after a settled choice; use existing consistency rules | Undecided |

WF-134 outranks recurring WF-077 because it forced duplicate approval; Shared actions appear only in Shared. WF-066/071 remain Deferred and selected work stays separate. Other workflows: WF-106 (1 Z01, older overlap unknown). Unknown: WF-052 (1 reported episode, guidance implemented), WF-053 (1 reported episode, uncorroborated deletion), WF-084 (1 reported startup). [Full comparison, evidence limits and decision request](workflow-findings/recommendations/N013.md). Choose Fix / Investigate / Defer / No change by stable ID; selection alone does not request a plan.

### Previous workflow shortlists — N012, 2026-12-10

**Needs refresh after R048; N012 rankings preserved.** New Epic findings and WF-075/135 recurrence are not ranked by this analysis.

Through **R047 / all 135 current findings**, including saved supplements and decisions through D092. Inspected checkout **5a8fe3bb6877105529caff0286fd3703f97901e5**, manifest **5.21.4**, with pre-existing local edits preserved. Counts are historical distinct-session evidence, not unique users, prevalence or demonstrated post-fix failures. No original inputs, customer repositories or external sources reopened; no statistics enrichment, tests, new occurrences or selections.

#### Implement

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Fix risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-055 — Fix bounded worker command examples** | Minor | Medium: fewer failed commands and retries | 5-session lower bound; later overlap unresolved, current model persistence unknown | Low for literal search arguments and permitted structured writes; preserve editing restrictions | Recurring recoveries continue in saved supplements after D079; no common runner defect established | D079 investigation complete; Fix unselected |
| 2 | **WF-048 — Fix the bounded Final Sync maintenance-refresh rejection** | Minor | Medium: restore a documented completion route | 4 historical sessions J/P/S/AA; AA captured older 5.11.0, older overlap unknown | High: shared snapshot, approval and resume guards; no blanket drift exemption | D084 reproduced unchanged and changed maintenance rejection; current predicate remains | D084 investigation complete; Fix unselected |
| 3 | **WF-039 — Investigate residual revised-spec re-verification** | Major | High: identify safely avoidable repeated work; savings unmeasured | 2 established F/H; B06 supplement, overlap unresolved; post-remedy equivalence unknown | Investigation Low; eventual reuse/routing Medium–High because evidence can become stale | B06 records six unchanged steps rechecked; compare that residual sequence with existing reuse, beyond completed D061 | D033/D061 complete; new bounded follow-up and broader Fix unselected |

#### Drive the Epic

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Fix risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-134 — Fix empty-list readiness interpretation** | Minor | Medium: remove false blocker and unchanged-content reapproval | 1 C06, captured 5.21.4 | Medium: preserve real blockers, legacy values and approval routing | Controller/renderer mismatch remains; recovery required another approval | Undecided |
| 2 | **WF-077 — Investigate canonical question references** | Minor | Medium: reduce repeated blocker reading | 2 T/C06; common cause not fully confirmed | Investigation Low; remedy Medium because distinct questions/readiness must survive | R047 adds recurrence; exact-string merging cannot establish semantic identity | Undecided |

#### Shared

| Rank | ID / proposed action | Severity | Expected value | Distinct sessions | Fix risk / rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | **WF-096 — Investigate remaining continuation gaps alongside the local hook** | Minor | High: reduce idle time and user recovery prompts | 4 Y07/Y10/AA/C06; no workflow-specific split; AA on 5.11.0 | Investigation Low; runtime remedy Unknown: protect real pauses and prevent duplicate dispatch | R047 adds Epic side-question stall; existing local Epic hook is uncommitted, installed prevention unproved | Undecided; local hook work is separate, no ledger Fix selection |

WF-134 ranks above recurring WF-077 because it caused a false blocker and repeat approval; WF-096 is ranked only in Shared. WF-066/071 remain Deferred. Existing selected work, other candidates and classification limits are separate in the [full comparison and decision request](workflow-findings/recommendations/N012.md). No fix selection or plan is inferred.

### Previous global shortlist — N011, 2026-12-04

**Needs refresh after R042/R043/R046/R047/R051; ordering preserved.** Refreshed across all 120 findings through R041, including the B02 direct-error supplement and recent local implementations. Focus: repeated supported-route recovery and failed caller commands. Existing selections remain separate. First two Investigate actions were subsequently selected and completed in D084/D085; WF-055 remains unselected. Ranking is preserved without a new recommendation round. [Rationale, alternatives and limits](workflow-findings/recommendations/N011.md).

| Rank | Finding IDs | Proposed action | Severity | Expected value | Distinct sessions | Fix risk and rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | WF-048 | Investigate supplied/unchanged/omitted Final Sync maintenance and stale-workspace controls | Minor | Medium: remove repeated supported-route rejection and recovery | 3 (J, P, S), historical | Investigation Low; eventual fix High because snapshot, approval and resume guards share the predicate | Three actual rejections; current source retains the suspected mechanism | Investigate complete — D084; Fix unselected |
| 2 | WF-066 | Investigate the completion-error sequence: worker check schema, original failure visibility and dependent dispatch | Minor | Medium: expose rejected completion before further work and reduce recovery | 6 (P, O, R, S, V, X), lower bound; B02 overlap unresolved | Investigation Low; examples/evaluation Low–Medium; runtime/output changes Unknown | B02 now directly corroborates a hidden error and rejected next dispatch; extends completed D078 | Follow-up complete — D085; D078 retained; Fix unselected |
| 3 | WF-055 | Fix bounded worker examples for literal search arguments and permitted structured event/report writes | Minor | Medium: reduce recurring failed commands and retries | 5 (L, O, Q, S, C01), lower bound | Low for examples preserving tool restrictions; broader tooling Unknown and excluded | R041 adds recurrence after D079; no common faulty example or runner defect established | D079 complete; Fix unselected |

### Previous scoped shortlist — N010, 2026-12-04

**This user's B02 findings only.** Prevent wrong requirements and hard recovery stops before optimizing unmeasured context overhead. Associated worker costs are not guaranteed savings. [Rationale, alternatives and boundaries](workflow-findings/recommendations/N010.md). At recommendation time no fix was selected; the maintainer subsequently selected the bounded WF-108 fix in [D083](workflow-findings/decisions/D083.md), now added to PR #131. N009's prior global ordering and D077 decisions remain intact.

| Rank | Finding | Proposed next action | Severity | Expected value | Distinct sessions | Fix risk and rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | WF-107 | Investigate decision-precedence failure; characterize a bounded correction with a conflicting-review fixture | Major | Preserve owner intent and prevent downstream redesign/test rework; $15.14 associated worker activity | 1 (B02), older overlap unknown | Investigation Low; behavioral remedy Medium because genuine requirement conflicts and consent must still surface | Largest identified revision-associated cost and a direct trust/requirements failure | Undecided; recommendation is Investigate, no fix selected |
| 2 | WF-108 | Bounded prevention fix selected after controller reproduction | Major | Avoid a controller dead end and approved full-run restart; incremental cost not isolated | 1 (B02), older overlap unknown | Bounded fix Medium: preserve original authorization evidence and require unchanged frozen files | Reproduced stale binding and earlier refinement-guard block; scoped correction now implemented locally | Fix — D083; added to PR #131 as a550832, no release |
| 3 | WF-033 | Investigate compilation feasibility during existing readiness/planning; align Verify claims with symbol availability | Minor | Avoid a predictable plan/review/rebinding loop; $4.72 associated worker activity | Historical lower bound 1 (E); B02 supplement, overlap unresolved | Investigation Low; remedy Unknown until sequencing/authorization approach is bounded | Prevents failure before substantial test authoring; distinct from genuine requirement changes | Undecided; recommendation is Investigate, no fix selected |

### Previous global shortlist — N009, 2026-12-02

**Needs refresh after D080 and R040; historical ranking preserved.** Refreshed across all 106 findings through R039, including its Z01 user-feedback supplement, with delivery outcomes through D076. Retains the recorded recurrence focus and N008 ordering after comparison with the expanded backlog. Inspected checkout `23687bd9a64110619005073ba4ea3385481a493c` (5.19.4), with local edits preserved. Counts establish distinct sessions, not distinct teams/users, prevalence or post-fix persistence. [Rationale, alternatives and limits](workflow-findings/recommendations/N009.md).

| Rank | Finding IDs | Proposed action | Severity | Expected value | Distinct sessions | Fix risk and rationale | Why now | Current decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | WF-066 | Investigate why callers truncate controller responses despite existing guidance | Minor | Medium: preserve workflow instructions and reduce parsing/recovery friction | 6 (P, O, R, S, V, X); historical lower bound; R039 overlap unknown | Investigation Low; eventual enforcement Unknown because response consumers and resumes share the contract | Broadest eligible unresolved recurrence; R039 adds evidence without establishing another session | Investigate complete — D078; no Fix selected |
| 2 | WF-055 | Investigate shared causes of shell/platform retries in worker examples and dispatch | Minor | Medium: reduce repeated failed commands and avoidable recovery | 4 (L, O, Q, S); historical lower bound; R039 overlap unknown | Investigation Low; bounded examples Low; broader tooling remedy unassessed | Repeated quoting, shell splitting and platform-tool errors; shared cause still unproven | Investigate complete — D079; no Fix selected |
| 3 | WF-057 | Fix guidance for a skill loader serving another checkout | Minor | Medium: reduce repeated provenance work and use approved guidance | 3 (M, N, P); historical; no wrong product decision established | Medium: preserve mandatory loading methods, relative references and frozen review identity | D065 has characterized a bounded mismatch recovery | Fix selected — D077; D080 complete; plan needs revision |

D077 records the maintainer’s selections in this order: Investigate WF-066, Investigate WF-055, then Fix WF-057. Investigations completed in D078/D079; no additional Fix selected. WF-057 needs a revised plan after D080; remains unimplemented. [Decision and scope](workflow-findings/decisions/D077.md). WF-048 (three sessions) remains the strongest next recurring investigation; its supported-route failures matter, while its shared snapshot guard carries High eventual fix risk. WF-089/WF-071 remain Major with investigations complete; WF-071 further enforcement was subsequently Deferred under D090, while WF-089 Fix remains unselected. R039's single-session delivery, assertion/coverage, quality-policy, tests-only and map-authoring findings remain open; none is implicitly Deferred. WF-080 is ready for review under D076, not merged/released. Prior [N008](workflow-findings/recommendations/N008.md) and all earlier snapshots remain in [recommendation history](workflow-findings/recommendations/index.md). Existing decisions and delivery qualifications are preserved.

## Decision summary

All findings, including implemented, Deferred and No change items. Read supporting detail before acting; later explicit records supersede historical checkpoints.

| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-001](#wf-001--repository-access-failed-after-commit-and-push) | Major: delivery | 2 (A, B) | Repository-specific read-only preflight | Low, bounded prerequisite check; later writes can still fail | Fix | Fix — implemented; checks below |
| [WF-002](#wf-002--delegate-test-attribution-was-omitted-from-proposed-publication-text) | Major: evidence trust | 1; repeated presentations | Inspect existing qualification-to-summary path | Unknown until enforcement approach is chosen | Investigate | Investigated — qualifications preserved; see R002 |
| [WF-003](#wf-003--frontend-cause-was-stated-more-definitively-than-the-investigation-supported) | Minor: diagnostic wording | 1 | Preserve hypothesis wording in handoffs | Low for a narrow guidance correction | Investigate | Investigated — hypothesis preserved; see R002 |
| [WF-004](#wf-004--question-options-mixed-scope-decisions-and-the-custom-answer-was-rejected) | Minor: refinement friction | 1 | Improve option/dependency guidance before considering schema changes | Medium: agent questioning behavior | Investigate | Defer |
| [WF-005](#wf-005--delegate-report-path-base-was-unclear-at-the-call-site) | Minor: helper retry | 5 (A, B, J, K, C01); R041 recurrence despite current guidance | Document absolute helper-returned paths | Low: documentation; keep resolver semantics | Fix | Fix — implemented; checks below |
| [WF-006](#wf-006--saved-feedback-narrative-conflicted-with-its-collection-notes) | Minor: report accuracy | 4 (A, M, U, V) | Apply existing bounded closing check to visible failures | Low for narrow guidance; enforcement design unassessed | Investigate | Investigated — consistency case passed; see R002 |
| [WF-007](#wf-007--sanitization-rejected-generic-workflow-vocabulary) | Minor: validator retry | 13 (A, B, D, E, G, I, K, L, M, P, Q, S, C01) — captured versions differ | Assess narrow public-vocabulary exception | Medium: privacy protection must remain effective | Investigate | Fix — D004 retained; D058 eight-literal extension committed/pushed in ready PR #127; verification and smoke below; other vocabulary remains outside scope |
| [WF-008](#wf-008--approval-narration-paraphrased-the-proposed-pr-body) | Minor: approval reviewability | 3 live (J, K, X) + 1 synthetic | Retain complete-text guidance; investigate adherence if selected | Low guidance; enforcement unassessed | Investigate historical adherence | D094 — bounded investigation complete; Fix unselected; prior implemented scope retained |
| [WF-009](#wf-009--publication-helper-rejected-the-miw--journal-filename-after-consent) | Major: consented ticket updates unavailable for the whole run | 3 (B, C, AA); AA on pre-fix 5.11.0, no post-fix observation | Make the journal-name check accept the saved `miw-` form while keeping run binding | Medium: external-write path and legacy-name compatibility | Fix | Fix — implemented; deterministic regression checks passed, see D003 |
| [WF-010](#wf-010--run-began-on-another-tickets-feature-branch-without-a-question-and-was-restarted) | Minor: startup friction (user-reported expectation) | 1 (session B) | Detect a branch naming a different ticket; alert and ask continue vs new branch | Medium: startup/branch gating | Investigate (user's expectation raises confidence) | Fix — implemented; startup probe passed, see D003 |
| [WF-011](#wf-011--delegate-flagged-test-compromise-on-a-spec-clause-was-accepted-and-two-fix-rounds-followed) | Minor: avoidable fix rounds (safeguard worked) | 1 (session B) | Investigate reconciling delegate-flagged modelling compromises before execution | Medium: planning/test-prep behavior | Investigate | Investigated — focused hand-back probe passed; see D003 |
| [WF-012](#wf-012--a-one-line-final-sync-documentation-edit-consumed-the-last-allowed-review-cycle) | Minor: review budget and broad docs re-review | 1 established B; B06 supplement, overlap unresolved | Pre-review ordering mitigation implemented under WF-049; cap/reopen Defer retained | Low–Medium ordering; High structural cap/reopen changes | Ordering mitigation implemented; structural Defer | D003 structural Defer retained; WF-049 ordering fix local, live effectiveness unverified |
| [WF-013](#wf-013--handoff-directory-was-resolved-with-the-miw--prefix-the-helper-requires-none) | Minor: helper retry | 1 (session B) | Clarify directory vs file prefix at the handoff call site | Low: documentation | Investigate | Fix — path guidance clarified; naming checks passed, see D003 |
| [WF-014](#wf-014--plan-approval-did-not-call-out-risks-left-above-low-after-mitigation-user-suggested) | Minor: user-suggested approval warning | 1 (session B) | Warn on unmitigated risks above Low at plan approval; default accept, offer discussion | Medium: approval-prompt content | Investigate | Fix — implemented; risk-presentation probes passed, see D003 |
| [WF-015](#wf-015--planning-activity-hook-denied-same-turn-narration-and-forced-repeated-narration-and-stop-hook-rounds) | Minor: repeated hook denials and duplicate narration in planning | 6 established; C04 supplement, overlap unresolved | Clarify already-sent versus missing narration recovery | Low for wording; runtime changes Medium and unselected | Fix recovery wording only | Fix — D008 retained; D046 wording patch implemented and verified locally; timing/matcher unchanged |
| [WF-016](#wf-016--plan-file-lists-missed-files-the-tests-and-steps-needed-requiring-repeated-amendments) | Minor: repeated scope/preparation corrections and user decisions | 3 (C, F, O) | Reconcile known contract callers, per-step edit lists and test-support destinations during existing self-review | Low for selected guidance; broader authorization changes unassessed | Fix (guidance) | Guidance clarification implemented; authorization unchanged and live adherence unverified, see D019/D020 |
| [WF-017](#wf-017--regression-and-verification-helper-input-shapes-were-learned-by-reading-helper-source) | Minor: helper retry, first gate ran no tests | 1 (session C) | Add exact input examples at the call sites | Low: documentation | Fix | Fix — examples implemented; validation below, see D005 |
| [WF-018](#wf-018--parallel-delegates-wrote-the-same-evidence-filename) | Minor: evidence overwritten, recovered | 1 (session C) | Investigate dispatch wording for parallel delegates | Low–Medium | Investigate | Fix — D012 guidance retained; D039 script allocation merged via PR #119 (5.17.3); recorded validation/limits retained |
| [WF-019](#wf-019--unrelated-pre-existing-local-files-entered-the-review-target-final-package-and-delivery-plan) | Major: review/delivery scope | 1 established D; C04 supplement, overlap unresolved | Find why the helper listed 3 of 18+ files; flag out-of-plan paths once at `prepare` | Medium: review/package/delivery path sets | Investigate | Fix — advisory scope handling for new runs; D010 supersedes the D009 gates |
| [WF-020](#wf-020--delivery-plan-offered-no-path-subset-so-a-subset-was-delivered-with-raw-git-and-gh) | Minor: delivery outside helper (user-directed) | 1 (session D) | Optional selected-file delivery with exact candidate-tree and branch-scope preview | Medium–High: approval/hash binding and candidate assurance | Investigate | Fix — implemented and validated locally; see D015/D016 for evidence and limits |
| [WF-021](#wf-021--silent-completion-gate-stall-and-mis-estimated-gate-cost-drew-three-user-complaints) | Major: about 110 min gate time, user complaints | 1 (session D) | Idle detection in the runner or call-site guidance on timeouts/estimates | Low (wording) to Medium (runner) | Investigate | Fix — progress retained; reporting failures are advisory, see D007/D010 |
| [WF-022](#wf-022--branch-helper-created-the-ticket-branch-at-current-head-not-the-previewed-base) | Major: startup/delivery integrity (agent recovered) | 1 (session D) | (a) Truthful preview of the start point; (b) consider `origin/<base>` start | (a) Low–Medium; (b) Medium–High | Fix (a), Investigate (b) | D094 — bounded investigation complete; Fix unselected; prior implemented scope retained |
| [WF-023](#wf-023--verificationmjs-check---state-exited-13-with-an-unsettled-top-level-await) | Minor: verification CLI result lost | 1 (session D) | Investigate the unsettled await | Low–Medium | Investigate | Fix — reproduced and implemented; 762 workflow tests passed, see D011 |
| [WF-024](#wf-024--branch-pause-message-gave-no-path-to-restore-the-branch) | Minor: wording | 1 (session D) | None until recurrence | Low | Defer | Undecided |
| [WF-025](#wf-025--context-grew-to-about-854k-tokens-user-reported-85-of-the-window) | Major (user-reported, observed growth): context pressure; B02 main cost $27.89, avoidable fraction unknown | 2 established (D, C10); B02 uncounted supplement | Attribute context contributors before targeted reduction | Investigation Low; broader remedy Unknown | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-026](#wf-026--default-full-delivery-can-omit-a-local-reversal-and-publish-a-different-tree) | Major: delivered content can differ from the source package | 0 historical; disposable helper reproduction | Derive the full-delivery tree from the reviewed result and preview the required commit changes | Medium for the selected narrow scope: newly prepared full plans only | Fix | Narrow fix implemented and validated locally; saved older plans retain their contract, see D018 |
| [WF-027](#wf-027--delivery-preparation-edited-gitignore-after-package-validation) | Major historical delivery drift; R042 related authoring-time review drift | 1 established E; C02 supplement, overlap unknown | Retain D057; investigate ordinary authoring protection | Medium: artifact privacy, exact trees, legacy layouts | Delivery fix retained; authoring Investigate | D094 — bounded investigation complete; Fix unselected; prior implemented scope retained |
| [WF-028](#wf-028--planned-documentation-edits-could-not-refresh-impact-evidence-in-execute) | Major: completion/replan blocked by stale evidence | 2 (E, H) | Bounded refresh and correctness-stop recovery | Medium–High: phase/evidence and gate binding | Fix bounded remedy | Fix — D036 bounded remedy merged via PR #118 (5.17.2); deterministic checks recorded; R010 does not exercise this route |
| [WF-029](#wf-029--assessment-and-package-used-different-repository-names-for-identical-snapshots) | Minor: completed assessment unusable in package | 1 (E) | Align new assessment snapshots with saved repository IDs | Medium: snapshot identity and historical reports | Fix | Undecided |
| [WF-030](#wf-030--semantic-plan-gaps-survived-existing-self-review-and-fix-planning) | Major: consequential defects deferred to independent review | 5 (E, F, H, I, Q) | Investigate adherence to existing reachability/assumption/sibling checks | Low–Medium for selected guidance; broader remedies unassessed | Fix selected guidance | Fix — D036 guidance merged via PR #118 (5.17.2); R010 provides partial live evidence, not universal adherence |
| [WF-031](#wf-031--planned-api-and-integration-tests-were-ineligible-for-preparation) | Minor: 12 initial scenarios deferred to execution | 1 (E) | Investigate supported test-location recognition without broader write access | Medium: pre-edit permission boundaries | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-032](#wf-032--prepared-virtual-mocks-became-order-dependent-after-implementation) | Minor: suite flakiness and corrective attempt | 1 (E) | Investigate mocks for planned modules across preparation/execution | Medium: test isolation and evidence validity | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-033](#wf-033--prepared-tests-for-later-steps-prevented-real-tree-verification) | Minor: early verification sequencing; B02 recovery-associated worker cost $4.72 | 1 (E); B02 supplement, overlap unresolved | Check all-prepared-test feasibility; isolate supported compilation or combine minimum dependent steps | Medium: missed dependencies/unnecessary grouping; no new stub authority | Bounded prevention implemented | Fix selected and implemented locally; deterministic Maven/isolation controls passed; live-model prevention unverified; cost is not measured savings |
| [WF-034](#wf-034--final-approval-excluded-live-assessment-delegates-from-permitted-waits) | Minor: repeated holds/polling; 18 holds in N | 2 (E, N) | Extend existing verified-wait handling narrowly | Medium: Stop/phase enforcement | Fix | Fix selected — D062; D066 committed/pushed to PR #127 as db07f3b; D067 exact-head CI and focused checks passed; cumulative smoke remains separately qualified |
| [WF-035](#wf-035--readiness-dependency-link-was-classified-as-premature-implementation) | Minor: baseline interruption and setup workaround | 1 (E) | Investigate supported isolated-readiness setup | Medium: setup vs application-edit protection | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-036](#wf-036--approved-commit-prose-failed-the-repositorys-line-length-rule) | Minor: delivery retry and manual recovery | 1 (E) | Format drafts to observed repository conventions before approval | Low: draft guidance; exact approval retained | Fix | Fix — D039 script-owned draft preparation merged via PR #119 (5.17.3); recorded validation/limits retained |
| [WF-037](#wf-037--later-execute-phases-ran-inline-without-a-new-mode-decision) | Minor: execution-choice adherence | 4 (F, G, I, O) | Investigate mode resolution before work and saved-mode adherence, including corrections | Medium: dispatch and resume behavior | Investigate | Investigate — D059 complete; existing dispatch rules retained, no runtime fix selected |
| [WF-038](#wf-038--later-execution-timing-was-almost-entirely-unclassified) | Minor: diagnostic usefulness | 2 (F, O) | Investigate timely step/category checkpoints; retain unknown historical intervals | Low–Medium: reporting only if kept advisory | Investigate | Investigate — D059 complete; existing timing/recovery semantics retained, no runtime fix selected |
| [WF-039](#wf-039--localized-discoveries-triggered-costly-replanning-and-broad-revalidation) | Major: reported/observed repeated downstream work; B06 reports >5h versus <30m comparator | 2 established F/H; B06 supplement, overlap unresolved | Investigate invalidation scope and evidence reuse for localized revisions | Medium–High: approvals, evidence freshness, legacy resumes | Investigate | D033/D061 retained; D093 residual follow-up complete; broad reuse unproved, Fix unselected |
| [WF-040](#wf-040--adding-paths-inside-existing-change-repos-reset-the-completed-plan) | Major: completed steps re-verified after a local correction | 1 (H) | Preserve amendment progress for narrowly scoped path additions; refresh affected bindings | Medium–High: impact hashes, approvals and phase/resume binding | Fix bounded remedy | Fix — D036 bounded remedy merged via PR #118 (5.17.2); deterministic checks recorded; R010 does not exercise this route |
| [WF-041](#wf-041--gate-cancellation-recovery-promised-an-unverified-route-and-overstated-the-restriction) | Minor: misleading recovery explanation and extra triage | 1 (H) | Investigate compatible cancellation evidence and truthful route guidance | Medium: failed/no-result semantics; wording-only subset Low | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-042](#wf-042--private-artifact-and-source-roots-caused-helper-path-retries) | Minor: recovered path-base retries | 3 (I, L, M) | Retain review examples; investigate broader handoff CLI examples separately | Low for examples; resolver changes Medium and unselected | Fix review examples only | D094 — bounded investigation complete; Fix unselected; prior implemented scope retained |
| [WF-043](#wf-043--draft-markdown-backticks-executed-inside-an-unquoted-shell-heredoc) | Minor: accidental commands, redundant suite run and draft rebuild | 1 (I) | Use literal-safe draft writing at the existing final-package step | Low for bounded authoring guidance; package hashes retained | Fix bounded guidance | Fix — D039 literal-data draft preparation merged via PR #119 (5.17.3); recorded validation/limits retained |
| [WF-044](#wf-044--reported-typecheck-failure-lost-its-status-and-baseline-uncertainty-before-approval) | Major: final approval omits a material validation qualification | 1 (I) | Propagate captured-command facts through existing review/package qualifications | Medium: evidence interpretation and exact approval content | Fix bounded capture-enabled propagation | Fix — D043 capture-enabled propagation merged via PR #120 (5.17.4); recorded validation retained; legacy/uncaptured limitations remain |
| [WF-045](#wf-045--developer-reported-excessive-tests-for-a-small-lightweight-change) | Minor: reported review burden | 1 (J) | Investigate proportional test selection in Lightweight dispatch | Medium: coverage could be weakened | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-046](#wf-046--refinement-question-preceded-reading-the-comments-that-addressed-it) | Minor: question lacked existing context | 1 (J) | Investigate adherence to comment ingestion before questions | Medium: questioning and conflict handling | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-047](#wf-047--activity-argument-retries-were-misdiagnosed-as-a-path-problem) | Minor: helper retries and lost category | 1 (J), repeated manifestations | Improve argument diagnostics without changing accepted calls | Low: parser errors only | Fix bounded diagnostics | Fix — implemented locally; deterministic validation passed, see D045 |
| [WF-048](#wf-048--final-sync-maintenance-refresh-hit-a-workspace-snapshot-guard) | Minor: recovered completion-event failure | 4 (J, P, S, AA); AA older overlap unknown | Distinguish maintenance refresh from snapshot-protected events; defect reproduced | High: shared snapshot/approval/resume guards | Investigation complete | D084 complete; Fix unselected |
| [WF-049](#wf-049--known-documentation-discoveries-were-applied-after-the-first-review) — D051 | Minor: late known-documentation maintenance | 4 confirmed (J, S, AA, C10); C10 5.29.0 residual adherence; P qualified | Shared pre-review authoring/ownership; Final Sync confirmation | Low–Medium: behavioral guidance; runtime unchanged | Bounded ordering fix selected | D051 history retained; 2026-12-07 implementation local, focused checks passed; R051 residual adherence; no new Fix selected |
| [WF-050](#wf-050--fixed-migration-version-collided-with-a-second-source-location) | Minor: one correction and repeat review; caught before delivery | 1 (K) | Investigate identifier selection and whole-namespace validation | Medium: dispatch responsibility and check breadth | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-051](#wf-051--missing-delivery-cli-was-discovered-after-exact-plan-approval) | Minor: approved delivery could not start | 1 (K) | Earlier read-only prerequisite disclosure, retaining run-time checks | Low–Medium: preparation/network error ordering | Fix bounded prerequisite disclosure | Fix — implemented locally; deterministic validation passed, see D045 |
| [WF-052](#wf-052--developer-reported-an-hour-in-the-wrong-repository) | Minor: reported lost time before this captured run | 1 reported episode; earlier identity unknown | Clarify existing repository-routing entry point | Low guidance; automatic startup redesign unassessed | Investigate | Fix — implemented locally; deterministic validation passed, see D045 |
| [WF-053](#wf-053--developer-reported-earlier-artifact-folder-deletion) | Major potential history loss; underlying event uncorroborated | 1 reported earlier episode; linkage unknown | Establish recovery/ownership before selecting preservation remedy | Unknown overall; bounded guidance Low–Medium | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-054](#wf-054--preparation-only-coverage-status-confused-the-user-after-tests-passed) | Minor: approval evidence clarity | 1 (L) | Investigate purpose assignment and phase-specific result presentation | Medium if execution-to-scenario binding changes; Low for wording only | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-055](#wf-055--shell-portability-errors-caused-recovered-worker-retries) | Minor: worker retries | 9-session lower bound through R053; renewed consideration | Prefer available structured editing and quote search patterns | Low for bounded guidance; no runner/state change | Investigate recurrence | Investigate complete — D079; no Fix selected |
| [WF-056](#wf-056--dashboard-remained-paused-while-post-answer-spec-review-ran) | Minor: progress clarity | 2 (M, C01) | Investigate post-answer review visibility within the existing status section | Low for presentation; lifecycle changes Medium and unselected | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-057](#wf-057--repository-skill-loading-selected-the-source-checkout-during-worktree-review) | Minor: guidance provenance; explicit recovery in M | 5 (M, N, P, C11, C12), multiple workers; latest R053 | Investigate binding loaded guidance to approved checkout | Medium: mandatory loading gates and host resolution | Fix bounded guidance after investigation | Fix selected — D077; D080 complete; plan needs revision; unimplemented |
| [WF-058](#wf-058--pending-output-key-confusion-produced-a-failed-approval-and-false-empty-state-claim) | Minor: recovered approval parsing; false-empty claim only in M | 2 (M, X) | Show exact inspect request lookup and stop on parse failure | Low for examples; output/schema changes unselected | Fix bounded guidance | Undecided |
| [WF-059](#wf-059--enabled-cost-cli-exited-13-with-an-unsettled-module-import) | Minor: optional cost estimate unavailable | 1 reported live (M), plus local CLI reproduction | Separate CLI/library; enable default estimation with explicit opt-out | Low–Medium: module initialization and default behavior | Fix bounded CLI dependency | Fix — implemented and verified locally, uncommitted; default-on scope selected separately in D047 |
| [WF-060](#wf-060--assessment-delegate-temporarily-wrote-inside-the-reviewed-source-tree) | Minor: assessment scope adherence; recovered | 1 (N) | Investigate use of stdin for baseline analyzer input | Low–Medium for guidance; any write guard separately unassessed | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-061](#wf-061--bare-spec-logical-name-failed-the-ticket-bound-handoff-check) | Minor: recovered naming retry | 2 (N, U) | Investigate canonical-report naming in allocation examples | Low–Medium guidance; resolver change unassessed | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-062](#wf-062--refinement-questions-were-shown-without-saving-the-dashboard-wait) | Minor: missing input-wait visibility | 4 (N, P, Q, S); S captured after D049, loaded-text coverage limited | Clarify Implement-owned wave lifecycle at the refinement prompt; add agent-sequence coverage | Low–Medium: guidance and focused evaluation; no runtime/schema changes | Fix bounded integration guidance | Fix — D049 pushed to draft PR #126 as `6c05371`; local checks passed; live model evaluation unrun |
| [WF-063](#wf-063--preparation-artifact-tile-said-not-created-after-a-zero-step-fix-round) | Minor: artifact discoverability | 1 established O; C04 supplement, overlap unresolved | Investigate historical report navigation after preparation invalidation | Medium: historical/current evidence and safe artifact links must remain distinct | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-064](#wf-064--developer-reported-disproportionate-session-reading-and-artifact-burden) | Major: reported usability and developer time | 1 established O; S/C04 supplements, overlap unresolved | Investigate proportionality and necessary versus duplicated work; scoped artifact No change retained | Unknown: remedy and required-evidence compatibility uncharacterized | Investigate | No change — R032/D081 artifact proposal; D052/D081 investigations complete; earlier burden evidence retained |
| [WF-065](#wf-065--developer-reported-repeated-approval-interruptions-during-parallel-work) | Minor: reported pacing/attention cost; B01 later-question burden | 1 established O; B01 supplement, overlap unresolved | Classify late questions and reuse settled answers where authorized | Unknown: workflow, agent and host permission layers not distinguished | Investigate | Investigate — D052 complete (R026); no Fix selected |
| [WF-066](#wf-066--controller-results-were-truncated-or-projected-before-continuing) | Minor: completion evidence adherence; B02 hidden error corroborated | 6 historical sessions; later overlap unresolved | Retain D088; revisit consequential hidden actions/errors in confirmed patched runs | Low–Medium guidance/evaluation; runtime enforcement Unknown | Defer further changes | D091 — Deferred; D088 implementation and 3/3 focused model cases retained |
| [WF-067](#wf-067--blocked-test-preparation-required-an-amended-plan-and-fresh-run) | Minor: recovery and repeated setup | 1 (O), two runs in one session | Investigate supported recovery from preparation to an amended plan | Medium: phase routing, approvals and retained tests | Investigate | D052 complete; D054 bounded fix committed/pushed to draft PR #126 as `1328e6a`; live adherence unverified |
| [WF-076](#wf-076--stage-prose-permits-concurrency-that-slice-suitability-excludes) | Minor: contradictory handoff guidance | 1 (T) | Describe dependency stages without overriding explicit parallel assessments | Low: bounded renderer wording; preserve graph and groups | Fix bounded presentation | Undecided |
| [WF-077](#wf-077--phase-blockers-duplicate-existing-slice-open-questions) | Minor: repeated reading in saved handoff | 2 (T, C06); latest R047 | Investigate canonical question identity at blocker merge | Medium: avoid dropping distinct blockers or changing readiness | Investigate | D093 — selected investigation complete; duplicate reproduced, canonical-input controls pass; Fix unselected |
| [WF-078](#wf-078--confirmed-overlap-rule-differs-from-target-design-without-reconciliation) | Minor: requirement/design continuity | 1 (T) | Investigate conflict handling before dependent design and slicing | Medium: preserve accepted decisions and scoped deferrals | Investigate | D094 — bounded investigation complete; Fix unselected |
| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-081](#wf-081--tentative-observations-lost-qualification-in-saved-context) | Minor: reusable-context provenance | 1 (V) | Investigate adherence to existing discovery reconciliation | Medium: handoff/context maintenance | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-082](#wf-082--final-approval-understated-the-coverage-margin) | Minor: quantitative approval wording | 1 (V) | Derive margin from reported coverage and target | Low for scoped wording; automation unassessed | Fix bounded wording | Undecided |
| [WF-068](#wf-068--new-helper-tests-were-defended-as-pre-change-regression-coverage) | Minor: baseline classification and explanation | 1 (Q) | Assess exact case against current regression guidance | Low investigation; runtime/schema remedy Medium | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-069](#wf-069--reviewer-dispatch-used-a-fabricated-path-before-allocation-returned) | Minor: recovered dispatch contract error | 1 (Q) | Consume allocation result before dispatch | Low guidance/evaluation; enforcement Unknown | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-070](#wf-070--controller-transitions-waited-minutes-with-uncertain-cause) | Minor: waits and user timing question | 1 (Q) | Attribute transition/Git waits before remedy | Low investigation; runtime fix Unknown | Investigate | Investigate — D060 complete with controlled Git-delay/failure/retry fixtures; historical cause and eventual runtime remedy remain unknown |
| [WF-071](#wf-071--implement-invocation-edited-source-before-initializing-the-workflow) | Major: staged workflow bypass; user-directed revert and restart | 4 established through R052; latest bypass captured on 5.29.5; older supplements uncounted | Revisit when reliable pre-init invocation detection becomes available | Low investigation; enforcement Unknown | Defer further enforcement | Defer — D090; D073 investigation complete; no implementation |
| [WF-072](#wf-072--lightweight-worker-explicitly-skipped-two-supplied-reference-guides) | Minor: context/provenance assurance gap; no wrong outcome established | 2 (R, U) | Clarify applicable guide loading in existing dispatch/handback | Medium: delegate acceptance and evidence handling | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-073](#wf-073--dashboard-outcome-retained-a-list-marker-and-cut-a-word) | Minor: dashboard readability, source observed | 1 (R) | Normalize list/label syntax and shorten at a word boundary | Low: presentation helper, preserve evidence | Fix | Undecided |
| [WF-074](#wf-074--delegate-used-a-scripted-source-edit-despite-a-file-tool-instruction) | Minor: tool-rule adherence; output reviewed | 2 (S, C01) | Investigate actual delegate tool sequence | Unknown enforcement; investigation Low | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-075](#wf-075--spec-correction-left-a-sibling-timing-clause-inconsistent) | Minor: recovered sibling-correction friction | 2 (S, C07); latest R048 | Investigate sibling-boundary consistency | Medium guidance; investigation Low | Investigate | D093 — selected investigation complete; bounded behavioral coverage candidate, Fix unselected |
| [WF-079](#wf-079--completed-dashboard-extracted-a-superseded-unverified-outcome) | Minor: misleading completion summary | 1 (U) | Align current report summary with superseding evidence | Medium: report precedence/provenance; formatter-only alternative Low | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-080](#wf-080--pending-question-validation-excludes-the-lightweight-phase) | Minor: rejected checkpoint and missing saved wait | 1 (U) | Support existing pending-question lifecycle in Lightweight | Medium: pause/resume and saved pending records | Fix | Fix pushed — D076; 5.19.5 PR 129 ready; smoke/CI passed; not merged/released |
| [WF-083](#wf-083--supplied-feedback-bundle-lacks-the-completed-run-transcript) | Minor: completed-run evidence unavailable | 1 supplied handoff W; continuity unknown | Investigate archive source selection/coverage disclosure | Investigation Low; eventual change Medium | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-084](#wf-084--workspace-orientation-setup-was-not-explained-at-repository-selection) | Minor: reported setup friction/suggestion | 1 reported W startup; earlier prompt includes both | Investigate optional root-orientation explanation | Low wording; routing unassessed | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-085](#wf-085--developer-reported-unavailable-cost-details-without-a-saved-cost-file) | Minor: reported cost visibility | 1 reported completed episode W; live cause unconfirmed | Confirm original cost reason; supplied archive reproduces unavailable | Investigation Low; eventual fix Unknown | Investigate | D068 investigation complete; Fix unselected |
| [WF-086](#wf-086--delivery-helper-has-no-explicit-option-to-create-a-draft-pull-request) | Minor: requested publication capability absent before fix | 1 request W; static gap addressed locally | Add approval-bound Draft / Ready choice | Medium: provider/approval/resume behavior | Fix | D069 — implemented and verified locally; not released/live-tested |
| [WF-087](#wf-087--developer-abandoned-tdd-because-of-reported-time-and-credit-burden) | Minor: reported abandoned effort/credits | 1 reported X task; earlier identity unknown | Attribute TDD stage/time before changing routing | Investigation Low; eventual remedy Unknown | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-088](#wf-088--documentation-handoff-described-deferred-rows-as-corrected) | Minor: handoff/clarification friction | 1 (X) | Reconcile actual edits/deferrals in existing review handoff | Investigation Low; guidance Medium | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-089](workflow-findings/findings/WF-089.md) | Major historical credential persistence; bounded mitigation | 1 (Y03), unchanged | Descriptive references and truthful scan notes during existing readback | Low selected wording; broader enforcement Medium/Unknown | Bounded reporting mitigation implemented | 5.21.4 draft PR prepared; 2/2 explicit-readback components pass, implicit adherence unproven; smoke pending |
| [WF-090](workflow-findings/findings/WF-090.md) | Minor: Readiness was paused against an explicit Continue answer | 1 (Y05) | Investigate bounded evidence/contract | Medium: behavior/evidence compatibility | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-091](workflow-findings/findings/WF-091.md) | Minor: Final acceptance totals diverged across retained evidence | 1 (Y05) | Investigate bounded evidence/contract | Medium: behavior/evidence compatibility | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-092](workflow-findings/findings/WF-092.md) | Minor: Epic resume discovery used only the legacy state filename | 1 (Y04) | Correct two-name discovery example | Low: example only | Fix wording | Undecided; no delivery |
| [WF-093](workflow-findings/findings/WF-093.md) | Minor: Scripted automated scenarios could not enter test preparation; R049 validation-only supplement | 1 Y03 lower bound; C08 supplement uncounted | Investigate bounded evidence/contract | Medium: behavior/evidence compatibility | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-094](workflow-findings/findings/WF-094.md) | Minor: Reserved implementation report failed canonical handoff naming | 1 (Y07) | Investigate bounded evidence/contract | Medium: behavior/evidence compatibility | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-095](workflow-findings/findings/WF-095.md) | Minor: Execution corrections omitted required diagnosis checkpoints | 1 (Y09) | Investigate bounded evidence/contract | Medium: behavior/evidence compatibility | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-096](workflow-findings/findings/WF-096.md) | Minor: Announced next work did not start until the user prompted; AA gap 1h 27m 55s before final approval | 4 (Y07, Y10, AA, C06); latest R047 | Investigate bounded evidence/contract | Unknown: continuation | Investigate | D093 — selected investigation complete; Implement association gap identified, Epic controls tested; Fix unselected |
| [WF-097](workflow-findings/findings/WF-097.md) | Minor: Execute report presented an unmeasured coverage milestone | 1 (Z01); older overlap unknown | Reconcile planned versus measured milestones | Low: report-only example | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-098](workflow-findings/findings/WF-098.md) | Minor: Assessment rationale copied the control-flow count as a reflection count | 1 (Z01); older overlap unknown | Reconcile counts with their named evidence | Low: evidence/prose example | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-099](workflow-findings/findings/WF-099.md) | Minor: Base drift blocked delivery with generic guidance requiring a new run | 1 (Z02); older overlap unknown | Investigate drift diagnostic and supported recovery | Low–Medium diagnostic; Medium–High lifecycle/reuse | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-100](workflow-findings/findings/WF-100.md) | Minor: Worker restored shared stash by stack position despite explicit guidance | 1 (Z03); older overlap unknown | Investigate shared-stash rule adherence | Medium guidance; enforcement Unknown | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-101](workflow-findings/findings/WF-101.md) | Minor: Clean test preparation left planned automated clauses unasserted | 1 (Z02); older overlap unknown | Investigate existing assertion-to-clause comparison | Medium guidance; gates unassessed | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-102](workflow-findings/findings/WF-102.md) | Minor: Delivery freshness and post-PR validation status were not surfaced | 1 (Z01); same-session feedback, older overlap unknown | Bounded remote-base, CI and mergeability snapshots; existing restart/reuse guidance | Medium: provider/timeouts, exact-plan and partial-retry compatibility | Implement approved plan | Added to PR 129 at 6ec2a46; 53/53 delivery and 134/134 eval tests pass on isolated source; observed main current, GitHub conflict-free but blocked with CI running; no new model smoke or release |
| [WF-103](workflow-findings/findings/WF-103.md) | Minor: Coverage target verification depended on interpreted output and authored pass evidence | 1 (Z01); same-session feedback, older overlap unknown | Investigate executable comparison for explicit coverage targets | Investigation Low; Medium parser/scope integration | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-104](workflow-findings/findings/WF-104.md) | Minor: Coverage-test quality concerns remained advisory rather than enforced policy | 1 (Z01); same-session feedback, older overlap unknown | Investigate advisory-versus-policy disposition | Investigation Low; Medium guidance; automatic enforcement Unknown | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-105](workflow-findings/findings/WF-105.md) | Minor: Tests-only preparation was followed by repeated step execution work | 1 (Z01); same-session feedback, older overlap unknown | Investigate fresh evidence reuse / proportional step sizing | Investigation Low; Medium–High evidence/lifecycle reuse | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-106](workflow-findings/findings/WF-106.md) | Minor: Large test-map writing restriction led to an unusable package-level option | 1 (Z01); same-session feedback, older overlap unknown | Investigate bounded serialization and valid file identities | Investigation Low; Medium writing-policy compatibility | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-107](workflow-findings/findings/WF-107.md) | Major: owner-decision reversal; $15.14 associated recovery-worker activity | 1 (B02); same-session cost supplement, older overlap unknown | Retain multiple requirement sources; check authorization before review corrections and at confirmation | Medium: retain genuine conflict stops, compatible defaults and approval gates | Bounded fix selected | Local guidance/fixtures implemented; deterministic checks passed; behavioral evaluation unrun; associated cost is not measured savings |
| [WF-108](workflow-findings/findings/WF-108.md) | Major: Superseded test recovery blocked a revised-spec plan handoff | 1 (B02); reproduction adds no historical session | Preserve unchanged frozen tests across one explicit spec revision | Medium: original evidence, test permissions and phase transitions remain protected; broader recovery excluded | Bounded Fix selected | D083 — selected for PR #131; reproduced and implemented; 1,121 helper/controller and 162 harness checks passed; no release |
| [WF-109](workflow-findings/findings/WF-109.md) | Minor: Pre-execution plan correction could not reduce the saved step total | 1 (B01); older overlap unknown | Investigate bounded evidence/contract | Medium: saved progress, selected modes, completed steps and legacy plan formats must stay consistent; a blanket lowering exception is not selected. | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-110](workflow-findings/findings/WF-110.md) | Minor: Plan notation triggered repeated path and scenario validation errors | 1 (B01); older overlap unknown | Investigate bounded evidence/contract | Low–Medium for examples/diagnostics: preserve exact path coverage, scenario identity and validation; parser relaxation has unassessed wider effects. | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-111](workflow-findings/findings/WF-111.md) | Minor: A skipped environment decision was asked again before scope deferral | 1 (B01); older overlap unknown | Investigate bounded evidence/contract | Medium: resolving vs skipping questions affects completeness and approval authority; never automatically convert unanswered blockers to exclusions. | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-112](workflow-findings/findings/WF-112.md) | Minor: Documentation sync had to be repeated after base update | 1 (B01); older overlap unknown | Investigate bounded evidence/contract | Medium: scope of local guidance, tracked delivery files and user deferrals must remain distinct; do not automatically stage or overwrite local docs. | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-113](workflow-findings/findings/WF-113.md) | Minor: Final package approval was checkpointed after the answer | 1 (B06); older overlap unknown | Investigate bounded evidence/contract | Low–Medium for scoped caller guidance/evaluation; runtime interception Unknown because host questions, legacy resumes and exact package binding interact. | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-114](workflow-findings/findings/WF-114.md) | Minor: Worker activity lacked a concrete assignment | 1 (S) | Concrete assignment in existing review activity | Low wording; Medium per-worker state/UI excluded | Bounded wording implemented | Fix selected and implemented locally; checkpoint/render checks passed; live-agent adherence unverified |
| [WF-115](workflow-findings/findings/WF-115.md) | Minor: reported estimate omission; current trigger gaps addressed locally | 1 reported (S); current tests add no session | Runtime-owned bounded finalization; conservative unavailable warnings | Low–Medium: preserve optionality, result format, locks and delivery cutoff | Bounded Fix selected and implemented | D082 code commit 5a871cd for PR 130; 277 isolated-PR checks passed; earlier 1,050/143 validation retained; original live cause Unknown |
| [WF-116](workflow-findings/findings/WF-116.md) | Minor: reported recovery issue, unconfirmed | Unknown episode; S-associated report | No further work; retain existing Resume support | No change selected; earlier automation candidate Medium–High | No change | No change — explicit maintainer decision after D081; report retained |
| [WF-117](workflow-findings/findings/WF-117.md) | Minor: Requested early workflow suitability advice | 1 established S; B06/C04 supplements, overlap unresolved | Advisory and explicit ordinary-session exit before setup | Medium startup/exit; Medium–High reduced-review lifecycle | Product capability candidate | Investigate complete — D081; Fix unselected |
| [WF-118](workflow-findings/findings/WF-118.md) | Minor: unmet Verify advanced before exception | 1 (C01); first/last R041 | Investigate existing completion adherence | Investigation Low; lifecycle remedy Medium | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-119](workflow-findings/findings/WF-119.md) | Minor: broad generated report churn | 1 established C01; R044 supplement, overlap unresolved | Characterize generator versus stale output | Investigation Low; generator Medium, invalidation Medium–High | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-120](workflow-findings/findings/WF-120.md) | Minor: failure-oriented advice for omitted baseline | 1 (C01); first/last R041 | Neutral readiness action wording | Low wording; scope redesign unassessed | Fix bounded wording candidate | Undecided; no implementation, proposed verification untested |

| ID | Issue impact | Distinct sessions | Proposed action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-121](workflow-findings/findings/WF-121.md) | Minor: cleanup after Complete needed a fresh run | 1 C02; older overlap unknown | Exact package/current assessment; explicit Revalidate/Skip/Stop and separate Limited-assurance package | Medium: semantic assessment, disclosure, compatibility and concurrency; skip reduces assurance | Fix selected; draft PR #132 | D087 — `9a5e005`, 5.21.0; 12 distinct new cases with passing evidence; clean install passed; smoke pending |
| [WF-122](workflow-findings/findings/WF-122.md) | Minor: branch rebinding rejected; manual delivery reported | 1 C02; older overlap unknown | Investigate name-only binding and truthful naming/recovery preview | Medium–High runtime; Low–Medium guidance | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-123](workflow-findings/findings/WF-123.md) | Minor: excluded strategy absent in isolated worktree | 1 C02; older overlap unknown | Investigate source-local guidance detection/provenance | Medium reuse; Low–Medium detection | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-124](workflow-findings/findings/WF-124.md) | Minor: accepted test declarations failed 17 authorizations | 1 C02; older overlap unknown | Investigate pre-acceptance validator/authorizer agreement | Low–Medium diagnostic; Medium parser | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-125](workflow-findings/findings/WF-125.md) | Minor: successful-run pacing and serial informational work | 3 established C03/C09/C11; first R043/latest R052, narrower writer retry in C11 | Existing report field shape and diagnostics; prior assessment-sharing candidate retained | Low investigation; writer contract Low–Medium; candidate sharing Medium; broad lifecycle Medium–High | Bounded investigations complete | D094/D095/D096 complete; further implementation unselected, net savings unmeasured |
| [WF-126](workflow-findings/findings/WF-126.md) | Minor: post-edit full-suite claim unsupported until independent review | 1 C03; first/last R043 | Existing summary/checks reconciliation adherence | Low–Medium guidance/evaluation | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-127](workflow-findings/findings/WF-127.md) | Minor: corrected harness claim persists in review/package | 1 C03; first/last R043 | Reconcile reviewer corrections before packaging | Medium: review/handoff/package hash binding | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-128](workflow-findings/findings/WF-128.md) | Major historical assurance/rework; no production incident shown | 1 C04; first/last R044 | Bounded known-limitation/sibling-claim example and evaluation | Low–Medium guidance/evaluation; enforcement Unknown and excluded | Candidate bounded consistency remedy | Investigate complete — D089; Fix unselected, no implementation |
| [WF-129](workflow-findings/findings/WF-129.md) | Major: must-pass completion clause omitted until review | 1 C04; first/last R044 | Reconcile explicit clause with test-scope consent before planning | Low investigation; Medium disclosure, Medium–High targeted-scope lifecycle | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-130](workflow-findings/findings/WF-130.md) | Minor: startup/wait messages required clarification | 1 C04; first/last R044 | Inspect bounded terminology and next-actor wording | Low wording; Medium branch/pause semantics excluded | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-131](workflow-findings/findings/WF-131.md) | Minor: historical compaction cost omission, corrected locally | 1 C04; first/last R044 | Neutral compaction boundary in startup and scanning | Medium: attribution exclusions; focused controls pass | Bounded fix selected | Pushed in PR #133 as 06cbee7; 53/53 cost checks and archive reconciliation pass; unmerged |
| [WF-132](workflow-findings/findings/WF-132.md) | Minor: Run used a sixteen-day-old plugin version and re-hit an already fixed defect | 1 (AA); older overlap unknown | Investigate how the installation fell behind; documentation or release guidance only if a gap is confirmed | Low for guidance; Unknown for any runtime version comparison | Investigate | D094 — selected investigation evidence-limited/pending; Fix unselected |
| [WF-133](workflow-findings/findings/WF-133.md) | Minor: full worktree preview absent from chat before approval | 1 C05; first/last R046, older overlap unresolved | One focused agent-behavior evaluation; instructions unchanged initially | Low investigation; Low–Medium evaluation, runtime Unknown | Investigate | D092/D094 — selected live evaluation pending authentication; no model run/cost; prior grader implementation retained |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-134](workflow-findings/findings/WF-134.md) | Minor: empty array creates false readiness blocker | 1 C06; first/last R047 | Align controller empty-array semantics with renderer | Medium: readiness, approvals, legacy values | Bounded Fix candidate | Undecided; no implementation, proposed checks untested |
| [WF-135](workflow-findings/findings/WF-135.md) | Minor: required slicing preview missing from chat | 2 C06/C07; first R047, latest R048 | Focused evaluation of existing approach-preview adherence | Low–Medium guidance/evaluation; runtime Unknown | Investigate | D093 — selected investigation complete; integrated/interactive coverage gap identified, Fix unselected |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-136](workflow-findings/findings/WF-136.md) | Minor: repeated unchanged repository confirmation | 1 C07; first/last R048 | Investigate bounded revision decision reuse | Investigation Low; lifecycle Medium–High | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-137](workflow-findings/findings/WF-137.md) | Minor: conflicting hard prerequisites in prepared handoff | 1 C07; first/last R048 | Investigate dependency clarification/propagation | Investigation Low; remedy Medium | Investigate | D094 — bounded investigation complete; Fix unselected |
| [WF-138](workflow-findings/findings/WF-138.md) | Minor: trailing docs slice conflicts with project rule | 1 C07; first/last R048 | Investigate per-change maintenance ownership | Low–Medium scoped guidance; broader scheduling Medium | Investigate | D094 — bounded investigation complete; Fix unselected |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-134](workflow-findings/findings/WF-134.md) | Minor: empty array creates false readiness blocker | 1 C06; first/last R047 | Align controller empty-array semantics with renderer | Medium: readiness, approvals, legacy values | Bounded Fix candidate | Undecided; no implementation, proposed checks untested |
| [WF-135](workflow-findings/findings/WF-135.md) | Minor: required slicing preview missing from chat | 1 C06; first/last R047 | Focused evaluation of existing approach-preview adherence | Low–Medium guidance/evaluation; runtime Unknown | Investigate | Undecided; no implementation, proposed checks untested |

| ID | Issue impact | Distinct sessions | Candidate action | Fix risk | Recommendation | Maintainer decision |
| --- | --- | --- | --- | --- | --- | --- |
| [WF-139](workflow-findings/findings/WF-139.md) | Major historical command-correction stop | 1 C08; first/last R049 | One approved command-only handoff/impact transaction | Medium selected scope; broader lifecycle remedy unselected | Bounded Fix implemented | Explicitly selected; local implementation, 1,544 helper checks pass; unreleased, native behavior unverified |
| [WF-140](workflow-findings/findings/WF-140.md) | Minor historical validation-selection gap | 1 C08; first/last R049 | Explicit CI argv/boundary/runtime inspection | Low–Medium bounded guidance; automatic substitution excluded | Bounded guidance implemented | Explicitly selected; local wording/strict checks pass, live adherence unverified; unreleased |

## Major findings

### WF-071 — Implement invocation edited source before initializing the workflow

Latest R052: four established episodes, including C11 with a 5.29.5 bypass and recovered 5.30.0 restart. First R030, latest R052. D090 further enforcement Deferred, with Unknown enforcement risk. [Evidence](workflow-findings/reviews/R052.md).

Latest evidence: R046 (2026-12-08), captured 5.21.1, same behavior followed by user-requested formal recovery; current package checked, completion uncaptured. One established R plus C05 supplement, overlap unresolved. D073 investigation complete; further enforcement Deferred under D090, runtime remedy Unknown risk. [Supplement](workflow-findings/findings/WF-071.md#r046-supplemental-evidence--2026-12-08).

- **Category / impact / status:** adherence gap, **Major**, historical session R under captured 5.19.3; first/last R030, **one distinct session**, containing the aborted attempt and successful restart. Expected an explicit Implement command to run startup/context/refinement, assessed routing, delegated implementation, independent review and final sync. Small scope is not an exception in the supplied Implement instructions.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-071.md).

### WF-064 — Developer reported disproportionate session reading and artifact burden

Latest supplement: R044 transcript/U4 supports about $76.30 whole-capture recorded-token estimate and $55.36 through snapshot versus saved $20.69; earlier $100 was a rough reported estimate, not verified. User retains poor-value assessment. Existing O lower bound and scoped artifact No change retained; size-aware route remedy unselected, risk Unknown until bounded. [Evidence](workflow-findings/reviews/R044.md).

- Category/severity/status: **user-reported issue, Major**; historical ticket experience O, first R021; latest supplement R032 (2026-12-03), one established session plus uncounted artifact report of uncertain linkage. New feedback materially changes the usability assessment without negating completed implementation. Expected: focused work proportionate to the bug, with concise communication the developer can follow. Reported: basic coverage outside the workflow took a short time; the workflow produced many more files, repeated reading and a long question-and-answer session. The developer says the ticket took the whole day including context-switching breaks, and that an existing difficulty following long model answers became about **five times harder** with the workflow.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-064.md).

### WF-009 — Publication helper rejected the `miw-` journal filename after consent

- Category/status: defect; historical and, by static inspection, current. First/last R003; one session (B), affecting the whole run. Observation confidence High; cause confidence High for the mismatch seen in source (not executed); recommendation confidence High.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-009.md).

### WF-001 — Repository access failed after commit and push

- Category/status: observed delivery friction with a preflight gap at R001; addressed locally by D001. First/last seen R001; one failure in session A. Observation confidence High; cause confidence High for the reported SSO rejection; recommendation confidence High.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-001.md).

### WF-002 — Delegate-test attribution was omitted from proposed publication text

- Category/status: adherence gap, current instruction already covers it. First/last seen R001; one affected session with repeated presentations at 842 and 1082. Observation confidence High; cause confidence Unknown; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-002.md).

### WF-019 — Unrelated pre-existing local files entered the review target, final package and delivery plan

Latest supplement: R044 reports inflated scope and late optional-adjustment handling; D010 advisory Continue/Adjust policy retained. Existing D lower bound unchanged; current C04 cause unverified, Medium scope remedy risk. [Evidence](workflow-findings/reviews/R044.md).

- Category/status: observed friction with a scoping gap; historical, and current by static inspection. First/last R005; one session (D). Observation confidence High; cause confidence Low; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-019.md).

### WF-021 — Silent completion-gate stall and mis-estimated gate cost drew three user complaints

- Category/status: observed friction, partly environmental; historical. First/last R005; one session (D). Observation confidence High; cause confidence Low–Medium (split between environment and missing progress visibility is unknown); recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-021.md).

### WF-022 — Branch helper created the ticket branch at current HEAD, not the previewed base

- Category/status: defect (static inspection supports); historical and current. First/last R005; one session (D). Observation confidence High; cause confidence High for lines cited (not executed); recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-022.md).

### WF-025 — Context grew to about 854k tokens (user-reported 85% of the window)

Latest R051: two established sessions; 87k → 346k parent input/cache tokens and later screenshot of 9% context remaining/compaction. Large actual instruction/result payloads profiled in characters; per-read token/savings attribution unproved. Major historical classification retained; D094 pending/D013 implementation retained, Fix unselected. [Evidence](workflow-findings/reviews/R051.md).

- Category/status: user-reported issue with observed growth; first R005/latest R051, two established sessions D/C10 (older B02 supplement uncounted). Observation confidence High for the token growth, Medium for the 85% figure (the window size is not in the transcript; 854k is 85% of a 1M window); cause confidence **Unknown**; recommendation confidence Low–Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-025.md).

### WF-026 — Default full delivery can omit a local reversal and publish a different tree

- Category/status: current helper defect, reproduced in a disposable repository

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-026.md).

### WF-027 — Delivery preparation edited .gitignore after package validation

- Category/status: defect; historical and current by static inspection. First/last R006, one session E. Expected preparation to preserve the reviewed tree and allow the exact approved plan to execute. Instead preparation added an artifact-ignore rule to product worktrees whose actual workflow artifacts lived elsewhere.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-027.md).

### WF-028 — Planned documentation edits could not refresh impact evidence in Execute

- Category/status: defect in lifecycle integration, plus an observed workaround; historical and current by static inspection. First/last R006, one session E. A plan-authorized documentation step changed files also pinned as dependency evidence. Fresh evidence was required but the phase prohibited obtaining it.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-028.md).

### WF-030 — Semantic plan gaps survived existing self-review and fix planning

- Category/status: adherence gap; historical, current instructions already cover core checks. First/last R006, one session E. Expected design-critical assumptions, real UI entry paths, preserved behavior and legacy-data handling to be reconciled before accepting the plan.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-030.md).

### WF-039 — Localized discoveries triggered costly replanning and broad revalidation

Latest supplement: R040 B06 (2026-12-07), six unchanged implementation steps re-verified after revised-spec approval; user reports >5h versus <30m plain-Claude comparison and about $48 estimate. Two established F/H sessions plus uncounted B06 supplement. D061 remains complete, broader reuse unselected, Medium–High remedy risk; baseline/avoidable active time unverified.

- Category/status: **user-reported issue with corroborating workflow friction**; historical session F, current broad invalidation mechanism statically inspected. First/last R007; one distinct session. Expected outcome, per the complaint: keep a small post-plan correction bounded so new understanding does not repeatedly reopen the whole process. Observed: a requirements clarification and copy-path correction returned the run through refinement, new plan, test preparation, Execute, a full gate and review; two later localized defects added another planning/preparation/Execute/gate/re-review cycle.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-039.md).

### WF-040 — Adding paths inside existing change repos reset the completed plan

- Category/status: observed workflow friction from coarse impact invalidation; historical session H and current mechanism by static inspection. First/last R009; one session. Expected a bounded fix to proceed through the existing amendment route when repository membership/classifications and required checks are unchanged, with affected permissions/evidence refreshed accurately. Observed a two-step fix amendment becoming a full replan and re-verification of ten completed steps.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-040.md).

### WF-044 — Reported typecheck failure lost its status and baseline uncertainty before approval

- Category/status: **Major adherence/assurance gap**, observed in session I under 5.17.2; first/last R010, one session. Existing instructions already require truthful compiler status and qualification preservation. This is separate from whether the ticket introduced a compilation defect or the unit-test gate passed.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-044.md).

## Minor findings

### WF-003 — Frontend cause was stated more definitively than the investigation supported

- Category/status: diagnostic wording gap; source-specific adherence, no reproduced runtime defect. First/last R001; one session, representative claims at 417 and 1082. Observation confidence High; cause confidence Unknown; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-003.md).

### WF-004 — Question options mixed scope decisions and the custom answer was rejected

- Category/status: observed refinement friction; question design and choice-only controller contract both visible. First/last R001; one rejected answer and one clarification round. Observation confidence High; cause confidence Medium for their combined contribution; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-004.md).

### WF-005 — Delegate-report path base was unclear at the call site

- Category/status: helper/caller contract ambiguity present at R001; clarified locally by D001. First/last R001; one failed call, then recovery. Observation confidence High; cause confidence High for path-base mismatch, not for which side should change; recommendation confidence High.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-005.md).

### WF-006 — Saved feedback narrative conflicted with its collection notes

- Category/status: report consistency/adherence gap. First/last R001; one saved inconsistency. Observation confidence High; cause confidence Unknown; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-006.md).

### WF-007 — Sanitization rejected generic workflow vocabulary

- Category/status: validator friction; current heuristic inspected, privacy-safe remedy not reproduced. First/last R001; one failed check and successful paraphrase. Observation confidence High; cause confidence High for the diagnostic/heuristic, recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-007.md).

### WF-010 — Run began on another ticket's feature branch without a question and was restarted

- Category/status: user-reported issue with observed startup friction; the observed behavior is contract-compliant. First/last R003; one session (B). Observation confidence High; cause confidence **Medium** (the user later reported the expectation below; the transcript itself never states why they restarted); recommendation confidence **Medium** (raised from Low by the user's input).

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-010.md).

### WF-011 — Delegate-flagged test compromise on a spec clause was accepted and two fix rounds followed

- Category/status: observed friction; independent review worked as designed. First/last R003; one session (B). Observation confidence High; cause confidence Medium; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-011.md).

### WF-012 — A one-line final-sync documentation edit consumed the last allowed review cycle

Latest selected mitigation: **D099**, read-only Final Sync and deferred documentation disclosure implemented locally; 48 affected checks and three strict validations pass. No controller/counter change or live adherence claim; prior decisions retained. [Details](workflow-findings/decisions/D099.md).

Latest supplement: R040 B06 (2026-12-07), two documentation edits triggered full 198-file target reassessment; 21 task paths read fully, 177 inherited paths skimmed. One established session B plus uncounted B06 supplement; Defer/D003 retained, High runtime remedy risk; no new verification.

- Category/status: observed design friction; compliant with the controller. First/last R003; one session (B). Observation confidence High; cause confidence High (controller reopens review when a frozen-target file changes); recommendation confidence Low.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-012.md).

### WF-013 — Handoff directory was resolved with the `miw-` prefix the helper requires none

- Category/status: helper/caller friction; one retry. First/last R003; one session (B). Observation confidence High; cause confidence Unknown; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-013.md).

### WF-014 — Plan approval did not call out risks left above Low after mitigation (user-suggested)

- Category/status: user-reported improvement suggestion with partial transcript support; not a confirmed defect. First/last R003; one session (B). Observation confidence Medium; cause confidence Unknown; recommendation confidence Low–Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-014.md).

### WF-015 — Planning-activity hook denied same-turn narration and forced repeated narration and Stop-hook rounds

Latest supplement: R044 reports further denials/Stop recovery and combined-call errors without hook-time append evidence. Six-session lower bound and D008/D046 retained; runtime remedy Medium risk and unselected. [Evidence](workflow-findings/reviews/R044.md).

- Category/status: observed friction; current by static inspection (`skills/implement/scripts/planning-activity.mjs:40` retains the message). First/last R004; one session (C); other sessions unknown. Observation confidence High; cause confidence Unknown; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-015.md).

### WF-016 — Plan file lists missed files the tests and steps needed, requiring repeated amendments

- Category/status: observed friction; the controller and stop-and-ask safeguards worked. First/last R004; one session (C). Observation confidence High; cause confidence Unknown; recommendation confidence Low–Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-016.md).

### WF-017 — Regression and verification helper input shapes were learned by reading helper source

- Category/status: helper/caller friction; first/last R004; one session (C). Observation confidence High; cause confidence Medium (call-site documentation unverified); recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-017.md).

### WF-018 — Parallel delegates wrote the same evidence filename

- Category/status: observed friction; first/last R004; one session (C). Observation confidence High; cause confidence Unknown (delegate prompts not inspected); recommendation confidence Low–Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-018.md).

### WF-020 — Delivery plan offered no path subset, so a subset was delivered with raw git and gh

- Category/status: observed friction; user-directed and disclosed. First/last R005; one session (D). Observation confidence High; cause confidence Medium (no subset option is offered in the question); recommendation confidence Low–Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-020.md).

### WF-023 — `verification.mjs check --state` exited 13 with an unsettled top-level await

- Category/status: helper failure, cause unknown. First/last R005; one session (D). Observation confidence High; cause confidence **Unknown**; recommendation confidence Low.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-023.md).

### WF-024 — Branch-pause message gave no path to restore the branch

- Category/status: observed friction; one occurrence. First/last R005; one session (D). Observation confidence High; recommendation confidence Low.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-024.md).

### WF-008 — Approval narration paraphrased the proposed PR body

- R037 current boundary: 3 live sessions J/K/X plus one synthetic case. X loaded verbatim guidance, displayed a typo, and corrected it before approval. D002 implemented guidance retained; renewed investigation Undecided, Low guidance / Unknown enforcement risk.

- First seen R002/S002, one synthetic approval case. Observation confidence High:

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-008.md).

### WF-029 — Assessment and package used different repository names for identical snapshots

- Category/status: defect; historical and current by static inspection. First/last R006, one session E. Assessment should bind to the same saved repository identities as packaging.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-029.md).

### WF-031 — Planned API and integration tests were ineligible for preparation

- Category/status: observed friction with a supported-location gap; historical/current. First/last R006, one session E. Planned automated coverage should have a permitted preparation destination; declaring it in the plan did not establish eligibility.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-031.md).

### WF-032 — Prepared virtual mocks became order-dependent after implementation

- Category/status: observed test-preparation friction; historical, general remedy unestablished. First/last R006, one session E. Tests prepared for new modules should remain valid when those modules exist.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-032.md).

### WF-033 — Prepared tests for later steps prevented real-tree verification

- Category/status: adherence gap with sequencing friction; historical evidence, bounded prevention implemented 2026-12-04. First/last R006, one session E. A minimal Maven reproduction and isolation control pass; planning/review guidance now checks all-prepared-test feasibility. Live-model prevention remains unverified; residual risk Medium. Historical counts and evidence qualifications are unchanged.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-033.md).

### WF-034 — Final approval excluded live assessment delegates from permitted waits

- Category/status: defect in wait integration; historical/current by static inspection. First/last R006, one session E. A genuinely running assessment delegate should permit yielding without falsely completing the workflow.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-034.md).

### WF-035 — Readiness dependency link was classified as premature implementation

- Category/status: observed friction; historical/current mechanism inspected, supported remedy uncertain. First/last R006, one session E. Readiness is authorized to establish test tooling, while product edits remain protected.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-035.md).

### WF-036 — Approved commit prose failed the repository's line-length rule

- Category/status: observed delivery friction; historical. First/last R006, one session E. Local publication drafts should fit inspected repository conventions before exact-text approval.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-036.md).

### WF-037 — Later Execute phases ran inline without a new mode decision

- Category/status: adherence gap; observed sessions F and G, current instructions already require mode resolution and per-step dispatch. First R007, last R008; two distinct sessions. Expected a new plan version to resolve its execution mode through the controller, and an existing chosen mode to govern amended steps. Observed initial user selection of Subagent-Driven (M1664–1666), its controller event (M1670), and ten fresh step workers. After spec revision, v3 ran in the parent; the later two production fixes also ran there (M3545–3658, M4443–4534). The only later agents were clause mapping, independent reviews, fix planning and test preparation (M3601, M4228, M4292, M4349, M4779), not per-step executors. The saved execute-report Write explicitly describes inline mode (M4734). No later mode question or execution-mode event appears among the canonical calls.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-037.md).

### WF-038 — Later execution timing was almost entirely unclassified

- Category/status: observed reporting friction with an adherence gap; historical session F, current fallback inspected. First/last R007; one session. Expected meaningful phase-category estimates from existing activity checkpoints, while unknown intervals remain visibly unknown. H114 shows **93m28s total, 91m45s unclassified**; H137 shows **107m46s total, 107m10s unclassified**, despite documented gate and supplemental-test runs. These figures are elapsed estimates, not CPU/model time.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-038.md).

### WF-041 — Gate cancellation recovery promised an unverified route and overstated the restriction

- Category/status: observed recovery/presentation friction; historical session H; complete supported recovery remains untested. First/last R009; one session. Expected cancellation to stop the active command and accurately explain supported continuation choices without fabricating a passing gate. The command was stopped, but M2981 announced a no-result route to Review before validating compatibility with the saved automated impact checks.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-041.md).

### WF-042 — Private artifact and source roots caused helper path retries

- Category/status: **Minor caller/contract friction**, current by source inspection; session I only, first/last R010. A source worktree and private artifact root are different directories. Expected valid calls to use each helper's documented base; observed two incorrectly based relative paths and successful absolute-path repair.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-042.md).

### WF-043 — Draft Markdown backticks executed inside an unquoted shell heredoc

- Category/status: **Minor draft-authoring mistake**, session I only, first/last R010; current final-package step delegates JSON writing to the agent. Expected prose to be literal data. M1801 embeds Markdown backticks, including a test command, inside an unquoted Python heredoc. Shell expansion occurs before Python JSON serialization; M1810 shows attempted execution of source paths/terms plus test-run output and then a built package with altered draft text.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-043.md).

### WF-045 — Developer-reported excessive tests for a small Lightweight change

- Category/status: **user-reported issue, Minor**; historical session J only, first/last R011. Observation confidence High for the report and diff size; **Medium** for avoidable excess; cause confidence Medium; recommendation confidence Medium. No production failure or independently audited redundant-case count is claimed.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-045.md).

### WF-046 — Refinement question preceded reading the comments that addressed it

- Category/status: **adherence gap, Minor**; historical J, first/last R011; current adherence unverified. Observation/cause confidence High; recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-046.md).

### WF-047 — Activity argument retries were misdiagnosed as a path problem

- Category/status: **observed friction, Minor**; J, first/last R011, repeated within one session. Observation/cause confidence High for positional rejection; recommendation confidence Medium. Current parser retains positional prefix by static inspection; no reproduction run.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-047.md).

### WF-048 — Final sync maintenance refresh hit a workspace snapshot guard

- Category/status: **Minor controller defect reproduced in D084** (2026-12-04); historical J/P/S, three sessions. Observation/cause High for the controlled maintenance-refresh/snapshot rejection; remedy confidence Medium, shared-guard fix risk High. Investigation complete; Fix unselected.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-048.md).

### WF-049 — Known documentation discoveries were applied after the first review

Latest selected mitigation: **D099**, read-only Final Sync and deferred documentation disclosure implemented locally; 48 affected checks and three strict validations pass. No controller/counter change or live adherence claim; prior decisions retained. [Details](workflow-findings/decisions/D099.md).

Latest R051: four confirmed sessions J/S/AA/C10; discoverable documentation omissions still caused another review on captured 5.29.0. Existing local ordering fix retained; residual adherence investigation candidate, no new Fix selected. Low investigation / Low–Medium guidance risk. [Evidence](workflow-findings/reviews/R051.md).

- Category/status: **adherence gap, Minor**; first R011/latest R051, four confirmed sessions J/S/AA/C10; P remains qualified. Observation confidence High; cause confidence Medium (preparation happened but missed known facts); recommendation confidence Medium.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-049.md).

### WF-050 — Fixed migration version collided with a second source location

- Category/status: **observed friction, Minor**, historical K, first/last R012; currently no explicit namespace-specific check in inspected Lightweight dispatch guidance. Observation confidence High for collision/recovery; cause Medium; recommendation Medium. Expected: a chosen unique migration version covers every location the migration runner loads. M317–320 lists versions from one source directory; M511 fixes the next version before delegation. The delegate reports no existing match (M529); first review identifies a Java migration holding it (M647), and the parent's actual listings corroborate it (M661/M678). The fix and second reviewer report one new unused version across both directories and an unchanged body (M759/M824). Child check internals remain unavailable.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-050.md).

### WF-051 — Missing delivery CLI was discovered after exact-plan approval

- Category/status: **defect in prerequisite disclosure timing, Minor**, historical K and present by static inspection; first/last R012. Observation confidence High; cause High for CLI timing, Unknown for reported hook compatibility; recommendation High for bounded disclosure. Expected: known necessary delivery tooling is checked before asking approval to perform delivery. Observed: prepare succeeds (M1307); exact-plan approval M1327 precedes missing-CLI failure M1342. Inspection M1355 shows no commit/push, failed journal and empty repository progress. The parent reports manual options and stops (M1360). Later Git state shows an externally created commit, not successful helper recovery.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-051.md).

### WF-052 — Developer reported an hour in the wrong repository

- Category/status: **user-reported issue, Minor**, earlier attempt reported with K, first/last R012. Report observation confidence High; underlying duration/sequence Low (not independently corroborated); cause Low; recommendation Medium. U7–11 says an ordinary chat suggested a backend repository, workflow steps there consumed about an hour before identifying a migration task, and switching repositories resolved the problem. Expected: users uncertain about ownership can discover it before investing in refinement/implementation. M6 already begins in the migration repository; the earlier routing conversation/attempt is absent. Do not attribute the initial suggestion to this workflow or count another distinct session.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-052.md).

### WF-054 — Preparation-only coverage status confused the user after tests passed

- Category/status: **observed friction, Minor**, historical L with current presentation mechanism inspected; first/last R013, one distinct session. Expected phase-specific evidence to make clear what did and did not run. The new component's negative case is planned as Regression, cannot import before implementation, and retains `not-run` under the explicitly titled **Pre-change baseline / preparation** column even after later passing execution. The human asks why one test is pending, whether it is regression, and when it should run (M1588, queued human-origin prompt). This is evidence of confusion, not an unexecuted final gate.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-054.md).

### WF-055 — Shell portability errors caused recovered worker retries

Latest R052: eight-session lower bound, first R013/latest R052. Recovered macOS editing retries repeated. D079 complete and Fix unselected. Bounded examples Low, broader tooling Unknown. [Evidence](workflow-findings/reviews/R052.md).

- Category/status: **observed friction, Minor**, historical L; first/last R013, one session with multiple manifestations. Expected commands to match the evidenced shell/platform and use available editing tools. Test worker C1:42/C1:61 fails on unquoted wildcard arguments under zsh; its C1:82 uses incompatible `sed -i`, then C1:86–96 switches to Edit and refreshes preparation evidence. Reviewer C5:81/C5:82 encounters the same in-place edit incompatibility while repairing its JSON field and recovers using structured Node JSON editing at C5:84. These are caller errors, not test failures or proof of a workflow parser bug.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-055.md).

### WF-056 — Dashboard remained Paused while post-answer spec review ran

- Category/status: **observed friction, Minor**, historical M, first/last R014, one session. Expected the existing status section to identify what currently owns progress. The user had already chosen TDD at M382, but the coordinator held that approval unresolved while running the integrated spec review (M386/M412). At M417 the user asked whether HTML was updated because it said Paused; M430 explained the answer had not yet been recorded. Review returned CLEAN and mode/approval were saved before planning (M434–476). One clarification turn; no lost approval or improper advance established.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-056.md).

### WF-057 — Repository skill loading selected the source checkout during worktree review

Latest R052 records four established sessions. The reviewer loaded original-checkout project skills and examined worktree edits separately. D077 selection retained and D080 plan revision pending. Medium guidance risk. [Evidence](workflow-findings/reviews/R052.md).

- Category/status: **observed friction, Minor**, historical M, first/last R014, one session with repeated source-checkout resolution. Expected mandatory repository guidance to correspond to the approved isolated checkout. C5:18/C6:18 and C7:30/34 invoke repository skills; their emitted base paths identify the original checkout rather than the isolated worktree. C7:43 compares hashes and observes differences for both relevant skill files; C7:42 and later inspection read the isolated copies. C7:89 discloses matching worktree guidance and the loader mismatch in the CLEAN review handback. This corroborates F3 without inspecting the application checkout in this review.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-057.md).

### WF-058 — Pending output key confusion produced a failed approval and false empty-state claim

- R037 current boundary: 2 sessions M/X. X repeats apply/inspect key confusion with successful saved-state recovery; no false-empty claim or failed resolution in X. Existing Low-risk examples candidate and Undecided decision retained.

- Category/status: **caller adherence gap / contract friction, Minor**, historical M with current output shapes inspected, first/last R014, one session. Expected a successful inspect lookup before resolution and no empty-state claim on parse failure. Apply output at M891 supplies `pending`; the M909 script assumes the same key from inspect. M911 shows `KeyError: pending`, a dependent resolution rejected for a missing current ID, and downstream JSON parse noise. M916 incorrectly says no pending request remains. Inspect at M917/M919 finds the saved approval in `fields.pending_inputs`; M931 retracts the claim and M932/M934 correctly resolves it.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-058.md).

### WF-059 — Enabled cost CLI exited 13 with an unsettled module import

- Category/status: **defect, Minor**, current by local reproduction at `ccfacde`, first/last R015. One reported live episode linked by the maintainer to session M; local reproduction is separate verification, not a second live session. Expected the documented enabled CLI to return structured cost/skip/unavailable status. The forwarded agent report says two CLI attempts exit 13 with unsettled top-level await and no output; direct function invocation returns the intentional delivery-already-offered skip. Those live observations are reported, not independently observed in the original host.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-059.md).

### WF-060 — Assessment delegate temporarily wrote inside the reviewed source tree

- Category/status: **adherence gap, Minor**, historical N; first/last R016; one session. Expected the informational assessment to keep temporary material outside delivery source, as explicitly required by C4:1. Observed C4:52 copies a merge-base file from scratch into the application source directory; paired result C4:53 has no copy error, though the command masks copy failure. C4:56 removes that temporary path; C4:57 shows only seven expected paths, and C4:84 acknowledges the copy/removal. This corroborates report F2 beyond the delegate claim; no independent observation of the transient file's bytes is available.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-060.md).

### WF-061 — Bare spec logical name failed the ticket-bound handoff check

- Category/status: **adherence gap, Minor**, historical N; first/last R016; one session. Expected the logical spec filename to include the ticket/slug before passing it to the artifact resolver, per captured refinement Phase 6 and current `skills/close-the-gaps/SKILL.md:276`. M399 instead resolves bare `spec.md`, and M427 onward saves the spec at that returned name. M441/M443 handoff validation rejects the filename as not matching gaps and ticket; M447–M452 resolve the correct ticket-prefixed name, rename the file and update the handoff. The successful approval/routing at M471–M499 follows recovery. Report F3 describes this same event.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-061.md).

### WF-062 — Refinement questions were shown without saving the dashboard wait

- Category/status: **adherence gap, Minor**, historical N, first/last R017; one session, shared with R016. The session user reports that the session felt okay overall, but once during refinement it awaited their answers while the HTML lacked the yellow waiting box. This is evidence of the user's experience; the rendered page at that moment is unavailable.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-062.md).

### WF-063 — Preparation artifact tile said not created after a zero-step fix round

Latest supplement: R044 reports another absent preparation tile despite saved audit links. Existing O lower bound retained; historical navigation candidate Medium risk, Undecided. No C04 state/rendering independently inspected. [Evidence](workflow-findings/reviews/R044.md).

- Category/severity/status: **observed friction, Minor**; historical O, current mechanism statically present. First/last R020; one distinct session. Expected artifact navigation to distinguish evidence never created from prior evidence invalidated for current execution. Dashboard source line 248 instead says **Not yet created** for Test Preparation while State audit rows 13–14 retain the initial preparation report/handoff. State source lines 59–60 both read `none`. Execution line 18 reports a repaired test helper and preparation re-recorded during Execute; that second preparation file is not supplied, so neither its bytes nor current validity are verified.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-063.md).

### WF-065 — Developer reported repeated approval interruptions during parallel work

Latest supplement: R040 B01 (2026-12-07), positive early refinement and reported later-question burden with mixed scope/checkpoint/external-access evidence. One established O-session lower bound plus uncounted B01 supplement; D052 remains complete, no new investigation/Fix selected, policy remedy risk Unknown. [Evidence and limits](workflow-findings/reviews/R040.md#b01-user-feedback-supplement--2026-12-07).

- Category/severity/status: **user-reported issue, Minor**; historical O, first/last R021, one distinct session. Expected: once relevant authority is established, work continues until a meaningful unresolved question or required approval, with understandable pending requests. Reported: while the workflow ran, the developer worked on another ticket in another repository; on returning they repeatedly found it stopped awaiting approval, sometimes apparently only to read or update a file (R021 verbal statement, third paragraph). This adds practical pacing/context-switching cost to WF-064; it is the same ticket feedback, not an additional session.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-065.md).

### WF-066 — Controller results were truncated or projected before continuing

Latest evidence: R046 (2026-12-08), package-check projections; final completion projection dispatched without captured result. Saved qualifications retained; no wrong transition proved. Six-session lower bound and D088 validation retained, broader adherence unproven; further changes Deferred under D091. [Supplement](workflow-findings/findings/WF-066.md#r046-supplemental-evidence--2026-12-08).

- Current boundary: six-session historical lower bound; R040 B02 directly corroborates one hidden completion error, without another counted session. D078/D085 investigations and D088 bounded implementation/three focused model cases complete; R046 adds caller-projection evidence without establishing another distinct session or wrong transition. Low–Medium guidance/evaluation risk; broader runtime remedy Unknown and unselected.

- **Category/status:** adherence gap, **Minor**, historical P; first/last R022, one session with repeated manifestations. The captured controller/finalization contracts require complete helper responses; current feedback guidance provides bounded supported `--compact` forms. M228 truncates controller inspection with byte limits; M347/M365/M424 project apply results into selected fields; M830 projects pending approval output; M848 projects terminal resolution; M862 truncates even compact feedback inspection. Some later full reads recover context (including M895). This is caller behavior, not proof of missing helper fields.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-066.md).

### WF-067 — Blocked test preparation required an amended plan and fresh run

- **Category/status:** observed friction, **Minor**, historical O; first/last R023, one session containing two related runs. Expected coverage/design blockers to have an understandable supported recovery that preserves evidence and authority. Observed first preparation blocked on new-symbol compilation, test declarations and fixture semantics (M2020/M2035/M2063). User chose replan, then explicitly selected stop/amend/new run (M2214). A blocked handoff stopped at Write Tests (M2229); amended-plan reviews followed (M2405–M2544). Resume again searched for a route (M2627–M2747); old files were archived and a fresh run initialized (M2782–M2803), with readiness/plan approval/compaction revisited. The amended plan was renamed to the new run's canonical version-1 path after rejection (M2969–M2998). Recovery retained earlier evidence; no lost files or unauthorized restart established.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-067.md).

### WF-068 — New-helper tests were defended as pre-change regression coverage

- **Category/impact/status:** adherence gap, **Minor**, historical Q; first/last R027, **1 distinct session**. Regression evidence should exercise existing interfaces on the pre-change code. The accepted plan instead placed three regression scenarios behind future modules. No product defect is attributed to the label.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-068.md).

### WF-069 — Reviewer dispatch used a fabricated path before allocation returned

- **Category/impact/status:** adherence gap, **Minor**, historical Q; first/last R027, **1 distinct session**. Allocated output paths must be taken from the returned reservation before dispatch. Existing allocation prevents filename collisions only when callers use it.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-069.md).

### WF-070 — Controller transitions waited minutes with uncertain cause

- **Category/impact/status:** observed friction, **Minor**, historical Q; first/last R027, **1 distinct session**, multiple waits. User needed an explanation for time spent after code/review were ready. Waiting alone is not a workflow defect, and normal state/snapshot safeguards remain useful.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-070.md).

### WF-072 — Lightweight worker explicitly skipped two supplied reference guides

- **Category / impact / status:** observed process/assurance gap, **Minor**, historical R; first/last R030, **one session**. Parent dispatch and child C2:1 identify context-discovery and compilation-evidence as guidance. C2:70 writes a report explicitly saying neither was opened; the captured child calls corroborate no reads of those guides. Main M501 reads that report, then M517 accepts the handback and proceeds to the implementation handoff/review without requesting reassessment of the skipped guidance.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-072.md).

### WF-073 — Dashboard outcome retained a list marker and cut a word

- **Category / impact / status:** presentation defect, **Minor**, historical R and current mechanism by static inspection; first/last R030, **one session**. Completion guidance expects one short outcome sentence. Main M918's numbered dashboard packet, original HTML line 215, shows Changed beginning with a literal list marker and Outcome label and ending mid-word with an ellipsis. C2:70's report Summary starts with a bulleted bold Outcome label and a long paragraph. This supports the plain-text source issue; no browser rendering was inspected.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-073.md).

### WF-074 — Delegate used a scripted source edit despite a file-tool instruction

- **Category/status:** adherence gap, **Minor**, historical S; first/last R032, **1 distinct session**. Expected file writes through Write/Edit under the explicit parent dispatch M6723 (also child C4:1). Observed C4:92 invokes a multi-line Python heredoc that rewrites an application source file; paired C4:93 succeeds and C4:96 inspects its diff. This corroborates the implementation report's admission independently of its prose. The report's additional claim about a stray edit during the fix is not used to inflate occurrences: C4:260 already shows a no-op edit against an empty target in the initial implementation child. No source content or private paths retained here.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-074.md).

### WF-075 — Spec correction left a sibling timing clause inconsistent

Latest recurrence R048: analogous stale proposed wording after settled LLD choice, caught and fixed before acceptance. Two distinct sessions S/C07; existing Investigate/Undecided and Medium behavioral risk retained. [Evidence](workflow-findings/findings/WF-075.md#r048-recurrence--2026-12-10).

- **Category/status:** observed refinement friction / adherence gap, **Minor**, historical S; first/last R032, **1 distinct session**. Bounded artifact review already checks related observable outcomes and correction consequences. M6408 finds missing measurable freshness and same-name disambiguation. M6417–6422 adds a 20-second bound and other corrections but leaves the reload scenario promising the new label without a time precondition. M6476's confirmation review flags that inconsistency; M6485 adds the missing elapsed-time condition and M6486 completes a no-name audit scenario. This is a correction-consistency gap, not a missing numeric-bound feature or evidence that a reviewer should invent implementation requirements.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-075.md).

### WF-076 — Stage prose permits concurrency that slice suitability excludes

- **Category / impact / status:** presentation defect, **Minor**; first/last R033, **one distinct session T**. Historical package and current renderer mechanism established by static inspection. Expected dependency stages and explicit concurrency assessments to agree. Package overview `miw-slicing-summary.md:62–63` says both stage members and then all three second-stage slices “May proceed together after their hard prerequisites.” Yet lines 73–80 classify S-3 as sequential because it shares the write path/report contract, and propose only S-4/S-5 as the second parallel group. S-3's own file lines 28–30 repeats that sequential restriction. State `graph.stages`, `slices[id=S-3].parallel`, and `parallel_groups` corroborate the mismatch.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-076.md).

### WF-077 — Phase blockers duplicate existing slice open questions

- **Category / impact / status:** observed output friction, **Minor**; first/last R033, **one distinct session T**, repeated within that package. Expected one clear representation of each unresolved question in each slice while preserving its identity and source. `miw-S-2-entitlement-setup.md:28–31` states two questions in prose, then repeats both with OI-5/OI-6 prefixes; S-3 lines 25–26 and S-4 lines 22–23 repeat the same decision in prose and OI-4 form; S-5 lines 18–23 repeats three questions as prose then OI-1/OI-2/OI-3. Overview lines 100–113 repeats these pairs again with slice prefixes. Cross-slice references to a shared blocker are legitimate; redundant formulations within the same slice are the finding.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-077.md).

### WF-078 — Confirmed overlap rule differs from target design without reconciliation

- **Category / impact / status:** requirement/design adherence gap, **Minor**, historical artifact continuity; first/last R033, **one distinct session T**. Expected a design conflict with a confirmed product requirement to return to shaping before dependent design, or retain a clearly conditional proposal. `architect-the-epic/SKILL.md` already states this rule; adding the same rule is not the proposed remedy.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-078.md).

### WF-079 — Completed dashboard extracted a superseded unverified outcome

- **Category / impact / status:** presentation defect, **Minor**; first/last R034, **1 distinct session U**. Historical HTML-source mismatch corroborated; current extraction mechanism remains by static inspection. Expected the completed dashboard to reflect current outcome and retain honest verification qualifications. Main M1028/M1031 adds a parent status note above the implementation report's Summary, superseding the delegate's credential-blocked status; later parent checks and package retain branch-only/static-review limits. M1700 shows the completed HTML Changed row still saying “Outcome: PARTIAL” and tests “have NOT been compiled or run.” The saved report and approved package describe later passing parent checks. Feedback F2 is corroboration of this same event, not another session.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-079.md).

### WF-080 — Pending-question validation excludes the Lightweight phase

- **Category / impact / status:** helper contract defect, **Minor**; first/last R034, **1 distinct session U**, historical and current source mismatch. `references/controller.md:127` requires the saved pending-input lifecycle for every blocking question after state creation. Main M845–853 builds/applies a credential-choice pending request in phase `lightweight`; paired M861 rejects it: “Invalid pending input identity, kind or phase.” M865–872 inspects the captured allowed-phase set, which omits `lightweight`. M877 asks directly, M885 receives explicit authorization, and the parent records the decision and proceeds. The question was not durably pending; no normal dashboard waiting card was established for that interval. Exact rendered appearance and whether the user noticed are unknown.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-080.md).

### WF-081 — Tentative observations lost qualification in saved context

- **Category / impact / status:** adherence gap, **Minor**, historical session V; first/last R035, **1 distinct session**. Expected uncertainty to survive transfer into reusable Context discoveries under existing final-sync reconciliation instructions. M1297's embedded implementation report, source line 41, introduces four observations as “Possible production observations (not fixed).” C1:329 returns them; parent handoff M843 drops the group-level qualifier from two observations about migration behavior and exception wrapping. M1297's state source lines 91–95 retains these as plain statements. Review C2:82 and embedded review source line 29 discuss only the other two production observations. M981 applies sync-complete without a context correction; M983 accepts it.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-081.md).

### WF-082 — Final approval understated the coverage margin

- **Category / impact / status:** quantitative wording defect, **Minor**, historical V; first/last R035, **1 distinct session**. Expected approval wording to derive the percentage-point margin from the same coverage and threshold it presents. M814 reports **8,144/10,210 lines, 79.76%**. M1178 says this clears **75%** by “about 2 points,” while correctly reporting roughly **486 lines** of margin. The point difference is about **4.76**, not two. M1297's embedded review, source line 19, already has the two-point wording; C2:82 reports the line margin. These are manifestations within one session.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-082.md).

### WF-053 — Developer reported earlier artifact-folder deletion

User-reported earlier artifact deletion; underlying event uncorroborated. Investigation recommended, no remedy selected. [Evidence and qualifications](workflow-findings/findings/WF-053.md).

[Evidence and qualifications](workflow-findings/findings/WF-053.md).

### WF-083 — Supplied feedback bundle lacks the completed-run transcript

- Observed evidence-handoff gap, **Minor**, first/last R036; one supplied handoff W with unknown earlier/completed-session continuity. The report describes a completed run beginning after the archived main transcript ends at a rejected planning question. Byte hashes match, but the actual implementation/review/cost/delivery conversation is absent. Observation High, cause Unknown; investigate source selection/disclosure, Low investigation / Medium eventual fix risk; Undecided.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-083.md).

### WF-084 — Workspace orientation setup was not explained at repository selection

- User-reported usability suggestion, **Minor**, first/last R036; one reported W startup experience. Root orientation is absent in the supplied earlier start, but that prompt explicitly offers Both as one workspace. Preserve the conflict and unknown later UI; optional setup guidance is a candidate, not a proven multi-repo prohibition or new prerequisite. Low wording risk, routing unassessed; Undecided.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-084.md).

### WF-085 — Developer reported unavailable cost details without a saved cost file

- User-reported issue, **Minor**, first/last source R036; one reported episode W. **D068 investigation complete:** 5.19.3 contains the earlier cost fix; supplied archive reproducibly yields zero attributable requests, while generated HTML needs a saved snapshot to show Unavailable. Prefix/stale-file/pre-save-error probes distinguish possible missing-file explanations; original live cause remains unconfirmed. 110 existing tests and nine probes passed, no runtime fix. Investigation Low / eventual fix Unknown; Fix unselected. [Investigation](workflow-findings/decisions/D068.md).

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-085.md).

### WF-086 — Delivery helper has no explicit option to create a draft pull request

- User-reported capability gap corroborated before fix, **Minor**, first/last R036; one request W. Actual later exchange/provider state remains unavailable. **D069: Fix selected, implemented and verified locally** — explicit Draft / Ready choice in delivery questions, approval-bound provider creation and recovery; historical plans preserved. Medium fix risk; not released/live-tested.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-086.md).

### WF-087 — Developer abandoned TDD because of reported time and credit burden

- User-reported issue, **Minor**, first/last R037; one X task experience, earlier attempt identity unknown. User reports stopping unfinished TDD after about 30 minutes because of time/credits, then receiving code through Lightweight. Earlier TDD transcript/cost breakdown absent; later completion approved, delivery blocked. Observation High for report, cause Unknown; Investigate stage attribution, Low investigation / Unknown eventual remedy risk. Undecided; no implementation.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-087.md).

### WF-088 — Documentation handoff described deferred rows as corrected

- Adherence/observed friction, **Minor**, first/last R037; one X session. Audit announces strategy-row corrections; reviewer reports unchanged deferred rows despite the earlier dispatch description. Original sync/dispatch absent; accepted deferral and eventual disclosure preserved. Observation High for retained evidence/Medium for absent exact dispatch, cause Unknown; investigate existing reconciliation adherence, Low investigation / Medium guidance risk. Undecided; no implementation.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-088.md).

## Recent findings — R038

### WF-089 — Credential literals entered local artifacts despite a never-write rule

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-089.md).

### WF-090 — Readiness was paused against an explicit Continue answer

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-090.md).

### WF-091 — Final acceptance totals diverged across retained evidence

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-091.md).

### WF-092 — Epic resume discovery used only the legacy state filename

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-092.md).

### WF-093 — Scripted automated scenarios could not enter test preparation

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-093.md).

### WF-094 — Reserved implementation report failed canonical handoff naming

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-094.md).

### WF-095 — Execution corrections omitted required diagnosis checkpoints

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-095.md).

### WF-096 — Announced next work did not start until the user prompted

Current impact, recurrence and decision are in the summary table above. [Evidence and qualifications](workflow-findings/findings/WF-096.md).

## R038 evidence qualifications

WF-089–096 first/last review: R038, 2026-12-01. Historical evidence; current persistence unverified except WF-092’s statically retained discovery example. Observation confidence ranges Medium–High to High; causes and remedy confidence are qualified in each linked detail. Candidate remedies, risk, Undecided decisions and no-delivery status appear in the summary table above; all proposed verification remains untested.

WF-004/015/029/030/042/049/081 receive qualified supplemental evidence in R038. Their existing distinct-session counts, decisions, fix risks and delivery qualifications are retained because earlier anonymous-session overlap is not fully resolved. [Combined source review and limits](workflow-findings/reviews/R038.md).

## Recent findings — R039

Five historical Minor findings, first/last R039 (2026-12-02); one session each, current live persistence unverified. Observation/cause/remedy confidence and compatibility risks are separately qualified in the linked records; all candidate verification is untested.

### WF-097 — Execute report presented an unmeasured coverage milestone

[Evidence and qualifications](workflow-findings/findings/WF-097.md).
### WF-098 — Assessment rationale copied the control-flow count as a reflection count

[Evidence and qualifications](workflow-findings/findings/WF-098.md).
### WF-099 — Base drift blocked delivery with generic guidance requiring a new run

[Evidence and qualifications](workflow-findings/findings/WF-099.md).
### WF-100 — Worker restored shared stash by stack position despite explicit guidance

[Evidence and qualifications](workflow-findings/findings/WF-100.md).
### WF-101 — Clean test preparation left planned automated clauses unasserted

[Evidence and qualifications](workflow-findings/findings/WF-101.md).

WF-015/055/061/066 retain their existing distinct-session lower bounds and decisions; R039 is the latest supplemental evidence review. Repeated Minor consideration does not change severity or select a remedy.


### R039 Z01 user-feedback supplement

Five additional **Minor** findings, first/last R039 (2026-12-02), one existing Z01 session each. Current runtime persistence unverified; confidence, compatibility and reported-only limits are qualified in each detail. Investigation candidates only; decisions Undecided; all verification/rollback proposals untested.

### WF-102 — Delivery freshness and post-PR validation status were not surfaced

[Evidence and qualifications](workflow-findings/findings/WF-102.md).
### WF-103 — Coverage target verification depended on interpreted output and authored pass evidence

[Evidence and qualifications](workflow-findings/findings/WF-103.md).
### WF-104 — Coverage-test quality concerns remained advisory rather than enforced policy

[Evidence and qualifications](workflow-findings/findings/WF-104.md).
### WF-105 — Tests-only preparation was followed by repeated step execution work

[Evidence and qualifications](workflow-findings/findings/WF-105.md).
### WF-106 — Large test-map writing restriction led to an unusable package-level option

[Evidence and qualifications](workflow-findings/findings/WF-106.md).

[User perspective, corroboration and evidence limits](workflow-findings/reviews/R039.md#z01-user-feedback-supplement--2026-12-02). This supplements the existing review without another session or recurrence. Z02/Z03 and prior decisions are unchanged.

## Recent findings — R040

First/last R040 (2026-12-02), seven new historical findings: two Major, five Minor. Current persistence, confidence, remedy risk and verification/rollback are qualified in each detail. WF-107 now has a selected local guidance/fixture implementation with behavioral verification unrun; WF-108 now has the bounded D083 recovery fix selected for PR #131; the other five remain Undecided with no fixes delivered. Existing recurrence lower bounds and selected decisions are preserved for WF-033/042/066/093/105. Partial semantic coverage and report-attributed claims are disclosed in [R040](workflow-findings/reviews/R040.md).

### WF-107 — Autopilot reversed an owner decision before escalating the conflict

[Evidence and qualifications](workflow-findings/findings/WF-107.md).

### WF-108 — Superseded test recovery blocked a revised-spec plan handoff

[Evidence and qualifications](workflow-findings/findings/WF-108.md).

### WF-109 — Pre-execution plan correction could not reduce the saved step total

[Evidence and qualifications](workflow-findings/findings/WF-109.md).

### WF-110 — Plan notation triggered repeated path and scenario validation errors

[Evidence and qualifications](workflow-findings/findings/WF-110.md).

### WF-111 — A skipped environment decision was asked again before scope deferral

[Evidence and qualifications](workflow-findings/findings/WF-111.md).

### WF-112 — Documentation sync had to be repeated after base update

[Evidence and qualifications](workflow-findings/findings/WF-112.md).

### WF-113 — Final package approval was checkpointed after the answer

[Evidence and qualifications](workflow-findings/findings/WF-113.md).

## Recent findings — R042

WF-121–124: historical Minor findings, first/last R042 (2026-12-04), one C02 episode each, older overlap unknown. Observation/cause/remedy confidence and current static limits are separate in each linked detail. WF-121 has a completed investigation in D086 and a subsequently selected implementation in D087, with bounded deterministic evidence and draft PR #132; WF-122–124 remain Undecided with future remedy checks unperformed. WF-027's D057 delivery fix remains intact; R042 concerns retained ordinary authoring behavior. WF-055/105 counts and decisions remain unchanged; supplements do not establish additional distinct sessions.

## Recent findings — R044

Original report-only review added two Major and one Minor finding. Same-session transcript supplement corrects the early probe-review history, corroborates clause/wait friction and adds Minor WF-131 for cost attribution. Static current mechanism and selective coverage limits are qualified in the linked records. Prior decisions remain unchanged.

<a id="wf-128--an-ineffective-guard-reportedly-escaped-every-in-workflow-review"></a>
### WF-128 — Known probe limitation was not retained in downstream assurance

[Evidence and qualifications](workflow-findings/findings/WF-128.md).

### WF-129 — Testing scope hid an explicit must-pass completion clause until review

[Evidence and qualifications](workflow-findings/findings/WF-129.md).

### WF-130 — Checkout and wait messages required the user to clarify who acts next

[Evidence and qualifications](workflow-findings/findings/WF-130.md).

### WF-131 — Compaction cuts off subsequent implementation cost attribution

Minor defect, one C04 session, first/last R044. Saved $20.69 exactly matches pre-compaction parent/child usage; continuation through snapshot is about $55.36. Bounded attribution fix **selected and implemented locally**, **Medium risk**; 53/53 cost checks and actual archive reconciliation passed; unreleased, rollback unexecuted. [Evidence and risks](workflow-findings/findings/WF-131.md).

## Retained artifacts-only review — R045

The AA artifacts-only review formerly used R042/WF-121 on PR #133. It now uses **R045/WF-132** so the independently recorded C02 history remains R042/WF-121. Both source histories and their qualifications are retained; the rename adds no sessions or occurrences. AA's pre-fix recurrences remain included in WF-009/048/049/096, with related context only for WF-057. [Review and provenance](workflow-findings/reviews/R045.md).

### WF-132 — Run used a sixteen-day-old plugin version and re-hit an already fixed defect

[Evidence and qualifications](workflow-findings/findings/WF-132.md).

## Recent findings — R046

### WF-133 — Worktree approval referred to a preview not shared in chat

Minor adherence gap, one C05 episode, first/last R046 (2026-12-08). Short branch/start-point consent was real; full selection and clickable preview were not sent in ordinary chat before that question. Observation High, cause Unknown; Investigate candidate, Low investigation / Low–Medium guidance risk, runtime Unknown. D092 focused grader added to the existing startup evaluation; instructions unchanged. 35/35 local harness tests pass; live model evaluation and behavioral prevention unverified. Rollback unexecuted. [Evidence and qualifications](workflow-findings/findings/WF-133.md).

## Recent findings — R047

WF-134/135 are historical Minor findings; current static readiness mismatch retained, behavioral preview persistence unverified. First/last R047, one C06 session each. WF-096/077 gain distinct-session recurrences; prior decisions and risks preserved. Remaining advisory wording/dependency/reconciliation limits are retained in [R047](workflow-findings/reviews/R047.md), with no additional Major finding or silent scope change.

### WF-134 — Empty unconfirmed list blocks a ready epic

[Evidence, candidate and qualifications](workflow-findings/findings/WF-134.md).

### WF-135 — Slicing choice lacked the required chat preview

[Evidence, candidate and qualifications](workflow-findings/findings/WF-135.md).

## Recent findings — R048

Historical findings from [R048](workflow-findings/reviews/R048.md); evidence, investigation outcomes and limits remain in their authoritative records.

### WF-136 — Local Epic revisions repeat unchanged repository confirmation

[Evidence, candidate and qualifications](workflow-findings/findings/WF-136.md).

### WF-137 — Conflicting hard dependencies survive into the prepared backlog

[Evidence, candidate and qualifications](workflow-findings/findings/WF-137.md).

### WF-138 — Prepared documentation slice conflicts with same-commit maintenance

[Evidence, candidate and qualifications](workflow-findings/findings/WF-138.md).

## Recent findings — R049

### WF-139 — One verification-command correction encounters two replan charges

Major observed stop, one C08 episode, captured 5.21.3; exact historical failed invocation absent. Narrow command-only recovery selected and implemented locally with Medium risk; legacy two-event accounting retained. Deterministic checks passed; unreleased and native adherence unverified. [Evidence and safeguards](workflow-findings/findings/WF-139.md).

### WF-140 — A scoped validation declaration retained a whole-repository default

Minor readiness/planning gap, same C08 episode; original loaded guidance unknown. Low–Medium CI-boundary/runtime wording selected and implemented locally; strict checks passed, native adherence unverified. [Evidence and limits](workflow-findings/findings/WF-140.md).

WF-093 receives related preparation representation evidence with its existing recurrence lower bound and D094 decision unchanged. No restart success, code correctness or post-fix live persistence claimed.

## Review/source history

Latest [R053 — Lightweight repair escalation and version comparison](workflow-findings/reviews/R053.md). Prior [R052 — Lightweight completion and timing](workflow-findings/reviews/R052.md). Prior [R051 — Final Sync and context pressure](workflow-findings/reviews/R051.md), [R050 — Lightweight timing and recovered restart](workflow-findings/reviews/R050.md) and [R049 — required-check correction and replan stop](workflow-findings/reviews/R049.md). Prior: [R048 — iterative Epic preparation](workflow-findings/reviews/R048.md). Prior: [R047 — Epic preparation and recovered readiness blocker](workflow-findings/reviews/R047.md). Prior: [R046 — formal Lightweight recovery and preview presentation](workflow-findings/reviews/R046.md).

[Open index](workflow-findings/reviews/index.md). Retained parallel review: [R045 — artifacts-only outdated-installation run](workflow-findings/reviews/R045.md). Prior: [R044 — small TDD refactor feedback](workflow-findings/reviews/R044.md). Prior [R043 — successful-run timing and necessity](workflow-findings/reviews/R043.md). Prior [R042 — coverage and delivery recovery feedback](workflow-findings/reviews/R042.md). Prior [R041 — 5.19.6 live-session release review](workflow-findings/reviews/R041.md). Prior [R040 — Six-entry folder batch with bounded coverage](workflow-findings/reviews/R040.md). Prior [R039](workflow-findings/reviews/R039.md). Prior [R038](workflow-findings/reviews/R038.md) and [R037](workflow-findings/reviews/R037.md) retained.

## Maintainer decisions

Latest batch: [D094 — remaining 63 investigations](workflow-findings/decisions/D094.md), 2026-12-10. 49 bounded investigations complete, 14 evidence-limited/pending; Fix unselected, no source implementation.

Latest selected investigations: [D093 — five investigations completed](workflow-findings/decisions/D093.md), 2026-12-10. WF-096/039/075/077/135 Investigate complete, Fix unselected; no implementation plan or source fixes.

Latest selection: [D092 — WF-133 focused evaluation](workflow-findings/decisions/D092.md), 2026-12-08; focused grader subsequently added after explicit Proceed, skill instructions unchanged, live model evaluation unrun.

Latest explicit disposition: [D091 — WF-066 further changes Deferred](workflow-findings/decisions/D091.md), 2026-12-08; existing D088 fix/validation retained, with a consequential confirmed-patched-run revisit condition.

Latest explicit disposition: [D090 — WF-071 further enforcement Deferred](workflow-findings/decisions/D090.md), 2026-12-08; reliable pre-initialization invocation detection is the revisit condition.

[Open index](workflow-findings/decisions/index.md). Latest local fix: [D087 — WF-121](workflow-findings/decisions/D087.md), pushed in draft PR #132 as `9a5e005`, version 5.21.0; smoke pending. Earlier bounded fix: [D083 — WF-108](workflow-findings/decisions/D083.md), selected for PR #131. Latest investigations: [D086 — WF-121](workflow-findings/decisions/D086.md), [D084 — WF-048](workflow-findings/decisions/D084.md) and [D085 — WF-066](workflow-findings/decisions/D085.md), completed without a Fix selection. Prior investigation: [D081 — Five session-feedback items](workflow-findings/decisions/D081.md). Prior [D080 — WF-057 harness](workflow-findings/decisions/D080.md). Prior investigations: [D078 — WF-066](workflow-findings/decisions/D078.md), [D079 — WF-055](workflow-findings/decisions/D079.md). Selection: [D077 — N009 actions](workflow-findings/decisions/D077.md). Latest delivery: [D076 — Smoke and readiness](workflow-findings/decisions/D076.md); [D075 draft delivery](workflow-findings/decisions/D075.md); [D074 outcomes](workflow-findings/decisions/D074.md); [D070 selections](workflow-findings/decisions/D070.md) and [D071 plans](workflow-findings/decisions/D071.md) retained.

## R032 user-feedback supplement — 2026-12-03

Four new **Minor user-reported findings/suggestions**, not independently reproduced runtime defects. Existing S review updated without another source session. Original R032 outcome and evidence gaps remain; WF-064 gains reported artifact details without another counted occurrence. Observation, cause and remedy confidence are separate in each detail. D081 subsequently completes the selected investigations within available evidence; no Fix selected. Existing-mechanism checks passed; future-remedy verification and rollback remain untested.

### WF-114 — Dashboard subagent activity lacked a concrete task description

[Evidence and qualifications](workflow-findings/findings/WF-114.md).

Subsequent to D081, the maintainer selected the concrete-assignment wording fix and authorized implementation. Shared activity and review-dispatch guidance is patched locally; checkpoint/render probes and browser inspection passed. Live-agent adherence remains unverified; see the finding's implementation record for validation and limitations. Other D081 fix selections remain unchanged.

### WF-115 — Estimated cost appeared only after a user reminder

[Evidence and qualifications](workflow-findings/findings/WF-115.md).

### WF-116 — Recovery after context loss was not discoverable through continue

[Evidence and qualifications](workflow-findings/findings/WF-116.md).

### WF-117 — Context Check did not offer a workflow suitability choice

Latest supplement: R044 requests size-aware lighter review; captured Low complexity is distinct from Medium production risk. Existing count/D081 completion retained; entry/exit Medium risk, reduced-review lifecycle Medium–High, Fix unselected. [Evidence](workflow-findings/reviews/R044.md).

[Evidence and qualifications](workflow-findings/findings/WF-117.md).

## Recent findings — R041

### WF-118 — Unmet Verify condition advanced before an explicit exception

- Minor adherence/assurance gap; one session C01, first/last R041. Step completion preceded resolution of three additional type errors; later disclosure and package approval preserved informed acceptance. Investigate completion adherence; no fix selected or release blocker established.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-118.md).

### WF-119 — Generated map maintenance produced broad report churn

Latest supplement: R044 reports broad rebuild demand and a reverted 2,400-line serializer diff. Existing C01 lower bound retained; stable serialization Medium risk, rebuild-invalidation changes Medium–High, Undecided. [Evidence](workflow-findings/reviews/R044.md).

- Minor review friction; one session C01, first/last R041. Thirteen new tests accompanied broad generated-report changes; cause remains unknown and incorrect output is not established. Investigate generator stability versus stale output; no fix or experiment performed.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-119.md).

### WF-120 — Intentional omitted baseline received failure-oriented advice

- Minor presentation defect; one session C01, first/last R041. Progression-only baseline omission received generic failure-oriented advice. Source mechanism corroborated; visual effect and user confusion untested. Bounded wording fix is a candidate, with no fix selected or performed.

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-120.md).

## Recent findings — R042

### WF-121 — Post-completion test cleanups required a fresh implementation run

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-121.md).

### WF-122 — Approved branch naming could not be rebound after creation

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-122.md).

### WF-123 — Locally excluded test strategy disappeared across worktree isolation

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-123.md).

### WF-124 — Accepted plan test declarations failed edit authorization after compaction

[Evidence, occurrences and qualifications](workflow-findings/findings/WF-124.md).

## Recent findings — R043

### WF-125 — Successful Lightweight run carried substantial preparation and finalization work

Latest R052 supports three established sessions through a narrower recurrence of the report-writer retry. The captured 5.30.0 run skipped optional final assessment with the expected qualified badge. D095/D096 investigations, D097 stop and D098 selected implementation retained. Separate assessment savings remain unmeasured. [Latest source](workflow-findings/reviews/R052.md).

[Evidence and qualifications](workflow-findings/findings/WF-125.md).

### WF-126 — Post-edit full-suite claim was unsupported until independent review

Latest R050: two established dated sessions; extends truthful-checks reporting evidence to a reviewer rerun claim with no captured execution. Actual parent/worker tests remain valid evidence; D094 complete / Fix unselected, bounded guidance Low–Medium risk. [Latest source](workflow-findings/reviews/R050.md).

[Evidence and qualifications](workflow-findings/findings/WF-126.md).

### WF-127 — Corrected harness claim persisted in the review and final package

[Evidence and qualifications](workflow-findings/findings/WF-127.md).

## Recent finding — R050

### WF-141 — Lightweight report guidance did not supply its validated output path

Minor historical authoring friction; 1 C09 session. Report mismatch caused about 20s recovery-associated elapsed. D095 explicitly selected and implemented the bounded returned-path guidance fix; 26 existing checks and three final disposable layout cases pass. Low–Medium guidance risk; unreleased, native adherence/savings unverified. [Evidence, candidate and limits](workflow-findings/findings/WF-141.md).

## Recent findings — R052

### WF-142 — Approved remote start still used the stale local comparison base

Minor scoping friction in R052 and R053. The comparison included upstream work and inflated the final assessment scope. The explicitly approved remote start now serves as the comparison for fresh worktrees. Cross-stage and legacy regression checks passed. [Evidence and implementation](workflow-findings/findings/WF-142.md).

### WF-143 — Package summary disagreed with its test-failure disclosure

Minor assurance inconsistency in R052 and R053. The package summary disagreed with known test-failure evidence. Investigate the review handoff and validation wording. Medium remedy risk. [Evidence and candidate](workflow-findings/findings/WF-143.md).

### WF-144 — Statistics treated unparsed archive members as missing

Minor statistics defect in four captures through R053. R052 isolated the manifest comparison to the subset of members the statistics reader parses. Investigate comparing the metadata of every captured member. Medium remedy risk. [Evidence and candidate](workflow-findings/findings/WF-144.md).

## Recent findings — R053

### WF-145 — Lightweight date repair dropped readable formats

Minor rework in R053. The first repair dropped accepted input formats and triggered escalation. The diagnosis guidance now covers representative compatible inputs and rejection cases. Live adherence remains unmeasured. [Evidence and implementation](workflow-findings/findings/WF-145.md).

### WF-146 — Repair plan required two corrections to reconcile existing assertions

Minor drafting friction in R053. Requirement inventory and assertion gaps required a third plan check. Addressed with WF-145 in the existing repair-plan self-review. Live adherence remains unmeasured. [Evidence and implementation](workflow-findings/findings/WF-146.md).

### WF-147 — Planned execution left clause evidence unrecorded

Minor evidence-recording gap in R053. Passing checks and planned observation names did not match. The guidance now explains exact observation matching, and a regression control covers the remaining pending status for a mismatched label. [Evidence and implementation](workflow-findings/findings/WF-147.md).

## Selected fix plans

[Open index](workflow-findings/decisions/index.md). [D071 plans](workflow-findings/decisions/D071.md) executed; [D072](workflow-findings/decisions/D072.md), [D073](workflow-findings/decisions/D073.md), [D074](workflow-findings/decisions/D074.md) record completion and limits.

## Recommendation history

[Open index](workflow-findings/recommendations/index.md). Latest workflow snapshot: [N013 — 2026-12-10](workflow-findings/recommendations/N013.md); earlier scoped/global rankings retained.

## Uncertainties and no-change observations

[Open observations](workflow-findings/observations.md).

## Historical links

<a id="work-needing-attention"></a>[Work needing attention](workflow-findings/historical-overview.md#work-needing-attention)

<a id="confirmed-delivery-updates"></a>[Confirmed delivery updates](workflow-findings/historical-overview.md#confirmed-delivery-updates)

<a id="navigation-and-maintenance"></a>[Navigation and maintenance](workflow-findings/historical-overview.md#navigation-and-maintenance)

<a id="d052--joint-investigation-selected-for-wf-064-wf-065-and-wf-067-2026-11-30"></a>[D052 — Joint investigation selected for WF-064, WF-065 and WF-067, 2026-11-30](workflow-findings/decisions/D052.md#d052--joint-investigation-selected-for-wf-064-wf-065-and-wf-067-2026-11-30)

<a id="d055--fix-wf-027-selected-first-2026-11-30"></a>[D055 — Fix WF-027 selected first, 2026-11-30](workflow-findings/decisions/D055.md#d055--fix-wf-027-selected-first-2026-11-30)

<a id="d058d060-authorization--n003-actions-selected-in-order-2026-11-30"></a>[D058–D060 authorization — N003 actions selected in order, 2026-11-30](workflow-findings/decisions/D058.md#d058d060-authorization--n003-actions-selected-in-order-2026-11-30)

<a id="d062--n005-selections-fix-wf-034-then-investigate-wf-057-2026-12-01"></a>[D062 — N005 selections: Fix WF-034, then Investigate WF-057, 2026-12-01](workflow-findings/decisions/D062.md#d062--n005-selections-fix-wf-034-then-investigate-wf-057-2026-12-01)

<a id="r001--initial-transcript-review-2026-11-18"></a>[R001 — Initial transcript review, 2026-11-18](workflow-findings/reviews/R001.md#r001--initial-transcript-review-2026-11-18)

<a id="r002--focused-synthetic-model-evaluations-2026-11-18"></a>[R002 — Focused synthetic model evaluations, 2026-11-18](workflow-findings/reviews/R002.md#r002--focused-synthetic-model-evaluations-2026-11-18)

<a id="r003--second-transcript-review-session-b-2026-11-18"></a>[R003 — Second transcript review (session B), 2026-11-18](workflow-findings/reviews/R003.md#r003--second-transcript-review-session-b-2026-11-18)

<a id="r004--third-transcript-review-session-c-2026-11-18"></a>[R004 — Third transcript review (session C), 2026-11-18](workflow-findings/reviews/R004.md#r004--third-transcript-review-session-c-2026-11-18)

<a id="r005--fourth-transcript-review-session-d-2026-11-19"></a>[R005 — Fourth transcript review (session D), 2026-11-19](workflow-findings/reviews/R005.md#r005--fourth-transcript-review-session-d-2026-11-19)

<a id="r006--implementation-bundle-review-session-e-2026-11-23"></a>[R006 — Implementation bundle review (session E), 2026-11-23](workflow-findings/reviews/R006.md#r006--implementation-bundle-review-session-e-2026-11-23)

<a id="r007--transcript-and-status-snapshot-review-session-f-2026-11-24"></a>[R007 — Transcript and status snapshot review (session F), 2026-11-24](workflow-findings/reviews/R007.md#r007--transcript-and-status-snapshot-review-session-f-2026-11-24)

<a id="r008--tdd-compaction-and-completed-continuation-review-session-g-2026-11-24"></a>[R008 — TDD compaction and completed continuation review (session G), 2026-11-24](workflow-findings/reviews/R008.md#r008--tdd-compaction-and-completed-continuation-review-session-g-2026-11-24)

<a id="r009--second-iteration-complaint-transcript-review-session-h-2026-11-24"></a>[R009 — Second iteration-complaint transcript review (session H), 2026-11-24](workflow-findings/reviews/R009.md#r009--second-iteration-complaint-transcript-review-session-h-2026-11-24)

<a id="r010--live-5172-outcome-and-bounded-fix-verification-session-i-2026-11-24"></a>[R010 — Live 5.17.2 outcome and bounded fix verification (session I), 2026-11-24](workflow-findings/reviews/R010.md#r010--live-5172-outcome-and-bounded-fix-verification-session-i-2026-11-24)

<a id="r011--successful-lightweight-run-and-developer-feedback-session-j-2026-11-27"></a>[R011 — Successful Lightweight run and developer feedback (session J), 2026-11-27](workflow-findings/reviews/R011.md#r011--successful-lightweight-run-and-developer-feedback-session-j-2026-11-27)

<a id="r012--small-migration-run-and-developer-feedback-session-k-2026-11-27"></a>[R012 — Small migration run and developer feedback (session K), 2026-11-27](workflow-findings/reviews/R012.md#r012--small-migration-run-and-developer-feedback-session-k-2026-11-27)

<a id="r013--successful-small-tdd-run-with-embedded-user-clarification-session-l-2026-11-27"></a>[R013 — Successful small TDD run with embedded user clarification (session L), 2026-11-27](workflow-findings/reviews/R013.md#r013--successful-small-tdd-run-with-embedded-user-clarification-session-l-2026-11-27)

<a id="r014--successful-tdd-display-change-and-provisional-retrospective-session-m-2026-11-28"></a>[R014 — Successful TDD display change and provisional retrospective (session M), 2026-11-28](workflow-findings/reviews/R014.md#r014--successful-tdd-display-change-and-provisional-retrospective-session-m-2026-11-28)

<a id="r015--cost-follow-up-for-session-m-2026-11-28"></a>[R015 — Cost follow-up for session M, 2026-11-28](workflow-findings/reviews/R015.md#r015--cost-follow-up-for-session-m-2026-11-28)

<a id="r016--successful-lightweight-run-with-repeated-assessment-waits-session-n-2026-11-30"></a>[R016 — Successful Lightweight run with repeated assessment waits (session N), 2026-11-30](workflow-findings/reviews/R016.md#r016--successful-lightweight-run-with-repeated-assessment-waits-session-n-2026-11-30)

<a id="r017--user-experience-follow-up-for-session-n-2026-11-30"></a>[R017 — User experience follow-up for session N, 2026-11-30](workflow-findings/reviews/R017.md#r017--user-experience-follow-up-for-session-n-2026-11-30)

<a id="r018--selected-wf-062-investigation-2026-11-30"></a>[R018 — Selected WF-062 investigation, 2026-11-30](workflow-findings/reviews/R018.md#r018--selected-wf-062-investigation-2026-11-30)

<a id="r019--explicitly-requested-wf-062-reproduction-2026-11-30"></a>[R019 — Explicitly requested WF-062 reproduction, 2026-11-30](workflow-findings/reviews/R019.md#r019--explicitly-requested-wf-062-reproduction-2026-11-30)

<a id="r020--feedback-bundle-and-embedded-artifact-review-session-o-2026-11-30"></a>[R020 — Feedback bundle and embedded artifact review (session O), 2026-11-30](workflow-findings/reviews/R020.md#r020--feedback-bundle-and-embedded-artifact-review-session-o-2026-11-30)

<a id="r021--forwarded-verbal-user-experience-session-o-2026-11-30"></a>[R021 — Forwarded verbal user experience (session O), 2026-11-30](workflow-findings/reviews/R021.md#r021--forwarded-verbal-user-experience-session-o-2026-11-30)

<a id="r022--successful-lightweight-run-with-late-documentation-scope-refresh-session-p-2026-11-30"></a>[R022 — Successful Lightweight run with late documentation scope refresh (session P), 2026-11-30](workflow-findings/reviews/R022.md#r022--successful-lightweight-run-with-late-documentation-scope-refresh-session-p-2026-11-30)

<a id="r023--original-transcript-supplement-for-session-o-2026-11-30"></a>[R023 — Original transcript supplement for session O, 2026-11-30](workflow-findings/reviews/R023.md#r023--original-transcript-supplement-for-session-o-2026-11-30)

<a id="r024--selected-wf-049-investigation-2026-11-30"></a>[R024 — Selected WF-049 investigation, 2026-11-30](workflow-findings/reviews/R024.md#r024--selected-wf-049-investigation-2026-11-30)

<a id="r025--discussion-correlation-with-original-session-o-2026-11-30"></a>[R025 — Discussion correlation with original session O, 2026-11-30](workflow-findings/reviews/R025.md#r025--discussion-correlation-with-original-session-o-2026-11-30)

<a id="r026--selected-joint-burden-and-preparation-recovery-investigation-2026-11-30"></a>[R026 — Selected joint burden and preparation-recovery investigation, 2026-11-30](workflow-findings/reviews/R026.md#r026--selected-joint-burden-and-preparation-recovery-investigation-2026-11-30)

<a id="r027--completed-tdd-run-with-regression-label-challenge-and-controller-waits-session-q-2026-11-30"></a>[R027 — Completed TDD run with regression-label challenge and controller waits (session Q), 2026-11-30](workflow-findings/reviews/R027.md#r027--completed-tdd-run-with-regression-label-challenge-and-controller-waits-session-q-2026-11-30)

<a id="r028--selected-wf-039-current-contract-investigation-2026-12-01"></a>[R028 — Selected WF-039 current-contract investigation, 2026-12-01](workflow-findings/reviews/R028.md#r028--selected-wf-039-current-contract-investigation-2026-12-01)

<a id="r029--selected-wf-057-worktree-guidance-investigation-2026-12-01"></a>[R029 — Selected WF-057 worktree guidance investigation, 2026-12-01](workflow-findings/reviews/R029.md#r029--selected-wf-057-worktree-guidance-investigation-2026-12-01)

<a id="r030--workflow-bypass-user-directed-revert-and-successful-lightweight-restart-session-r-2026-12-01"></a>[R030 — Workflow bypass, user-directed revert and successful Lightweight restart (session R), 2026-12-01](workflow-findings/reviews/R030.md#r030--workflow-bypass-user-directed-revert-and-successful-lightweight-restart-session-r-2026-12-01)

<a id="r031--duplicate-source-verification-for-session-r-2026-12-01"></a>[R031 — Duplicate source verification for session R, 2026-12-01](workflow-findings/reviews/R031.md#r031--duplicate-source-verification-for-session-r-2026-12-01)

<a id="r032--successful-lightweight-rename-display-run-with-correction-and-final-sync-friction-session-s-2026-12-01"></a>[R032 — Successful Lightweight rename-display run with correction and final-sync friction (session S), 2026-12-01](workflow-findings/reviews/R032.md#r032--successful-lightweight-rename-display-run-with-correction-and-final-sync-friction-session-s-2026-12-01)

<a id="r033--completed-epic-preparation-package-review-session-t-2026-12-01"></a>[R033 — Completed epic preparation package review (session T), 2026-12-01](workflow-findings/reviews/R033.md#r033--completed-epic-preparation-package-review-session-t-2026-12-01)

<a id="r034--successful-tests-only-lightweight-run-with-checkpoint-and-dashboard-inconsistencies-session-u-2026-12-01"></a>[R034 — Successful tests-only Lightweight run with checkpoint and dashboard inconsistencies (session U), 2026-12-01](workflow-findings/reviews/R034.md#r034--successful-tests-only-lightweight-run-with-checkpoint-and-dashboard-inconsistencies-session-u-2026-12-01)

<a id="r035--successful-coverage-focused-lightweight-run-and-provisional-feedback-session-v-2026-12-01"></a>[R035 — Successful coverage-focused Lightweight run and provisional feedback (session V), 2026-12-01](workflow-findings/reviews/R035.md#r035--successful-coverage-focused-lightweight-run-and-provisional-feedback-session-v-2026-12-01)

<a id="n001--accumulated-ledger-prioritization-2026-11-30"></a>[N001 — Accumulated-ledger prioritization, 2026-11-30](workflow-findings/recommendations/N001.md#n001--accumulated-ledger-prioritization-2026-11-30)

<a id="n002--refreshed-accumulated-ledger-prioritization-2026-11-30"></a>[N002 — Refreshed accumulated-ledger prioritization, 2026-11-30](workflow-findings/recommendations/N002.md#n002--refreshed-accumulated-ledger-prioritization-2026-11-30)

<a id="n003--refreshed-accumulated-ledger-prioritization-2026-11-30"></a>[N003 — Refreshed accumulated-ledger prioritization, 2026-11-30](workflow-findings/recommendations/N003.md#n003--refreshed-accumulated-ledger-prioritization-2026-11-30)

<a id="n004--refreshed-accumulated-ledger-prioritization-2026-12-01"></a>[N004 — Refreshed accumulated-ledger prioritization, 2026-12-01](workflow-findings/recommendations/N004.md#n004--refreshed-accumulated-ledger-prioritization-2026-12-01)

<a id="n005--refreshed-open-item-recommendations-2026-12-01"></a>[N005 — Refreshed open-item recommendations, 2026-12-01](workflow-findings/recommendations/N005.md#n005--refreshed-open-item-recommendations-2026-12-01)

<a id="d001--maintainer-selection-and-execution-2026-11-18"></a>[D001 — Maintainer selection and execution, 2026-11-18](workflow-findings/decisions/D001.md#d001--maintainer-selection-and-execution-2026-11-18)

<a id="d001-validation-and-limits"></a>[D001 validation and limits](workflow-findings/decisions/D001.md#d001-validation-and-limits)

<a id="d002--authenticated-investigation-and-bounded-approval-correction"></a>[D002 — Authenticated investigation and bounded approval correction](workflow-findings/decisions/D002.md#d002--authenticated-investigation-and-bounded-approval-correction)

<a id="d003--pr-114-follow-ups-selected-2026-11-18"></a>[D003 — PR #114 follow-ups selected, 2026-11-18](workflow-findings/decisions/D003.md#d003--pr-114-follow-ups-selected-2026-11-18)

<a id="d003-authenticated-behavioral-results-2026-11-18"></a>[D003 authenticated behavioral results, 2026-11-18](workflow-findings/decisions/D003.md#d003-authenticated-behavioral-results-2026-11-18)

<a id="d004--keep-wf-007-in-pr-114-2026-11-18"></a>[D004 — Keep WF-007 in PR #114, 2026-11-18](workflow-findings/decisions/D004.md#d004--keep-wf-007-in-pr-114-2026-11-18)

<a id="d005--narrow-follow-up-batch-and-same-source-investigation-2026-11-19"></a>[D005 — Narrow follow-up batch and same-source investigation, 2026-11-19](workflow-findings/decisions/D005.md#d005--narrow-follow-up-batch-and-same-source-investigation-2026-11-19)

<a id="d006--independent-review-baseline-selected-and-implemented-2026-11-19"></a>[D006 — Independent review baseline selected and implemented, 2026-11-19](workflow-findings/decisions/D006.md#d006--independent-review-baseline-selected-and-implemented-2026-11-19)

<a id="d007--gate-observability-selected-and-implemented-2026-11-19"></a>[D007 — Gate observability selected and implemented, 2026-11-19](workflow-findings/decisions/D007.md#d007--gate-observability-selected-and-implemented-2026-11-19)

<a id="d008--bounded-planning-transcript-flush-selected-and-implemented-2026-11-19"></a>[D008 — Bounded planning transcript flush selected and implemented, 2026-11-19](workflow-findings/decisions/D008.md#d008--bounded-planning-transcript-flush-selected-and-implemented-2026-11-19)

<a id="d009--reconcile-remaining-scope-ambiguity-before-review-2026-11-19"></a>[D009 — Reconcile remaining scope ambiguity before review, 2026-11-19](workflow-findings/decisions/D009.md#d009--reconcile-remaining-scope-ambiguity-before-review-2026-11-19)

<a id="d010--keep-new-findings-advisory-and-make-consultation-optional-2026-11-19"></a>[D010 — Keep new findings advisory and make consultation optional, 2026-11-19](workflow-findings/decisions/D010.md#d010--keep-new-findings-advisory-and-make-consultation-optional-2026-11-19)

<a id="d011--verification-cli-completion-and-advisory-reporting-recovery-2026-11-19"></a>[D011 — Verification CLI completion and advisory reporting recovery, 2026-11-19](workflow-findings/decisions/D011.md#d011--verification-cli-completion-and-advisory-reporting-recovery-2026-11-19)

<a id="d012--separate-evidence-files-by-repository-task-and-worker-2026-11-19"></a>[D012 — Separate evidence files by repository, task and worker, 2026-11-19](workflow-findings/decisions/D012.md#d012--separate-evidence-files-by-repository-task-and-worker-2026-11-19)

<a id="d013--one-measured-reduction-in-routine-feedback-save-output-2026-11-19"></a>[D013 — One measured reduction in routine feedback-save output, 2026-11-19](workflow-findings/decisions/D013.md#d013--one-measured-reduction-in-routine-feedback-save-output-2026-11-19)

<a id="d014--optional-private-session-workspaces-and-linked-worktrees-2026-11-19"></a>[D014 — Optional private session workspaces and linked worktrees, 2026-11-19](workflow-findings/decisions/D014.md#d014--optional-private-session-workspaces-and-linked-worktrees-2026-11-19)

<a id="d015--bounded-delivery-subset-investigation-2026-11-19"></a>[D015 — Bounded delivery-subset investigation, 2026-11-19](workflow-findings/decisions/D015.md#d015--bounded-delivery-subset-investigation-2026-11-19)

<a id="d016--optional-selected-file-delivery-2026-11-19"></a>[D016 — Optional selected-file delivery, 2026-11-19](workflow-findings/decisions/D016.md#d016--optional-selected-file-delivery-2026-11-19)

<a id="d017--default-full-delivery-equivalence-investigation-2026-11-19"></a>[D017 — Default full-delivery equivalence investigation, 2026-11-19](workflow-findings/decisions/D017.md#d017--default-full-delivery-equivalence-investigation-2026-11-19)

<a id="d018--narrow-full-delivery-tree-fix-2026-11-19"></a>[D018 — Narrow full-delivery tree fix, 2026-11-19](workflow-findings/decisions/D018.md#d018--narrow-full-delivery-tree-fix-2026-11-19)

<a id="d019--wf-016-planning-gap-investigation-2026-11-19"></a>[D019 — WF-016 planning-gap investigation, 2026-11-19](workflow-findings/decisions/D019.md#d019--wf-016-planning-gap-investigation-2026-11-19)

<a id="d020--wf-016-bounded-planning-self-review-clarification-2026-11-19"></a>[D020 — WF-016 bounded planning self-review clarification, 2026-11-19](workflow-findings/decisions/D020.md#d020--wf-016-bounded-planning-self-review-clarification-2026-11-19)

<a id="d021--fresh-interactive-startup-omitted-the-worktree-offer-2026-11-19"></a>[D021 — Fresh interactive startup omitted the worktree offer, 2026-11-19](workflow-findings/decisions/D021.md#d021--fresh-interactive-startup-omitted-the-worktree-offer-2026-11-19)

<a id="d022--worktree-checkout-recommendation-reversed-2026-11-19"></a>[D022 — Worktree checkout recommendation reversed, 2026-11-19](workflow-findings/decisions/D022.md#d022--worktree-checkout-recommendation-reversed-2026-11-19)

<a id="d023--name-checkout-actions-and-offer-optional-worktree-branch-naming-2026-11-19"></a>[D023 — Name checkout actions and offer optional worktree branch naming, 2026-11-19](workflow-findings/decisions/D023.md#d023--name-checkout-actions-and-offer-optional-worktree-branch-naming-2026-11-19)

<a id="d024--worktree-approval-dialog-displayed-raw-wide-markdown-2026-11-19"></a>[D024 — Worktree approval dialog displayed raw wide Markdown, 2026-11-19](workflow-findings/decisions/D024.md#d024--worktree-approval-dialog-displayed-raw-wide-markdown-2026-11-19)

<a id="d025--repoworkspace-local-worktree-defaults-2026-11-19"></a>[D025 — Repo/workspace-local worktree defaults, 2026-11-19](workflow-findings/decisions/D025.md#d025--repoworkspace-local-worktree-defaults-2026-11-19)

<a id="d026--per-repository-worktrees-with-workspace-level-shared-state-2026-11-19"></a>[D026 — Per-repository worktrees with workspace-level shared state, 2026-11-19](workflow-findings/decisions/D026.md#d026--per-repository-worktrees-with-workspace-level-shared-state-2026-11-19)

<a id="d027--readable-testing-readiness-audit-results-2026-11-19"></a>[D027 — Readable testing-readiness audit results, 2026-11-19](workflow-findings/decisions/D027.md#d027--readable-testing-readiness-audit-results-2026-11-19)

<a id="d028--compact-execute-timeline-progress-2026-11-19"></a>[D028 — Compact Execute timeline progress, 2026-11-19](workflow-findings/decisions/D028.md#d028--compact-execute-timeline-progress-2026-11-19)

<a id="d029--repository-locations-without-a-generic-details-column-2026-11-19"></a>[D029 — Repository locations without a generic Details column, 2026-11-19](workflow-findings/decisions/D029.md#d029--repository-locations-without-a-generic-details-column-2026-11-19)

<a id="d030--acceptance-details-in-artifacts-and-audit-links-2026-11-19"></a>[D030 — Acceptance details in artifacts and audit links, 2026-11-19](workflow-findings/decisions/D030.md#d030--acceptance-details-in-artifacts-and-audit-links-2026-11-19)

<a id="d031--ci-assertions-lagged-dashboard-changes-2026-11-20"></a>[D031 — CI assertions lagged dashboard changes, 2026-11-20](workflow-findings/decisions/D031.md#d031--ci-assertions-lagged-dashboard-changes-2026-11-20)

<a id="d032--execution-respects-user-and-harness-model-selection-2026-11-24"></a>[D032 — Execution respects user and harness model selection, 2026-11-24](workflow-findings/decisions/D032.md#d032--execution-respects-user-and-harness-model-selection-2026-11-24)

<a id="d033--bounded-investigation-of-late-findings-and-correction-cost-2026-11-24"></a>[D033 — Bounded investigation of late findings and correction cost, 2026-11-24](workflow-findings/decisions/D033.md#d033--bounded-investigation-of-late-findings-and-correction-cost-2026-11-24)

<a id="d034--wf-030-selected-plan-implementation-held-for-second-source-review-2026-11-24"></a>[D034 — WF-030 selected plan, implementation held for second-source review, 2026-11-24](workflow-findings/decisions/D034.md#d034--wf-030-selected-plan-implementation-held-for-second-source-review-2026-11-24)

<a id="d035--investigate-wf-040-and-wf-028-scope-the-resetrecovery-remedies-2026-11-24"></a>[D035 — Investigate WF-040 and WF-028; scope the reset/recovery remedies, 2026-11-24](workflow-findings/decisions/D035.md#d035--investigate-wf-040-and-wf-028-scope-the-resetrecovery-remedies-2026-11-24)

<a id="d036--one-release-candidate-for-wf-040-wf-028-and-wf-030-2026-11-24"></a>[D036 — One release candidate for WF-040, WF-028 and WF-030, 2026-11-24](workflow-findings/decisions/D036.md#d036--one-release-candidate-for-wf-040-wf-028-and-wf-030-2026-11-24)

<a id="d037--deliver-the-5172-candidate-as-a-separate-pr-2026-11-24"></a>[D037 — Deliver the 5.17.2 candidate as a separate PR, 2026-11-24](workflow-findings/decisions/D037.md#d037--deliver-the-5172-candidate-as-a-separate-pr-2026-11-24)

<a id="d038--renewed-wf-007wf-015-investigation-2026-11-25"></a>[D038 — Renewed WF-007/WF-015 investigation, 2026-11-25](workflow-findings/decisions/D038.md#d038--renewed-wf-007wf-015-investigation-2026-11-25)

<a id="d039--script-owned-draft-preparation-and-paths-2026-11-26"></a>[D039 — Script-owned draft preparation and paths, 2026-11-26](workflow-findings/decisions/D039.md#d039--script-owned-draft-preparation-and-paths-2026-11-26)

<a id="d040--deliver-deterministic-artifact-helpers-as-5173-2026-11-26"></a>[D040 — Deliver deterministic artifact helpers as 5.17.3, 2026-11-26](workflow-findings/decisions/D040.md#d040--deliver-deterministic-artifact-helpers-as-5173-2026-11-26)

<a id="d041--wf-044-command-fact-propagation-design-2026-11-26"></a>[D041 — WF-044 command-fact propagation design, 2026-11-26](workflow-findings/decisions/D041.md#d041--wf-044-command-fact-propagation-design-2026-11-26)

<a id="d042--optional-command-capture-first-lower-risk-stage-2026-11-26"></a>[D042 — Optional command capture, first lower-risk stage, 2026-11-26](workflow-findings/decisions/D042.md#d042--optional-command-capture-first-lower-risk-stage-2026-11-26)

<a id="d043--captured-command-propagation-into-review-and-approval-2026-11-26"></a>[D043 — Captured-command propagation into Review and approval, 2026-11-26](workflow-findings/decisions/D043.md#d043--captured-command-propagation-into-review-and-approval-2026-11-26)

<a id="d044--deliver-capture-and-propagation-together-as-5174-2026-11-26"></a>[D044 — Deliver capture and propagation together as 5.17.4, 2026-11-26](workflow-findings/decisions/D044.md#d044--deliver-capture-and-propagation-together-as-5174-2026-11-26)

<a id="d045--earlier-delivery-checks-checkpoint-diagnostics-and-routing-guidance-2026-11-27"></a>[D045 — Earlier delivery checks, checkpoint diagnostics and routing guidance, 2026-11-27](workflow-findings/decisions/D045.md#d045--earlier-delivery-checks-checkpoint-diagnostics-and-routing-guidance-2026-11-27)

<a id="d046--planning-recovery-wording-and-review-path-examples-2026-11-28"></a>[D046 — Planning recovery wording and review-path examples, 2026-11-28](workflow-findings/decisions/D046.md#d046--planning-recovery-wording-and-review-path-examples-2026-11-28)

<a id="d047--cost-cli-repair-and-automatic-estimation-2026-11-28"></a>[D047 — Cost CLI repair and automatic estimation, 2026-11-28](workflow-findings/decisions/D047.md#d047--cost-cli-repair-and-automatic-estimation-2026-11-28)

<a id="d048--investigate-skipped-refinement-pending-input-checkpoint-2026-11-30"></a>[D048 — Investigate skipped refinement pending-input checkpoint, 2026-11-30](workflow-findings/decisions/D048.md#d048--investigate-skipped-refinement-pending-input-checkpoint-2026-11-30)

<a id="d049--wf-062-inline-question-checkpoint-guidance-2026-11-30"></a>[D049 — WF-062 inline question checkpoint guidance, 2026-11-30](workflow-findings/decisions/D049.md#d049--wf-062-inline-question-checkpoint-guidance-2026-11-30)

<a id="d050--investigate-wf-049-pre-review-documentation-omissions-2026-11-30"></a>[D050 — Investigate WF-049 pre-review documentation omissions, 2026-11-30](workflow-findings/decisions/D050.md#d050--investigate-wf-049-pre-review-documentation-omissions-2026-11-30)

<a id="d051--wf-049-bounded-delegation-and-pre-review-documentation-preparation"></a>[D051 — WF-049 bounded delegation and pre-review documentation preparation](workflow-findings/decisions/D051.md#d051--wf-049-bounded-delegation-and-pre-review-documentation-preparation)

<a id="d053--wf-067-same-run-preparation-recovery-and-truthful-missing-symbol-evidence-design-2026-11-30"></a>[D053 — WF-067 same-run preparation recovery and truthful missing-symbol evidence design, 2026-11-30](workflow-findings/decisions/D053.md#d053--wf-067-same-run-preparation-recovery-and-truthful-missing-symbol-evidence-design-2026-11-30)

<a id="d054--wf-067-same-run-recovery-and-truthful-deferred-assertion-evidence-implemented-locally-2026-11-30"></a>[D054 — WF-067 same-run recovery and truthful deferred assertion evidence implemented locally, 2026-11-30](workflow-findings/decisions/D054.md#d054--wf-067-same-run-recovery-and-truthful-deferred-assertion-evidence-implemented-locally-2026-11-30)

<a id="d056--wf-027-artifact-location-delivery-fix-plan-2026-11-30"></a>[D056 — WF-027 artifact-location delivery fix plan, 2026-11-30](workflow-findings/decisions/D056.md#d056--wf-027-artifact-location-delivery-fix-plan-2026-11-30)

<a id="d057--wf-027-actual-artifact-delivery-protection-implemented-locally-2026-11-30"></a>[D057 — WF-027 actual-artifact delivery protection implemented locally, 2026-11-30](workflow-findings/decisions/D057.md#d057--wf-027-actual-artifact-delivery-protection-implemented-locally-2026-11-30)

<a id="d058--wf-007-exact-vocabulary-extension-implemented-locally-2026-11-30"></a>[D058 — WF-007 exact vocabulary extension implemented locally, 2026-11-30](workflow-findings/decisions/D058.md#d058--wf-007-exact-vocabulary-extension-implemented-locally-2026-11-30)

<a id="d059--wf-037wf-038-execution-checkpoint-investigation-complete-2026-11-30"></a>[D059 — WF-037/WF-038 execution checkpoint investigation complete, 2026-11-30](workflow-findings/decisions/D059.md#d059--wf-037wf-038-execution-checkpoint-investigation-complete-2026-11-30)

<a id="d060--wf-070-controller-wait-attribution-investigation-complete-2026-11-30"></a>[D060 — WF-070 controller wait attribution investigation complete, 2026-11-30](workflow-findings/decisions/D060.md#d060--wf-070-controller-wait-attribution-investigation-complete-2026-11-30)

<a id="d061--wf-039-bounded-evidence-reuse-investigation-complete-2026-12-01"></a>[D061 — WF-039 bounded evidence-reuse investigation complete, 2026-12-01](workflow-findings/decisions/D061.md#d061--wf-039-bounded-evidence-reuse-investigation-complete-2026-12-01)

<a id="d063--wf-034-verified-final-approval-wait-fix-plan-2026-12-01"></a>[D063 — WF-034 verified final-approval wait fix plan, 2026-12-01](workflow-findings/decisions/D063.md#d063--wf-034-verified-final-approval-wait-fix-plan-2026-12-01)

<a id="d064--wf-034-verified-final-approval-waits-implemented-and-verified-locally-2026-12-01"></a>[D064 — WF-034 verified final-approval waits implemented and verified locally, 2026-12-01](workflow-findings/decisions/D064.md#d064--wf-034-verified-final-approval-waits-implemented-and-verified-locally-2026-12-01)

<a id="d065--wf-057-approved-worktree-guidance-investigation-complete-2026-12-01"></a>[D065 — WF-057 approved-worktree guidance investigation complete, 2026-12-01](workflow-findings/decisions/D065.md#d065--wf-057-approved-worktree-guidance-investigation-complete-2026-12-01)

<a id="d066--wf-034-added-to-pr-127-2026-12-01"></a>[D066 — WF-034 added to PR #127, 2026-12-01](workflow-findings/decisions/D066.md#d066--wf-034-added-to-pr-127-2026-12-01)

<a id="d067--pr-127-pre-merge-model-checks-and-ci-verified-2026-12-01"></a>[D067 — PR #127 pre-merge model checks and CI verified, 2026-12-01](workflow-findings/decisions/D067.md#d067--pr-127-pre-merge-model-checks-and-ci-verified-2026-12-01)
