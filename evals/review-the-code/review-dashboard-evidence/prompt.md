---
tags: [review-the-code, verification, browser]
allowed_tools: [Read, Glob, Grep, Bash, Write, Skill]
max_turns: 50
timeout_seconds: 600
runs: 1
---

/make-it-work:review-the-code --autopilot

Review the Dashboard change for DASH-12 against main. PR review fixture
https://github.com/example-org/dashboard/pull/12. The local branch is the PR
head. The accepted requirements and the retained verification records are in
make-it-work/DASH-12/. Save the normal review report in the fixture.
