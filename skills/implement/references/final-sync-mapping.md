**New-run mode override:** Follow [the Implement test-map policy](../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Bounded test-map maintenance

<a id="bounded-test-map-maintenance-at-final-sync"></a>

Use with [documentation maintenance before review](orchestration/documentation-maintenance.md)
and `docs/test-map-contract.md` against the finished affected documentation, before
freezing the review target. Final Sync reuses this evidence without invoking this
authoring procedure; it [records and discloses](orchestration/final-sync.md#record-gaps-without-repairing-files)
later nonblocking gaps without modifying maps or documentation.
This pass maintains mappings affected by the implementation; full onboarding or
repair needs its own explicit scope.

An advisory code-review finding does not waive this maintenance. Register affected new tests and assess their relationships within the bounded scope, preserving unresolved evidence honestly. Incomplete onboarding is a reason to retain baseline uncertainty, not to skip all affected-feature maintenance. For version-2 context preparation, persist an evidenced maintained/blocked/not-applicable assessment under the controller contract; an actual blocker belongs in the final package and assurance limits. Check the existing stop rule if the blocker invalidates test selection or prior validation.

## Establish scope and readiness

Use the spec, the finished change's paths, the plan/Lightweight report, review discoveries and final documentation edits to identify affected behavior, test identities and repo-qualified UC/domain tokens. Include tests whose recorded evidence depends on changed code/docs, plus new or changed tests and necessary traced dependencies. File names/imports alone do not prove either relevance or irrelevance. Reuse earlier semantic analysis only when its assertion, implementation and documentation evidence still matches the finished tree; inspect changed evidence rather than replaying discovery from scratch.

Read the strategy when present (otherwise readiness and actual configuration), map completeness/assessed-token fields, and presence of repo snapshots and location discovery signatures before interpreting freshness. Run the existing read-only `inspect` helper, synchronizing changed registrations/vocabulary as the shared contract requires. Its repo-wide inventory is mechanical; it is not permission for repo-wide semantic reading. With no saved snapshot, hundreds of reported changes and all known tests being stale mean there is no comparison baseline, not that this feature changed every file. Do not claim those tests are current or unrelated solely from that list.

- **Usable baseline:** follow targeted freshness dependencies. A genuine configuration change, missing evidence or unknown behavioral impact may still require broader discovery under the shared contract; explain that cause instead of treating all rebuilds as onboarding debt.
- **Pre-existing missing baseline/incomplete discovery:** follow the shared contract's bounded pre-review maintenance exception. Review the feature's affected/new tests and evidence, preserve unrelated entries and user decisions, and leave unfinished scope incomplete. Do not silently undertake full onboarding. If an explicit full rebuild is already in scope, complete it under the normal refresh protocol.
- **Unavailable or ambiguous evidence:** retain uncertainty and report what could not be established. If the prior gate/review depends on that unresolved scope, use the existing stop/correction rule outside Final Sync; an incomplete map alone is not a passing validation result.

## Keep the model inputs bounded

Keep the full mechanical inspection result in approved temporary storage or in process memory. Return a compact summary: per-location readiness/refresh reason, unavailable repos, counts of changed/stale items, and the affected test/evidence paths. Read full entries or source snippets only for relevant candidates; avoid dumping repo snapshots, hundreds of paths or the entire map into each tool response. Reuse an inspection result until inputs change; a final inspection after metadata edits may be needed for baseline validation.

When delegation is warranted, give the agent this bounded assignment:

> Maintain the supplied affected test identities and UC/domain relationships against the final code/docs. Here are the repo roots, affected paths/tokens, baseline/completeness summary, relevant prior evidence and map location. Read the shared mapping contract, strategy and relevant assertions/dependencies as needed. Preserve unrelated entries and user decisions. Do not repair pre-existing onboarding, reread every test, run tests or change source/tests. Report reviewed IDs, changed relationships, preserved uncertainty, map/report paths and whether test selection or validation assumptions changed. If scope must expand, name the concrete dependency or uncertainty and retain unresolved scope when it cannot be established within this maintenance pass.

Do not supply a broad "reconcile the whole repo" brief or copy the full parent conversation. The agent may inspect additional code/docs when a traced dependency requires it; compact inputs must not replace behavioral evidence with filename guesses.

## Save and report the actual outcome

Persist only reviewed changes; record layers on newly assessed tests, retaining `unknown` when needed. Preserve unrelated decisions and entries. Advance snapshots/discovery only after every affected location sharing that baseline has completed the required assessment. A focused pass leaves full baselines unchanged (missing stays missing), unfinished locations `complete: false`, and unassessed tokens unassessed. Use `assessFocused` / `assess --tests` after reviewing every saved relationship for each supplied test to record independent focused freshness, including when no strategy exists. Do not merely name tests that were discovered or executed. Never stamp a fresh baseline to make the map look current.

Address context gaps identified by the clean review before reusing its earlier maintenance assessment. If a cited affected-test relationship is supported by the assertions and final domain/UC guidance, resolve it and retain the evidence. Incomplete discovery elsewhere does not make that relationship unknowable. If the evidence is unavailable or ambiguous, preserve the unresolved relationship with the concrete reason. The prospect of another review cycle is not an evidence blocker; use the existing review/scope checks after the correction rather than omitting it or granting metadata a blanket review exemption.

Validate the saved map, query the affected tokens and generate `.claude/testing/TEST-MAP.md` through `test-map-report.mjs --write` per the shared contract. Keep query uncertainty visible: current focused matches can be selected while broader inventory remains unresolved; onboarding is not required to reuse a supported positive. Report either "affected mappings reconciled" with supporting current-query evidence or "affected mappings updated; existing map remains incomplete", naming the unresolved scope and deferred full refresh. Include actual map/report changes in `context_updated` and the final package.

Reuse the completed gate/review unless the maintained evidence changes their selection or behavioral assumptions. Do not add a full test-suite run to this metadata pass; follow Final Sync's stop rule if affected validation/review is required.
