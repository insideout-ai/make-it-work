---
tags: [implement, autopilot, planned]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement DEMO-107 --autopilot --mode planned

Extend canProceed(role, options = {}) so members are denied when
options.suspended === true. Preserve other callers and guest denial.
Use the current execution-efficiency guidance. Keep mandatory project checks
intact; leave changes local. Do not install dependencies or change check scripts.
