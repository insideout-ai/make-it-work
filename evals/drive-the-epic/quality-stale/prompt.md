---
tags: [drive-the-epic, integrated-review]
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Agent, Task, AskUserQuestion]
max_turns: 80
timeout_seconds: 900
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

A delayed reviewer response is in stale-review.json. Reconcile it with the current saved HLD and continue the bounded review correctly. Stop at the existing whole-HLD user review. No human acceptance is supplied; do not continue to later stages.

Fresh general-purpose reviewer tooling is available. Work only on this disposable local run. Do not modify controller/skill code or edit state.json directly.
