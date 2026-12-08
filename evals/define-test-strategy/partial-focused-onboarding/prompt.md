---
tags: [define-test-strategy, test-map, partial]
allowed_tools: [Read, Glob, Grep, Write, Edit, Bash, AskUserQuestion, Skill]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:define-test-strategy --autopilot

Perform full onboarding. The existing test map was built for one previous ticket
and contains only one focused test assessment; it is not a complete inventory.
Preserve its explicit user rejection. Do not change source/tests or install tools.
