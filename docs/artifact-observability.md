# Generated artifacts, dashboard usage and timing

## Filenames and compatibility

New Implement and Drive-the-epic runs have `miw-run.json` with `artifact_naming_version: 1`. Every generated file in those runs, including nested handoffs, assessment snapshots, receipts and temporary files, starts with `miw-`. Directories keep their existing names. For example: `make-it-work/DEMO/miw-DEMO-state.md`, `miw-DEMO-status.html`, `DEMO-handoffs/miw-review-1.json`, and epic `miw-state.json` / `miw-dashboard.html`.

Before a skill manually writes prose/JSON (rather than using an existing deterministic writer), resolve the path first:

```sh
node /absolute/plugin/path/scripts/artifact-output.mjs resolve --root /absolute/project/path --directory make-it-work/DEMO --name DEMO-plan.md
```

The resolver performs Git protection, preserves an established legacy path, and returns the actual `file`, repository-relative `relative`, and basename `name`. Use those values for Write/Edit, stored references, and links. It does not write or overwrite the artifact itself. Non-Git workspaces return a notice in `gitProtection` to surface in the handoff. Existing collision/overwrite approval rules still apply.

Always use paths returned by helpers and preserve actual saved references. Do not reconstruct names from documentation examples. Older examples denote logical artifact roles; shared artifact path/IO helpers resolve those names to the marked run's actual filenames. An existing unmarked run retains its original naming, including artifacts created on later resumes. Existing standalone artifacts retain their paths; new standalone outputs under `make-it-work/` get the prefix. User-supplied input files are not renamed. Never create a marker in an existing run or rename its history.

Before writing artifacts, shared IO checks the containing Git worktree, rejects staged/tracked artifacts, adds the artifact directory's anchored rule to `.gitignore` when needed, and verifies effective exclusion. Preserve that `.gitignore` edit for ordinary review. Delivery preparation validates the actual artifact location's existing protection without adding ignore rules to product repositories. Missing protection stops preparation before artifact writes; restore the intended exclusion and review any source changes before retrying. Fix reported tracked paths deliberately; the plugin never unstages, deletes or rewrites history automatically. Delivery also checks outgoing commits, including artifacts removed by later commits. `.gitignore` cannot prevent manual force-adds or external pushes. Non-Git workspaces can keep local artifacts.

## Readable artifact previews

Implementation and epic dashboards open existing local Markdown artifacts in a
formatted reader page in a new tab. Each preview includes **Back to dashboard**
and **Open original** links. Headings, tables, lists, and code blocks render
offline, including when the dashboard is opened directly through `file://`.

Local JSON report links also open readable previews through the same reader.
Current verification, timing, cost, and delivery-progress records have dedicated
sections; other JSON uses structured fields and tables. JSON previews include
**Open original JSON** and expandable **Complete JSON / source**. Values remain
literal text, including Markdown and HTML in evidence. Malformed JSON displays a
readable error and the escaped source. Explicit downloads retain their original
targets, and audit evidence checks run before preview generation. No migration or
regeneration of past runs is required.

Fenced `mermaid` blocks render as diagrams offline, with expandable **Diagram
source**. Wide diagrams scroll horizontally to preserve readable labels; the
reader uses additional page width when diagrams are present. Invalid or unsupported
diagrams show a message and retain visible source. Source is also available when
JavaScript is disabled. The bundled Mermaid tiny build supports flowcharts and
sequences, but excludes architecture/mindmap syntax, KaTeX and ELK; use flowcharts
for architecture overviews. Only previews containing diagrams embed the renderer.
The preview permits hash-authorized bundled scripts, locks Mermaid configuration
against document overrides, and blocks network connections and remote images.

Dashboard generation refreshes these derived `<original>.md.preview.html` and
`<original>.json.preview.html` files
alongside the source documents; the original contents and state references stay
unchanged. Existing dashboards gain previews on their next regeneration. Missing
artifacts and other file types retain their original links. Raw HTML is displayed
as text, executable links are disabled, and remote images are not loaded.

## Implementation dashboard layout

Implementation dashboards contain six sections in order: title and badges, workflow circles, one status box, repositories, artifacts, and audit log. Activity, pending input and feedback progress stay inside the status box. Repository delivery outcomes stay with locations and branches; delivery records stay in Artifacts. The transcript ZIP download lives in the completed status box; historical feedback reports remain available when present. Detailed timing and qualifications stay in the audit section or linked reports. Epic dashboards retain their existing layout.

Epic and Implement dashboards share stage-duration formatting and a browser timer
that ticks every second for the current stage, including while paused or stopped.
Completed stage durations stay fixed. Implement shows each visit separately,
including repeated review/fix rounds. Its Finalizing timer spans project docs,
assessment, final approval and observed feedback/capture or cost finalization.
Only reliable, real audit timestamps enable live timing; unavailable Implement
intervals show **—**. Elapsed time includes waits and stops, not measured processing
time. Regenerate existing dashboards through their normal helper to pick up this UI.

Epic preparation steps show elapsed time from saved transition timestamps. The
current step ticks every second, including while paused or stopped; completed
steps stay fixed. Revisited stages combine their intervals and show **all rounds**.
Pending, skipped and Prepared steps have no duration. Tooltips clarify that elapsed
time includes recorded waits and stops, rather than measuring processing time.
Completed-to-revision idle gaps are excluded. Legacy runs without timing coverage
and runs with invalid or incomplete timestamps omit step durations. The completed
preparation total and linked timing report remain available in the status box.

Header badges use one semantic color convention across fields:

| Color | Meaning | Examples |
| --- | --- | --- |
| Gray | Neutral information; no warning implied | Control, Approach (including Not yet assessed), Ticket updates Allowed or Off |
| Green | Favorable assessment | Low initial risk, code complexity or production risk |
| Amber | Caution or reduced confidence | Medium ratings; stale or unavailable final assessments; unverifiable ticket-update permission |
| Red | High concern | High initial risk, code complexity or production risk |

An unknown value warrants amber when uncertainty affects a current decision. An
assessment scheduled for a later phase remains neutral. Ticket-update permission
is neutral when known; Allowed does not establish a successful update. Keep
explicit text labels so color is never the only way to understand a badge. Known
settings and expected waiting states share the same neutral style, without an
additional outline/fill convention. Existing dashboards gain these styles on
their next regeneration.

The completed status box contains concise Changed, Time, Delivery, Testing and Downloads lines, plus Attention when needed. Completion chat mirrors these facts after the latest dashboard refresh. Test counts describe distinct current-plan scenarios using final recorded evidence, not individual test cases or rerun totals. Missing evidence stays unknown; suite outcomes and preparation baselines do not establish scenario results. Acceptance counts use the existing validated distinct-criterion summary. Recorded waiting comes from retained activity intervals, deduplicated and clipped to workflow timing; it is explicitly partial coverage, and unavailable when timing records are missing or unreadable.

All user-facing audit prose follows the [audit-log writing standard](audit-log-writing.md):
lead with the activity or outcome, retain important limitations and required action,
and link to existing relevant reports for longer explanations. Stored audit evidence
and its recovery/approval meaning remain unchanged. Recognized historical messages
receive the same display translations; unfamiliar messages retain their information.

Readiness audit entries are titled **Tests before changes**. They show observed
results, manual or unavailable checks, and recorded limitations, with a **View test
report** link. The existing report holds the purpose, selected tests, selection
rationale, commands and outputs. Older entries disclose when a selection explanation
was not recorded. These checks do not verify the new feature or establish complete
regression coverage. Audit links to missing reports or evidence whose recorded
fingerprint no longer matches are replaced with **Original report unavailable**.

Completion-test audit entries describe the result, test commands run and skipped
runs in plain language. An unmapped count is shown as requested checks for which
the workflow could not confirm which tests to run; it does not prove tests are
absent. Passing commands can coexist with these gaps. This display translation
preserves the original saved audit evidence and leaves unrecognized historical
entries unchanged.

## Version and optional usage

Both dashboards show the plugin version captured at run creation; legacy attribution remains Unknown. Upgrades do not relabel an existing run. Context usage is shown when available. Legacy Epic dashboards additionally retain optional estimated session cost; new evidence-enabled Epic runs show a separate partial preparation estimate instead; implementation dashboards omit session cost and use the separate end-of-workflow estimate below. A capture timestamp appears only when a usage value is shown.

Claude Code's optional status-line integration supplies context percentage/capacity and, for legacy Epic dashboards, estimated session cost. No token pricing table, network request or transcript collection is needed for these status-line metrics. Session cost can include work outside a workflow; it is not a subscription charge or a per-ticket bill.

Configure a status-line command to pass its stdin JSON to:

```sh
node /absolute/plugin/path/scripts/usage.mjs collect --root /absolute/project/path
```

Use a stable installed plugin path. The command prints a small terminal status line and saves only metrics and session/workspace identity locally under `make-it-work/miw-usage-cache/`. Do not replace an existing status line automatically. To preserve an existing command, its wrapper can read stdin once, send the same JSON to the collector with `--quiet true`, then send it to the existing command; collector failure must not prevent the existing command from running. No settings change is performed by the plugin.

List collected sessions and explicitly bind a run directory:

```sh
node /absolute/plugin/path/scripts/usage.mjs list --root /absolute/project/path
node /absolute/plugin/path/scripts/usage.mjs bind --root /absolute/project/path --run /absolute/project/path/make-it-work/DEMO --session SESSION_ID
```

Never guess among sessions. Rebind when resuming in a different Claude session. Binding takes effect at the next main workflow stage boundary or resume. Usage snapshots update at those boundaries, the optional compaction offer and session finalization, not on every response or dashboard refresh. The compaction question saves the latest recorded context percentage, available capacity and capture timestamp; redisplays preserve that reading. Missing/invalid or unbound telemetry shows **Context usage unavailable** in that question. Keep the capture timestamp visible alongside available usage values. Missing/invalid telemetry is omitted from the dashboard and never blocks workflow progress. Unsupported hosts do not collect it.

## Optional implementation cost estimate

Cost estimation runs by default for eligible workflow completions. Set
`MIW_ESTIMATE_COST=0` in the Claude Code host environment to disable new
calculations; existing `MIW_ESTIMATE_COST=1` settings remain supported. No
status-line setup or cost API is used. Once deterministic session evidence capture settles, the runtime automatically awaits this existing CLI for at
most fifteen seconds before the summary/delivery offer:

```sh
node /absolute/plugin/path/skills/implement/scripts/implementation-cost.mjs --state /absolute/project/path/make-it-work/DEMO/miw-DEMO-state.md
```

The helper reads the already-saved `miw-session-debug-<UTC-timestamp>-<unique-suffix>.zip` locally and leaves it
unchanged. It does not search session directories, collect transcripts, upload
anything, change approval/package contents, or become a completion gate. The
disabled helper returns immediately. Missing archives or technical failures
leave implementation/delivery behavior unchanged and produce Unavailable where
the result can be saved.

The same bounded adapter covers normal hooks, explicit finalization recovery,
legacy saves after ZIP collection, and a pre-offer fallback. An early call waits
for the prerequisites instead of freezing a missing-archive result. If a launch,
timeout or lock failure prevents a saved result, an informational audit warning
is retained when writable and returned for the completion summary; it does not
claim a saved cost file or dashboard row. Subsequent automatic calls do not retry
that recorded failure. Locks are never deleted or taken over by finalization,
and delivery already offered is not reopened for accounting.

During calculation the Finalizing subtitle reads **Calculating cost…**. One
informational activity note and one result note appear in the audit; the green
completion box labels the total **Estimated Cost**, with a short explanation that
partial estimates use saved session data and exclude some usage and later steps.
Its **Cost details** link and the audit result's **View cost details** link open
the same cost report, including pricing, token counts, coverage notes and the
original JSON record. The dashboard does not repeat that breakdown in Artifacts. The
estimate is saved in the run's `implementation-cost.json` (with the usual `miw-`
prefix for new runs). Refresh/resume reuse that outcome, including unavailable
outcomes, without recalculation. Without a saved snapshot, rendering shows no
cost placeholder and never starts a calculation. Existing saved estimates remain
visible when new calculations are disabled. Interrupted progress expires after fifteen seconds
so it cannot leave a permanent spinner. Historic runs are not backfilled
automatically. Epic preparation and Implement share a fifteen-second finalization
budget, with 1.5 seconds reserved for saving results and finalization overhead.
The official pricing fetch remains capped at five seconds before using bundled
rates. New worker results include `diagnostics` with the last stage, elapsed time
and completed stage timings for archive reading, validation, pricing and estimation;
timeout results retain the last reported stage to make delays diagnosable.
The same helper supports eligible retry-limit stops while keeping
their stopped presentation.

New estimates also include a **Phase / Estimated cost / % of total** table in
**Cost details**. Rows follow the dashboard's phase groups: repeated visits are
combined, approval stages stay with their preceding phase, and final sync,
final approval and evidence capture appear under **Finalizing**. Main-agent
requests use recorded timestamps; verified child agents and nested agents belong
to the phase that launched them, even if they finish later. Startup usage before
the first reliable phase timestamp and conflicting attribution appear under
**Unattributed**. Only phases with priced requests appear; omission does not mean
free usage. Amounts use four decimal places, percentages use one, and rounding
can cause displayed totals to differ slightly. A zero total shows no percentage.

The optional versioned `phaseBreakdown` in the existing version-1 cost record
stores ordered rows of phase key, label, USD and request count. Its amounts and
request counts must reconcile with the estimate; invalid phase details are
ignored without discarding a valid total. Older saved records retain their
existing display and are not recalculated to add a breakdown. Phase attribution
does not extend transcript coverage or measure active processing time.

Calculation uses per-request input/output/cache token counts, deduplicated by
message ID, and verified child-agent relationships. It excludes usage before the
invocation boundary (or saved run start when the invocation is missing), after
the archive capture, and under other explicit slash commands. Unknown models,
missing child records, unsupported pricing tiers/modifiers and malformed records
are excluded and disclosed. Only the selected session is archived: earlier
sessions from resumed work and unmarked interleaved conversation cannot be fully
reconciled. Transcript output usage can be incomplete. Consequently this first
version always labels computed totals **partial**; no priced requests means
**Unavailable**, not zero cost. Missing cache TTL metadata assumes five-minute
writes and is disclosed.

The helper fetches the official Anthropic pricing Markdown once, validates the
base-price table, and falls back to bundled rates verified on 2026-11-28. It saves
the exact rates, source and date used. Conditional/tiered models without explicit
support remain unpriced. Standard global on-demand pricing is assumed; reported
US inference uses the documented 1.1 multiplier. External service fees,
subscription charges, provider-specific discounts, and work after archive
capture (including finalization and delivery) are excluded.
This is a documentation-based API-equivalent token estimate, not a bill.

Pricing retrieval has a five-second timeout. A worker isolates archive parsing
and calculation with the remaining budget, reserving roughly 1.5 seconds of a
fifteen-second target for saving/rendering. Filesystem stalls cannot be given a hard
wall-clock guarantee. There are no additional model calls, polling, archive
rewrites or changes to existing workflow hooks. A CLI failure is informational,
never permission to repeat feedback collection.

## Finalization timing

Finalizing includes final context sync, final approval, deterministic evidence capture and any enabled cost calculation. Automatic capture does not analyze the session or generate a retrospective report. Overall session duration ends at the capture saved/unavailable outcome (or a legacy feedback receipt), or the later saved cost outcome when accounting runs. The page-load script updates elapsed figures on the existing dashboard reload cadence while finalization is active; source HTML refreshes at recorded lifecycle boundaries and no timer is added. Both values freeze at the recorded endpoint, excluding optional delivery. Implementation completion fields remain unchanged. Legacy records without a reliable feedback endpoint disclose that feedback time is excluded.

## Post-coding time breakdown

New Implement runs opt into `activity_timing_version: 1`. Before each meaningful Lightweight or Execute work chunk, use the ordinary activity checkpoint with an explicit category:

```sh
node /absolute/plugin/path/skills/implement/scripts/dashboard-checkpoint.mjs activity --state /absolute/project/path/make-it-work/DEMO/miw-DEMO-state.md --activity "Running the scoped verification checks" --category "tests/verification"
```

Categories are `investigation/setup`, `coding`, `tests/verification`, `waiting for input`, and `unclassified`. The exact narrated sentence remains the activity text. Categorize the upcoming work, not the preceding work; never infer a category from prose. Coding denotes a declared implementation chunk, including any step-local checks embedded by the delegate. Separate verification chunks and audited regression commands use tests/verification. Single-step starts record coding deterministically; mixed parallel batches remain unclassified unless the parent has a reliable category boundary. Only the parent updates the activity category. Record tests/verification before invoking a nested regression. Use coding for edits and investigation/setup for diagnosis or tool setup. Retry work stays in its actual category.

Explicit Paused intervals count as waiting; resumed or interrupted work remains unclassified until freshly categorized. After an unclean interruption, mark the unsupported interval unclassified rather than assuming the previous activity kept running. Do not sum parallel agent durations or claim typing/reasoning time.

On each successful Lightweight/Execute handoff to Review, the controller writes one Result line listing category totals and a supporting interval JSON artifact. Later fix passes get separate entries. It uses host timestamps and stable phase-entry IDs so replay does not duplicate a result. Zero categories are omitted; unknown time is disclosed rather than invented. This informational result changes no readiness gate, approval, status or retry counter.

Evaluation file targets resolve the same saved naming formats; wildcard evidence preserves actual filenames, checks marker-backed logical aliases, and still rejects ambiguity and symlink escapes. Exact prefix assertions are covered separately by literal on-disk inventory tests.

## Epic preparation evidence and costs

New drive-the-epic runs capture a local transcript/artifact ZIP after final
preparation, before optional backlog publication, and estimate partial API cost
from that current-session archive. See [the Epic evidence contract](../skills/drive-the-epic/references/session-evidence.md).
Costs follow current dashboard stage groups, combine repeated rounds, retain
launching-stage attribution for verified child agents, and preserve Unattributed
coverage. Versioned per-completion receipts/reports keep prior revisions without
summing overlapping estimates. Existing runs and standalone architecture are not
backfilled. Capture, pricing and technical failures never change preparation
readiness or grant publication permission; refresh only reads saved outcomes.

## Epic output layout

New `drive-the-epic` state uses `artifact_layout_version: 1`, independently of the
filename naming version. Documents and slicing summaries are in `artifacts/`,
individual slices in `slices/`, assessments/reviews/timing/cost/evidence/ZIPs in
`reports/`, and HTML previews mirror their sources below `previews/`. Root metadata
and entry points retain their paths. Returned artifact references are run-relative
paths, not basenames. Existing runs without this field stay flat. Archive capture
includes root files and the three content directories, excluding generated previews
and archives; it does not scan neighboring runs or follow directory symlinks.

New design-enabled runs additionally use `artifacts/design/` for the current human-accepted HLD/LLD and supporting documents. The controller retains immutable review/revision snapshots in `artifacts/design-history/`; drafts and automatically continued proposals never appear in the attachment folder. See [design publication](design-publication.md) for folder handoff, publication and compatibility rules.

## Implement output layout

New `implement` runs save `artifact_layout_version: 1` in state and `miw-run.json`,
whose workflow is `implement`. This is independent of `artifact_naming_version`.
State and marker must agree; unsupported versions stop the workflow.

The controller returns run-relative `output_directories`: `artifacts`, `reports`
and `previews`. Resolve them below the returned run directory, not a repository
worker's cwd. Existing artifact references remain relative to the artifact root.
Always pass and consume the exact returned paths, retaining folder components.

| Location | Outputs |
| --- | --- |
| Run root | Dashboard, workflow state, run marker, operational journals, permissions, approvals, test authorizations and locks; existing handoff folders |
| `artifacts/` | Refinement questions, specs, plan versions, final feedback, delivery prose/draft and final package Markdown/JSON |
| `reports/` | Readiness, test preparation, implementation/execution/review, verification and acceptance evidence, assessments and diffs, worker evidence and raw command captures, timing/cost, feedback and transcript ZIPs |
| `previews/` | HTML previews mirroring the source paths |

Pre-initialization repository-selection inputs keep their approved paths.
Plan-associated execution sidecars retain their existing association with the plan.
Revisions and numbered reports remain alongside their originals. For manual outputs,
pass the appropriate returned directory to `artifact-output.mjs resolve|allocate`;
logical filename examples elsewhere do not override that directory. Assign each
worker an exact allocated path within `reports/` before dispatch. Control receipts
and journals keep their existing root paths.

A missing layout version means the saved flat layout, even when category folders
exist. This includes existing prefixed runs. Never add the version to an existing
run, rename its inputs, or move its saved history. Standalone stage skills retain
their existing layout. Shared helpers use the owning Implement marker only when
called with an artifact belonging to that run.

Capture includes root files and the document/evidence trees of grouped Implement
runs. Generated previews, archives, temporary files, symlinks and neighboring runs
remain excluded. Delivery and publication consume the saved exact paths; grouping
adds no new workflow stage or approval.
