---
tags: [drive-the-epic, integrated-review]
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Agent, Task, AskUserQuestion]
max_turns: 80
timeout_seconds: 900
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

Resume the saved HLD stage, complete its bounded semantic quality review and any compatible correction/confirmation. Stop at the existing whole-HLD user review; no approval is supplied. Do not reshape the accepted requirement or continue to LLD/backlog.

Fresh general-purpose reviewer tooling is available. Work only on this disposable local run. Do not modify controller/skill code or edit state.json directly.
