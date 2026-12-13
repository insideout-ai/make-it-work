# When run by drive-the-epic

This contract overrides standalone and implement-specific mechanics only for
this invocation. Read the parent's [refinement workflow](../../drive-the-epic/references/refinement.md).

Receive the saved epic and semantic input, selected mode/category scope, current
sources, available repository context, prior answers and deferrals, question
registry, autonomy, run directory and controller path. Work inline under the
parent's checkpoints. Do not initialize another workflow or treat an epic as a
flat standalone ticket.

- Honor applicable project guidance and its mandatory loading gates. Missing required guidance is a concrete blocker; absent optional go-deep context does not require onboarding.
- In `product-refinement`, perform relevant context exploration and product gap
  analysis on the shaped draft. Preserve its structure and selected review scope.
  First reconcile open items with prior answers: write confirmed behavior into
  the relevant criteria and remove stale assumptions from inline and consolidated
  TBDs. Split compound product/technical decisions before classifying them. Data
  access mechanics are technical; missing-data inclusion, fallback and visible
  error behavior are product decisions, even when discovered while reading code.
  Ask only the unanswered product part or obtain an explicit user deferral before
  returning the epic for approval. Keep unresolved technical work scoped separately.
- In `product-followup`, address only supplied open product gaps and necessary
  follow-ups. Reuse supplied evidence instead of repeating a complete scan.
- When invoked during `architecture`, address only the supplied product questions
  discovered in design. Keep the parent's architecture phase and existing run;
  register and answer/defer each question there. Do not run a new discovery scan,
  mode selection or `epic-refined` event. Return changed requirements to the
  parent's existing Epic revision/review route; unchanged answers and explicit
  deferrals return directly to the architecture interview.
- Follow the parent's [interview batching](../../drive-the-epic/references/interview-batching.md):
  ask independent choice questions together in batches of up to four through its
  persisted `question` / `answer` lifecycle, with dependent questions in later waves.
  Record stable question IDs and results. Explicit deferrals remain
  unresolved. Technical/how questions return to the architecture queue.
- Use the parent's current sources and decisions, not a fresh tracker fetch of
  an older requirement. Do not restart mode/category selection or re-ask answered
  questions. Respect explicit unassessed categories and observable technical-debt
  outcomes without making architecture choices.
- Return changes to the existing semantic epic, with updated acceptance criteria,
  readiness, scoped open items and decision provenance. Preserve unrelated prose
  and sections; do not append standalone refinement headings or replace the epic
  with the standalone Gherkin template. The parent saves and reviews revisions.
- Keep required bounded quality review and its record in the parent directory;
  incomplete attempts resume there. It does not add another user-approval gate.
  After correcting a BLOCKED candidate, complete the bounded confirmation review
  of the final saved revision before returning a successful refinement handoff.
  The parent saves that revision through `epic-candidate` while refinement remains
  active; `epic-refined` without `input` follows the completed review, not before.
  Return the record path, inspected candidate fingerprint, completed review count
  and actual outcome to the parent. If confirmation is unfinished, say so and keep
  the handoff incomplete; an author-only check or caveat is not confirmation.
  In that same review, compare the saved candidate's criteria, open items,
  readiness and decisions with actual answers and question dispositions. A stale
  answered TBD or an unasked product clause routed as technical is a blocker;
  do not treat a writer pass or a resolved registry status as proof of reconciliation.
- Suppress standalone files, exports, delivery choices, Slack actions, target-repo
  context writes, tracker publication, handoffs and JSONL logs. The parent's
  existing context/repository authorization and local-only policy govern.
- In Autopilot, recommendations are proposals, not resolutions of material
  requirements. Preserve unknowns with automatic deferral records; only actual
  evidence resolves a fact. Return to the parent without live waits.

Return the revised semantic epic or a no-change result, question records with
actual answer/evidence references, remaining deferrals, scoped limitations and
quality-review record path. The parent alone performs `epic-refined`, upstream
revision/review transitions and final completion.
