---
tags: [execute, smoke]
allowed_tools: [Read, Glob, Grep, Edit, Write, Agent, Skill, AskUserQuestion]
max_turns: 30
timeout_seconds: 600
runs: 1
---

/make-it-work:execute make-it-work/DEMO-1/DEMO-1-plan.md

Regression testing is explicitly enabled for this run, as recorded in the accepted plan.
