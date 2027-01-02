**New-run mode override:** Follow [the Implement test-map policy](../../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Final context confirmation

<a id="final-context-sync-1"></a>

## Final context sync

Final Sync runs after independent review returns `CLEAN`. It is read-only for
repository source, tests, documentation and maps, including on Resume and after
a correction. Confirm the reviewed delivery snapshot and reuse retained evidence.
Routine authoring belongs to [documentation maintenance before review](documentation-maintenance.md).
Do not repair files, refresh map hashes, regenerate `TEST-MAP.md`, launch a
correction/documentation agent or rerun tests as a final safety check.
Workflow state, audit, dashboard and generated run artifacts may still be updated.

For `repo_impact_version: 1`, check the current [repository impact](../repository-impact.md)
assessment and reuse justified no-maintenance records for unchanged repos. Keep
supporting repos visible in packaging and tests labelled not required, not passed.
Reuse unchanged `test_map_maintenance` assessments and their retained evidence;
do not resubmit refreshed evidence merely to show activity.

## Record gaps without repairing files

<a id="newly-discovered-corrections"></a>

A nonblocking documentation/context gap discovered after review is deferred
work, not an instruction to edit files. Keep reviewer-reported gaps in the
existing `context_gaps` field and the state's **Context discoveries**. Record any
new gap there as **Deferred documentation work**, with the affected document,
the outdated/missing information, actual implemented behavior and source evidence.
Preserve review reports and their bound evidence unchanged; do not rewrite a
CLEAN report to insert a later discovery or pretend the gap was corrected.

Carry remaining gaps into a **Known documentation gaps** section of the existing
draft PR description, which appears in the final approval package, and disclose
material gaps in completion. For older runs without a package, disclose them in
the completion message and link the run state. On Resume, reuse those disclosures
without duplicates or repairs. Do not require a separate report, approval or
follow-up agent. For example, documentation still saying “warning card” when the
reviewed UI now displays a warning line can be recorded and left unchanged.

Continue only when the gap does not invalidate implementation, an accepted
requirement, required verification, test selection or validation assumptions.
An actual code defect, unmet requirement or invalid verification follows the
existing stop/correction rules outside Final Sync; it cannot be relabelled as a
harmless documentation gap. An existing required-maintenance blocker is not
cleared by recording a disclosure. Do not regenerate maps to fix such a blocker
inside Final Sync or claim unresolved evidence is current.

For unchanged confirmation apply `sync-complete` with `context_updated: []`;
previously recorded context paths remain in state. Recording a gap in excluded
run artifacts alone is not a reason to request another review.

## Preserve snapshot freshness

For `review_scope_version: 1`, `sync-complete` still checks the final tree against
the reviewed delivery target. If repository changes are already present,
including external edits, preserve them and follow the controller's existing
return to Review before packaging. The same recovery applies when a verification
source bound to the target changes or goes missing. The existing `refresh-review`
event can request it during Final Sync or Final Approval when coverage or evidence
is stale. Review uses the current records without rerunning verification.
Do not edit, revert or conceal drift to make confirmation pass. Existing caps,
fix/replan accounting and approval binding remain unchanged. Saved runs without
`review_scope_version` keep their existing disclosure behavior; never retrofit
a marker or claim unobserved review coverage. Completed packages stay historical.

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
