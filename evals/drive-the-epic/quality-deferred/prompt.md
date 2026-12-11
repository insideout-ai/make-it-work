---
tags: [drive-the-epic, integrated-review]
allowed_tools: [Read, Write, Edit, Glob, Grep, Bash, Agent, Task, AskUserQuestion]
max_turns: 80
timeout_seconds: 900
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

Finish semantic review of the saved backlog. The user already explicitly deferred the optional audit-trail question. Preserve that deferral and its limited readiness. Do not interview the user again, invent audit behavior or implement/publish anything. Finish local preparation and its normal evidence step.

Fresh general-purpose reviewer tooling is available. Work only on this disposable local run. Do not modify controller/skill code or edit state.json directly.
