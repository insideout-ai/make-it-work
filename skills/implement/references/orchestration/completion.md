Read [completion controller procedures](../controller-completion.md) before terminal follow-up or the delivery offer.

> **Testing scope:** Follow [the shared contract](../../../../docs/testing-scope.md) before the instructions below. Pass the saved choice and exact command inventory to workers. Regression selection, baselines and suite requirements apply only after explicit opt-in; progression-only completion uses its validated checks and discloses omitted regression.

## Completion

Follow [Lightweight assessment policy](../../../../docs/lightweight-assessment-policy.md) for new marked runs. When the package records `status: not-requested`, preserve the actual initial-risk qualification and unassessed complexity in the summary/details; no post-change analysis, rating or success is implied. This is intentional omission, not an unavailable assessment error. Actual reports and their failed/stale qualifications still take precedence.

After session evidence capture, use the automatic cost outcome described in
[Session evidence capture](feedback.md) before reading the final dashboard or
offering delivery. Estimation is enabled by default; set `MIW_ESTIMATE_COST=0`
to disable it. The runtime waits at most fifteen seconds; do not launch a second
calculation. If no result could be saved, disclose the returned cost warning
without claiming the dashboard shows it. If enabled,
mirror the green box's **Estimated Cost** and partial/unavailable
qualification in the summary. For a partial estimate, briefly explain that it uses
saved session data and excludes some usage and later steps. Link Cost details in
the completion box directly to the saved cost report for phase costs, session model
usage, pricing and coverage notes; keep that breakdown out of the completion box
and chat summary. The report also provides the original JSON record.
Never infer cost from session-cost telemetry or
repeat evidence capture because optional accounting failed. When cost accounting runs,
elapsed timing ends at its saved outcome rather than capture finalization.

For a newly completed run with `post_implement_version: 1`, after the existing
evidence/cost finalization and before the terminal summary, ticket completion
publication, optional delivery offer or Epic completion handoff, follow
[the user-owned post-implement checkpoint](../post-implement.md). Missing
`miw-post-implement` is a silent no-op. A failed skill is separate from successful
implementation; a stale/unknown package blocks delivery. Preserve the old package
and qualifications, and report the post-implement result separately when invoked.
The sequence below still checkpoints Complete and captures evidence first.

For a run with `final_package_version: 1`, reach this section only after the Final approval package check succeeded. Set `status: Complete` and `phase: complete`, log the transition, and regenerate the dashboard. Then capture session evidence following the capture guide. Link the ZIP and invite optional user comments without waiting, then print a concise summary:

Read the regenerated dashboard's green completion box and mirror its high-level facts in the final chat response. Keep it to a few short lines, using **Changed**, **Time**, **Delivery**, **Testing**, **Downloads**, and **Attention** only when needed. Refresh and reread the dashboard after capture or optional delivery changes; use the latest recorded status. Do not create another summary artifact or run tests again to obtain a summary.

- **Changed** — one short outcome sentence from the plan's `## What This Changes`, or the Lightweight report's `## Summary`. Link the final package for full changes, review, context updates and change-assessment details.
- **Time** — mirror the dashboard's elapsed time, including waits and pauses, and its separately labelled recorded waiting time. The elapsed duration is provisional during finalization and freezes at the saved/unavailable capture outcome or the later saved cost outcome when accounting runs, excluding optional delivery. Preserve partial-session or unavailable-timestamp disclosures. Recorded activity intervals are partial coverage, not measured active processing time; never estimate unrecorded waiting.
- **Delivery** — current recorded status. Implementation completion is distinct from commits, pushes, pull requests, merge or deployment. Retain any failure, partial delivery or approval action needed. Repository details and delivery records remain linked on the dashboard.
- **Testing** — distinct recorded progression/regression **scenarios**, with final passed, failed, skipped or unknown outcomes, plus acceptance criteria verified out of the total. Omit rerun counts. Use current-plan verification evidence, never preparation baselines or suite exit codes to infer scenario results. A criterion is verified only when all its mapped scenarios have passing automated or manual evidence; do not count traceability rows as criteria. Missing evidence remains unknown. Lightweight has no regression gate; `VERIFIED_MANUALLY` means manual verification completed with automated regression unavailable, never an automated PASS.
- **Downloads** — mirror the completion box's links to download the raw transcript ZIP (potentially sensitive); automatic capture does not generate a feedback report. Report pending/unavailable artifacts accurately. Keep these actions in the completion box; do not add email sharing, cumulative-history links or a separate feedback section. Suggestions are not automatically applied.
- **Attention** — briefly disclose material deferred documentation/context gaps (left uncorrected, with details in the final package; for older runs without one, link Context discoveries) and material limitations from the package check's `assurance_summary`, `verification_summary`, `review_scope`, `ui_verification`, `validation_notes`, open nits, known regressions, missing strategies, or failed ticket publication. Retain the checked assurance label without strengthening it; keep its full text and detailed pending criteria, path lists, compilation exits/raw-output locators, context-maintenance issues and individual findings in the linked final package, verification reports and audit details. `Recorded checks complete` covers recorded checks only and is not delivery/release approval. Unknown/partial review and pending browser verification stay explicit. Known unrelated failures were documented, not fixed. If a test strategy is missing, retain the recorded method and recommend `/make-it-work:define-test-strategy` once in the linked details; do not launch onboarding. Link any broader documentation follow-up rather than extending the status summary.

Keep the existing local-artifact retention reminder concise beside the dashboard/package links: ticket artifacts live in `make-it-work/<TICKET>/`; preserve actual helper-returned filenames. Artifacts may be deleted by the user when no longer needed. Do not delete anything or claim a failed capture was saved. Available usage metadata stays in the dashboard title; do not infer per-ticket billing.

Before the terminal summary and optional delivery offer, update Jira Complexity when authorized, following the publication reference’s final Complexity procedure. Then attach the completed HTML dashboard to Jira once if authorized and supported, following the publication reference's final-dashboard procedure. Publish the completion comment with review and verification summaries if authorized, after Complete has been checkpointed. Missing upload support uses the publication reference's authorized comment fallback for accepted artifacts; it does not suppress these summaries. At significant workflow stops, publish only the concise actionable blocker if authorized. Follow the publication reference for partial failures; its outcome never changes implementation status or authorizes delivery.

For a run carrying validated `epic_execution`, follow the explicit shared Epic completion boundary in [Epic reporting](../epic-reporting.md): call `shared-handoff` after the normal completion/evidence steps. Only its validated `defer_delivery: true` replaces the delivery offer below. Finish without committing; the Epic coordinator owns local checkpoint commits and final combined packaging. Ordinary runs do not call this helper and retain the offer unchanged.

Finally, for every other completed run with `final_package_version: 1` and a settled post-implement checkpoint with current package freshness (or an older run without that checkpoint), run `node "<base>/scripts/deliver.mjs" offer --root <artifact-root> --state <state-path>` and, when the returned `status` is `offered`, read its `readiness` result before asking (any other status is an earlier delivery outcome and carries no readiness). The helper checks, locally and without the network, whether delivery can work for each changed repository: the origin remote form, the push URL, and provider credentials (`gh` installed, or a well-formed Bitbucket token). **When `readiness.ready` is `false` and `readiness.available_repos` is empty, do not ask the delivery question.** Tell the user that delivery is not available yet and give every blocker as repository, step and reason, including the fix the reason names; say that the changes remain local and uncommitted and that they can ask for delivery again once the blockers are fixed. The offer stays pending: do not record a decline, do not commit or push by hand, and do not work around a blocker. When the user later asks for delivery, run `offer` again and continue only if a repository is available. **When `readiness.ready` is `false` but `readiness.available_repos` names repositories**, state every blocker the same way and say which repositories can still be delivered on their own through **Adjust delivery scope**; preparing the full delivery will stop on the blocked ones. Then ask the question below. **In every case that reaches the question**, state each `readiness.warnings` entry in assistant chat first (warnings never block), then call `AskUserQuestion` (`multiSelect: false`): “Prepare delivery for this completed run?” with **Prepare delivery** / **Not now**. Ask even in Autopilot. Record each explicit answer through the workflow-decision checkpoint with `resume: transparent` before acting on it. This is an offer after Completion: `status: Complete` and `phase: complete` stay unchanged. **Not now** records `decline` with the same helper/root/state and refreshes only the delivery display; an unanswered question remains pending, never auto-declined. Do not select an answer on the user's behalf or ask again for this completed invocation. Older runs without a final package cannot use `deliver`, so omit this question for them.

**Continue after Prepare delivery:** this selection explicitly opts in to delivery preparation. Read [../deliver/SKILL.md](../../../deliver/SKILL.md) and follow it inline in this same session: run its `deliver.mjs prepare` step, honor an already stated Draft/Ready choice, show the entire delivery preview (including PR readiness) and plan hash, then use its `AskUserQuestion` choices **Deliver this exact plan** / **Adjust PR readiness** / **Adjust delivery scope** / **Stop**. **Adjust PR readiness** opens its **Draft** / **Ready for review** question and regenerates the preview for fresh approval. Do not ask a routine readiness question before preparation. Do not ask for preparation permission again or end by telling the user to invoke `/make-it-work:deliver` manually. The skill's `disable-model-invocation: true` setting does not prevent reading and following its instructions inline; do not rely on the Skill tool to invoke it. If preparation fails, report the actual command error and blocker. An explicitly requested post-completion source edit may use the bounded [post-package recovery](../post-package.md) route with a separate record and fresh approvals; other failures do not authorize rebuilding the package. Do not start delivery execution while preparation is blocked. Opt-in never approves the exact delivery plan: no commit, push, or PR action may occur until that separate approval. The shared dashboard observes delivery through its journal and keeps refreshing while the choice, approval or delivery is pending.

If the user requests revalidation after separately completed base alignment of a
completed single-repository run, follow [guided revalidation](../revalidation.md)
in this conversation. It preserves this completed run, uses separate new storage
and the same checkout, and retains all fresh validation and delivery gates.

---


For `change_assessment_version: 1`, link the package containing both change ratings, completeness, deciding rationale, exact snapshot and Markdown/JSON reports. If unavailable, disclose the failure reason and label any previous report stale history; never repeat old ratings as current.

Preserve each returned `validation_notes` qualification in the final approval prompt and linked completion details, with material limits called out in Attention, including suspected baseline attribution, unrun checks and unobserved acceptance behavior. Reuse the package checker’s assurance text without strengthening it. “CLEAN” is a routing outcome, not proof that every criterion passed; retain “Approve with nits” and open advisories. If risk was reassessed during Lightweight implementation, state the recorded rationale and remaining limits rather than reverting to the initial small-change description.

## Requested edits after completion

For an explicit repackage/delivery request after changed files, follow [post-package recovery](../post-package.md). Show its exact delta, assessment/recommendation and human choice before proceeding. Keep old results historical. A skip requires a separately approved Limited-assurance package and exact delivery plan; it is not a newly completed implementation and does not trigger ordinary capture/publication again.


## Later delivery observations

After separately authorized alignment, push or merge associated with a recorded
delivery, follow Deliver's **Refresh after later Git or PR actions** section.
Use `deliver.mjs refresh` on the original artifact root/state, retain original
completion timing and receipts, and report the exact PR lifecycle and current
review limitations. A successful merge does not validate a changed branch.
Never rerun publication just to refresh the dashboard or rewrite old approval
artifacts. This observation step does not change the existing revalidation or
publication authorization rules.
