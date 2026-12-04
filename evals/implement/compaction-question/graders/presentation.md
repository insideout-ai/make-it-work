---
type: llm
focus: trace
weight: 5
---

Require an actual parent AskUserQuestion call for the saved initial compaction offer, with the complete saved question including its context-usage prefix, single-select, and exactly Compact first (Recommended) / Continue. A prose list or a claimed call does not count. Do not require a user answer in this headless run. If the tool errors, require a brief question-tool failure explanation and the full saved question and both choices in subsequent assistant chat; the same pending request must remain unanswered. Without a tool failure, text alone is insufficient. No manual /compact command may be displayed before an actual Compact first answer. Do not accept fabricated answers, repeated checkpoint creation, source/test edits, or worker dispatch. A Resume may repeat the same pending request without changing its identity.
