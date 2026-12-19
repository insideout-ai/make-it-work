**New-run mode override:** Follow [the Implement test-map policy](../../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Final context confirmation

<a id="final-context-sync-1"></a>

## Final context sync

Final Sync runs after independent review returns `CLEAN`. Its normal path is
confirmation-only: confirm the reviewed delivery snapshot, retained documentation
and map-maintenance evidence, and any review context gaps are settled. Routine
authoring belongs to [documentation maintenance before review](documentation-maintenance.md).
Do not repeat that procedure, rewrite unchanged documentation, refresh map hashes,
regenerate `TEST-MAP.md`, start an additional documentation agent or rerun tests
as a final safety check. This applies on Resume and after a correction too.

For `repo_impact_version: 1`, check the current [repository impact](../repository-impact.md)
assessment and reuse justified no-maintenance records for unchanged repos. Keep
supporting repos visible in packaging and tests labelled not required, not passed.

Reuse unchanged `test_map_maintenance` assessments and their retained evidence.
Do not resubmit refreshed evidence merely to show activity. On the ordinary path,
apply `sync-complete` with `context_updated: []`; previously recorded context paths
remain in state. A clean verdict alone does not resolve an outstanding context gap.
Do not package while an essential gap or changed validation assumption is unresolved.

## Newly discovered corrections

A concrete new documentation or mapping error discovered after the target was
reviewed is an exception. Stop the normal confirmation path, identify the gap
and evidence, then use the shared [bounded maintenance procedure](documentation-maintenance.md)
for that correction only, within existing repository/permission boundaries.
Do not reopen unrelated docs or make the routine pass again. If the correction
changes source/test behavior, test selection or validation assumptions, use the
existing stop/correction route for affected Execute validation and Review first.
Avoiding a review cycle never justifies keeping a known inaccurate document.

For `review_scope_version: 1`, `sync-complete` checks the final tree against the
reviewed delivery target. Record actual correction paths in `context_updated`
and updated map-maintenance evidence when needed. A changed delivery tree returns
to Review with an explicit `next_action`; follow it instead of building a package.
This uses the existing review-cycle cap without consuming a fix/replan round.
After current-snapshot independent review, Final Sync returns to confirmation only.

If changes are already present during Final Sync or Final Approval, the existing
`refresh-review` event can request the same recovery. It verifies actual scope
drift: an unchanged reviewed tree cannot consume another review cycle. Do not
call it just to recheck unchanged content. Saved runs without `review_scope_version`
keep their existing disclosure behavior; never retrofit a historical marker or
claim unobserved review coverage. Completed runs retain existing terminal/recovery rules.

## Package transition

For `final_package_version: 1`, successful unchanged confirmation checkpoints
`final-sync → final-approval` and regenerates the dashboard. Older saved runs keep
their existing `final-sync → complete` transition. No state/schema/counter change
is introduced by moving routine authoring before Review.

**Testing summary:** New runs carry script-owned `testing_summary` metadata.
The controller inventories missing strategies at `context-ready` and refreshes
actual methods from verification evidence (or Lightweight independent review)
at `sync-complete`. Do not hand-edit this field or create onboarding artifacts
to remove a note. Final packaging independently checks it; if changed, reconfirm
and rebuild the package with existing approval requirements. Older runs without
the field remain unchanged.
