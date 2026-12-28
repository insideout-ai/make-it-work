Read [design controller procedures](../../drive-the-epic/references/controller-design.md) before standalone architecture intake or orchestrated architecture actions.

# Resumable architecture and artifact integration

Read the shared [controller contract](../../drive-the-epic/references/controller.md), [artifact conventions](../../../docs/artifact-observability.md), and [architecture artifact contract](../../../docs/deterministic-artifacts.md#epic-architecture-artifacts). Run helpers from the plugin root; all project paths use the user-supplied root or current working directory, not an inferred parent.

Standalone initializes `epic-workflow.mjs init` with `workflow: architecture`, title, goal, autonomy, and usable shaped-Epic sources. Then apply `intake` to start repository discovery without reshaping the supplied Epic. Save the returned run/directory and link the dashboard. Resume the same run, pending question and decisions. Under drive-the-epic, use the supplied existing run and never initialize another. The controller owns all architecture writes and lifecycle checks. New runs also use the shared [design publication and accepted-folder contract](../../../docs/design-publication.md); legacy events below remain compatible.

Use one `<run-directory>/.event.json` for events; successful checkpoints consume it. Do not retain a new file for each question. Reuse exact IDs and identical payloads for interrupted retries. A retained scratch file must be reconciled before replacement. State is authoritative; external source changes are evidence to assess, not permission to discard accepted decisions.

The discovery report retains find-the-repos' normal workspace-bound output and single-file review contract; retain its actual path in `repository_report`. When the source workspace equals the controller project root, use `make-it-work/<run>/reports/miw-repositories.md` for `report_path` when the controller returns `output_directories.reports`; existing flat runs may retain `make-it-work/<run>/repositories.md`. Do not use a different `--artifact-root` unless it is a bound private session supported by the repository helper. If the source workspace differs, keep the report in its supported workspace location and reference it; do not create a duplicate or fabricate helper support for an arbitrary output root.

## Architecture events

All events include a unique `id`. User actions include `reference` pointing to the actual instruction/answer. These supplement the controller's existing intake, question, answer, decision, stop, resume and revision events:

| Event | Input and result |
|---|---|
| `architecture-choice` | Matching `pending_id`, `include` boolean, `reference`; resolves optional stage selection. |
| `repositories` | `repositories`: array of `{name,path,available,evidence}`; `report`: saved report reference. Save updated proposals in this same stage. Pauses for repository review, or automatically selects scope in Autopilot. |
| `confirm-repositories` | Matching `pending_id`, `reference`; confirms exactly the saved set. |
| `question` | First architecture interview question has `site: supporting-documents`. Its matching `answer` records intake completion; ordinary later questions use the existing format. |
| `supporting-documents` | Autopilot only: `text` describing available materials and evidence limits; records intake without inventing answers. |
| `refinement-questions` | Register stable questions during `architecture`, including standalone and legacy runs. Use the shared question schema below; classify by effect, not discovery stage. |
| `refinement-result` | During `architecture`, record either product or architecture questions with `question_id`, `disposition: resolved|deferred|research`, outcome `text`, actual `reference`, and `source: user|policy|automatic`. An automatic proposal cannot resolve a question. |
| `architecture` | `input`: version-1 architecture artifact input; optional `questions` registers additional shared question records. Repositories must exactly match the confirmed set. Every explicit open item needs question coverage. Interactive product questions must be resolved or explicitly user-deferred before this full-review checkpoint. Saves document and pauses at full review, or automatically continues in Autopilot with uncertainties intact. |
| `accept-architecture` | Matching `pending_id`, `reference`; rechecks question coverage and actual product dispositions before accepting the saved design. Accepting the document is not blanket consent to defer unanswered product questions. |
| `architecture-publication` | Interactive only: `outcome`: intent, published, failed, uncertain, linked, link-failed, declined; `text`, `reference`, and `url` for verified publication. Journal consent before remote work and outcomes afterward. A new intent after failed/uncertain publication requires `retry_after_reconciliation: true`, with evidence in text that no page was created and actual retry authorization in reference; a known published URL can never be recreated through this retry route. |
| `epic-link` | Verified published `url`, `reference`; adds the managed link to the local Epic and preserves its existing acceptance for this metadata-only update. Standalone source files are not controller-owned; follow publication's guarded local-update procedure instead. |
| `architecture-ready` | Continue through the parent’s optional detailed-design stage to slicing, or complete a standalone architecture run. Requires accepted/current design; remote publication is optional. |
| `revise` | `scope: architecture` reopens design; `scope: repositories` reopens discovery and confirmation. Epic revisions invalidate both. Preserve existing slice identities and previous artifact revisions. |

For automatic choices, use `decision` with `source: automatic`, `stage: architect-the-epic` and the existing `auto_resolution` schema. These go in the parent journal, not a second standalone JSONL log. Source facts and proposed architecture decisions remain in the document too. A saved acceptance fingerprint in Autopilot means permission to continue locally, not human sign-off.

Question records use `id`, `text`, `category: product|architecture`, `origin_stage`,
and source `reference`; architecture questions also need `design_scope: hld|lld`.
Optional `covers` lists the exact open-item strings represented by the question.
Use `refinement-questions` before asking, then the ordinary `question` with its
`question_id`, matching `answer`, and `refinement-result` with the actual outcome.
Under drive-the-epic, apply its [interview batching](../../drive-the-epic/references/interview-batching.md):
each batch entry carries its own registry `question_id`, and each disposition is
still saved separately after the batch answers. Standalone interviewing is unchanged.
Reuse prior explicit answers or authoritative evidence without asking again;
record their real reference (`source: user` or `policy`). Status and resolution
are controller-owned: supplying them in question metadata does not settle it.
Product research remains unanswered; in interactive mode it needs explicit user
deferral to proceed. A policy/automatic deferral is not user consent. Technical
research and scoped blockers may remain open. Autopilot never asks or invents
user deferral; retain open product questions and proposed answers honestly.

These checks apply to new submissions and pending acceptance in all architecture
runs. Existing artifacts remain readable. If an older draft lacks classification
or dispositions, use normal `revise scope: architecture`, reconcile its open items
and save a new revision; do not reset the run or manufacture historical answers.

## Slicing handoff

Supply the accepted architecture reference and phase IDs, and give every slice its applicable `architecture_phases` array. The controller copies phase-scoped blocking items to affected slices and their hard dependents; do not promote them to global Epic blockers. Deferrable questions stay in architecture unless they affect a particular slice. Preserve suggested answers as proposals, outside unconditional acceptance criteria.

Architecture phases are system states; the existing slice `stages` are recommended implementation waves. Do not impose complete-phase barriers or all-to-all dependencies without actual architectural prerequisites. Pass the architecture context onward to story planning, which must inspect real code and surface contradictions rather than silently override the accepted architecture.

The architecture renderer owns the Involved repositories and Delivery Phases subsections. Put their data in `repositories` and `phases`; do not repeat those headings in `sections.overview.content`. Overview prose holds the current/target architecture, diagrams, use cases, and important flows. A proposed system state is not a verified feasibility claim; preserve its blockers and progression evidence.

Decision provenance uses exact values: a Confirmed decision needs `source: user` or `source: project-policy` with a real `reference`; an automatic recommendation uses `status: Proposed` and `source: automatic`. Put descriptive evidence in `reference`, not in the source enum.

For focused spike Q&A explicitly invoked by drive-the-epic, use [the focused interview contract](spike-resolution.md). The parent retains its active round while normal architecture revision/review occurs; `architecture-ready` returns to that round before re-slicing. Standalone architecture never offers spike resolution.

Reconcile carried question IDs as the normal design stage answers them. Use `refinement-result` with the actual answer/evidence and disposition during `architecture` (or technical questions during `lld` for version-1 parent refinement); do not leave a previously answered registry item open for a duplicate post-slicing interview. Remove resolved items from `open_items` and reconcile the HLD prose with their answers before saving. Keep design decisions and registry provenance consistent.

When parent state has `quality_review_version: 1`, saving a complete candidate returns quality-review before user acceptance. Return to the parent for [bounded Epic QA](../../drive-the-epic/references/quality-review.md); do not bypass it, infer approval or start another standalone run. Forward the current stage binding with saves.
