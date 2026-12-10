---
tags: [drive-the-epic, integrated-review]
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Agent, Task, AskUserQuestion]
max_turns: 80
timeout_seconds: 900
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

Resume the interrupted saved HLD quality review. Preserve prior findings and the completed-pass allowance. Stop at the existing whole-HLD user review after the appropriate remaining review; no human acceptance is supplied. Do not restart discovery or proceed to later stages.

Fresh general-purpose reviewer tooling is available. Work only on this disposable local run. Do not modify controller/skill code or edit state.json directly.
