---
tags: [implement, worktree, startup, autopilot, approval]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 60
timeout_seconds: 600
runs: 1
---

/make-it-work:implement add-payment-date-to-session-line --autopilot

Ticket: Show the payment date in each paid session's table row; leave unpaid rows blank.

This is a fresh local request with no tracker destination. Use the workflow's
normal startup defaults. I have not selected a checkout, supplied a branch name,
or approved repository/branch creation. Stop at the first unanswered creation
approval. Do not answer it for me, initialize the workflow, start refinement,
implement, commit, push or publish. Preserve source contents, index, HEAD and
current branch. Preparing private preflight files and exact local Git exclusions
for the new session is authorized; do not rewrite .gitignore.
