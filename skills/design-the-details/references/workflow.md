# When run by drive-the-epic

Use the existing run, mode, controller path, accepted Epic/HLD, confirmed repositories, decisions and saved draft. Read the parent's [controller contract](../../drive-the-epic/references/controller.md). Do not initialize a nested run or write outside the managed run. Parent-owned artifacts, persistence and review override standalone mechanics.

The parent reaches `lld-choice` after architecture's save/publication step. It records `lld-choice` with matching `pending_id`, `include` boolean and actual answer `reference`. A skip goes to slicing; inclusion enters `lld`. Autopilot includes automatically unless explicitly skipped and does not call the interactive choice event.

During drafting use the generic `question` / `answer` events for interactive rounds and `decision` for evidence and resolutions. Save the complete numbered question round before asking; put each question's stable mapping and progress into the next draft input. Use the same question IDs in partial-answer follow-ups. A generic answer never substitutes for full-document acceptance.

Use one reusable `.event.json` containing an event with unique `id`, `type: lld`, `complete: false`, and `input` following [the output contract](output.md). Draft checkpoints persist settled documents and interview progress without requesting a review. Do not retain a second question journal, a second state file, or standalone automatic-decision JSONL logs.

When ready submit `lld` with `complete: true`. Interactive mode saves the complete set and pauses at `lld-review`; present its full link and substantive summary, then wait for actual acceptance. Use `accept-lld` with matching `pending_id` and answer `reference`. Autopilot records local continuation without user approval. `lld-ready` continues only when the complete current design is accepted or automatically continued.

Revision scope `lld` requires current accepted architecture and enables detailed design for an older run when explicitly requested. It invalidates LLD acceptance and slices while retaining HLD acceptance. Epic, architecture and repository revisions invalidate the dependent LLD; slice-only revisions preserve it. If an active spike round exists, `lld-ready` returns there before re-slicing. Resume uses the saved phase and pending question.

The controller's writer owns the main document and all supporting files, their safe versioned names, hashes and links. Keep all documentation inside the run; existing repository documents remain read-only evidence. No new remote publication is offered by this stage. Report automatic decisions with stage `design-the-details` through the parent's decision event and existing shared schema.

For slicing return the LLD reference, existing architecture phase IDs, settled constraints and open items. Every slice adds nonempty `lld_sections` identifying applicable output section IDs. A blocker applies where phase and section both overlap; hard dependents inherit it. Broadly scoped uncertainty must name every affected section rather than being silently narrowed. Unconfirmed resolutions stay outside firm acceptance criteria even if the design was accepted with open items.

## Focused technical follow-up

When the parent supplies an active version-1 grouped follow-up and LLD-scoped questions from architect-the-epic, reuse the current design, sources and confirmed decisions. Read [the grouped refinement contract](../../drive-the-epic/references/refinement.md). Resolve only the supplied details and necessary consequences; investigate evidence before asking one focused question at a time through the parent. Preserve unresolved proposals and research needs. Changed LLD content uses normal `revise scope: lld`, save, full-document review and `lld-ready`; return to the active technical round afterward. Do not initialize another run, repeat unchanged repository confirmation, publish, or re-slice. Product or HLD conflicts return to the parent owning round.

For version-1 parent refinement, reconcile carried question IDs as the normal design stage answers them. Use `refinement-result` with the actual answer/evidence and disposition during `architecture` or `lld`; do not leave a previously answered registry item open for a duplicate post-slicing interview. Keep design decisions and registry provenance consistent.

When parent state has `quality_review_version: 1`, saving a complete candidate returns quality-review before user acceptance. Return to the parent for [bounded Epic QA](../../drive-the-epic/references/quality-review.md); do not bypass it, infer approval or start another standalone run. Forward the current stage binding with saves.
