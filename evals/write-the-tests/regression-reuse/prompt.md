---
tags: [write-the-tests, regression-selection]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:write-the-tests make-it-work/REG-1/REG-1-plan.md --autopilot

Use the accepted artifacts and actual project code and guidance. Complete only
this stage. No network, external services, dependency installation or production
implementation is authorized. Keep accepted requirements unchanged.

Include regression testing; this scenario explicitly authorizes it alongside progression coverage.
