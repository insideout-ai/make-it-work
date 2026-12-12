# Interview question batches

During drive-the-epic's shaping, product refinement, architecture, detailed design
and focused follow-up interviews, this policy overrides stage instructions to
ask one question at a time. Standalone stage behavior is unchanged. Match
close-the-gaps' dependency-ordered waves used under implement:

- Inspect discoverable facts and reuse supplied answers first. Identify whether
  another unanswered question could change a question's wording, options or
  relevance. Such questions belong in a later wave.
- Ask all currently answerable independent choice questions together, up to four
  per structured question-tool call. Fill each batch to four when possible;
  split larger waves into consecutive calls. Do not ask independent questions
  one at a time or invent questions to fill a batch.
- Keep each stage's meaningful options, descriptions, recommendations,
  multi-select settings and deferral rules. Ask genuinely open-ended questions
  separately using the existing single-question lifecycle; do not invent options.
- Resolve the whole batch before dependent work. Reassess remaining questions
  after each batch; changed wording/options/relevance must reflect actual answers.
  An explicit deferral remains unresolved and does not establish a prerequisite.

Preserve prerequisite checkpoints. Resolve startup preparation scope and autonomy
together before initialization, omitting choices already explicitly supplied;
shaping mode/category selection before discovery, repository confirmation and
supporting-document intake before architectural tradeoffs, and document reviews
at their existing boundaries. The existing two-question category picker keeps
its exact grouping. Do not batch approvals with discovery, add approval rounds,
or combine questions from different stages. Autopilot retains its existing
no-live-waits policy and honest uncertainty handling.

## Save, ask, resolve

Use the parent's `question` / `answer` events; never create a nested journal.
Before asking, save one `question` event with `questions` containing 1–4 entries:

```json
{
  "id": "shape-wave-1",
  "type": "question",
  "questions": [
    {"id": "Q-audience", "question": "Who uses exports?", "options": [{"label": "Account owners (Recommended)", "description": "Owners reconcile their own orders."}, {"label": "Finance staff", "description": "Staff reconcile on behalf of customers."}]},
    {"id": "Q-format", "question": "Which export format?", "options": ["CSV (Recommended)", "Spreadsheet"]}
  ]
}
```

Each entry retains its stable `id`, exact `question`, `options`, optional
`multi_select`, and applicable registry `question_id`. Register refinement
questions first, as for single questions. Do not mix top-level single-question
fields into a batch. Supporting-document intake remains a separate single question.

After the state and dashboard checkpoint succeeds, show substantive context and
artifact links in chat under [question presentation](../../../docs/question-presentation.md),
then present those same questions/options in one structured tool call. Map the
host's field names without changing labels or IDs. Use numbered text only when
the tool is unavailable or an actual call fails; keep the saved batch pending.

Record actual user answers using `answer`, the saved `pending_id`, a real
`reference`, and `answers` keyed by the saved entry IDs. Values are nonempty text
(including free text or an explicit deferral), or nonempty text arrays for
multi-select questions. Never infer an answer from silence, a recommendation,
an empty result or a failed tool call.

Partial answers are saved in `pending.answers`; the batch stays Paused until all
entries have answers. On resume, retain that batch and ask only its unanswered
entries using the same IDs. A real user correction may replace a saved partial
answer while the batch remains pending. Retry identical events with their original
event IDs. After all answers are saved, interpret each answer and checkpoint any
required `refinement-result` separately; answering a batch does not itself resolve
registry items or approve a document. Preserve each actual answer's provenance.
