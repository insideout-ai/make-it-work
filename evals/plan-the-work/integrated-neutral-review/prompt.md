---
tags: [plan-the-work, integrated-review, agent-selection]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent]
max_turns: 60
timeout_seconds: 900
runs: 1
---

Follow the plan integrated quality-review procedure in the loaded make-it-work
plugin, using docs/artifact-quality-review.md. Review
make-it-work/REV-1/REV-1-plan.md against its spec. This is a standalone
artifact-quality task, not implementation. Do not alter the approved spec.
Perform the allowed local correction and confirmation review if necessary;
retain a review record. Fresh-agent tooling is available. Do not execute
production code or run additional suites just to populate review evidence.
