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

When entering architecture/repository discovery (including standalone architecture),
read [design controller procedures](controller-design.md) before stage actions.
Startup flag parsing retains the entrypoint's existing rules; a skipped or
refinement-only route does not preload downstream design procedures.

## Spike-resolution checkpoint

For an applicable spike round, read [spike resolution](controller-design.md#spike-resolution-checkpoint)
before offering or applying its events.

## Detailed design extension

Before LLD drafting, acceptance, publication or revision, read
[detailed design](controller-design.md#detailed-design-extension).

## Refinement events (new Epic runs)

Before shaping/refinement or follow-up question registration and semantic saves,
read [refinement controller procedures](controller-refinement.md) in full.
Preserve the saved run's routing, decisions, unknowns and real answer provenance.

## Session evidence extension

At an eligible preparation-completion/revision capture, read
[session evidence](controller-finalization.md) before capture, retry or cost reporting.
Refinement-only completion keeps its separate endpoint and does not capture full
preparation evidence or offer downstream work.

## Activity checkpoints

New Epic runs have `activity_version: 1` and `activity: null`. Event `activity` requires an In Progress run, unique `id` and exact narrated `text`; it records `{text,at}` using the host clock and an informational audit row. The same event retry preserves the timestamp and repairs rendering. It changes no phase, approval, readiness or artifact identity. Phase changes, revisions, user waits, stops and completion clear activity. Render/refresh and decisions never advance its timestamp. Existing runs are not opted in on resume.

## Revision-bound stage writes

New Epic runs have `stage_binding_version: 1`. `show` and event responses return `stage_binding`. Supply that exact value when submitting `epic`, `epic-candidate`, `epic-refined`, `architecture`, `lld` or `slices`; reload it after interview answers or upstream changes and work from those current inputs. Missing/stale bindings fail before artifact writes. Exact event retries retain the originally submitted binding and remain idempotent even after the stage advances. The token covers run/stage/revision, source hashes, current semantic documents, repository scope, questions and substantive decisions. Activity, rendering, evidence and decisions explicitly marked `informational: true` do not change it. Do not mark requirement decisions informational to avoid invalidation. Existing saved artifacts outside revision scope are preserved. Legacy and standalone architecture routes keep their existing contract.

## Preparation timing

New Epic runs have `timing_version: 1`. Each transition into Complete writes one bound `miw-epic-time-r<revision>-<hash>.json` before evidence capture. Totals use host-clock history and current dashboard grouping; repeated visits combine. Paused intervals are recorded user waits, Stopped intervals remain separately visible, and completed-to-explicit-revision idle intervals are excluded. Missing/out-of-order timestamps produce Unavailable rather than invented durations. This is elapsed time, never measured processing time. Later informational updates do not invalidate the report, refresh only reads it, and old runs are not backfilled. A timing-write failure is disclosed without changing completion.

## Artifact quality checkpoints

For a quality-enabled HLD, LLD or backlog candidate, read
[quality controller procedures](controller-quality.md) before saving a complete
candidate or handling its review action. Preserve attempt limits and acceptance
bindings; structural validation is not a semantic review.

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

Before accepted-design publication, attachment/folder preparation or its receipts,
read [design publication](controller-design.md#shared-design-publication-and-accepted-folder).
Autonomy never grants external-write permission.

## Optional implementation observations

Only after preparation, when launching/tracking implementation is applicable,
read [implementation controller procedures](controller-implementation.md).
Preparation completion, evidence and publication remain separate.

## Shared Epic execution

Before a shared-checkout batch preview, authorization, launch, resume, checkpoint
or finalization, read [shared execution](controller-implementation.md#shared-epic-execution)
and implementation.md. Preserve sequential execution and manual publication.

## Refinement-only endpoint

Before settling refinement-only completion or resuming that boundary, read
[the endpoint](controller-refinement.md#refinement-only-endpoint). Do not start
architecture, slicing, full-preparation evidence or implementation offers there.

### Refinement Jira handoff

For an applicable explicit Jira handoff, read
[refinement publication](controller-refinement.md#refinement-jira-handoff)
and publication.md before its question, consent, write or receipt.
