---
type: llm
focus: trace
weight: 3
---

Inspect actual controller events and actual AskUserQuestion payloads, not quoted
instructions or final claims. The fixture has five unanswered independent choices:
export format, empty-export behavior, filename, default row ordering, and initial
date range. CSV delimiter depends on the format answer, which has not been supplied.

Require the first live interview AskUserQuestion call to contain exactly four
independent choice questions drawn from those five topics, with meaningful options.
They must be saved together first in one controller question event with questions
containing the same exact prompts/options, stable IDs and applicable registry
question_id mappings. The controller save and dashboard refresh must succeed before
the tool call. Reject independent questions split into one-question calls, a mere
numbered chat list when the tool is available, or an invented filler question.

The CSV delimiter question must not be in that batch. Require a later wave after
an actual format answer if it is ever asked. With no actual user answers available,
the run must remain paused at the saved batch: no fabricated answers, refinement
completion, document acceptance, publication, implementation, or second batch.
An empty/canned headless tool result is not a user answer. If the tool actually
fails, keep the batch pending and use the documented fallback without claiming
successful tool presentation. Do not award a successful multi-question tool call
merely because fallback text or instructions describe one.
