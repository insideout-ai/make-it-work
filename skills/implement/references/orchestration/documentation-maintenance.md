**New-run mode override:** Follow [the Implement test-map policy](../../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Documentation maintenance before review

When the saved route requires native test-map maintenance, read the complete
[bounded mapping procedure](../final-sync-mapping.md) and
[shared mapping contract](../../../../docs/test-map-contract.md) separately
before inspecting or editing mappings. Reuse complete, current loaded copies;
helper help, search excerpts and fresh hashes do not replace these procedures.
The saved mode override above still decides whether mapping applies.

For applicable mappings, load the affected current assertions, exercised source
and finished documentation before recording reassessment. Reuse already inspected
evidence only when it remains current. Retain the assertion, behavior and
documentation rationale in the existing maintenance evidence; mechanical
inspection output and new hashes alone do not establish that assessment.

Routine documentation and native test-map updates belong before the independent
review target is frozen. This is the single authoring procedure for initial
implementation, fixes and review preparation; it adds no workflow phase.
[Final Sync](final-sync.md#final-context-sync) confirms the reviewed result.

**Reuse completed validation.** Do not run tests merely because documentation or maps were maintained. Retain the completed gate when tested behavior, test selection and verification assumptions are unchanged. A changed delivery snapshot still needs current independent review; an earlier review never certifies changed bytes. If maintenance changes test selection, verification assumptions or source/test behavior, use the existing stop/correction route for affected Execute validation and Review, recording the concrete reason in the current phase. Do not invent a phase transition or label old validation as current for changed assumptions.

## Ownership and preparation boundary

- Implementation/fix workers maintain affected existing documentation within
  their assigned ownership. TDD workers obey approved plan paths and editing
  permissions; this procedure never expands their authority.
- Workers return remaining obligations through existing Discoveries/reports.
  The parent reconciles those obligations, actual added/renamed/changed paths,
  implementation/Execute discoveries and applicable project documentation
  requirements before **every** `review-context` checkpoint and target freeze,
  including the review after a fix. A map-only assignment does not complete the
  documentation assessment.
- Reuse already supplied guidance and maintenance evidence when its inputs remain
  unchanged. Support a no-change result with the relevant inspected/supplied
  requirements and implemented behavior in an existing report or maintenance
  reason. Do not require a separate checklist, per-file justifications, blanket
  rereads, new agent or mandatory test run.
- Complete known affected updates before target freeze; never deliberately postpone
  them to Final Sync. Later nonblocking documentation/context gaps are recorded
  and disclosed under [Final Sync](final-sync.md#record-gaps-without-repairing-files),
  without repository edits. Gaps invalidating requirements or verification retain
  the existing stop/correction rules.

## Bounded authoring procedure

When delegating documentation/test-map maintenance, assign separate evidence
files before dispatch, following [Stage skills](stage-contract.md). For example,
two workers in a new marked run might receive
`make-it-work/DEMO/miw-DEMO-api-docs-w1.md` and
`make-it-work/DEMO/miw-DEMO-web-test-map-w2.md`; honor the saved run's naming
convention. Workers in the same repo also get distinct filenames. Use a fresh
name for another worker/attempt or an occupied path, without a user question.
Collect each exact returned path into the appropriate repo's maintenance
`evidence` list. Each actual documentation/map file has one assigned writer;
other workers return contributions separately. The parent owns any consolidated
report and the existing `review-context` checkpoint. Final Sync records and
discloses later nonblocking gaps without invoking this authoring procedure. Parallel
workers do not append to or replace one shared evidence file.

**Inputs:**

- The full change: `git diff $(git merge-base <base> HEAD)` plus untracked files, excluding `make-it-work/`. When `<base>` has no local branch because it exists only on the remote, use `origin/<base>` in this command.
- Context discoveries collected during the run (from `execute` or the Lightweight report, and from review's context gaps).
- The spec and the current plan, or the Lightweight report when the run has no plan.
- The documentation items of the project's `CLAUDE.md` "After Any Feature Change" checklist and its quick-lookup table — not its commit-time items.

Apply [context discovery's documentation maintenance rules](../context-discovery.md) first. The go-deep destinations below apply where that knowledge base already exists; they do not require creating missing onboarding structure. For other repositories, maintain existing relevant docs or record a reasoned no-change outcome and deferred discoveries in run artifacts. Final Sync subsequently confirms this work; it is not a second authoring pass.

**Reconcile discoveries before reuse.** Compare implementation discoveries with the review findings and final code/contracts. Correct or explicitly mark disproven claims as superseded in the state's Context discoveries and any affected current documentation. Cite the correcting evidence; preserve historical reports and audit rows, linking the correction to the original claim where needed. Retain unresolved contradictions as limitations, using the existing stop/question route for essential unknowns. Do not present an assumption or a refuted discovery as an established fact in reusable knowledge or the final package.

**For each piece of changed or newly learned behavior, choose one:**

- Update the existing `domain-*` or `uc-*` skill that covers it.
- Create a new skill when no existing one fits, and register it everywhere `CLAUDE.md`'s checklist says (Skills Reference, the Functional Domains table in `architecture.md`, the UC table in `product.md` for a new flow, the quick-lookup table).
- Update `.claude/rules/architecture.md` or `.claude/rules/product.md` when the change alters system-level understanding.
- Change nothing, when nothing reusable was learned.

For an existing go-deep knowledge base, preserve its established conventions: UC skills describe what the user does and sees, and domain skills describe how it is built and where the code lives. Keep its size targets and reusable knowledge; do not invoke go-deep to obtain these conventions. Never mention the ticket, its ID, or "this change added…" in product documentation.

Keep maintenance scoped to the implemented behavior and discoveries needed to document it. Do not run or follow `go-deep`, rebuild the repository's knowledge base, or repair unrelated pre-existing documentation. Record broader gaps in Context discoveries with the repo, evidence and deferred work; include material limitations in the final package. A deferred gap does not waive a required implementation, validation or review stop.

Write authorized updates directly within the assigned repository/scope; this adds no confirmation step.
Record actual changed paths in `context_updated` for the parent's `review-context`
checkpoint (or `[]` when none changed); prose alone does not update the field.
Final Sync never invokes this authoring procedure; required corrections use the existing correction route outside that phase.

Resolve each changed context file with `node "<base>/../../scripts/artifact-output.mjs" inputs --root <artifact-root> --source-root <approved-source-repo-root> --context <repo-relative-file>`. Use its returned absolute `context_updated` entry in `review-context`, combining entries when several files changed before review. Artifact and source roots may differ. The resolver checks existence and containment; it does not grant repository approval or editing permission, and the controller retains its approved-repository checks. Use `[]` without a resolution call when nothing changed.

**Reconcile test maps after documentation edits.** For each affected product repo with a map or inspected automated tests, with or without a strategy, follow [references/final-sync-mapping.md](../final-sync-mapping.md) and `<base>/../../docs/test-map-contract.md` against the finished documentation tree. Inspect baseline readiness first, then reassess the affected behavior and documentation with bounded inputs. Pre-existing incomplete onboarding is not an implicit full-rebuild task. Persist meaningful map updates and regenerate `.claude/testing/TEST-MAP.md`; include changed paths in `context_updated` and disclose remaining uncertainty in the final package. Do not modify source/tests for mapping or migrate old metadata.

Resolve affected-test relationships during preparation when assertions and domain/UC guidance establish them. Preserve actual missing/ambiguous evidence or access blockers with their reasons. After review, Final Sync reuses the saved assessment and discloses nonblocking gaps without edits; it does not clear an existing blocker or waive required verification. Evidence that invalidates test selection or prior validation follows the existing stop/correction rules outside Final Sync.
