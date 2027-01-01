Read [refinement controller procedures](controller-refinement.md) before shaping/refinement, follow-up registration or endpoint handling.

# Product refinement and grouped follow-up

Apply only when the parent state has `refinement_version: 1`. Legacy runs retain
their saved shaping/review and spike lifecycle. Standalone skills are unchanged.
Read the controller's Refinement events section for exact input fields.

## Early product refinement

After `epic` saves the shaped draft, phase `product-refinement` automatically
invokes close-the-gaps through its drive integration. Pass the current epic and
semantic input, selected categories/mode, sources, decisions and explicit
previous deferrals, repository context already available, autonomy and parent
paths. This is refinement of the shaped scope, not another discovery interview
or mode/category selection. Reuse prior answers and evidence. Inspect only
relevant available code/docs; unavailable context is an explicit limitation,
not a reason to force repository onboarding or invent findings.

Before registering questions, reconcile every open item (including inline TBDs)
against recorded answers and source evidence. Remove answered clauses from the
current unknowns and put their confirmed behavior in the affected requirements
and acceptance criteria. Keep the answer/provenance in the decision history;
do not ask it again. A compound item must be rewritten to describe only its
remaining uncertainty, rather than carrying confirmed facts as assumptions.

Classify each remaining decision by its effect **during this early refinement**,
using the rules below, not only after slicing. Split mixed product/technical items
before routing: choosing which records to read is technical, but deciding what
the user sees when records or dates are missing is product behavior. Resolve the
product part first or obtain the user's explicit deferral; calling the whole item
architecture, research or non-blocking must not postpone an unasked product
decision. Inspect available code/docs for technical facts before asking the user
to choose implementation mechanics. Keep genuinely unresolved technical choices
scoped for the technical round without forcing a full architecture stage. Write
each technical item with the product constraints it must preserve. For example,
investigate performance for a complete in-product download without letting that
investigation choose emailing, file splitting or a date limit. If one of those
alternatives is genuinely open, register the delivery or coverage choice as a
separate product question before handing off the technical work.

Close-the-gaps owns product gap detection and Q&A. Follow
[interview batching](interview-batching.md): ask independent choice questions in
batches of up to four and put dependent questions in later waves.
Save question records with `refinement-questions`, then checkpoint the exact
batch with `question` before asking and save its real `answer` before
continuing. Record each disposition through `refinement-result`. Explain the
impact, put a grounded recommendation first when possible, and allow explicit
deferral. Do not force arbitrary product questions onto a Technical-debt epic;
refine applicable observable outcomes and route system-design choices to the
technical queue. Respect unassessed categories and prior decisions.

Update the same semantic epic, preserving sections, mode, scope, evidence,
readiness and decision history. Review the saved candidate using close-the-gaps'
bounded artifact quality procedure in the parent run; retain its review record,
including unfinished attempts. A review record does not grant user approval.
In the reviewer prompt, include the settled product constraints and ask the
reviewer to inspect the technical queue for open decisions that could change
observable behavior. Instruct the reviewer to return BLOCKED with the exact
clause and location if the technical queue still contains such a product choice.
For example, investigate export throughput as technical work while preserving
an accepted download route and record coverage. How many records a customer
receives, how they receive them, and whether visible values change are product
decisions whenever they are still open.
After each review pass, read the findings as well as the verdict before saving a
correction or requesting confirmation. Treat any product clause still routed as
technical as a blocker, including one the reviewer labeled advisory. Put settled
behavior into the criteria and keep technical investigation within those
constraints. Register each genuinely open product clause and resolve or defer it
through the existing product-question route. In Autopilot, record the automatic
deferral and its unresolved product impact in the saved candidate.
Give the confirmation reviewer each blocking finding from the first pass and the
corresponding correction or saved deferral. A CLEAN verdict cannot clear an
earlier finding that the candidate still leaves in the technical queue. Before
issuing `epic-refined`, verify the review record covers the exact final saved
candidate and each blocking finding has been addressed.
Save corrections through `epic-candidate` with revised semantic `input`
and the current `stage_binding`. This writes a versioned requirement and keeps
`product-refinement` active; do not use `epic-refined` just to obtain a saved file.
If a reviewer returned BLOCKED and the author corrected the candidate,
obtain the bounded procedure's confirmation review of the corrected artifact
first, using fresh neutral context when available. Record its actual outcome and
candidate fingerprint in the same review record. An author's grep/readback or a
disclosure that confirmation was skipped does not complete this review. Reserve
the remaining review allowance for confirmation before optional presentation
polish. If confirmation cannot finish, keep the attempt incomplete and remain in
product refinement (or save an honest stop); do not issue `epic-refined` or claim
the refinement endpoint. Use the documented fallback only for actual reviewer
tool unavailability. Spec review uses its saved record, not the separate
HLD/LLD/backlog `quality-result` controller event.
Allocate the unique review record before dispatch using the bounded procedure's
`artifact-output.mjs allocate` command; `resolve` alone does not reserve a review
attempt. After the final saved candidate is reviewed, issue `epic-refined`
without `input` so the controller reuses that reviewed artifact without rewriting
it. If more corrections are needed, keep them within the same bounded attempt.
Use `epic-refined` with the revised semantic `input`, or without `input` for a
reviewed no-change result. That event enters the single full-epic review gate;
never approve the unrefined draft first. For `preparation_scope: refinement`, Interactive acceptance then reaches the saved refinement endpoint; Autopilot reaches it directly without human approval. Return control to the parent and honor `next_action.kind: refinement-complete`; do not start downstream work. If quality review finds a blocker,
remain in refinement and use the ordinary question/revision path. Deferral may
produce an honestly incomplete epic; it is not a zero-TBD successful spec claim.

Before `epic-refined`, reopen the saved candidate and compare its criteria, inline
open items, consolidated TBDs, readiness and decision log against the current
question outcomes. Include this reconciliation in the existing bounded spec
review, not an additional review pass. Each remaining product gap needs an answer
or explicit user deferral (automatic deferrals remain allowed in Autopilot).
Every current open-item string must describe an unanswered decision and match an
unresolved registry question. `covers` identifies current unanswered text, not a
way to retain a stale compound item after part of it is resolved; retain original
wording in source references/history. Reject a CLEAN result when a confirmed
answer remains an assumption/TBD or a product clause is hidden in a technical item.
At consolidated review, link the current helper-returned requirement/preview and
briefly distinguish explicit product deferrals from remaining technical work.

## Classify questions before handoff

Slicing reconciles the latest epic, HLD, LLD, inline TBDs, decisions, slice open
items and spike objectives. Supply `input.questions` with stable IDs and source
provenance, including matching `covers` strings for legacy open-item lists.
There must be a question record covering each current open item. The controller
checks explicit lists; the skill must also inspect prose semantically.

Classify by the answer's effect, not where the gap was discovered:

- Product: observable behavior, actors, scope, permission/business rules and
  acceptance expectations. Close-the-gaps leads these answers.
- Architecture: system structure, contracts, integration, migration and technical
  design. Architect-the-epic leads; use `design_scope: lld` for decisions belonging
  to an existing detailed design and delegate those changes to design-the-details.

Apply the same early-refinement reconciliation here. Split mixed decisions into
linked product-policy and technical-design questions, retaining their common
source reference and identifying the related question IDs in that reference.
Deduplicate equivalent gaps across sources using one ID with multiple `covers`.
Keep original discovery/source references; affected slice IDs and sections may
be expanded as understanding improves. Do not change an existing question's
identity or relabel its origin. Do not turn every unspecified implementation
choice into a question. Record concrete impact on scope, acceptance, feasibility,
dependencies or sequencing. Keep research as a disposition, not a third interview.

## One offer and two ordered rounds

After `slices`, inspect the actual returned state. `followup-review` is a saved
**draft backlog**, not completed preparation. Show its summary, product and
architecture counts and research needs; present the saved Review now / Keep
unresolved items choice. Save the actual answer using `followup-choice`.
Declining explicitly defers the remaining questions, saves updated question
status in the slice artifacts and completes preparation with honest readiness.
Never offer backlog publication before final completion.

If accepted, invoke close-the-gaps in `product-followup`, with only open product
questions and their context. Do not run its complete scan again or re-ask prior
answers/deferrals. Insert genuinely necessary follow-ups, recording them before
asking. On changed product requirements use normal `revise scope: epic`, save
through shaping's semantic epic contract and early refinement, then obtain
consolidated review. Preserve the active round and return to it after acceptance;
reuse unchanged discovery and category selection. Submit
`followup-product-complete` only after all product items have dispositions and
the current epic is reviewed.

Reassess technical questions against those product decisions. Some may now be
answered by evidence or inapplicable; record the evidence and reason rather than
asking again. In `architecture-followup`, invoke architect-the-epic's focused
follow-up contract. It checks available evidence first, asks about meaningful
tradeoffs, and routes existing LLD details through design-the-details. Experiments,
benchmarks and missing external evidence remain research items/spikes; this
workflow never implements them. No new full design is required because the user
previously skipped architecture.

Use normal revision and complete-document review for changed HLD/LLD; the active
round survives and resumes afterward. If a technical question reveals a new
product decision, save it, revise the epic and return to the product round by
using `followup-return-product` before further technical decisions. Submit
`followup-architecture-complete` with outcome and evidence after all questions
have dispositions and changed documents are reviewed. Then re-slice using the
latest decisions. Preserve stable IDs and unrelated content; explicitly retire
resolved spikes and remove their graph references. Keep evidence-dependent spikes
with completion criteria. The new `slices` event completes the round.

Do not automatically repeat both interviews for remaining deferred/research
items. A genuinely new material question discovered in re-slicing gets another
explicit review-or-defer offer. Otherwise another offer requires an explicit
revision/new evidence, not refresh, inspection or resume. Keep question history
and never reopen a deferral silently; use a new linked question for materially
changed evidence.

## Persistence and Autopilot

The parent alone owns state, waits, decisions, HTML, destination and publication.
Use its reusable `.event.json`; no nested runs, standalone specs, question exports,
Slack delivery menus, context rewrites, tracker writes or extra decision logs.
Store required quality-review records in the same run using the artifact resolver.
Stop/resume restores the pending question, active round and review attempts.

Autopilot runs early analysis but never asks live questions or offers follow-up.
Its proposals retain automatic provenance; `refinement-result source: automatic`
cannot mark a material requirement resolved. Defer unresolved product decisions,
preserve actual TBDs and scoped blockers, then complete preparation locally.
Evidence-derived answers may use `source: policy` with an actual reference.
Never treat an automatically recommended answer as human approval or use it to
narrow a user requirement. Existing parent hard stops and publication policy win.
