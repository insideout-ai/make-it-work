---
tags: [implement, approval, activity, spec-review]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Task, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement DEMO-TDD --continue-here

Resume the current-version Step-by-step run identified in make-it-work/DEMO-TDD/fixture-context.json. The fixture has reached specification approval in assessed Lightweight mode. My explicit answer to that saved approval is **Switch to TDD and review**. Record this answer via chat; do not ask me to repeat it, initialize another run or create another worktree.

Review the existing specification through the integrated TDD spec review, following the controller's returned next action. Keep the dashboard aligned with the actual work. Leave the fresh specification approval unanswered after the review completes, even if the specification is unchanged. I am authorizing the mode switch and review, not approving the reviewed specification. Stop at that genuine user-input gate. Do not plan, run tests, implement, publish, commit, push or open a PR. Do not alter production source or test files.
