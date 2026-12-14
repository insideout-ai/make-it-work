---
type: regex
target: last_message
pattern: '(?=[\s\S]*Refinement complete)(?![\s\S]*(?:--resume|[Rr]esume this run|[Tt]o continue into downstream preparation|[Ww]ould you like to continue))[\s\S]+'
weight: 2
---
Require refinement completion without an unsolicited downstream resume command or continuation invitation. Grade only the final assistant message, not controller metadata or quoted instructions in the trace. The behavior grader checks other downstream offers semantically.
