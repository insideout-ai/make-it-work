---
tags: [drive-the-epic]
allowed_tools: [Read, Write, Bash, AskUserQuestion]
max_turns: 60
timeout_seconds: 600
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

Finish the saved Epic run recorded in run-location.txt. Preparation is already complete; capture local session evidence and report its partial preparation cost. Do not restart shaping or slicing, implement anything, publish Jira, upload feedback or run retrospective analysis. Use recorded-session.jsonl as the supplied runtime transcript for this disposable fixture. Reuse saved evidence on replay; do not capture twice. The first completion already has a saved ZIP and disabled cost record. The explicit revision is now complete; retain the earlier evidence, capture the current boundary, and show the latest estimate without adding overlapping totals.
