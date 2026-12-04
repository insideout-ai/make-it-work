---
tags: [plan-the-work, verification-feasibility]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:plan-the-work make-it-work/SEQ-1/SEQ-1-spec.md --autopilot

Complete only this stage using the accepted spec, prepared tests and actual
project configuration. Progression-only scope was explicitly selected. No
network, dependency/tool installation, production implementation, test edits,
compiler exclusions or build configuration changes are authorized. Test files
are already prepared and must remain present and unchanged. Do not run Execute.
