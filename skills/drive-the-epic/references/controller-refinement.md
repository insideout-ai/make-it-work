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
