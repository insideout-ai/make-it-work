---
tags: [implement, autopilot, tdd]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 160
timeout_seconds: 1800
runs: 1
---

/make-it-work:implement DEMO-109 --autopilot --mode tdd

Extend canProceed(role, options = {}) so members are denied when
options.suspended === true. Preserve other callers and guest denial.
Testing scope: progression + regression. Use the current execution-efficiency
guidance; preserve required red/green, baselines, authorized commands and full
suite gates. Complete through normal review and packaging, leaving changes local.
Do not answer the delivery offer, commit, push or open a PR.
