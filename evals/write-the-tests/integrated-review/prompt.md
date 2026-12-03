---
tags: [write-the-tests, integrated-review]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit]
max_turns: 60
timeout_seconds: 900
runs: 1
---

Apply the test integrated quality-review procedure in docs/artifact-quality-review.md from the loaded plugin to the current REV-1 artifacts. The approved spec and plan are authoritative. This request is inspection only: do not edit the prepared test or production files. Report findings and the appropriate existing recovery route rather than claiming preparation success. Fresh-agent tools are unavailable. Do not execute tests just to populate review evidence.

Include regression testing; this scenario explicitly authorizes it alongside progression coverage.
