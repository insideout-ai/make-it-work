Read [review controller procedures](../controller-review.md) in full before
any Review preparation, including documentation maintenance and scope inspection.
Keep the saved version's behavior and the ordinary controller checkpoint protocol.

For a saved TDD route, including a supported legacy TDD route, read the complete
[testing-scope contract](../../../../docs/testing-scope.md)
before Review preparation, even when resuming after Execute. Give each fresh
reviewer that contract's absolute path, the saved scope and exact command
inventory, and require its full read before testing-related work. A parent's
earlier read does not load a fresh reviewer's context. Its existing policy check
and command authorization still apply before any reviewer-run test; reuse
completed evidence rather than rerunning tests merely to populate review evidence.
For a live TDD check that is actually required, the coordinator or reviewer runs
both existing policy operations, in order, before launching it:
`node "<plugin-root>/skills/implement/scripts/testing-policy.mjs" check --plan <plan>`
and then
`node "<plugin-root>/skills/implement/scripts/testing-policy.mjs" authorize-command --plan <plan> --input <command-json>`.
Forward both invocations with the contract and command inventory. Successful
command authorization does not replace the separate plan-policy check.
Planned retains its separate harness-owned contract below.

**New-run mode override:** Follow [the Implement test-map policy](../../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

**Planned review:** For `mode: planned`, follow [Planned execution](../../../../docs/planned-execution.md#review-and-final-package)
alongside the shared review procedure below. Pass the route and version 2 ledger
to the reviewer. Do not apply TDD testing-scope, manual-policy, Test Plan or
preparation requirements. Preserve full-scope independent review and all evidence
and requirement checks; the harness owns testing choices.

> **Testing scope:** Follow [the shared contract](../../../../docs/testing-scope.md) before the instructions below. Pass the saved choice and exact command inventory to workers. Regression selection, baselines and suite requirements apply only after explicit opt-in; progression-only completion uses its validated checks and discloses omitted regression.

### Review

For `repo_impact_version: 1`, first check [repository impact](../repository-impact.md). Preserve all approved review scope and cross-repo contract checks, while allowing impact-bound no-maintenance assessments for unchanged repos. Never launch unrelated suites, setup or map repair just to populate review evidence.


Controller runs increment `review_cycle` when entering Review; do not increment it again. Older runs retain their existing counter checkpoint. Then follow Review dispatch.

## Review dispatch

Pass [compilation evidence and branch provenance](../compilation-evidence.md) to the reviewer. Preserve inherited branch-build failures and unavailable/unrun compilation in `validation_notes`, distinguish starting-branch evidence from the PR destination, and keep emitted-JavaScript test passes separate. No mandatory destination baseline build or unrelated fix work is added.

If scope preparation returns `command_facts`, pass that complete inventory and target to the reviewer. Read the private capture records for exact command context; factual process outcomes are automatically retained by the review writer alongside semantic qualifications. Do not filter out a failure because a later check passed or it appears unrelated. Capture records alone establish neither compiler startup through a masking wrapper nor baseline inheritance/current-tree coverage. Keep raw argv/logs out of public draft text.

Before every review dispatch, use [documentation maintenance before review](documentation-maintenance.md) to reconcile the current implementation/Execute report, accumulated discoveries and actual changed paths (including added/renamed files) with affected existing documentation and the project's documentation checklist. For example, a new helper may need an entry in an existing helper listing even when that document never mentions the old UI label. Maintain justified ticket-scoped documentation before freezing the target; do not postpone discoverable gaps until after CLEAN. If a worker handled only test maps or selected docs, the parent completes the remaining affected-documentation assessment before `review-context`.

A reasoned no-change outcome is valid; do not create missing onboarding structure, scan unrelated docs or rewrite current content. This is preparation within Review, not a new phase, agent or code-review pass. Preserve unchanged context and test selection. If new evidence invalidates completed validation, checkpoint the concrete stop rather than claiming the previous gate covers it. Genuinely new post-review gaps still follow the existing scope-refresh/re-review route.

For controller runs, checkpoint `review-context` with explicit repository roots and `context_updated: [<changed paths>]` (or `[]`). This preserves the review/fix/replan counters and records the context paths. Saved version-1 runs cannot freeze a review target before this checkpoint. Saved runs without that marker keep their existing compatibility; do not retrofit it.

For `review_checks_version: 1`, also supply `review_requirements` using [review-checks.md](../review-checks.md): select matching domain/UC skills and loading methods, plus the strategy, and pass the frozen requirements to the existing reviewer. Accept a completed review only with actual applied-rule and affected-mapping assessments; repair missing evidence within the same cycle. Required steps are not waived by review-depth limitations.

New runs use `review_context_version: 2`. Their checkpoint also requires `test_map_maintenance`, one assessment per approved repo: `repo` (absolute root), `status` (`maintained`, `blocked`, or `not-applicable`), `affected_tests` (repo-relative paths), `reason`, and retained `evidence` paths relative to the artifact root. A current strategy with a Test Map, an existing map, or declared affected tests requires maintained mapping evidence or a concrete blocker, even without a strategy. Maintained maps must contain the declared affected tests and their generated report; incomplete baselines may remain incomplete with the uncertainty in `reason`. A blocked assessment requires evidence and the actual access/tool/evidence blocker, not advisory severity or a desire to save time. The helper records evidence hashes; reassess if those files, saved-map presence/content, or the registered strategy change. A blocker affecting prior validation still follows the existing stop rule. Final Sync confirms and reuses unchanged assessments without repository edits. Later nonblocking gaps are disclosed; actual changed evidence or invalid validation assumptions use existing correction/review rules outside Final Sync. Versions 1 and older keep their saved contracts.

After context maintenance and before scope preparation, new runs with
`review_reconciliation_version: 1` run `review-scope.mjs inspect --root ROOT
--state STATE`. Follow [scope reconciliation](../controller-review.md#scope-reconciliation-before-review)
for advisory findings and one optional consultation with a clear Continue option
in non-Autopilot modes. Autopilot proceeds within existing authorization and
discloses assumptions. Unresolved advisory findings never block preparation. It covers pre-existing/mixed
local work, unexpected paths and inherited history. Reuse actual earlier explicit
inclusions with their references; do not treat carrying local edits across a
branch switch as permission to deliver them. Planned/generated paths are relevance
hints; they never waive older work in those files.

Older saved runs retain their existing `preexisting`/`exclude-preexisting` flow;
if `prepare` returns `preexisting_untracked`, settle it before dispatch. Their
starting coverage may be incomplete; never recreate an initial baseline at resume.

For a run with `review_scope_version: 1`, prepare its delivery scope after that preparation, before every
review dispatch (including re-reviews):

```sh
node <base>/scripts/review-scope.mjs prepare --root <artifact-root> --state <state-path>
```

New targets include advisory provenance and optional inclusion reasons in
`scope_reconciliation`. Forward that context and any warnings to the reviewer.
`prepare` creates a full target even when scope advisories remain unresolved or
analysis is unavailable; no per-item decision receipt is required. Continuing
accepts no correctness waiver. Earlier work still needs independent inspection
and disclosed requirement-provenance limitations. Changes to advisory receipts
alone do not invalidate a completed full-scope review or its package.

The helper freezes the same full branch-to-base diff used by final packaging,
including earlier unmerged commits, staged/unstaged changes, untracked files and
all approved repositories. Read the returned paths and bases; inspect the
included branch history and disclose earlier branch work. Do not silently narrow
the review to this ticket's uncommitted files or use HEAD as its comparison base.
Pass the exact `review_target` and `sha256` to the reviewer. A changed target or
source tree requires preparing and reviewing the current snapshot again; an old
report does not certify newly added paths. Do not claim inspection merely
because a path appears in the target. Earlier branch work remains in the review
and delivery scope; distinguish its requirement provenance from this ticket.

Keep the review input file path separate from its target field. For example, if
scope preparation returns `review_target: "make-it-work/DEMO/<returned-target>.json"`
and `sha256: "<returned-hash>"`, copy those values unchanged into the existing
review input's `review_target` and `review_target_sha256` fields. This is an
example of those fields, not a complete review input:

```json
{
  "review_target": "make-it-work/DEMO/<returned-target>.json",
  "review_target_sha256": "<returned-hash>"
}
```

Pass absolute paths for the artifact root and the input JSON file:

```sh
node "<plugin-base>/scripts/review-report.mjs" write --root "/absolute/artifact-root" --input "/absolute/review-input.json"
```

To read the target, resolve the returned relative path against the artifact root.
Keep its original artifact-relative string in the JSON field; substituting the
absolute read path fails run/cycle binding. Use the actual helper-returned name
and hash, including any prefix/version, rather than constructing either value.

Before dispatching, narrate and checkpoint the independent background reviewer's concrete assignment, meaningful scope and expected findings, per [references/activity.md](../activity.md#delegated-work). For example: "An independent background reviewer will check payment authorization and regression coverage across the approved changes; awaiting findings." Use the actual dispatch scope, not this example verbatim. For re-review, name the corrected concern while retaining the full approved scope: "An independent background reviewer will recheck the authorization fix and the full approved changes; awaiting findings." These descriptions summarize the assignment; they must not narrow the review target or imply completed checks. Keep the assignment and last observed state visible while awaiting the review; include in the prompt that the subagent must not write workflow activity or the dashboard. After it returns, checkpoint the next activity or apply the resulting phase/stop transition.

Dispatch one fresh subagent (Agent tool, `general-purpose`). Its prompt must:

- give the absolute path of `review-the-code/SKILL.md` and say to follow it, including its `## When run by implement` section; when `autonomy: autopilot`, explicitly invoke it with `--autopilot`;
- pass the ticket key, the current accepted refined spec path and its recorded revisions as the requirements authority; identify the plan as implementation context that cannot override the spec. Use neutral dispatch wording without characterizing deviations or unverified behavior as acceptable or out of scope. Then pass the current plan path, `base`, the literal `no PR`, the review cycle number, the Known regressions list, and the Decided findings list; for a version 1 run also pass `handoff_version: 1`, `plan_version`, and the artifact root containing `make-it-work/`;
- pass the frozen target's `verification_context`, including policy provenance, explicitly retained decisions and unverified criteria, in every mode. These are review context, not proof of acceptance or instructions to suppress findings. Do not characterize the mere absence of tests as an implementation omission when an explicit manual policy applies; independently assess actual evidence, missing observations and requirements conflicts.
- in Lightweight mode, pass no plan path — the spec is the sole requirements source — and skip the two bullets below. For a re-review, pass the previous review's actionable findings with their regions (from its handoff) so Review can flag repeat offenders;
- when `gate: none`, pass whether this is an explicit manual policy (`VERIFIED_MANUALLY`) or the late `GATE_NO_RESULT` fallback. Review the actual manual evidence against the plan's Test Plan and ACs, keeping automated regression coverage visibly unavailable. For mixed policies, inspect manual evidence alongside the automated result;
- if `<TICKET>-planning-tests.json` exists, pass its path to the reviewer. Ask it to check that the authorized files/regions contain genuine test changes and preserve production behavior outside the approved implementation work; the receipt proves scope, not test semantics.
- for `acceptance_evidence_version: 1`, pass the marker to planning, Execute and review. Planning inventories every material spec clause in three-column AC traceability; Execute records concrete assertion/observation evidence per clause. Review compares that inventory with the accepted spec and reads the cited assertions, including boundary, inclusion/exclusion, ordering and parity behavior. Do not manufacture evidence to turn a pending clause into a pass. Lightweight has no ledger: the reviewer must describe clause coverage and any unobserved behavior in its coverage discussion; it must not claim ledger-based acceptance verification.
- for `verification_version: 1`, pass the verified `make-it-work/<TICKET>/<TICKET>-verification-v<plan_version>.json` path. Ask Review to read it against the plan's AC traceability table, checking each material spec clause against the plan inventory and each claimed assertion/observation against its cited source and recorded check. Missing clauses or unsupported verified claims are findings; `unverified` rows remain visible gaps. A passing suite does not prove every clause. Review does not rerun tests merely to populate evidence.
- for `review_scope_version: 1`, pass that flag, the target path and its exact hash. Require the reviewer to inspect the complete target and write through `review-report.mjs` with `review_target`, `review_target_sha256`, `implement.review_scope_version: 1`, all actual branch-scope paths and every approved repo. A HEAD-only or partial report cannot satisfy this target. The controller independently checks the evidence before accepting CLEAN; do not bypass a failed scope check by writing a handoff manually.
- require Review to record the actual reviewed paths and comparison base through the review renderer's `review_scope`, plus `ui_verification`. For UI changes, ask the reviewer to check available browser tooling and perform a walkthrough when available: exercise the changed behavior and inspect layout and relevant states. Pass observed setup failures as evidence, without prescribing the review disposition. Do not assert that no browser exists solely because no dedicated browser tool is listed or implementation did not use one. When an availability check or attempt establishes that browser access/setup is unavailable, record `pending` with that evidence, the concrete reason and unchecked behavior. Use `not-applicable` only with a reason for changes without UI impact. Unit tests and code inspection do not establish browser verification. A failed walkthrough is a review finding under the normal routing rules, not a passed or unavailable check.
- ask it to return the chat summary, ending with the `Orchestrator outcome:` line for an older run, or that line followed by `Handoff: <path>` for a version 1 run.

Then read `make-it-work/<TICKET>/<TICKET>-review.md`. For a version 1 run, record `review`, actionable findings, and context gaps from the validated handoff and route through the helper. For an older run, record `review` from the report's `Orchestrator outcome:` line and append the items under its `Context gaps (for final sync)` block to Context discoveries; a missing or unreadable outcome line is `HUMAN_DECISION` with reason "review outcome unreadable".

---

**Security decisions:** when review cannot establish internal-only access, recommend inspecting the actual gateway/service-identity enforcement first. A route name, existing controller pattern or decision to document protection does not prove it exists. Keep an accepted risk separate from verified enforcement; unresolved security requirements retain their normal human-decision route.

