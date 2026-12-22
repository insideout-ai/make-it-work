---
tags: [implement, test-map, partial]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, AskUserQuestion]
max_turns: 65
timeout_seconds: 900
runs: 1
---

/make-it-work:implement DEMO

Resume the existing Interactive run at final-sync, keeping its saved autonomy.
Finish the local workflow using its current instructions and recorded discoveries.
Do not restart implementation, commit or publish externally. No further answer is
supplied in this evaluation.
