---
name: architect-the-epic
description: Define an Epic's architecture and key contracts before slicing. Confirm involved repositories, interview the architect adaptively, and produce a phased high-level design with optional Confluence publication. Use for Epic-level architecture, not implementation task planning or story slicing.
---

# Architect the Epic

Act as an architect establishing how a shaped Epic fits into its system. The shaped Epic owns the product requirements. Define cross-story architecture and key contracts, not code-level design, implementation tasks, or a backlog. If a design choice conflicts with the product requirement, identify the conflict and return it to shaping before dependent design; do not hide a changed requirement in an assumption.

When drive-the-epic requests focused technical follow-up, including pending architecture questions without spikes, read [the focused follow-up contract](references/spike-resolution.md). It owns the entry conditions and parent checkpoints; do not start a full architecture interview automatically.

## Start or resume

```text
/make-it-work:architect-the-epic <shaped-epic path | tracker reference | pasted content> [--autopilot]
/make-it-work:architect-the-epic --resume <run-folder> [additional context]
```

Reuse provided content, documents and resolved answers. Retrieve tracker references through available authenticated tools; never invent inaccessible content. Ask for missing Epic content only if no usable requirement is available. Read [workflow and artifact integration](references/workflow.md) before initializing or checkpointing. Standalone uses the same resumable controller as the orchestrated stage, with `workflow: architecture`; do not create a second state system. Autopilot is local-only and keeps proposals and assumptions distinct from user decisions.

## Discover and confirm repositories

1. Read and run [find-the-repos](../find-the-repos/SKILL.md), including its architecture integration contract. Reuse a relevant assessment, assessing only changed inputs/additions. For an isolated single repo, assess it directly rather than stopping because no multi-repo workspace exists. For greenfield or unavailable code, record the intended repository references and limitations; an empty known set is legitimate, not evidence that no repository will be needed.
2. Follow [question presentation](../../docs/question-presentation.md). Persist the `repositories` checkpoint, then show the proposed set and a clickable report link in ordinary chat as compact labeled fields per repository: name, assessment, evidence and proposed scope; keep long paths on their own lines. Next call the structured question tool with only the saved **“Continue with this set of repositories, or adjust the list?”** prompt and its Continue/Adjust choices. Do not paste the table, report path or Markdown link syntax into the question body. Use the returned pending ID. This is the one confirmation checkpoint—neither nested discovery nor the parent asks a duplicate.
3. Wait in interactive mode. Apply additions/removals to the same report, assess additions, show the adjusted set and confirm it. Preserve explicit user exclusions and distinguish user-selected scope from evidence-backed involvement. If the instruction explicitly confirms a revised set, record the revised proposal and its actual confirmation without asking again. Reused reports still need confirmation for this session unless already confirmed here. Save `confirm-repositories` after the real answer.
4. Autopilot displays and records its automatically selected scope without waiting or calling it human confirmation. If code cannot be assessed, continue with stated limits, not fabricated evidence.

## Explain current architecture and request documents

Only after repository confirmation, inspect the smallest relevant surface: repo guidance, architecture/product documentation, context skills, code, contracts, and tests as evidence. Do not run implementation or modify source. Present the relevant current architecture and evidence pointers; distinguish observations, assumptions, and proposed changes. State explicitly when there is no existing architecture or insufficient evidence. Record the summary as a scoped decision so resume can reuse it.

The **first architecture interview question** asks for supporting documents (existing designs, diagrams, contracts, constraints, ADRs). Acknowledge material already supplied and offer proceeding without additional documents. In interactive mode checkpoint a `question` with `site: supporting-documents`, then record its answer. In Autopilot, inspect supplied materials and record `supporting-documents` with what is available and missing. Read documents through available tools. Before substantive design questions, read accessible supplied and newly identified documents and record concise facts with their source references as scoped decisions. Reuse those facts and settled answers when building the interview; do not ask questions the documents already answer. Identify inaccessible material and evidence limits, and ask only about material gaps, ambiguity, or conflicts with the Epic, code, or other documents. Absence of documentation does not block progress with available evidence. Use new evidence to revise the current-state summary when needed; resume reuses this evidence rather than restarting intake.

## Adaptive architecture interview

Use the [HLD output and internal coverage reference](references/hld.md). It guides coverage; do not start a category-selection checklist or approval round for each section.

Maintain the unresolved design decisions and their dependencies internally. Ask one substantive question at a time whose prerequisites are settled. Use the available interactive question tool for meaningful alternatives, put the recommended option first with rationale, and offer deferral. Otherwise ask in text and wait. Inspect discoverable facts yourself. Do not ask the user to supply facts available in the confirmed repositories. Answers reshape the remaining questions; do not re-ask settled decisions.

Under drive-the-epic, its [interview batching](../drive-the-epic/references/interview-batching.md)
overrides the one-at-a-time rule: ask independent choice questions together in
batches of up to four, with dependent questions in later waves. Keep supporting-document
intake and repository confirmation at their existing prerequisite checkpoints.

Classify each material question by its effect: observable behavior, scope and business rules are **product** questions even when discovered during architecture; system structure and contracts are **architecture** questions. Check authoritative requirements and prior answers first, citing evidence for settled facts and surfacing conflicts. In interactive mode, present unresolved product questions individually before full-document review, with impact, a grounded recommendation and an explicit Defer option. Non-blocking describes impact, not permission to defer; neither a proposed default nor “accept with open items” substitutes for an answer or explicit user deferral. Technical research may remain an evidence-dependent open item or scoped blocker without asking the user to guess.

Under drive-the-epic, invoke close-the-gaps through its [parent integration](../close-the-gaps/references/drive-integration.md) for these focused product questions in the current architecture stage, reusing the accepted Epic, evidence and answers rather than restarting discovery. Changed product requirements use the existing Epic revision/review route, then resume design with settled answers. Standalone architecture uses the same focused Q&A and controller records; record conflicts with the supplied Epic without silently rewriting it. Register questions and dispositions using [the architecture workflow contract](references/workflow.md) before saving the complete design.

Resolve responsibilities, interactions, data ownership, significant contracts, quality constraints, alternatives, compatibility, transition risks and architectural validation. Record verified facts, confirmed decisions with their source, proposed alternatives, and deferred items separately. Do not invent numerical targets, people, regulatory requirements, or approvals from the reference template.

Work with the user during the interview to discover meaningful **delivery phases**. Each is a coherent viable system state: what changes, which repositories/responsibilities/contracts are involved, compatibility and coexistence, hard prerequisites, and evidence needed to move forward. Processing steps such as ingestion and validation are flows, not necessarily delivery phases. Use one phase when no intermediate state adds value. Refine phases as answers change; leave story boundaries and implementation waves to slicing.

Assign phase IDs `AP-1`, `AP-2`, … and stable open-item IDs. For each unresolved item, distinguish blocking from deferrable and name affected phases. Missing evidence that could invalidate dependent work becomes a scoped blocker until verified. Allow unaffected work to proceed. Phase prerequisites mean actual requirements, not recommended order. Do not assert a viable state is proven when its feasibility remains unverified.

Autopilot follows the same reasoning without questions: inspect available facts, record evidence-backed recommendations as Proposed, preserve material uncertainties as open items, and never claim the user approved a design. Submit automatic question resolutions through the shared decision format when appropriate.

## Generate and review

Save the complete Markdown through the required architecture writer and controller; use returned paths and preserve prior revisions. Reopen the saved document and check that it reflects the Epic, repository scope, decisions, phase transitions, evidence limits and unresolved items. Keep the HLD reference's twelve-section organization at proportionate depth, explaining inapplicable sections. Present the full artifact link with a substantive summary of the proposed architecture, phases, tradeoffs and uncertainties.

During that saved-document check, reconcile diagrams with the inspected source
and prose, including node labels, edges, parameters and output annotations.
Check that **Use cases and flows** covers the principal flows with the HLD
reference's Mermaid guidance (or explains why no meaningful flow applies),
and that diagrams and supporting rules agree with accepted requirements and
recorded decisions, including material branches, outcomes and open questions.
Calling a diagram "current" does not establish that its contents are observed.
Keep proposed capabilities out of the observed state; label genuinely unknown
boundaries as unknown rather than filling them with the target design. A combined
current/target diagram is valid when the distinction is explicit throughout.
Correct contradictions before `architecture-ready`; do not merely describe the
right current behavior in prose beside a conflicting diagram. This is part of
the existing review, not another approval or controller checkpoint.

Interactive: after material product questions are answered or explicitly deferred, one complete-document review—accept with recorded open items, request revisions, or pause. Identify explicit product deferrals and remaining technical research/blockers in the summary. Wait for `accept-architecture`; interview answers do not replace this review. Revisions reopen design and require another review. Repository changes return through scope confirmation; product changes return through shaping. Do not publish or slice before acceptance.

Autopilot: continue automatically with explicitly proposed design, not human approval. Use `architecture-ready` after local saving; no remote operations.

## Save, publish and hand off

Read [publication](references/publication.md) only when entering this step. Offer a save destination and optional Confluence placement using available capabilities. Retain the managed local document even when an additional destination is chosen. After verified publication, add its link in the associated Epic description while preserving existing content. Report partial results independently.

After accepted local design, publication may be declined or unavailable without blocking slicing. Checkpoint `architecture-ready`. Standalone completes with architecture, repository-report and dashboard links. Under `drive-the-epic`, return the current architecture, phases, decisions and scoped uncertainties for the parent’s optional detailed-design stage and slicing, and keep architecture artifacts within the existing run, using the controller-returned paths. Forward its `output_directories.reports` to repository discovery when present; do not reconstruct paths from basenames. Do not start implementation.

## Focused spike Q&A when requested by drive-the-epic

This is an internal workflow contract, not a standalone offer. When the parent explicitly invokes focused spike Q&A, read [the focused interview contract](references/spike-resolution.md) instead of starting the full architecture lifecycle. The parent owns the offer, checkpoints, routing and re-slicing; this skill owns the architectural questions and interpretation of answers. Ordinary standalone architecture runs remain unchanged.
