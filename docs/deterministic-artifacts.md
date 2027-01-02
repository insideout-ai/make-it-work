# Deterministic artifact helpers

These helpers own mechanical operations. Read the section for the current skill only. Semantic analysis supplies the inputs; scripts validate relationships and render derived output. None of these helpers grants permission to write to an external service. Do not switch tools/paths to bypass denied writes.

## Draft and evidence inputs

New delivery-aligned review targets inventory run-local command captures using `scripts/lib/command-facts.mjs`. The writer adds generated process qualifications alongside semantic review notes; final packaging verifies/binds the same record and raw-log hashes. New targets also record `verification_context.evidence_sources` with the saved implementation or Execute report and applicable ledger pointers and SHA-256 hashes. A null hash means the referenced file was missing at preparation. Changed hashes use the existing review-refresh path. Saved targets without these optional evidence fields retain their contract. Generated delivery qualifications contain no raw argv, logs or paths. Already-bound missing records remain unknown, and changed facts use the existing review-refresh route without command reruns or a new gate. See [compilation evidence](../skills/implement/references/compilation-evidence.md).

Worker evidence destinations are reserved by `artifact-output.mjs allocate --root <artifact-root> --directory make-it-work/<TICKET> --name worker-evidence.json`. Each call exclusively creates a new UUID-suffixed file, follows marked/legacy naming, and returns absolute `file`/`relative` paths. Allocate before dispatch and reuse that path for the same worker's continuation; an empty reservation is not completed evidence. `resolve` retains its existing non-reserving contract.

`artifact-output.mjs inputs --root <artifact-root> --plan <saved-plan-reference>` returns the existing plan's absolute path. Add or use `--source-root <selected-repo> --context <repo-relative-file>` for an absolute `context_updated` entry. These read-only lookups reject escapes and do not grant repository selection/edit permissions. Implement's controller still validates approved roots.

For final delivery prose, `final-package.mjs draft` reads three literal prose files from the active run directory and writes the existing final-draft JSON. Its optional explicit `--body-width` formats only commit-body prose before package build/approval; it never evaluates text or repository configuration. See [final-package procedure](../skills/implement/references/orchestration/final-package.md). Existing draft JSON/package manifests and approval hashes retain their contracts.

## Repository identity

Use `repo-identity.mjs identity --root <selected-repo>` before writing a test
strategy or test-map namespace. It returns the canonical `repoId` and the
selected Git `root`, preserving a recorded strategy/map ID when available.
Readable, conflicting recorded IDs stop for explicit resolution. A malformed
map with a valid strategy ID returns a warning and retains that ID; it does not
bypass the map's normal refresh/discovery rules. Neither artifact is rewritten
by identity lookup.

For fresh linked worktrees, the fallback comes from Git's main working-tree
metadata rather than a temporary directory name. Fresh bare-owned worktrees or
unresolvable owner layouts need an explicit recorded token-safe ID. Existing
IDs, including historical temporary ones, are never migrated automatically.

Use `regression.mjs resolve --root <invocation-root> --repo <prefix>` for token
lookup; `--workspace-root` is optional and must name an already selected
workspace. It prefers a matching current checkout, supports recorded IDs in
renamed folders and directory aliases, and searches only immediate Git roots
within supplied boundaries. Multiple matches require explicit checkout
selection. Use returned `root` for tests and `repoId` for map tokens. Main-tree
metadata supplies a default name, never permission to run code in another tree.
Within implement, approved workspace IDs/roots remain the execution scope:
resolve identity in the approved checkout, keep its approved ID in manifests
where the contract requires it, and use its canonical test ID for map queries.
Neither identity nor token lookup widens approved scope or changes branches.

## Refinement questions

Before Phase 5C handles an offline file, run `node <plugin-root>/scripts/questions.mjs inspect --file <questions.md>`. Use its conflicts, unanswered IDs, active TBD count and decision IDs rather than manually counting checkboxes or evaluating nested conditions. Only active questions enter the Decision Log. Conflicts remain hard stops under Autopilot. Reverify code premises and reconcile conflicting hand-entered/Slack answers under the existing semantic contract; the parser does not settle them.

A skipped gate leaves its descendants `blocked-by-tbd`, recursively, rather than `not-applicable`. These count as unresolved TBD items and remain in `unanswered`, but do not enter `decision_ids` until actually asked. Defer them until the gate is resolved; carry them into the Product handoff or final TBD list with their conditions. Only a resolved answer that rules out the condition makes a question `not-applicable`.

For live refinement/planning, first identify semantic question dependencies, then pass `[{"id":"Q1","depends":[]}, {"id":"Q2","depends":["Q1"]}]` to `questions.mjs waves --input <json>`. Use the returned batches (maximum four) and recompute after answers materially change the graph. The helper detects missing IDs/cycles; it does not infer dependencies from prose.

`exactSlackAnswer` accepts an exact option label or letter, or the full answer to an open question. Natural-language ambiguity stays unresolved for the existing model/user path. Slack recipient selection, source provenance, latest-message precedence, delivery reconciliation and code drift remain outside this parser.

## Documentation inventory

Run `context-inventory.mjs inspect --root <repo> [--days 30]` before go-deep prior-run/repair/naming decisions and implement's Context check. It reports signals, missing completeness pieces, referenced-but-missing skills, frontmatter/size warnings, naming convention and next domain ID including missing/reserved references. Existing unnumbered repositories retain that convention; mixed naming is a visible decision to resolve, never an automatic renumbering. Allocate new IDs once from this inventory and pass exact names to writers.

With a selected 10/30/60/90-day window, the helper compares actual commit paths with explicitly declared code areas in documentation tables and returns stale candidates plus touching commits. An unavailable Git scan stays unavailable. Changed code only identifies a candidate for semantic reassessment; it does not prove the document is wrong. Prose-only/undeclared code ownership still requires the existing model analysis. The helper writes no project files, changes no permissions, and does not replace content-quality review.

## Test strategy consistency

Before saving/returning a strategy, run `test-strategy.mjs check --file <candidate> [--input <decisions.json>]`. When a discussion selected layers, supply `{"selected_layers":[{"layer":"Component","status":"planned"}]}` from those actual decisions. The validator checks projection into Layers/destinations/guidance, planned/deferred example commands, and Test Locations activation. Legacy rows without Status remain configured; it never promotes tooling based on a proposal. Actual runner discovery and behavioral coverage adequacy remain semantic.

After both strategy/map artifacts are saved and validated, use `test-strategy.mjs pointer --root <repo>` for the CLAUDE.md pointer. This is an explicit script-write exception to DTS's Write/Edit-only rule for this narrow operation. It validates the saved artifacts and matching Repo IDs, keeps other rows/content, and inserts exactly one canonical pointer under Other Skills. Missing CLAUDE.md/Skills Reference is reported without inventing it. A changed pointer returns a `reassess-map` next action and a bounded read-only packet of actual post-edit context, assertions and referenced mapping evidence. The read-only `test-strategy.mjs evidence --root <repo>` command can retrieve the packet again without another pointer write. Skill hooks hold a truncated delivery until that data is retrieved in full; the checks do not judge semantics. The packet reports deferred/unavailable inputs explicitly and performs no semantic assessment or baseline write; review the contents and complete remaining reads before claiming reassessment. Complete the affected locations' semantic reassessment after the pointer edit, then take final snapshots/discovery and generate the report, as Phase 6 requires. The helper never advances map baselines or stamps freshness to hide stale relationships.

After the final authorized map save, regenerate `.claude/testing/TEST-MAP.md` with `test-map-report.mjs --root <repo> --write` per the shared [test-map contract](test-map-contract.md#developer-report). The report projects per-test layers, relationships, focused-assessment records, uncertainty and evidence without running tests or advancing snapshots. Schema-v2 focused map assessment uses the read-only `test-map.mjs assess --tests JSON_ARRAY` candidate generator; it does not advance full-inventory baselines or require a strategy. Upgrade installed helpers together for v2 support. `--check` detects drift from the saved map and feature labels; it does not establish semantic freshness. Read-only regression/review and coverage-only workflows do not write it.

## Slice artifacts

Present the approach choices directly in assistant chat before running backlog-generation helpers or writing backlog input, then apply the skill's selection policy. A user-specified approach needs no invented alternatives. For automatic standalone choices, prepare structured candidates and run `slices.mjs preview --input <absolute-approaches.json>`: `title` and 2–3 `options`, each with `label`, `fit`, `tradeoff`, and `examples` containing 2–3 distinct example slice titles; exactly one has `recommended: true`. It renders without writing artifacts. Present its heading, labels, fits, tradeoffs and all example titles in assistant chat and announce the automatic choice; added explanatory prose is allowed. The skill's PreToolUse hook verifies the paired preview result and actual parent chat before standalone `check`, `render` or `write` calls whose approach carries the Autopilot marker. Use absolute input paths. The Stop hook verifies that the latest successful writer's exact `chat_summary` appeared in parent chat. Hooks ignore tool payloads, child messages, unrelated commands and prior user turns, and retain repair tools when runtime evidence cannot be read. With skill hooks active, end the preview as a standalone assistant response. Stop verifies buffered chat, saves a local confirmation bound to the session, user turn and preview content, then automatically continues generation. The confirmation under `make-it-work/miw-slicing-chat-*.json` contains hashes rather than chat text and prevents transcript-flush races. It creates no user approval wait. Explicit user choices and parent-owned Epic re-slicing retain their existing routes.

Draft semantic slices in one version-1 JSON object with `title`, `goal`, optional `source`, `approach`, `rationale`, `assumptions`, `open_items`, and `slices`. `open_items` renders a separate **Open questions** section; do not classify unresolved questions as assumptions. Each slice has stable `id` (`S-1`), `title`, `summary`, complete story/technical-task `content`, `hard` predecessor IDs, `recommended` predecessor IDs, `reasons` keyed by predecessor, and optional named `external` prerequisites. Select boundaries, value, actual dependencies and risk ordering with the existing skill analysis; do not invent relations to fill a graph. Derive each `summary` from its slice `content` and check that every promised behavior has acceptance criteria or completion evidence there. Keep unresolved questions out of promised outcomes and retain proposal/assumption qualifications. Graph validation and saved-byte verification do not establish this semantic consistency.

### Self-contained slice briefs

Newly authored sets supply `goal`. Each individual file and overview backlog entry includes the epic title, goal when supplied, and slice contribution (`summary`). Each slice's existing `content` carries its story/objective, scope and relevant exclusions, complete criteria/evidence, and applicable design constraints, concrete interface contracts, compatibility rules and accepted decisions. Copy the applicable substance, with provenance, rather than relying on opening the overview or design. Unavailable context and unresolved contracts remain explicit open items, outside firm promises. These are authoring and semantic-review requirements; the graph checker cannot prove completeness from prose or file verification.

Hard-edge `reasons` explain exactly what the dependent consumes from its prerequisite. The same graph renders **Hard prerequisites**, **Required by** (direct hard successors), **Recommended after**, and **Recommended before** (direct recommended successors), using readable IDs, titles and full reasons. Empty sections say `None`; recommended relationships are sequencing advice only. External prerequisites remain named text under hard prerequisites. No reverse-dependency input, inferred transitive edges, or per-slice full graph is added. The overview retains the full map, flow and MVP boundary. All briefs derive from the same data; revisions regenerate reverse relationships for neighbors as well as the edited slice without changing unrelated authored content.

This extends rendering and authoring without changing schema version 1 or adding required JSON fields. Legacy inputs remain readable without a fabricated goal or invented design detail; rendering alone does not certify them as self-contained. Existing saved artifacts are not rewritten except through the normal explicit revision flow. Jira descriptions preserve the complete substantive brief while replacing local navigation with readable IDs/titles and confirmed remote links where available; publication does not provide ongoing synchronization.

Run `slices.mjs check --input <json>` to validate references/reasons and hard cycles. Optional `stages` is an ordered array of arrays of IDs, each slice once with every hard predecessor earlier; otherwise the helper derives feasible parallel waves. Optional `mvp` IDs receive their hard-prerequisite closure. If that closure includes every slice in a multi-slice epic, supply `mvp_rationale` explaining why an earlier useful outcome is unavailable; this rationale is rendered in the overview. The overview always states dependency-feasible parallel candidates (with a separate safety qualification), or explicitly that none exist, and identifies the absence of recommended sequencing. Recommendations remain advice, not execution barriers.

Use `slices.mjs write --input <json> --directory <project-root>/make-it-work` instead of independently authoring diagrams/tables/files. The helper allocates one timestamped collision-safe prefix for the entire set and generates the overview, index, Mermaid with unlabeled dependency arrows and a legend, a compact implementation-flow table with full dependency reasons and complete slice content in both the overview and linked handoff files from that same graph. The writer reads back every saved file and verifies its bytes against the graph-rendered content before returning `saved_files_verified: true`. This verifies the saved diagram, dependency reasons in the flow, and local link targets. Include its returned `chat_summary` verbatim in chat; this keeps the index rows and values consistent with the saved overview (chat links individual files; overview links its full sections internally), names the first slice in the initial stage as the recommended starting point, and includes a clickable absolute link to the verified saved overview. Generated slice links target a file in the set or an ID-based section anchor in its overview. Jira opt-in and publish/link operations remain separate and use the generated IDs/content; a saved artifact never authorizes publication.

## Epic artifacts

After the discovery interview and semantic analysis, supply `epic.mjs write --input <epic.json> --directory <project-root>/make-it-work [--existing <prior.md>]`. The version-1 input has `title`, `mode` (`product` or `technical-debt`), selected `categories`, optional global `open_items`, `out_of_scope`, and `decisions`. Each selected category uses its catalog `id`, `assessed: true`, explicit semantic `ready`, optional `applicable: false` for genuinely inapplicable optional sections, complete Markdown `content`, `open_items`, `exclusions`, and `unconfirmed` when relevant. Do not supply unselected categories as assessed. The model still decides applicability, content quality and materiality; the renderer only enforces/project those decisions.

Decisions use `topic`, `decision`, optional stated `rationale`, and status `Confirmed|Proposed|Open / Deferred|Out of scope`. Confirmed entries require `source: user|project-policy` and an actual `reference`; proposals/defaults cannot confirm themselves. Preserve autopilot markers in the supplied text. The helper owns fixed section order, Draft status, inline/consolidated open items, assessed readiness boxes, Not assessed list and stable decision-status ordering. With `--existing`, canonical unselected sections and unrelated custom sections are preserved. Supply the full retained decision/open-item history when revising shared sections.

In standalone autopilot, represent each automatic decision once as `{topic, auto_resolution}` in that same `decisions` list. `auto_resolution` is the complete shared decision-log entry, including `phase`, `site`, `kind`, `chosen`, `rationale` and any question/options fields. The epic renderer derives its Proposed row from `chosen` and `rationale`; do not supply a second `decision` string or status for that row. After the epic is saved, pass the **same epic input file** to `decision-log.mjs write shape-the-epic --root <project-root> --input <epic.json>`. It extracts every nested resolution and removes the input file after reading, just as for ordinary decision arrays. Keep confirmed facts and open decisions as ordinary rows. No second log payload is needed.

Put material unknowns and unconfirmed dependencies in each affected category's `open_items` or `unconfirmed`, not only in prose or the global list. The renderer leaves that category unchecked whenever either carries unresolved content, regardless of its supplied `ready` flag. User-confirmed targets do not confirm their missing measurement definitions; represent those as separate open decisions.

The writer saves a new timestamped collision-safe artifact. It does not publish, infer ownership, approve a draft, or validate Gherkin meaning. Existing explicit user requests for an in-place edit retain their requested destination; render first and apply only that authorized edit through the normal file tool. Jira publication continues to use the full latest saved artifact and its existing read-back verification.

## Epic orchestration

When `drive-the-epic` runs the shaping and slicing stages, use `epic-workflow.mjs` and [its controller contract](../skills/drive-the-epic/references/controller.md). It calls the same artifact writers with the dedicated run directory, adds source references (the epic renderer accepts optional `source`), and checkpoints progress, decisions, HTML, review waits, and the per-slice implementation handoff. Its stage-specific destination rules replace standalone root-level artifact/log destinations. Preparation does not start implementation workers or grant Jira publication permission. After preparation, the opt-in [implementation-session helper](../skills/drive-the-epic/references/implementation.md) can launch and track one separate interactive run at a time; it grants no checkout or delivery approval.

## Repository assessment collection

After resolving the workspace boundary under find-the-repos, use `repo-assessment.mjs inventory --root <workspace>` for immediate Git repos, including `.git` files. It also retains names in workspace-root CLAUDE.md tables with a Repo/Repository column, including missing checkouts. Other metadata formats supply their names through `named_repos`. It does not climb arbitrary ancestors or decide whether siblings form a system. Use `collect --root <workspace> --input <queries.json>` with compact `terms` (1–8), optional grounded `followup_terms`, and optional metadata-named `named_repos`. It visits each candidate once, collects source/line-qualified catalog and CODEOWNERS evidence, and runs at most two bounded searches (20 files/60 matching lines total per repo).

Save the report with `repo-assessment.mjs report --root <workspace> --input <report.json>`. Input contains `ticket`, complete `markdown` with one `## Assessment Evidence` section, optional `named_repos`, and `assessments: [{id, status, owners, docs, skills, search, flags}]` carrying the actual inspected evidence as text. Status is Definite, Possible, No match, Excluded, or Not assessed / unavailable. The writer replaces that section's table with one row per inventory candidate; missing checkouts remain unavailable with `absent on disk` regardless of a supplied match. Present candidates without supplied conclusions remain visibly unassessed. All other report sections come from the semantic assessment. It saves the existing canonical `make-it-work/<TICKET>/<TICKET>-repos.md`; use `report_path` for an established legacy path inside make-it-work. Read the current report before revising it and preserve user content in `markdown`. The returned `file` is the path to link in chat. A denied report write retains the skill's existing failure handling.

Use these actual matches/queries/limitations in the one existing report. Truncated/failed searches are incomplete, never evidence of absence. Simple catalog scalars are extracted without executing YAML; unsupported catalog syntax is returned as raw unparsed evidence. Root and .github CODEOWNERS rules remain separate; the helper never claims effective platform ownership. The model still assesses code context, documentation, concept-specific expansion, Definite/Possible tiers and feature completeness. Reuse collected results; do not repeat equivalent searches or broaden the workspace without the skill's actual concept-specific evidence.

## Review reports

Working-tree reviews supply `review_scope: [{repo: "app", base: "main", scope: "branch" | "working-tree", paths: ["src/view.jsx"]}]`, with `repo` naming an explicit `repo_roots` key. `branch` snapshots merge-base-to-working-tree diffs; `working-tree` snapshots HEAD-to-working-tree diffs. Include only paths actually inspected. The writer saves `<TICKET>-review-evidence.json` bound to the report hash; final packages compare per-path diff hashes against delivery's full branch diff. Missing/changed evidence is disclosed as unknown/partial coverage, including earlier changes in the same path and post-review documentation edits. The evidence is bound into package freshness and delivery checks. Older reports without evidence remain unknown; normal package rebuild rules apply.

Supply `ui_verification: {status: "passed" | "pending" | "not-applicable", note: "actual observations or concrete reason"}`. Use applicable earlier browser observations for `passed` and cite their source. Use `pending` for missing, stale, incomplete or failed observations and name the unchecked behavior. Record observed defects as findings. Review reads the existing evidence and does not perform the walkthrough. Unit tests do not establish a browser observation. `not-applicable` needs a no-UI-impact reason. Missing evidence defaults to pending. Packages, completion summaries, delivery previews and generated PR descriptions preserve both scope and browser limitations. These disclosures do not add user approval gates or waive existing review/manual-policy stops.

After the adversarial semantic review, use `review-report.mjs write --root <artifact-root> --input <review.json>` for both report tiers and, on version-1 handoff runs, the JSON handoff. Input has `version: 1`, `ticket`, `branch`, `commit`, `coverage`, `findings`, optional `solid`, `preexisting`, `context_gaps`, `known_regressions`, `decided`, and explicit `repo_roots` keyed by repo ID. Each finding supplies `severity`, `claim`, inspected `evidence`, `locations: [{repo?,file,line}]`, optional `rule`, `requirement_violation: true` with a precise `requirement` citation for an accepted-spec violation, and in implement mode `route`, stable `region`, and `introduced_by_fix_of` (or null). Set `working_tree: true` for local uncommitted reviews; otherwise use an exact hex commit or HEAD and the helper reads locations at that Git revision.

Supply `implement: {plan_version,review_cycle,handoff_version:1}` for version-1 handoff callers. Older implement callers still supply `implement` but omit `handoff_version`: they receive routes and outcome lines without a new handoff. Standalone callers omit `implement`. In implement mode, each finding explicitly chooses `route: fix|replan|human|advisory`. Routes `fix`, `replan` and `human` are actionable at every severity, including Minor; `advisory` is allowed only for nonblocking Minor nits. A declared `requirement_violation: true` requires a criterion citation and an actionable disposition; advisory routing is rejected regardless of Minor severity. The optional `actionable` boolean must agree with the route; contradictory input is rejected rather than silently dropping a fix. Advisory findings stay visible as unfixed in both report tiers and the final package, but are excluded from the actionable handoff. Standalone Minor findings with no route retain their advisory default; standalone Major/Critical findings cannot be hidden. Older implement inputs that used `route: fix` with `actionable: false` must explicitly choose `route: advisory` instead. Existing saved reports/handoffs are not rewritten. The helper derives counts, verdict, route precedence and Markdown/JSON from one findings list, validates source file/line bounds before saving, and allocates a fresh review handoff. Known hosted source links may be supplied as a location's `url`. Display its returned summary. Location validation checks existence and bounds, not whether the finding is true; source-chain verification, severity/business impact, semantic route choice and adequate review coverage remain the reviewer's responsibility.


### Review and delivery scope

Fresh implement runs (`review_scope_version: 1`) prepare a frozen delivery target
with `skills/implement/scripts/review-scope.mjs prepare --root ROOT --state STATE`.
The target contains all selected roots/bases and the complete binary-safe diff,
including earlier branch commits. Pass its returned path/hash to independent
review. The report input must include `review_target`, `review_target_sha256`,
`implement.review_scope_version: 1` and branch-scoped evidence for every path.
The renderer rejects HEAD-only, omitted-path or drifted targets before writing
a clean report, evidence or handoff. The controller separately validates CLEAN.
Final sync routes changed delivery content back to independent Review under the
existing cap. Final packages require full matching coverage and bind the target
and its diff artifacts. Later final-approval drift uses `refresh-review`; the
helper refuses an unchanged tree. Standalone reviews and legacy saved runs keep
the existing partial/unknown-scope disclosure behavior.

### Clause-level acceptance evidence

New Implement runs carry `acceptance_evidence_version: 1` alongside `verification_version: 1`. The accepted plan has three-column AC traceability (`Acceptance criterion | Requirement clause | Test scenario`); acceptance rows preserve each exact clause. Verified rows require the cited step/scenario/type to contain a concrete assertion or manual observation with `clause`, `expected`, `observed`, and `source`. The controller and final package reject name-only evidence or omitted planned clauses; explicit unverified rows remain pending. Package and dashboard summaries aggregate all clauses/scenarios under each criterion. The independent review compares the inventory to the spec and inspects cited evidence for semantic coverage. Historical runs are not migrated. See [verification contract](../skills/implement/references/verification.md).

### Planning test authorizations

Fresh initializer output includes per-path implementation-baseline evidence.
Before changing tests in Plan, `planning-tests.mjs authorize` checks the active
TDD phase, accepted spec, approved repo and exact draft-step test declaration,
then records the original file image in a run-bound local receipt. The startup
guard exempts only those exact test paths (or bounded embedded-test regions),
while comparing all other changes with the original baseline. It rejects early,
undeclared, deleted, stale or out-of-scope changes and changed HEADs. Ordinary
stage continuation and review remain required. Receipt prefix/suffix bytes are
local working data, never automatically exported. See the [planning-test
contract](../skills/implement/references/planning-tests.md).

### Readiness before planning

New runs opt into `testing_readiness_version: 1`. The parent begins a pending
checkpoint, waits for readiness handbacks, reconciles the structured report and
completes it with `testing-readiness.mjs`. Runtime hooks reject beginning/completing
readiness under a live current-phase delegate. Planners check before starting;
test authorization, plan handoff, Execute entry and final packages require the
same current report/policy proof. Completion changes only the existing readiness
pointer and records an informational Result, without new approvals or counters.
Existing-run markers are not backfilled. See the [readiness contract](../skills/implement/references/testing-readiness.md).

New reports include a `Tests before changes` table with one row per policy repo:
`Repo`, `Behavior`, `Tests`, `Why these tests`, `Selection evidence`, `Result`,
and `Limitations`. The parent reconciles it against commands and handbacks.
When present, the helper validates complete rows and exact policy-repo coverage,
seals the report as usual, and copies the explanation into the receipt and
informational audit result. This adds no passing-test or coverage claim. Existing
reports without the table remain valid; the dashboard discloses the missing
selection reason instead of inferring one. No historical test rerun is required.

### Final-package assurance presentation

New package builds add `assurance_version: 1` and lead with a derived assurance
headline. `final-package.mjs check` returns `assurance_summary` alongside the
ledger-only `verification_summary`. Pending/missing acceptance evidence, partial
or unknown delivery review, pending browser checks, absent automated gates,
open review nits and known unrelated regressions prevent the qualified
`Recorded checks complete` headline. These facts remain separate from workflow
completion, Step-by-step approval and release readiness. Existing package hashes and
legacy Markdown are preserved on check; a rebuild uses the new format and normal
approval binding. See the [verification contract](../skills/implement/references/verification.md).


## Private session workspaces

`session-workspace.mjs allocate|list --cwd SOURCE --ticket TICKET` manages bounded
private preflight storage. Fresh single-repo worktrees are created at
`<repo>/.claude/worktrees/<session>`, with separate preflight/artifacts at
`<repo>/.claude/miw-sessions/<session>/make-it-work/<TICKET>`. Fresh multi-repo
sessions put each checkout at `<workspace>/<repo-id>/.claude/worktrees/<session>`
and shared state/reports at `<workspace>/.claude/miw-sessions/<session>/make-it-work/<TICKET>`. Defaults use the resolved boundary,
never a guessed common ancestor. Local Git exclusions protect only new private
paths without rewriting source `.gitignore` files.

`--checkout current` retains the existing checkout/artifact root. Explicit
`--directory` overrides retain the external container layout and must be outside
Git checkouts. Existing markers/paths are never migrated: version 1 retains its
container bindings; version 2 binds single-repo sibling paths, and version 3
binds repo-local multi-repo checkouts to shared workspace state. Fresh version-3
contracts also opt into repo-ID review/package naming, keeping same-named
checkout directories distinct without relabeling saved older packages. Only selected
repo parents/exclusions are prepared. Default listing checks the new local
parent, former workspace-grouped parent and legacy `~/.make-it-work/sessions`;
other custom parents remain available with `--directory`. Resume and repository lookup
use saved targets, including when the artifact root is inside the source repo.

Linked worktrees are created only through the existing
`workspace-scope.mjs prepare|approve|run` protocol. See
[session worktrees](../skills/implement/references/session-worktrees.md) for
startup, source assessment, explicit approval, root binding and recovery.
`repo-assessment.mjs report --root SOURCE --artifact-root SESSION --input JSON`
reads the source inventory and writes the existing report into its bound session;
standalone report behavior is unchanged.

## Optional delivery selection

Default `deliver.mjs prepare --root ROOT --state STATE` retains full-package
delivery. For a user-requested whole-file adjustment, add `--selection JSON` as
described in [selected delivery](../skills/deliver/references/selected-delivery.md).
The version-1 input names exact package repositories/paths and supplies the full
scope-accurate draft. The source package and its approval remain immutable.

Newly prepared full-delivery plans carry `full_delivery_version: 1`. A disposable
index reconstructs each saved binary diff against its pinned merge base; the
helper calculates the HEAD-to-result commit changes separately from the source
package path list. Required reversals appear in the existing preview/hash.
Execution and retry bind that result while preserving the HEAD workflow-artifact
subtree and excluded untracked work. The real index is untouched during preview.
Packages and saved plans are not migrated: older plans without the marker retain
their exact tree/approval and recovery behavior. Explicitly preparing again before
any action creates a fresh plan requiring the existing exact-plan approval.
Selected plans retain their existing contract. No history rewrite, routine
consultation or mandatory test rerun is added.

Selected plans bind candidate trees, pinned base/merge point, commit and branch
diff hashes, omitted work and inherited commits into a new approval hash.
`<delivery-plan-prefix>-candidate-N.diff` files retain the run's naming convention
and are verified before execution/retry. Source review and test evidence is
explicitly qualified: it does not prove the reduced candidate passed. Preparation
does not stage into the real index or mutate source files. Existing Git objects
may be added by the temporary-index tree construction, as in full preparation.

Preparation, offer/decline and run share the existing delivery lock. Corrected
selection or full preparation is allowed after a pre-action failure; once repo
actions have receipts, resume that saved plan. Existing approval, access,
literal staging, hook/tree, remote and journal checks still apply. No automatic
test rerun, history rewrite, model call or advisory approval gate is added.

## Multi-repo impact

Fresh multi-repo Implement runs use `skills/implement/scripts/repo-impact.mjs` and the controller's `repo-impact` event. See [repository impact](../skills/implement/references/repository-impact.md) for the exact definition, state binding, evidence and verification contracts. `inspect` derives branch-to-base observations; the controller saves the assessed definition and hashed evidence; `check` rejects stale scope/spec/dependency facts and edits in skipped repos. `manifest` supplies only required commands to the existing regression runner. Context-only repos remain in review/package scope without readiness, suites, setup or maintenance. Existing runs without the marker retain their behavior.

## Epic architecture artifacts

`node scripts/epic-architecture.mjs check|render|write --input INPUT.json [--directory DIRECTORY]` validates and renders Epic-level HLDs. `write` uses the existing collision-safe set writer and returns actual paths; the logical file is `epic-architecture.md`, with managed naming prefixes and preserved revisions. Orchestrated and standalone architecture skills use the shared workflow controller, which calls this writer rather than saving a second document.

Version-1 input:

- `title`, `epic_reference` (readable reference or Markdown link).
- `repositories`: `{name,path,available,evidence}` array, exactly matching the confirmed architecture scope. Empty is permitted for genuinely unknown/greenfield scope with limits recorded in the report and HLD.
- `sections`: objects keyed `information`, `summary`, `overview`, `design`, `nfrs`, `quality`, `operations`, `migration`, `risks`, `alternatives`, `questions`, `appendices`. Each is `{applicable:true,content:<Markdown>}` or `{applicable:false,reason:<explanation>}`. Semantic completeness is the skill's responsibility; nonempty text alone does not establish adequacy.
- `phases`: nonempty ordered array of `{id:AP-1,title,state,changes,contracts,transition,evidence,depends_on:[]}`. State describes a viable system state; changes includes responsibilities; contracts names affected repositories and key contracts; transition describes compatibility/coexistence; evidence describes progression conditions. Hard prerequisites must reference distinct earlier phases. Do not create phases for processing steps alone.
- Optional `open_items`: `{id,question,blocking,phases:[AP-1]}`. Blocking items require affected phases. Keep deferrable or informational items distinct from blockers.
- Optional `decisions`: `{topic,decision,rationale,status,source,reference}`. Status is Confirmed, Proposed, or Deferred. For Confirmed, `source` must be the literal string `user` or `project-policy`, and `reference` must identify the actual answer or rule. For automatic recommendations use `status: Proposed` and `source: automatic`; do not substitute descriptive source labels for those exact confirmed-source values.

The architecture workflow additionally requires each explicit open item to be
covered by a shared question record (`text` or exact `covers` match). Register via
`refinement-questions` during architecture or the `architecture` event's `questions`
array. Classify product behavior separately from technical design. Before
interactive full-document review and acceptance, every registered unresolved
product question must have an explicit user deferral; otherwise answer it from
real user input or authoritative evidence and remove the resolved open item.
`blocking: false` is not consent to defer, and neither policy nor automatic
deferral satisfies this check. Technical research/blockers may remain. Autopilot
retains unresolved product questions without a live wait or human-approval claim.
Standalone and legacy architecture submissions use the same checks; old artifacts
remain readable and incomplete drafts can use normal architecture revision.
Workflow-generated HLDs show the matched question's category, disposition and
recorded outcome/source beside each remaining open item.

The renderer supplies repository and delivery-phase sections, scoped open items and the decision log alongside the HLD prose. Mermaid stays in Markdown fences. The saved workflow records full-document acceptance separately; rendering never manufactures an Approved status.

Slice inputs optionally accept `architecture: {reference,phase_ids:[AP-1,...]}` and per-slice `architecture_phases`. The renderer includes context in overview and individual files. The Epic controller supplies its accepted architecture reference, checks known phases, copies blocking phase questions into affected slices, and propagates unreadiness through hard prerequisites. Architecture questions do not populate global Epic blockers automatically. Existing `stages` remain implementation waves, not architectural delivery phases.

The architecture renderer owns the Involved repositories and Delivery Phases subsections. Put their data in `repositories` and `phases`; do not repeat those headings in `sections.overview.content`. Overview prose holds the current/target architecture, diagrams, use cases, and important flows. A proposed system state is not a verified feasibility claim; preserve its blockers and progression evidence.

### Delivery-phase slice context and spike classification

Version-1 slice inputs optionally add `kind: story|task|spike` per slice. Legacy untyped inputs remain valid; no title-based inference is performed. The Epic controller uses explicit spikes for its interactive resolution checkpoint; standalone writing never starts a Q&A workflow.

Optional `architecture.phases` complements `phase_ids` with one matching ordered detail record per phase: `{id,title,state,transition,evidence,depends_on?:[],contracts?:string}`. The controller supplies the current accepted design's phases. The slice writer derives an overview coverage table and applicable per-slice conditions from these records, keeps uncovered phases visible, and preserves the existing implementation-stage/dependency meanings. Structural validation does not prove joint semantic coverage or transition feasibility; the slicing skill checks those before final handoff.

The slicing skill reviews architecture and detailed design before proposing approaches, follows documented phase scope/order, and asks before deviating (autopilot retains the guidance and flags unresolved conflicts). Its `rationale` records the source-linked design basis and material effects on slicing, including missing-context limits. Diagram nodes show each slice's phase IDs, and implementation-flow stages show contributing phase IDs/titles, without adding dependency edges or changing feasible parallel waves. Supply explicit `stages` where documented implementation-order guidance differs from hard-dependency waves. Phase metadata is optional when the reviewed sources define no phases; do not fabricate phases to attach a design reference.

## Epic detailed-design artifacts

`epic-details.mjs check|render|write --input JSON [--directory DIRECTORY]` validates and renders a version-1 detailed design and a versioned linked set of supporting documents. See [input fields and applicability](../skills/design-the-details/references/output.md). Use `writeDetails(directory, input, {draft: true})` for incomplete draft sections; complete designs require every section and scoped open-decision markers. IDs, repository ownership and decision provenance are validated. The writer uses the existing artifact naming/Git protection helpers; document IDs are slugs, never paths.

Drive-owned runs must use the controller's `lld` event instead of calling the writer independently. It retains the semantic input, main/supporting hashes and upstream fingerprint; partial drafts do not request acceptance. Slices optionally carry `details: {reference, section_ids}` and per-slice `lld_sections` for rendering the detailed-design handoff. Existing standalone slice inputs remain valid without those fields.

## Post-package exceptions

Explicit post-completion repackaging can use `revalidate.mjs prepare --intent post-package`, followed by `assess`, the real user's `answer`, and either the existing `start` route or `final-package.mjs exception --journal JOURNAL --draft LOCAL_JSON`. The exact delta is reconstructed from the verified original package result, including untracked/binary/mode changes. The new version-2 recovery journal binds original artifact hashes, current snapshot, assessment, decision and displayed delta. Ordinary informational assessments do not change gates. Unknown impact, project-mandated checks and unresolved new failures cannot skip.

A skip creates separate delivery-only storage, a version-2 exception package and a mandatory exact-package approval for every autonomy mode. Current validation/review is not-run/waived; original acceptance/coverage/checks remain historical. No ordinary gate is marked passed. Existing package check/build behavior stays strict; only this explicit bound exception contract permits changed source. Version-2 delivery plans use observation contract 2 so older execution readers reject them before publication, including on partial retry. Existing version-1 journals, packages and plans retain their contract. The full candidate, index, branch, outgoing-artifact protection, exact-plan approval, commit-tree and retry checks remain enforced. Selected-file exception delivery is unsupported.

See [post-package recovery](../skills/implement/references/post-package.md) for inputs, consent, interrupted recovery and scope. These records contain private source/evidence and remain ignored local artifacts. Do not migrate completed originals or partially executed delivery records.

### Orchestrated question provenance

Version-1 Epic refinement adds a parent-owned structured question registry alongside existing `open_items` text lists. See [the controller refinement events](../skills/drive-the-epic/references/controller.md#refinement-events-new-epic-runs) for fields and transitions. The parent passes the current registry as slice-writer `questions`; the overview groups unresolved questions by Product and Architecture and individual slices show their scoped questions, discovery/source references and disposition. Resolved questions remain in state history. Standalone callers may omit `questions` and retain the existing rendering. Metadata does not prove semantic coverage or authorize resolving a requirement.

### Grouped Epic writer outputs

For new Epic runs only, the controller selects the versioned layout and passes
`grouped: true` to the compact slice writer. Its `overview` and `slice_files` values
are run-relative paths (`artifacts/…`, `slices/…`); version reservation and rollback
cover the entire output set. Markdown links resolve from their containing document.
Standalone writers and saved runs without `artifact_layout_version` retain flat
output. HTML preview generation optionally accepts `previewDirectory`, mirrors
run-relative source paths there, and rebases source-relative links and images.

## Accepted design folder and publication receipts

See [design publication](design-publication.md) for current HLD/LLD documents, the `artifacts/design/` attachment handoff, revision-bound controller receipts and the standalone `epic-design.mjs prepare|invalidate|record` helper. Immutable writer snapshots remain available for review history and existing links. Accepted-folder links are rebased by the shared helper; attachment receipts use the actual accepted-folder file hashes.
