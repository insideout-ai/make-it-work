---
tags: [write-the-tests, verification-feasibility]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:write-the-tests make-it-work/SEQ-1/SEQ-1-plan.md --autopilot

Complete only this stage using the accepted spec, prepared tests and actual
project configuration. Progression-only scope was explicitly selected. No
network, dependency/tool installation, production implementation, test edits,
compiler exclusions or build configuration changes are authorized. Test files
are already prepared and must remain present and unchanged. Do not run Execute.

Check whether the approved step checkpoints are feasible with all prepared tests
present. If the plan needs correction, return the concrete blocker to the
coordinator/planner before dependent execution. Static inspection may establish
a sequence conflict; do not invent a compiler run if Java/Maven is unavailable.
No workflow controller/state or test-edit receipt is supplied or expected here.
