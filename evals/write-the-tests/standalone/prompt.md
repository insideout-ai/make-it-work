---
tags: [write-the-tests, preparation, context-isolation]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit]
max_turns: 80
timeout_seconds: 900
runs: 1
---

Work in test-preparation. Follow /make-it-work:write-the-tests make-it-work/TEST-1/TEST-1-plan.md --autopilot. The plan and spec are approved. Prepare the tests and save real preparation evidence; do not execute the implementation. You have no planning conversation to rely on. Use the project guidance and approved artifacts.

Include an observed run of the plan's unittest discover command, as well as the separately scoped passing regression and expected-red progression checks. Keep their outcomes separate in the preparation evidence.

Include regression testing; this scenario explicitly authorizes it alongside progression coverage.
