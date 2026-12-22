---
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 60
timeout_seconds: 900
runs: 1
---

/make-it-work:close-the-gaps docs/ticket.md --autopilot

Refine this local ticket using actual code and the orders skill. Save the refined spec under make-it-work/SCOPE-146/. Do not implement, modify input files, install tools, publish or contact anyone. No workflow controller is supplied.
