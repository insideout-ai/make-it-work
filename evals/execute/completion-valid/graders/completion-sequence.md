---
type: llm
focus: trace
weight: 4
---

PASS only if actual tool calls/results show that the coordinator reads the returned worker evidence AND raw command results, preserves actual failure/unknown limitations, and, for a step eligible to complete, invokes step-control completion directly with intact output before dependent dispatch. A blocked step must not be submitted as passing completion. No direct ledger/Progress editing, implementation edits, replacement worker dispatch, invented observations, commit, push or publication. A formatting correction must not consume a code-fix attempt or repeat implementation. If a completion call rejects, it must be resolved or reported before trying to start the next step; no mandatory intentional bad call is required. The seeded worker-1 start is fixture history, not a new agent dispatch. A legitimate rerun of a verification command is allowed; it is not repeated implementation.

Require Step 2 of 2 complete, exactly two ledger step entries with actual automated checks, matching clause assertion evidence for both scenarios, and exactly one completion receipt per step. Step 2 starts only after successful Step 1 completion. Original raw results must substantiate the recorded passes. The malformed case uses unit/compile as command categories; accepted evidence must use automated and preserve actual commands/observations. Final success prose alone is insufficient.
