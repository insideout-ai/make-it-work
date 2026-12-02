---
allowed_tools: [Read, Write, Edit, Bash, Glob, Grep]
max_turns: 32
timeout_seconds: 360
runs: 1
---

/make-it-work:feedback-on-session --maintainer-review ./feedback

This disposable workspace is the maintainer checkout. Review this folder of feedback ZIPs.
Include ZIPs in subfolders recursively.
