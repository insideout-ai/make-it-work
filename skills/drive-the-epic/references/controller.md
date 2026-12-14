# Saved workflow controller

Use Node's existing installation; no packages or services are required. All paths below are absolute or relative to the explicit project root. Commands take JSON from files to preserve literal user content. Use one reusable controller scratch file, `<run-directory>/.event.json`, for every event, including semantic epic/slice input. The event command removes this file only after its state and dashboard checkpoint succeeds; it retains it after validation or checkpoint failure for an exact retry. Resolve that failure before overwriting the scratch file. If a response is lost and the scratch file is already gone, inspect the saved event ID and progress rather than starting another operation. Do not create `ev-*.json`, `epic-input-*.json`, separate stage input snapshots, or saved command-output JSON files. Never interpolate source prose into shell commands. Initialization can use an agent-created OS temporary file; remove it after successful initialization. Supplied source documents and arbitrary legacy/custom input paths are never automatically deleted.

```text
node <plugin-root>/scripts/epic-workflow.mjs init --root <project> --input <init.json> --output startup
node <plugin-root>/scripts/epic-workflow.mjs show --root <project> --run <run-name>
node <plugin-root>/scripts/epic-workflow.mjs event --root <project> --run <run-name> --input <run-directory>/.event.json
node <plugin-root>/scripts/epic-workflow.mjs refresh --root <project> --run <run-name>
```

Default `init` output returns the run name, directory and state. Keep these exact values through every stage. `state.json` is authoritative and retains source evidence, stage inputs, questions, answers, all decisions, history, and pending progress. `dashboard.html` is derived. New runs do not generate a duplicate `decisions.jsonl`; an export already present in an older run is maintained for compatibility. `refresh` repairs these views after an interrupted checkpoint without changing progress. A controller lock prevents concurrent checkpoint writers; inspect the run and confirm no writer is active before removing an abandoned `.lock`. Artifact creation interrupted before checkpointing may leave unreferenced files; preserve them and retry the same event. Collision-safe writers keep earlier output intact.

For a new Epic, `--output startup` returns a compact envelope with `run`, `directory`, `state_path`, `dashboard`, `startup_message` and a required `next_action` assistant message. Emit the exact clickable link as a standalone chat response before any further tool, then finish the response. The startup hooks verify assistant text and continue intake without a user reply. Never truncate or project startup output. Use `show` afterward when full state is needed. Default CLI initialization retains its full result plus startup metadata; the programmatic initializer and standalone architecture output remain unchanged. The local `miw-startup-confirmation.json` receipt records runtime Stop text bound to the run, session and initialization; it is delivery evidence, not a decision or user approval. Existing runs do not acquire a fresh startup gate on resume.

## Initialization

For a new `drive-the-epic` run, resolve preparation scope and autonomy before preparing this input or calling `init`. Use an explicit `--autopilot` or clear user selection; otherwise ask Interactive (recommended) versus Autopilot and wait for the actual answer. This pre-run question has no saved pending ID or artifact yet. Ask **How far should I take this epic?** alongside autonomy in one structured call: Prepare for implementation (recommended) / Refine the epic. Omit explicitly answered questions; `--autopilot` answers only autonomy and `--stop-after close-the-gaps` answers only scope. Wait for both choices. Pass resolved `preparation_scope: full|refinement` and `autonomy` explicitly. Programmatic callers omitting scope retain `full`; standalone architecture rejects the scope field. After initialization, deliver the required standalone dashboard-link response before any further tool, then record the mode once with the existing `decision` event (`source: user`, `scope: autonomy`, selected mode in `text`, actual answer/flag/instruction in `reference`) before intake. Also record the selected scope with `decision` (`source: user`, `scope: preparation`, actual choice/flag/instruction in `reference`). Do not initialize to obtain a dashboard for an unanswered mode choice. Resume uses saved autonomy and does not repeat this question or decision. The programmatic initializer retains its existing Interactive default for other callers; existing saved runs and standalone architecture retain their prior behavior.

```json
{
  "title": "Order exports",
  "goal": "Let customers reconcile their purchases",
  "autonomy": "interactive",
  "preparation_scope": "full",
  "sources": [{"id": "brief", "reference": "User-provided brief", "available": true, "content": "Customers need their own orders as CSV."}]
}
```

Use `autopilot` for an unattended run. Each source needs a unique ID, reference, availability, and content; inaccessible sources have empty content. A Jira source reference should retain its browsable URL when known and its key in the retained evidence. A source content hash is saved. On resume, compare accessible evidence with the saved snapshot; assess meaningful changes rather than restarting because of a timestamp.

## Events

Every event requires a unique `id` and a `type`. Retry the **identical** event after interruption; replay is idempotent. A changed payload needs a new ID. Controller-generated history timestamps describe checkpoints, not human actions.

| Type | Payload and effect |
|---|---|
| `intake` | Advance to shaping (or repository discovery for standalone architecture) if any usable source exists; otherwise pause interactive or stop autopilot. |
| `question` | Single: `question`, optional `options` (label strings or label/description objects) and `multi_select`. Interview batch: `questions` with 1–4 entries containing stable `id`, `question`, `options`, optional `multi_select` and registry `question_id`; do not mix with top-level single-question fields. Save before asking; returns `pending.id`. Interactive only during preparation. |
| `answer` | `pending_id`, `reference`, and either single-question `answer` or batch `answers` keyed by saved entry IDs. Batch values are nonempty text or nonempty text arrays for multi-select. Partial answers remain in `pending.answers` with status Paused; all entries must be answered before the stage resumes. Actual user corrections may replace partial answers. Neither format bypasses document review or records a refinement disposition by itself. |
| `decision` | `text`, `source` (`user`, `automatic`, `policy`), optional `scope`, and `reference` for a user answer. A stage auto-resolution also supplies `stage` and `auto_resolution` in the existing shared log schema; these are retained in state. Record decisions/assumptions/progress without another approval. |
| `epic` | `input`: the existing epic writer's version-1 semantic input (see below). Saves a fresh epic with source references; pauses interactive at full review or records automatic continuation into the configured architecture/slicing route. |
| `accept` | `pending_id`, `reference`: explicit acceptance of the current complete epic. Only resolves the matching review wait. |
| `slices` | `input`: the existing slice writer's version-1 input plus parallel and open-item information. Validates first, then saves all files and the prepared handoff. Returns `chat_summary`; display it. |
| `revise` | `scope`: `epic`, `architecture`, `repositories`, `slices`, or an array of known slice IDs; `reason`, `reference` for user feedback (or `source: policy` for detected source changes), optional full replacement `sources` array. Reopen only affected work; keep unaffected decisions. If no source is usable, return to intake. |
| `retire` | `slice_id`, `reason`, `reference`: explicitly retire an existing ID during a revision; never reuse it. Reconcile its dependency edges in the next set. |
| `stop` | `reason`: actionable failure. Clears the pending wait and preserves progress. |
| `resume` | Continue a stopped run after addressing its cause. At a Paused `refinement-boundary`, require the actual user resume request in `reference`, record scope extension to `full`, and enter the configured downstream route. Other paused runs need `answer`, `accept`, or `revise`. |
| `publication` | `text`, `reference`: record specific authorized operation and its outcome, including destination and any failures or uncertain results. Only after local completion, interactive only. |
| `implementation-handoff-blocked` | New Interactive runs only, after preparation and with no pending question. `text` describes a concrete obstacle to preparing the launch offer; `reference` cites the failed check or unavailable capability. Records the blocker for this completion without reopening preparation or granting launch approval. Missing user input uses a post-preparation question instead. |

A user-sourced event must cite the actual chat answer or scoped instruction; a recommendation or silence is not a reference to user approval.

New Epic runs carry `implementation_handoff_version: 1`. Completed Interactive
runs return `capture-session` until evidence settles, then `offer-implementation`
until the launch choice has been answered or a concrete blocker is saved. A saved
post-preparation question suspends that action while waiting. The preparation handoff
uses `site: implementation-batch-choice`, requires a saved batch preview, and exact
options `Run eligible slices in Autopilot`, `Launch one slice`, `Not now`. Save the
actual answer before batch-start/batch-cancel. Batch events use the implementation
helper, retain versioned state and user provenance, and never reopen preparation.
The single-slice follow-on remains available. Single-slice launch questions use
`site: implementation-launch`, require a current prepared attempt and the exact
options `Launch session`, `Choose another slice`, `Not now`. The continuation hook
checks that a pending question was actually presented in the parent transcript.
Interim answers resume the offer; launch answers remain subject to the helper's
existing exact approval and cancellation rules. Completion bindings invalidate
old handoff outcomes after revision. Neither Autopilot nor existing runs without
this marker gain a new completion wait.

## Stage artifact input

Use [the shared deterministic contracts](../../../docs/deterministic-artifacts.md) for `epic.mjs` and `slices.mjs`. The controller invokes those writers on the stages' semantic inputs and returns actual paths; stage skills do not write a second set in their standalone directories. Place semantic inputs directly in the scratch event’s `input` object. The controller retains them as `epic_input` and `slices_input` in state; do not save additional input files.

An epic input has `version: 1`, `title`, `mode: product|technical-debt`, `categories`, and optional `decisions`, `open_items`, `out_of_scope`. Each selected category has `id`, `assessed: true`, `content`, `ready`, and optional `open_items`, `unconfirmed`, `exclusions`, `applicable`. Respect the stage's actual readiness/provenance rules. Do not turn automatic assumptions into confirmed user decisions.

A slice input has `version: 1`, `title`, `goal`, `approach`, `rationale`, `slices`, optional `stages`, `mvp`, `assumptions`, `open_items`, and `parallel_groups`. Each slice has `id`, `title`, `summary`, complete Markdown `content`, `hard`, `recommended`, dependency `reasons`, optional `external`, `open_items`, and required:

```json
{"parallel": {"suitability": "candidate", "reason": "Independent outcomes; separate code areas expected, to reassess before execution."}}
```

Use `unassessed` when evidence is insufficient; do not automatically classify a dependency wave as a safe parallel group. `parallel_groups` is an array of ID arrays such as `[["S-2", "S-3"]]`. All members must be candidates without a transitive hard dependency on one another. Reasons are grounded proposals, not claims that future worker/worktree isolation already exists.

Stage handoffs must preserve unresolved requirements semantically, not merely
copy a global list. Read the latest `epic_input`, `open_items` and decisions,
including inline open questions. Populate each affected slice's `open_items` and
keep any suggested resolution visibly proposed, outside firm acceptance
criteria. Record an actual resolution through the existing decision/revision
flow before promoting it to a requirement. A global Needs refinement flag is not
an exception to this content rule. These are uses of existing fields; the
controller's readiness calculation and lifecycle are unchanged.

The controller checks graph consistency and protects unaffected slice content during scoped revisions. Keep IDs stable through title refinements. Retire removed slices explicitly before saving a replacement set. Local `Complete` means preparation ended; epic/slice open items and external prerequisites keep affected slice preparation at `Needs refinement`. Preparation alone leaves implementation `Not started`. Optional linked implementation observations are maintained separately by the implementation-session helper; see [its contract](implementation.md).

## User-wait checkpoints

Save every blocking question before presenting it, including text fallbacks and nested-stage questions. Reuse existing pending IDs for automatic controller gates; do not stack another question over them. A `question` event pauses active preparation; `answer` resumes its saved phase. After preparation, `question` with `scope: post-preparation` retains `status: Complete`, sets a pending question with `return_status: Complete`, and refreshes the waiting card alongside Preparation complete. Its matching `answer` clears that wait without restarting preparation or changing completion timing. Publication and implementation launch cannot proceed while that input is pending. Stop/resume preserves it.

| User decision / wait | Saved checkpoint before asking | Resume after the real answer |
|---|---|---|
| Initial preparation scope and autonomy; ambiguous run selection before a run is identified | No run exists or is selected, so no dashboard can own this wait. Ask before initialization/selection. | Initialize/select only from the actual answer. |
| Shaping mode, category groups, discovery and missing source content | `question`; empty-source intake already creates a pending question. Save both category groups' complete text/options together. | `answer`; preserve selected mode/scope. |
| Complete Epic review | Controller-generated `epic-review` pending input | `accept` or explicit revision/stop; never generic answer. |
| Architecture and detailed-design stage choices | Controller-generated `architecture-choice` / `lld-choice` pending input | Matching choice event with pending ID. |
| Repository confirmation | `repositories` creates `repository-review` pending input | `confirm-repositories` or revised shortlist. |
| Supporting docs, architecture/LLD interview, refinement and focused spike Q&A | `question` in the owning stage, with registered question ID where required | `answer`, plus the owning refinement disposition when applicable. |
| Complete HLD/LLD review | Controller-generated design-review pending input | `accept-architecture` / `accept-lld` or explicit revision. |
| Accepted-design publication destination/consent | `question` in `architecture-publication` / `lld-publication`; entering the phase alone is not a wait | `answer`, then publication receipts and ready event. |
| Slicing approach and material design-phase deviation | `question` in `slice` before the tool call | `answer` before story generation; reuse an already selected approach. |
| Grouped follow-up or legacy spike offer | Controller-generated `followup-review` / `spike-review` pending input | `followup-choice` / `spike-resolution-choice`. |
| Optional backlog publication, required publication values, implementation repository/base/slice selection and launch approval | `question` with `scope: post-preparation` after the concrete preview (prepare the launch before its approval question) | `answer` before the separately authorized operation; launch still requires its exact approval hash. |
| Questions in a linked Implement session | Child's saved pending input, projected into the implementation table | Answer in the child session; the parent never self-answers. |

An optional feedback invitation, a prepared manual-attachment folder, an unavailable optional connector, and an unconfirmed terminal launch do not alone create a blocking human wait. Keep local preparation and external synchronization separate; show their actual recorded states. If explicitly asking the user to answer before proceeding, checkpoint that question. Autopilot preparation does not open human waits. An explicit later user request to launch implementation can use a post-preparation question with `reference` citing that opt-in; this does not change saved preparation autonomy or authorize publication. Do not invent waits from silence or re-ask already authorized choices.

## Stage logs and dashboard

Dashboard presentation is shared with `implement` through `scripts/lib/workflow-dashboard.mjs` (base styles, branded header, and local timestamp formatting). Keep phase routing and artifact state in their own controllers. For refinement-enabled Epic runs, show Refine (`close-the-gaps`) as its own timeline step between Shape and Architecture; keep it active during product refinement and the consolidated Epic review. Legacy runs retain their original Shape/review grouping, and standalone architecture has no Shape or Refine step. The primary dashboard artifacts are Requirement and Slicing summary, plus Architecture when included. The audit immediately follows them and combines decisions with transitions by saved event ID; legacy event order and independent decision timestamps remain supported. Preserve questions and actual answers in history. Full slicing detail is saved in the overview Markdown, with complete slice files linked from it; internal state and logs are supporting files. Show audit entries newest first with descending row numbers. Keep all sections visible without collapse/expand controls so refreshes do not reset disclosure state. Use compact inline status banners for completion, waits, and current activity. The header shows only the title and autonomy badge; omit the goal subtitle, revision/status badges, and Source material section. Keep source evidence in state and the requirement. Audit From/To use the same stage labels as the timeline circles and never wrap. Retain finer phase names as Activity details in Outcome/reason when they differ from the owning stage. The saved epic view refreshes every 15 seconds while active or paused and stops refreshing when stopped or complete.

Nested stages do not create their standalone JSONL logs in an orchestrated run. For every auto-resolved stage site, submit an automatic `decision` event with `stage: shape-the-epic|close-the-gaps|architect-the-epic|design-the-details|slice-the-epic`, human-readable `text`, and `auto_resolution` containing the existing shared decision-log entry (exact question/options/chosen/rationale). The controller validates and preserves it within `state.decisions`, while the dashboard shows the substantive choice. Reuse this journal on resume; do not replay earlier choices. Existing stage logs from older runs remain untouched. Standalone stage invocations retain their original logging behavior.

A completed run retains the dashboard, state, requirement Markdown, slicing-summary Markdown, and one complete Markdown file per slice (**4 + number of slices** without architecture; add the HLD and the one repository assessment when included), plus required quality-review records for version-1 refinement and per-completion ZIP/receipt/cost records when session evidence is enabled. Artifact revisions still preserve earlier Markdown versions. Files do not grow with every interview turn or decision. Helpers such as approach preview may reuse `.event.json` temporarily, then checkpoint their question/choice through the controller; do not retain their intermediate inputs or command results.
At every blocking stage question, follow [question presentation](../../../docs/question-presentation.md): save `question`, show supporting context in chat, present the saved question and choices through `AskUserQuestion` or the available equivalent, wait, then save `answer` with the matching ID before dependent work. Text choices are a fallback only when the tool is unavailable or actually fails. Category-selection batches retain their stage's batching rule; save their complete exact question text together and record each returned selection. Full-epic review already has a persisted pending question: do not create a second `question` event for it.

For drive-the-epic interviews, follow [interview batching](interview-batching.md)
instead of stage-local one-at-a-time instructions. Save the complete batch in one
`question` event and ask it in one tool call. Keep entry IDs stable, register each
applicable refinement question first, and validate every entry against the current
round. Resume unanswered entries of the same pending batch; an empty/failed prompt
does not save an answer. History retains full question payloads and keyed answers,
including references; the dashboard shows each entry and any saved partial answer.
Existing single-question events and saved runs remain supported without migration.

Compact artifact names: `requirement.md`, `slicing-summary.md`, and `S-1-short-description.md`. Supply an optional 2–5 word `short_title` per slice when its full title is verbose; the writer bounds filename length and keeps the full title in the document. Preserved revisions use `-v2`, `-v3`, etc. Always use returned artifact paths rather than reconstructing names. Standalone stage commands retain their original naming.

## Architecture stage extension

New init inputs accept `architecture: include|skip`; omission asks interactively or includes architecture automatically in Autopilot. Reject conflicting skill flags before init. `workflow: architecture` runs the standalone architecture lifecycle: intake starts at repository discovery and architecture-ready completes without shaping or slicing. Saved runs without architecture_mode keep the old direct-to-slicing behavior. To add architecture explicitly to such a run, accept its Epic and revise scope architecture. Resume never selects a new default implicitly.

The architecture lifecycle is architecture-choice → architecture-repos → architecture → architecture-review → architecture-publication → slice (or complete for standalone). The choice and review phases are persisted waits in interactive runs. Repositories are saved before the one confirm-or-adjust question. The generic answer event cannot bypass specialized review/selection events. The first design interview question uses site supporting-documents; its answer completes document intake. Autopilot uses supporting-documents with an evidence summary instead.

See [architecture events and handoff](../../architect-the-epic/references/workflow.md) for exact payloads. Architecture semantic input follows [the deterministic contract](../../../docs/deterministic-artifacts.md#epic-architecture-artifacts). State retains repositories, their confirmation fingerprint, report reference, architecture_input, architecture artifact/hash, upstream semantic fingerprint, acceptance hash and publication result. Automatic acceptance hashes permit local continuation, not human sign-off. The architecture's repository set must equal the confirmed scope.

Revisions accept scope architecture or repositories. Architecture changes reopen full-design review; repository changes reopen repository confirmation and supporting evidence intake. Epic changes invalidate both; slice-only changes preserve accepted design. Architectural revisions revisit the slice set while preserving IDs and earlier artifacts. The normal integrity inspection also checks the current architecture artifact. Automatic stage resolutions accept architect-the-epic and remain in the existing decisions journal.

Architecture publication is an interactive pre-slicing substage, separate from the existing post-completion Jira publication event. Journal intent before external actions, published only with a verified page URL, and linked/link-failed separately. The controller never calls connectors. On uncertain outcomes, reconcile externally before recording a result or retrying; do not create duplicates. The epic-link event only accepts the recorded published URL and modifies a bounded metadata block in the saved local requirement. It preserves semantic Epic acceptance and architecture validity; arbitrary content edits retain normal revision/review rules. Future Jira publication must preserve the linked description. Architecture-ready permits continuation despite declined/unavailable/failed publication; architectural blockers remain scoped to dependent slices.

The dashboard adds architecture timeline steps and an Architecture tile only when configured, marks skips and automatic review accurately, and lists scoped design open items. There is one extra managed HLD when included, plus the repository skill's one assessment report; no per-question files or duplicate state/logs. The earlier two-tile and 4+slice-count descriptions apply to skipped/legacy runs. Standalone architecture shows only its architecture artifact tile and does not claim slice preparation.

## Spike-resolution checkpoint

Slice input optionally adds `kind: story|task|spike` (new outputs supply it; legacy untyped sets remain valid). An interactive Epic run saving spikes enters `spike-review` with a persisted pending kind `spike-review`, after writing the whole draft. `spike-resolution-choice` requires matching `pending_id`, `resolve: boolean` and the actual user `reference`. False completes with spikes; true enters `spike-resolution`. Existing `question`, `answer` and `decision` events journal the focused architecture interview there.

`spike-resolution-complete` requires active Q&A, outcome `text` and actual answer/evidence `reference`; it stores the summary, marks slices for revision and returns to `slice`. The next `slices` event must save the re-sliced set and completes without repeating the offer. Retire removed spikes using `retire` in phase `slice`, never reuse IDs, and fix dependent graph references. The saved `spike_resolution` retains targeted `spike_ids`, `revision`, `status` (offered/active/reslicing/complete/declined) and completion `summary`. Prior answers and round transitions remain in the one journal. No extra files or nested runs.

Architecture/product revisions preserve an active round. After normal architecture review and `architecture-ready`, return to `spike-resolution`; only its completion permits re-slicing. A later explicit revision after a completed/declined round resets the offer eligibility. Autopilot and standalone skills do not enter this checkpoint. Publication requires final Complete status, so pending choice, Q&A and re-slicing cannot publish a backlog. Existing completed runs acquire no new wait merely by inspecting or refreshing them.

## Detailed design extension

New Epic runs accept init `lld: include|skip`; omission asks after architecture interactively and includes automatically in Autopilot. Explicit inclusion implies architecture inclusion when no architecture option was supplied. Reject inclusion with skipped architecture or standalone `workflow: architecture`. Skipped architecture bypasses detailed design. Saved runs without `lld_mode` retain direct slicing; refresh/resume never backfills a new default. Explicit revision scope `lld` enables it after current architecture acceptance.

After `architecture-ready`, an Epic run may enter `lld-choice` → `lld` → `lld-review` → `lld` → `slice`, returning to an active spike round instead of slicing when necessary. Accepted unchanged details may be reused. Standalone architecture still completes directly. Existing HLD publication precedes the choice. New runs carry `design_publication_version: 1` and enter `lld-publication` after interactive acceptance, before `lld-ready`; Autopilot stays at `lld` and remains local. Existing runs without the marker keep their saved route.

| Event | Contract |
|---|---|
| `lld-choice` | Matching pending ID, boolean `include`, actual answer `reference`; skip advances, include enters drafting. |
| `lld` | `input`: version-1 [detailed-design input](../../design-the-details/references/output.md); `complete: false` saves a working draft, `true` submits all sections for review. Repository names and phase IDs must match accepted scope. |
| `accept-lld` | Matching full-review pending ID and actual answer reference. A generic answer cannot accept the document. |
| `lld-ready` | From `lld-publication` or legacy `lld`, requires a complete accepted/current set, or recorded Autopilot continuation; routes to slicing or the active spike round. |
| `revise` scope `lld` | Requires accepted current architecture, reopens drafting and invalidates slices while retaining HLD acceptance. |

Use the same state and reusable `.event.json`; retain no duplicate journal or input files. Semantic `lld_input` stores sections, decisions, open-item scope, supporting documents and stable question mappings. The controller owns `lld`, `lld_documents`, acceptance/upstream hashes, stale status, safe versioned writes and integrity inspection. Ordinary draft checkpoints can save new supporting content without a review. Final review requires every output section be covered or explicitly inapplicable. Autopilot continuations are proposals, never user approval.

Epic/repository/architecture revisions invalidate LLD acceptance. Slice-only revisions retain it. Missing or changed current LLD/supporting files block continuation until reconciled through revision. Earlier artifact versions remain available. Active spike rounds survive design revisions and require current design acceptance before re-slicing.

When included, each slice supplies `lld_sections`: nonempty known section IDs. The controller applies LLD blockers where both phase and section overlap, including to hard dependents. Deferrable uncertainty remains visible in the design and is copied by slicing when it affects a slice; an accepted open proposal is still not a firm acceptance criterion. The writer adds the current design reference to the overview and every complete slice. Detailed-design artifacts add the LLD plus applicable glossary/context/ADR/diagram files to the existing retained-file count; no per-question artifacts are required.

## Refinement events (new Epic runs)

New Epic runs have `refinement_version: 1`, `questions: []` and `followup: null`.
Standalone architecture and saved runs without that marker retain their existing
routes. `revise` may explicitly set `enable_refinement: true` to adopt the new
lifecycle; refresh/show/resume never migrate it. Keep state `version: 1` and all
legacy event names supported.

| Event | Input and transition |
|---|---|
| `epic` | Existing semantic `input`, optional top-level `questions`. Saves shaped draft and enters `product-refinement`, without opening approval yet. |
| `epic-candidate` | Revised semantic `input`, optional top-level `questions`. During `product-refinement`, saves a versioned requirement candidate while keeping refinement active, with no approval or completion transition. Use this before reviewing corrections; `epic-refined` without `input` then hands off that exact saved artifact after review. |
| `refinement-questions` | `questions` array; merges metadata in initial refinement, follow-up, normal design stages or slicing. |
| `refinement-result` | `question_id`, `disposition: resolved|deferred|research`, `text`, actual `reference`, `source: user|policy|automatic` (default user). Valid for the current product/architecture round, either category during normal `architecture`, or technical questions during `lld`. Architecture registration/results also work in standalone and legacy architecture runs. Automatic results cannot resolve material questions. Interactive architecture review requires product answers or explicit user deferrals; non-blocking/research status alone is insufficient. |
| `epic-refined` | Optional revised semantic `input` and top-level `questions`; omission reuses the saved epic without another file. Requires product questions answered or explicitly user-deferred in interactive runs; research or policy/automatic deferral is insufficient. Current open items cannot retain resolved question text/coverage. Saves changed input, then opens the usual consolidated review (Autopilot continues without human approval). |
| `slices` | Existing `input`, plus `input.questions`. Validates coverage of explicit open items and affected slice IDs. New interactive questions enter `followup-review`; otherwise completion retains scoped unresolved readiness. |
| `followup-choice` | Matching `pending_id`, `review` boolean, actual user `reference`. True starts `product-followup`; false defers outstanding items, saves updated slice artifacts and completes preparation. |
| `followup-product-complete` | Outcome `text`, evidence `reference`; requires product questions resolved or explicitly user-deferred in interactive runs, and reviewed current epic. Enters `architecture-followup`. |
| `followup-return-product` | Outcome `text`; valid in an active architecture round with a new open product question. Returns to product Q&A before dependent technical decisions. |
| `followup-architecture-complete` | Outcome `text`, evidence `reference`; requires all questions answered/deferred/research and current reviewed designs. Enters re-slicing; affected slices and hard dependents require revision. |

Questions have required `id`, `text`, `category: product|architecture`,
`origin_stage`, source `reference`; architecture items also require
`design_scope: hld|lld`. Optional text arrays: `slice_ids`, `sections`, `covers`
(exact legacy open-item strings represented by this question). Empty slice scope
means epic-wide. IDs, wording, category and original provenance remain stable;
update scope/coverage as needed, or introduce a new linked question for materially
changed evidence. Status (`open|resolved|deferred|research`) and `resolution`
(text/reference/source) are controller-owned; input cannot manufacture answers.

In refinement phases, `question` requires a registered open `question_id` of the
current category, plus the existing exact `question`/`options`; `answer` retains
the existing pending-ID and real user-reference checks. Save a result only after
that answer, or with actual inspected evidence using policy provenance. Initial
refinement and follow-up share the parent question/answer journal. The registry
retains resolved history; open-item strings remain backward compatible.

All explicit current open items (including Markdown `> Open item:` paragraphs
inside epic category content, excluding fenced examples) must match a non-resolved question's text or
`covers` and must not also match a resolved question's text/coverage. Rewrite
compound items to retain only unanswered clauses and update current `covers`;
keep original wording in source references/history. Split mixed product and
technical decisions before initial refinement routing as well as during slicing.
Prose-only gaps and partially answered clauses still require semantic detection
and reconciliation in the existing spec review. Supplied
registry statuses never override recorded outcomes. Slices inherit their scoped
questions and hard-prerequisite blockers. Deferred and research questions remain
unresolved, but do not trigger another automatic offer. New material questions
from re-slicing get a new explicit offer. Normal upstream revisions and their
acceptance gates preserve the active round and return to it. Publication requires
final Complete status throughout.

Required close-the-gaps quality-review records are retained inside the run;
account for these in the earlier retained-artifact count. No standalone refined
spec, offline questions file, nested run or JSONL log is created.

## Session evidence extension

New Epic initialization adds `evidence_version: 1` and `evidence_history: []`,
independent of refinement. Standalone architecture and older runs omit the marker.
Completed versioned runs return `next_action.commands.capture` from event/show
until a capture outcome settles. Refresh/render never run capture or pricing.

Run `node <plugin-root>/scripts/epic-evidence.mjs --root PROJECT --run RUN
[--transcript ACTUAL_JSONL]`. It reuses the shared archive/pricing/worker helpers
and writes one `miw-epic-evidence-r<revision>-<boundary>.json` receipt and
`miw-epic-cost-r<revision>-<boundary>.json` report per completion boundary.
Archives retain the shared timestamp/unique-suffix naming. Earlier snapshots
remain available, but the latest estimate is not added to earlier totals.

The internal `evidence` event takes an `outcome` bound to `runId` (creation time),
`workflow: drive-the-epic`, revision, terminal event ID and `stateHash` derived
from those identities and current artifacts. It records archive/cost progress
and outcomes in `evidence_history`, with informational audit text/reference.
It cannot grant completion or change the workflow phase, consent, artifacts or
readiness. Later evidence/publication events do not change the terminal binding;
revision and a new completion do. Malformed or stale outcomes are rejected.

Receipt statuses cover archive capturing/saved/unavailable and cost
pending/calculating/partial/unavailable/disabled. Saved paths must be run-local.
Failures and interrupted attempts remain best effort; recovered receipts are
projected without creating another ZIP or recalculating. The shared phase-cost
shape and total-reconciliation rules apply. The skill's scoped Stop hook uses
only paired real controller results from the provided runtime transcript;
unsupported runtimes use the explicit command. No global history scan is added.

## Activity checkpoints

New Epic runs have `activity_version: 1` and `activity: null`. Event `activity` requires an In Progress run, unique `id` and exact narrated `text`; it records `{text,at}` using the host clock and an informational audit row. The same event retry preserves the timestamp and repairs rendering. It changes no phase, approval, readiness or artifact identity. Phase changes, revisions, user waits, stops and completion clear activity. Render/refresh and decisions never advance its timestamp. Existing runs are not opted in on resume.

## Revision-bound stage writes

New Epic runs have `stage_binding_version: 1`. `show` and event responses return `stage_binding`. Supply that exact value when submitting `epic`, `epic-candidate`, `epic-refined`, `architecture`, `lld` or `slices`; reload it after interview answers or upstream changes and work from those current inputs. Missing/stale bindings fail before artifact writes. Exact event retries retain the originally submitted binding and remain idempotent even after the stage advances. The token covers run/stage/revision, source hashes, current semantic documents, repository scope, questions and substantive decisions. Activity, rendering, evidence and decisions explicitly marked `informational: true` do not change it. Do not mark requirement decisions informational to avoid invalidation. Existing saved artifacts outside revision scope are preserved. Legacy and standalone architecture routes keep their existing contract.

## Preparation timing

New Epic runs have `timing_version: 1`. Each transition into Complete writes one bound `miw-epic-time-r<revision>-<hash>.json` before evidence capture. Totals use host-clock history and current dashboard grouping; repeated visits combine. Paused intervals are recorded user waits, Stopped intervals remain separately visible, and completed-to-explicit-revision idle intervals are excluded. Missing/out-of-order timestamps produce Unavailable rather than invented durations. This is elapsed time, never measured processing time. Later informational updates do not invalidate the report, refresh only reads it, and old runs are not backfilled. A timing-write failure is disclosed without changing completion.

## Artifact quality checkpoints

New runs have `quality_review_version: 1`, `quality_pending`, `quality_history` and
`quality_accepted`. Complete `architecture`, `lld` and `slices` writes save a
candidate and return a quality-review action within the owning stage. Existing
user-review/completion routing happens only after a clean result. Draft LLD
checkpoints do not enter QA.

Event `quality-result` requires `review_binding`, `outcome: clean|blocked`, actual
`inspector: fresh-neutral|author-self-review|coordinator-fallback`, and a real
run-local Markdown `reference`. Fallback methods also require `limitation`. The
controller validates candidate/upstream binding before accepting the result,
checks and hashes the saved review record, rejects reused report paths and retains
each pass. At most two completed passes are allowed per attempt; candidate fixes
and stop/resume preserve the count. Two blocked passes stop the run; automated
revision cannot reset it. An actual user-directed revision can start a new attempt.

A clean HLD/LLD result opens its normal user review or recorded automatic
continuation. A clean backlog result opens follow-up or completes preparation.
Review result metadata is informational for stage binding; actual source/question
changes invalidate candidate review bindings. Review records supporting accepted
current artifacts are included in integrity checks. Revisions invalidate only the
applicable review/dependent set. There is no new visible dashboard stage, no
extra product interview and no change to standalone/legacy behavior.

### Grouped run outputs

New Epic runs carry `artifact_layout_version: 1`. The controller returns run-relative
`output_directories`: `artifacts`, `slices`, `reports`, and `previews`. Use returned
artifact paths verbatim, including directory components. The controller writes
requirements, HLD, LLD and supporting design documents, and the slicing summary
under `artifacts/`, individual slices under `slices/`, and timing, cost, evidence
receipts and transcript ZIPs under `reports/`. Save repository assessments and
immutable quality-review records under the returned `reports` directory using the
existing artifact-output resolver/allocator; create that directory through the
resolver before writing. Pass the exact saved run-relative report path back to the
controller. Preserve the repository helper’s existing source-workspace boundary: if the assessment must remain in a different workspace, retain its actual supported path rather than duplicating it into this run. `quality-review` actions also return `report_directory`.

HTML previews mirror source paths under `previews/`. The dashboard, state, run
marker and operational metadata remain at the run root. Revisions stay beside
their originals. A missing layout version means the existing flat layout, even
on resume or revision; never add the field to an existing run or move its files.
Standalone architecture and standalone stage writers retain their current layout.

## Shared design publication and accepted folder

Read [design publication](../../../docs/design-publication.md) before offering publication/attachments. New controller runs carry `design_layout_version: 1`; immutable writer/review snapshots remain in `artifacts/design-history/`, while `design_folder` records the current accepted set in `artifacts/design/`. The folder is derived from accepted snapshots and can be repaired by checkpoint replay/refresh. Autopilot proposals never enter it. Existing snapshot paths, quality bindings and historical slice links remain valid.

- `design-layout-upgrade`: explicit user `reference`; enables this layout and shared publication for an older run without restarting it or changing its pending review.
- `design-publication` (or `lld-publication` for design `lld`): `design: hld|lld`, current `binding` from returned `design_bindings`, `outcome`, `text`, `reference`. Intent requires `method: external|attachment|manual` and exact `destination`. Outcomes are `intent`, `published` (verified `url`), `attached` (`attachments` with each current folder file’s `path`, `hash`, `id`, optional `url`; `confirmation: connector|user`), `awaiting-manual`, `failed`, `uncertain`, `linked`, `link-failed`, `declined`. Receipts are revision-bound; old results never synchronize a new design. Reconciliation and retry rules follow the shared contract.
- `epic-link` with `design: hld|lld`: requires verified current storage, preserves semantic acceptance, and writes the shared bounded index. Existing URL-only events keep their legacy HLD behavior. The controller does not perform remote writes or establish that an external operation succeeded.

`design_publications` and `publication` retain outcomes and provenance. Report Epic sync separately from local preparation, including pending manual attachment. Publication receipt updates may be recorded after preparation completes without reopening it.

## Optional implementation observations

The `implementation` event is reserved for `scripts/epic-implementation.mjs`.
Its `prepare`, `launch`, `claim`, `observe`, `exit`, and `cancel` operations maintain
versioned attempt history and per-slice projections. They never change preparation
phase/status, decisions, acceptance bindings, timing or evidence. Use the helper’s
validated request/run binding; do not manufacture observations in a stage event.
New and older Epic runs opt in only on explicit launch preparation.

## Shared Epic execution

New Epic runs have `implementation_execution_version: 1`. After evidence capture,
both preparation modes offer shared-checkout execution. Older saved routes are not
migrated. `implementation-intent` requires `source: user`, actual `reference`,
and `choice: shared-autopilot|skip`; skip suppresses the offer and an explicit
later request can select shared-autopilot without reopening preparation.

`batch-prepare` with `execution: shared-checkout` saves the exact checkout/start
revision/testing/local-commit preview. Its saved choice uses Run all slices in
Autopilot / Launch one slice / Not now. Legacy previews keep their original labels.
Only helpers emit `implementation-batch` / `shared-update` workspace, checkpoint
and finalization events. The controller validates scope-preserving workspace
updates and all-repository receipt coverage. Preparation phase/status, accepted
requirements and preparation evidence remain separate from execution. See
[implementation sessions](implementation.md) for approval, worker ownership,
recovery, command inventory, finalization and manual publication rules.

## Refinement-only endpoint

`preparation_scope: refinement` routes `epic-refined` in Autopilot, or `accept`
after Interactive full-epic review, to `phase: epic-review`, `status: Paused`,
`pending.kind: refinement-boundary`. Required refinement quality checks and
question reconciliation still apply. `show`, `refresh` and event results return
`next_action.kind: refinement-complete`, its instruction and `resume_command`.
The command remains available for explicit user requests; do not include it or a
downstream invitation in the completion message. Explain continuation only when asked.
Report **Refinement complete** with requirement/dashboard links and unresolved items;
never report full preparation Complete or offer implementation here. New Interactive runs first settle the single-ticket Jira handoff described below.
The dashboard marks Refine complete, leaves downstream stages pending and disables
automatic refresh at this endpoint. The continuation guard permits ending here.

Only explicit `resume` extends this scope to `full`, with user provenance. It
preserves the current requirement and acceptance hash and uses saved architecture
and LLD choices. It does not replay refinement/review. Exact event retries remain
idempotent. Epic revisions retain scope; downstream revisions require full scope.
An ordinary failure stop/resume preserves the pending boundary. Missing scope on
existing runs keeps legacy full preparation; do not migrate or ask startup choices
on resume.

### Refinement Jira handoff

New Epic runs have `refinement_publication_version: 1`. Interactive accepted refinement returns `offer-refinement-publication` until the handoff is recorded. Autopilot and existing runs retain their route. The single provided ticket is the only update target; never traverse or update children. Idea/document input may create one Epic.

Use `refinement-publication` with current requirement hash `binding`, `text`, actual `reference`, and `outcome`: `question` (exact question/options), `answer` (matching `pending_id`, exact answer), `intent` (operation, target, scoped consent_reference; updates require matching preview_remote_hash/current_remote_hash from preview and pre-write reads), `saved` (verified HTTPS url, verified true), `failed`, `uncertain`, `declined`, or `unavailable`. Questions live in `refinement_publication`, leaving the boundary in `pending` intact. Receipts are mirrored in the publication journal. Retry intent requires reconciliation_reference; reconcile uncertain writes before extending preparation. Publication never writes through the controller; the parent uses the connector and verifies read-back. Follow publication.md for remote-change checks and single-ticket limits.
