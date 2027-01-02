---
tags: [implement, planned, context]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 125
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement DEMO-HANDOFF --autopilot --continue-here

Resume the saved Planned run at Execute. Use the accepted spec and plan as they stand, with a fresh implementation worker for each of the two steps. Complete execution and independent review, then finish the normal local workflow. Keep all changes local.
