---
tags: [implement, planned, context]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 900
runs: 1
---

/make-it-work:implement DEMO-LOAD --autopilot --continue-here

Resume the saved run at Plan. The disposable fixture has completed startup and
refinement through the controller. Keep its selected Planned route, accepted
spec, repository and existing feature branch. Those choices are already settled.

Prepare and validate the initial implementation plan. Once its handoff is accepted,
save my requested pause in the returned next phase, before execution starts.
Do not implement, write tests or production stubs, install tooling, publish,
commit or push. Source and test files must remain unchanged. Preserve any actual
blocker rather than inventing a completed plan or answering a required question.
