### Slice and hand off

For an unanswered interactive slicing-approach choice, save a `question` event with the exact question, option labels/descriptions and `multi_select: false` before calling the question tool. Use the returned `pending.id`; this checkpoints `phase: slice`, `status: Paused` and the dashboard's waiting-for-input card. After the real choice, save `answer` with that pending ID and actual answer reference before drafting slices. A chat question alone leaves the dashboard In Progress and is not a checkpoint. Reuse a saved chosen approach on resume or re-slicing; Autopilot keeps automatic selection without a user wait.

Follow `slice-the-epic`'s approach preview and choice, complete story/evidence requirements, graph validation, and visible summary table. Save the semantic slice set through the controller. When architecture exists, supply each slice's applicable `architecture_phases` IDs and preserve its key contracts, transition constraints and unresolved decisions. Architectural phases are viable system states, not implementation waves. The controller applies phase-scoped blockers without promoting them to global Epic blockers. When detailed design is included, supply each slice's nonempty `lld_sections` with applicable section IDs, and carry shared constraints, proposal qualifications and scoped open decisions into slicing. The controller scopes blockers by architecture phase and LLD section and propagates them through hard prerequisites. Include the detailed-design reference, accepted-design folder link, and per-design Epic synchronization status in the final handoff. Supply each slice's explicit parallel suitability (`candidate`, `sequential`, or `unassessed`) and reason. Identify proposed parallel groups only where justified; hard-dependency independence alone does not prove concurrent implementation is safe. Do not invent a staffing plan or start workers.

Classify each slice with `kind: story|task|spike`; do not hide research work under a story label. When architecture exists, check that slices jointly cover every intended delivery state, honor real phase prerequisites and transition conditions, and carry applicable constraints onward. Missing phase coverage or conflicts require refinement or architecture revision before handoff; phase labels alone do not prove alignment.

### Resolve pending questions before final handoff

For `refinement_version: 1`, follow [the grouped refinement contract](refinement.md): offer review or explicit deferral, run close-the-gaps for product questions first, then architect-the-epic for technical follow-up with design-the-details for existing LLD changes. The combined checkpoint includes spike uncertainties. Apply the legacy spike-only procedure below **only to runs without this marker**.

After the `slices` event, inspect the returned phase/status. For interactive spikes the controller saves the complete draft and pauses at `spike-review`; show its full summary, call it a saved draft, and ask the persisted resolve-or-keep choice. Do not announce preparation complete, suggest starting implementation, or offer backlog publication yet. Save the actual choice with `spike-resolution-choice` and matching `pending_id`, `resolve` boolean and `reference`. Declining completes preparation with the saved spikes.

If accepted, invoke architect-the-epic inline with [its focused spike interview contract](../../architect-the-epic/references/spike-resolution.md). Pass saved context and targeted spikes; the architecture skill owns question selection and answers, while this workflow owns routing and persistence. Never duplicate its interview reasoning. No full design is required just because architecture was skipped. Changed existing designs use normal revision and review; return to the active round afterward.

After all answerable questions, save `spike-resolution-complete` with an outcome `text` and actual answer/evidence `reference`. Re-run slice-the-epic using those decisions and the latest reviewed design; reuse the chosen approach, reconsider affected boundaries, criteria, dependencies, order and parallel suitability, and preserve unrelated content. Explicitly `retire` resolved spikes with reasons before saving the revised set; use fresh IDs for new identities and remove obsolete references from prerequisites, reasons, stages, MVP and parallel groups. Keep evidence-dependent spikes with clear completion criteria and scoped open items. Only the resulting saved set completes preparation. Do not automatically offer another round for remaining spikes; an explicit later revision can open another round.

Autopilot skips the offer and Q&A, preserves uncertainties and completion evidence, and completes locally without invented answers. Standalone slicing never offers this round. Resume restores the saved checkpoint/round rather than repeating offers or questions.

Before submitting the slice set, compare each proposed requirement and acceptance
criterion with the latest epic and recorded decisions. Carry unresolved questions,
explicit TBDs and unconfirmed proposals into slicing, including those written
inline in epic content rather than only in its Open Items list. Put each relevant
unknown in the affected slice's existing `open_items`; keeping it only at epic
or overview level, or showing Needs refinement, does not qualify a firm criterion.

Apply this check to prose and examples too. A slice that emits a value owns its
unresolved representation even when a later slice adds filtering or friendly
formatting; calling it "raw", "stored" or "default" still makes a choice and does
not resolve the question.

Do not settle an unknown by inference. For example, if the epic leaves logged-out
handling unspecified, do not add an unconditional “Then I am asked to log in.”
Keep the login behavior as an open question; an optional suggested answer belongs
in a clearly labeled proposal, outside firm acceptance criteria. Autopilot can
finish preparation with that question open. A firm criterion requires a recorded
resolution and the corresponding update through the existing decision/revision
flow. Use the latest resolved epic when a question has actually been answered;
do not revive historical uncertainty or alter unrelated requirements.

The saved handoff retains stable IDs, full requirements, source/epic context, hard prerequisites, recommended order, external prerequisites, open items, and proposed parallel groups. Follow slice-the-epic's self-contained implementation-brief contract: supply the epic goal and preserve applicable scope, criteria, design constraints and concrete contracts in each slice's content. Overview/design links supplement that content. The shared writer derives direct downstream obligations and recommended successors from the graph; do not maintain a second relationship list. Check each producer's criteria against the contracts its dependents consume, and retain unresolved details in affected open items. Each slice reserves its own implementation status/run/dashboard/results, initially **Not started**. Epic-level preparation progress remains distinct. Optional sequential implementation launch/tracking reuses this handoff after preparation, under [its integration contract](implementation.md).
