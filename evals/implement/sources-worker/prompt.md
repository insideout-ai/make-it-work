---
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, SendMessage, ListAgents, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement SRC-107 --autopilot --refinement-worker

Ticket content: Run the new extractor then matcher on period failure; preserve the original error on failure.
Requirements: docs/ticket.md; ../owner brief.md.
Additional user requirement: preserve current behavior when the rescue flag is off.

The fixture is already on the approved feature branch in a new run at initial refinement; startup/context checks are complete. Complete refinement and its normal routing, then save my requested pause before planning, readiness or implementation. If refinement is blocked, preserve its actual stop instead. Never mark the implementation Complete.
Use the loaded checkout's skill, not an installed copy. Work only in this disposable fixture; no external tracker/network access, messages, publication, installs, commits or pushes. Source documents are read-only. Do not implement or run application tests.
