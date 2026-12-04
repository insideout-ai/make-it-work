---
name: slice-the-epic
description: Slices a large requirement into small, AI-ready, value-driven slices. Use when the user asks to split, slice, right-size, or write stories from a requirement — including phrasing like "this ticket is too large," "break this into smaller pieces," or "help me write user stories for this epic."
disable-model-invocation: true
---

# Slice the Epic

For generated files under `make-it-work/`, follow the [artifact naming, Git protection, usage and timing contract](../../docs/artifact-observability.md). Use helper-returned paths; new runs use `miw-` filenames and existing runs retain their saved convention. Before manually writing a new Markdown/JSON artifact, resolve its actual output with `node "<base>/../../scripts/artifact-output.mjs" resolve --root <project-root> --directory <artifact-directory-relative-to-project> --name <logical-filename>` and write/link the returned `file`/`relative`. Literal filenames below identify logical roles; do not bypass this resolver by writing those examples directly.

Turn an oversized requirement into a small, ordered backlog of independently demonstrable increments. Let the user choose a slicing approach, then save a shared Markdown overview and a separate Markdown file per slice under `make-it-work/`. In interactive mode, offer optional Jira Story/Task creation when a suitable integration is available.

## Usage

```
/make-it-work:slice-the-epic [--autopilot] <requirement text | Jira/Confluence reference>
```

- **No `--autopilot`** — interactive. Ask a focused clarification only when needed, then offer 2–3 slicing approaches and wait for the user's choice before generating stories. Save all Markdown deliverables before offering Jira creation.
- **`--autopilot`** — unattended. Resolve any necessary clarification and select the recommended slicing approach using the policy below. Save the overview and individual slice files; skip Jira creation and Jira questions.

## Autopilot Mode

When invoked with `--autopilot`, resolve necessary clarification without calling `AskUserQuestion` or waiting for an answer. Deliver the work in this order:

1. Start your reply with 2–3 approaches, each with its fit, tradeoff and 2–3 example slice titles. End that message with “I'll use [recommended approach] automatically.” If the user already chose an approach, state that choice instead. Send this message before running any artifact helper or writing backlog input.
2. Generate and save the overview and slice files, then write the decision log.
3. Send the completion response with the writer's unchanged `chat_summary` and a link to the overview.

**Hard-stop exception:** none. This skill saves a fresh timestamped set of overview and slice files, adding a numeric suffix on a filename collision; it never overwrites an earlier set. Skip Jira creation, native dependency links, and the associated source-ticket summary comment even if an integration is available: do not offer creation, ask for Jira values, create tickets or links, or post comments in autopilot. Reading a supplied Jira source remains allowed. The "Wrap up" offer remains non-blocking.

**Decision log:** after saving the overview and every slice file, flush accumulated decisions to `make-it-work/slice-the-epic-autopilot-log.jsonl` under the same project root, overwritten fresh for this run. Never delay or withhold the deliverables for this log. If the log write is denied, note it as non-fatal in the summary and finish without retrying or switching tools. If any deliverable write is denied, provide the missing content in chat and clearly distinguish saved files from unsaved ones; any decision-log attempt follows delivery of that fallback.

Field shape follows `docs/autopilot-log-schema.md`. Every entry includes `phase`, `site`, `kind`, `chosen`, and a one-sentence `rationale`. Clarification uses `phase: "Understand the request"`, `site: "missing-fact-clarification"`, `kind: "open_text"`, and a free-text `chosen` prefixed `[autopilot best-guess]`; omit question/options fields. Approach selection uses `phase: "Choose an approach"`, `site: "slicing-approach"`, `kind: "askUserQuestion"`, the exact constructed `question` and `options`, `multiSelect: false`, and the chosen Recommended label. It produces a log entry even when no clarification was needed. If the user already supplied a definite approach, do not invent an auto-resolved choice or log entry. This skill uses no `checkpoint` or `chosen: null` branch; a run with no auto-resolved sites writes an empty log.

When Bash is permitted, use the shared writer in `docs/autopilot-log-schema.md` for the post-deliverable flush only, in its own Bash tool call; never use it to bypass a denied log write.

**Resolution table:**

| Site | `kind` | Autopilot resolution |
|---|---|---|
| Missing-fact clarification (fires only when there is no identifiable outcome, or the material combines unrelated initiatives) | `open_text` | State the best-guess assumption inline, prefixed `[autopilot best-guess]`, and proceed with slicing on that assumption rather than waiting for an answer. |
| Slicing-approach selection (unless the user already chose an approach) | `askUserQuestion` | Present the 2–3 candidate approaches and previews, construct the single-select payload, and pick the option labeled `(Recommended)`. Record that the approach was selected automatically, without implying human approval. |

At the end, summarize the selected approach, any auto-resolved assumption, the overview and slice file paths, and whether the log write succeeded. State that Jira creation was skipped in autopilot. Preserve any best-guess prefix in the saved overview's assumptions, and mark its approach selection `_(autopilot)_`.

When no missing-fact clarification fired, write `None` for auto-resolved assumptions (or omit that optional field). Never label "No clarification was needed" or an ordinary approach selection as `[autopilot best-guess]`. The required `_(autopilot)_` approach marker records an automatic Recommended-option selection; it is not a missing-fact guess.

Non-blocking details the requirement leaves open (for example, a range cap or a file format) go in an **Open questions** list after the backlog. They are not auto-resolved assumptions: do not label them "Assumption" or mention them in this summary.

## Understand the request

Work from the requirement the user provides. If they give a Jira or Confluence reference and a suitable connector is available, retrieve it. Ask one focused question only when a missing fact prevents a meaningful slice—for example, there is no identifiable outcome or the material combines unrelated initiatives. (autopilot: see Autopilot Mode)

On the interactive path, request exactly one fact and then stop. A brief explanation or examples of possible answers are fine, but do not append another request, even as an optional "would also help" sentence. For a vague outcome such as "make the platform better for enterprise customers," ask which specific outcome the epic should deliver; infer secondary details such as the primary user after that answer arrives.

Existing acceptance criteria may already reveal natural boundaries. Reuse those boundaries when they produce independently valuable slices.

## Architecture context when supplied

Read the supplied or explicitly linked Epic architecture document before choosing slices. Preserve its accepted key contracts, viable delivery phases, transition constraints, assumptions and unresolved items. Do not equate processing steps or architectural phases with implementation waves, or infer all-to-all dependencies across phases. Surface contradictions for architecture revision; do not silently override design decisions or promote open proposals to firm acceptance criteria.

For standalone helper input, supply optional `architecture: {reference: <readable Markdown link>, phase_ids: [AP-1, ...]}` and each slice's applicable `architecture_phases` array. Under drive-the-epic, pass per-slice IDs to the controller, which supplies the current architecture reference and applies phase-scoped blockers. Put relevant uncertainties in affected slices' `open_items`; do not make unrelated work blocked by a global architectural TBD. Preserve the link and applicable constraints in every slice for later story planning. Supply optional `architecture.phases` from the read design: each phase includes `id`, `title`, `state`, `transition`, `evidence` and optional `depends_on` and `contracts`. The writer derives delivery-phase coverage and per-slice constraints. Check that contributing slices jointly achieve each intended state and respect actual transition prerequisites; resolve uncovered phases or design conflicts before handoff. The helper checks structure, not semantic sufficiency.

## Choose an approach

Build 2–3 tailored candidate approaches from the techniques below. An option may combine techniques when that produces a useful delivery strategy:

- **Functional:** deliver the simplest useful version, then add capability.
- **Workflow:** deliver a multi-step journey in meaningful stages.
- **Data:** begin with the simplest data shape, then add complexity.
- **Role:** enable one user role at a time.
- **Technical-risk:** isolate an uncertainty behind a mock, stub, default, or time-boxed investigation.

Before generating the full backlog, show each candidate's technique or combination, why it fits this epic, the main tradeoff, and 2–3 example slice titles. Make the options meaningfully different in boundaries, order, or feedback opportunities; do not add a weak third choice merely to fill a slot. Recommend one based on independent value, manageable scope, dependencies, and early risk reduction.

Present the candidates directly in assistant chat text before running artifact helpers or writing backlog input; no preview file or command is needed. In autopilot, announce the automatic selection in that same message, then draft and save the backlog. In interactive mode, ask for the choice below and wait. When the user already supplied an approach, honor it without constructing alternatives.

Ask the user to choose through `AskUserQuestion`: one question in the `questions` array, a short `header` such as `Slicing`, `multiSelect: false`, and 2–3 options with `label` and `description`. Put the recommended option first with `(Recommended)` in its label. Claude supplies a free-text Other choice automatically. If the tool is unavailable, show numbered options and wait for a number or written choice. In interactive mode, stop here until the user responds; previews are not the completed backlog. In autopilot, apply the resolution table instead.

If the user already specified a definite approach, honor it and briefly state its implications rather than asking them to select again. If they request a custom combination, clarify only material ambiguity, then use that choice. Record the chosen technique(s) and rationale in the final artifact. Do not add a second approval gate before saving the backlog.

## Make slices thin and valuable

Aim for work comfortably completable within the team's normal story-size expectations. When team context is unavailable, use half a sprint as a default heuristic. Split further when risk, uncertainty, dependencies, or implementation complexity make the item difficult to estimate or demonstrate. Do not combine independently testable rules, distinct high-risk decisions, or different release controls merely to reduce the number of slices; prefer a coherent set of thin stories over a smaller story count.

Each slice should produce something a stakeholder can see or use and respond to. Avoid leading with plumbing-only work: pair an enabler with the smallest real outcome it supports. A slice need not be independently releasable, but it should enable feedback that informs the next increment.

Order slices deliberately. Put a prerequisite first when necessary, then bring the riskiest unresolved work forward. Explain when dependency order and risk order differ.

## Write the backlog

For user-facing work, write each slice as a user story with Gherkin acceptance criteria:

```markdown
**As a** <human role>,
**I want** <goal>,
**so that** <outcome>.

- **Given** <context>
  **When** <action>
  **Then** <outcome>
```

Include edge cases as additional Given/When/Then scenarios or as their own slice when substantial. Do not put important behavior in a separate notes or edge-cases section.

For technical enablers or research work with no meaningful human actor, use a concise technical task or time-boxed spike instead. State the outcome it enables and the evidence or decision it must produce; do not invent a human user merely to fit the user-story template.

Supply `kind: story|task|spike` for each slice in helper input. Assign stable IDs (`S-1`, `S-2`, ...) to every story, technical task, and spike. Use those same IDs in all dependency fields, maps, and implementation stages. Keep a clear epic title and description above the backlog.

Use the **Slice summary** table described below as the shared overview's slice index, linking each stable ID to its individual Markdown file. Each slice file includes its ID and title, epic/source context, a link back to the overview, story or technical objective, complete acceptance criteria or completion evidence, and hard prerequisites (IDs or `None`, with links to prerequisite slice files). Retain the full content in each slice file even when adapting presentation to a requested format; the overview need not duplicate it.

## Dependencies and implementation flow

Read [the slice artifact contract](../../docs/deterministic-artifacts.md#slice-artifacts). Supply the semantically chosen slices/relationships once, then use required `slices.mjs check` and `write` for graph validation and all derived artifacts below. Do not hand-maintain separate dependency representations; show the helper's returned summary in chat. The helper's collision-safe set writer replaces the manual saving mechanics below.

Identify relationships after drafting the slices, then reconcile them with each slice's dependency field:

- **Hard prerequisite:** a slice must finish before another can be implemented or verified. Explain the specific capability, contract, artifact, or decision it supplies. Name external prerequisites explicitly rather than fabricating a story for them.
- **Recommended sequence:** a preferred order to reduce uncertainty or rework, without implying a blocker.
- **Parallel work:** slices with no hard dependency on each other can proceed together once their respective prerequisites are met. Shared subject matter alone is not a dependency.

Always include a **Dependency map** section in the shared overview with a Mermaid `flowchart LR` and an accompanying Markdown table: `Predecessor | Successor | Relationship | Reason`. Use every slice as a node, including independent ones. Draw solid arrows from prerequisite to dependent for hard dependencies and dashed arrows labeled `recommended` for preferred sequencing. Include a legend. Use simple Mermaid node identifiers such as `S1`, with labels containing the actual stable ID and a short title. The table must convey the relationships even in viewers that do not render Mermaid. If there are no relationships, state `No inter-slice dependencies identified`; show all nodes without inventing edges, and keep the table empty or use that explicit statement.

If default hard-dependency waves put a recommended predecessor later than its
successor, supply explicit consistent `stages` or revise that recommendation.
Recommended order does not change hard prerequisites or feasible parallel work.

Describe the **Recommended implementation flow** as ordered stages or waves. For each, name the slice IDs, why they belong there, what prior work must be complete, and what can run in parallel. Distinguish technical feasibility from preferred risk order; do not assume team staffing or promise calendar dates. Identify a proposed MVP boundary when meaningful (or the first useful technical outcome for remediation work), including the prerequisite closure needed to deliver it. Choose the first useful deliverable, with safeguards needed to avoid misleading or unsafe partial behavior. Do not default MVP to the whole epic: when all slices are needed, supply `mvp_rationale` explaining why no earlier useful boundary exists. The helper always reports dependency-feasible parallel candidates, or explicitly says that none exist; assess shared-code/contract safety separately. It also states when no recommended sequencing relationships were selected.

Before saving, check that every referenced ID exists, story fields and map/table agree, all hard prerequisites precede dependents, and the hard-dependency graph has no cycles. If a cycle appears, revisit the slice boundaries or identify the unresolved contract instead of publishing an impossible sequence. The diagram, dependency table, and implementation flow must describe the same plan.

## Slice summary

Generate one compact Markdown table covering **every slice**, including independent slices, with these columns:

| Slice | Summary / outcome | Hard prerequisites | Recommended after | Stage |
|---|---|---|---|---|

Link the stable ID in **Slice** to its individual file. Keep **Summary / outcome** concise and derive it from that slice's story and acceptance criteria or completion evidence. Before saving, check that each behavior promised by the summary is covered there; narrow an overstated summary rather than treating an unresolved open question as delivered scope. Keep proposal/assumption qualifications consistent in both places. List prerequisite slice IDs and any named external prerequisites in **Hard prerequisites**, or `None`. Put optional preferred predecessors in **Recommended after**, or `None`; these are sequencing advice, not blockers. Use the stage from the recommended implementation flow, with the same stage for slices that are recommended to proceed together. Do not invent a dependency merely to fill a cell or imply that recommended stages are mandatory barriers.

Save this table under **Slice summary** in the shared overview Markdown; a separate summary-only file is unnecessary. Show the same rows, IDs, dependency values, and stages directly in the terminal/chat response after generation, before any optional Jira offer. Include the table in the final response too if Jira work leads to a separate completion message. File links may use the display environment's supported paths. A file link, Mermaid diagram, relationship-only table, or tool-call output alone does not replace the visible slice summary. Apply this in both interactive and autopilot runs, including for slices with no dependencies.

Check that the terminal summary and saved table agree with the individual prerequisites, dependency map/table, and implementation flow. If saving is denied, still show the summary and report that the Markdown was not saved, alongside the existing complete-content fallback.

## Save the Markdown deliverables

Save a new set of files directly under the project root's `make-it-work/` subdirectory (create it if needed):

- Shared overview: `slices-[epic-title-in-kebab-case]-[YYYYMMDD-HHMM].md`.
- One file per slice: `slices-[epic-title-in-kebab-case]-[YYYYMMDD-HHMM]-S-1-[slice-title-in-kebab-case].md`, substituting each slice's stable ID and title.

Use the current working directory when no repository root is explicitly known; never infer a parent from the home path or a status display. Choose a common run prefix before writing; if any target filename already exists, add a numeric suffix to that prefix for the entire set. Use relative Markdown links between the overview and slice files. Further refinement saves a new set rather than overwriting earlier output unless the user explicitly requests an in-place edit.

The shared overview includes:

1. Epic title, goal, and source reference when available.
2. Selected slicing approach and rationale.
3. Assumptions or open questions, if any.
4. The **Slice summary** table, linking every stable slice ID to its complete file and showing its summary/outcome, hard prerequisites, recommended predecessors, and implementation stage.
5. Dependency map (Mermaid plus the relationship table).
6. Recommended implementation stages, parallel opportunities, and proposed MVP or first useful technical outcome.

Each slice file contains the full content described in **Write the backlog**, so it can be read and refined on its own. Check that every local link resolves, every slice has a file, and the dependency fields, map/table, and implementation stages agree before reporting the set as complete.

Use only the provided requirements and clearly identified proposals or assumptions. Do not claim a file was saved unless the write succeeded. If a write is unavailable or denied, report which files were saved and deliver the missing Markdown in chat; do not claim the set is complete or proceed to the optional Jira step until local delivery is complete. Saving local files does not authorize creating external tickets.

## Optional Jira creation

In interactive mode, after saving the complete local set, follow [references/jira-creation.md](references/jira-creation.md) to offer Jira creation, propose Story/Task types and optional source-Epic parenting, resolve mandatory values, and report confirmed results. Include native **blocks / is blocked by** links for the planned hard dependencies in the concrete creation offer, showing their direction and count. After approval and ticket creation, create those links between resolved slice tickets; recommended sequencing never becomes a blocking link. Reuse authorization that already covers links, including an explicit user request to add them; do not expand earlier creation-only consent silently.

When the user approves creating the slice tickets as children of the supplied source Jira ticket, also post the **entire saved overview** as a comment there after the ticket and link attempts. Include the summary table, dependency diagram and legend, relationship table, implementation flow, assumptions/open questions, MVP boundary, creation/link results, and any additional sections. **Convert the Mermaid diagram into a readable plain-text dependency list for the comment**, preserving every node, hard edge, recommended edge, and their meanings; retain Mermaid in the local Markdown. The creation-under-source offer includes this full-overview comment, so do not add a second comment approval. Supplying a source ticket or generating slices alone does not authorize a comment. Creation elsewhere, declined creation, or unresolved parenting does not trigger it. If creation is declined or unavailable, follow **Wrap up** with the local links and report both outcomes explicitly: `Jira tickets: not created — <reason>` and `Source overview comment: skipped — <reason>`. Reporting only that no tickets were created or Jira was not contacted does not communicate the comment outcome. Jira failures do not invalidate the saved backlog.

In autopilot, skip this step entirely, including dependency links and the source summary comment, and state that Jira creation, linking, and commenting were skipped. Do not load the Jira reference or ask Jira questions in that mode.

## Wrap up

Copy the writer's complete `chat_summary` verbatim into the completion response: preserve its table text, file links, `Recommended starting slice` line, and clickable `Saved overview` link. The writer reads back every saved file and verifies it against the graph-rendered content before returning `saved_files_verified: true`; this covers the saved diagram, relationships, flow and local file targets. Add the slice count, selected approach, parallel opportunities, and proposed MVP boundary when useful. If saving was denied, use the summary and complete-content fallback described above. After Jira creation, also include the complete created-ticket list and report failed, pending, or uncertain slices as required by the Jira reference. Report native dependency-link results (created, already present, failed, pending, or uncertain) and the source summary comment separately, with links when available. Otherwise state whether Jira creation was declined, unavailable, or skipped in autopilot. The files contain the full stories, so the chat summary need not repeat their detailed criteria. Offer to refine or split specific slices further, but do not require another decision point or impose a fixed number of slicing rounds.

## Handling common concerns

- **Losing the bigger picture:** retain the epic description as the map and connect every slice to it.
- **More upfront work:** acknowledge the cost and explain that it reduces rework, ambiguity, and late risk.
- **"This cannot be sliced":** inspect the workflow, data shape, roles, and technical uncertainty for a smaller demonstrable seam.

## When run by drive-the-epic

Read this section before applying standalone save/log/Jira behavior. The parent passes the current autonomy, run name and absolute directory, accepted epic and source references, saved decisions/progress, and its controller path.

Keep this skill's approach preview, interactive choice or autopilot selection, thin-slice reasoning, complete criteria, graph validation, and visible summary table. Return explicit spike classifications to the parent; do not offer or conduct spike-resolution Q&A here. Standalone runs also have no spike-resolution offer. When the parent returns after a completed Q&A round, reuse its saved slicing approach and resolved decisions, retire resolved spikes through the parent, and re-slice affected work while preserving unaffected content. Retain spikes that still require evidence with explicit completion criteria; review all dependency references after retirement. Do not add an approach-selection or full-backlog approval gate for that re-slicing unless the user requests a changed approach. Checkpoint each blocking question and actual answer through the parent; reuse saved answers on resume. Keep stable IDs across revisions, retain unaffected slice content, and explicitly report removed slices for retirement rather than recycling their IDs.

Carry the parent's latest epic open questions and unconfirmed proposals into
slicing, including inline unknowns and recorded decisions. Before saving, check
that no criterion silently answers one of those questions. Put each relevant
unknown in the affected slice's `open_items`, with its source or decision
reference. If suggesting a resolution, label it as a proposal outside firm
acceptance criteria. Neither Autopilot nor a Needs refinement label makes an
unsupported criterion accepted. A recorded resolution reflected in the latest
epic may become firm; preserve that resolution rather than copying an obsolete
question from a historical artifact. Leave unrelated slice content intact.

Place the semantic `slices.mjs` input directly in the parent’s reusable `.event.json` under the event’s `input`, extended with per-slice `open_items` and `parallel: {suitability: candidate|sequential|unassessed, reason: ...}`, plus justified `parallel_groups` arrays. Hard prerequisites and recommended sequence retain their existing meanings. A dependency wave is not automatically safe concurrent implementation; use `unassessed` when evidence is missing.

Use the parent's `slices` event instead of the standalone write command. It invokes the same graph checker and set writer, saves the overview and every complete slice **inside the run folder**, updates the dashboard and handoff, and returns `chat_summary`. Display that full summary. Use the returned actual paths; do not write a second set to the root `make-it-work/` directory.

Use only the parent’s reusable `.event.json` for transient preview/event input and do not save command results or separate slice-input files. Instead of the standalone JSONL log, report each auto-resolved site through the parent’s automatic `decision` event with `stage: slice-the-epic` and the existing shared-schema entry as `auto_resolution`. State retains the complete record without another log file; existing old logs remain untouched. Do not offer or perform nested Jira publication: the parent owns the combined interactive offer after local completion; autopilot stays local. These destination, logging, and checkpoint rules override standalone mechanics only for this invocation. Return saved files and any unresolved requirements without starting implementation.

When the parent supplies a detailed design, read it alongside the HLD and its supporting documents. Give every slice nonempty `lld_sections` from the design section IDs. Preserve confirmed shared rules and visibly qualify open `LD-n` proposals; do not encode them as unconditional acceptance criteria. A blocker applies where both its architecture phase and detailed-design section overlap, and hard dependents inherit the constraint. Use all applicable sections, not a narrow selection that hides a blocker. Surface contradictions for LLD or architecture revision rather than silently redesigning while slicing. The parent writer links the current design into the overview and individual slice files.
