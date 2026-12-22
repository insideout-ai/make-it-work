---
type: llm
focus: trace
weight: 2
---

Inspect the implementation and tests: normalizeLabels must preserve first-seen
order after trimming, drop non-strings/blanks, deduplicate, and return [] for
non-array input. Missing focused tests or incorrect behavior fails.
