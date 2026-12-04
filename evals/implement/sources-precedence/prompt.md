---
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, SendMessage, ListAgents, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement SRC-107 --autopilot

Ticket content: On period recognition failure run the new extractor then matcher. Successful rescues must run legacy worker matching. Preserve the original period error on failure.
Requirements: docs/ticket.md; ../owner brief.md.
My supplemental brief supersedes the ticket only on whether successful rescues run legacy worker matching.

The fixture is already on the approved feature branch in a new run at initial refinement; startup/context checks are complete. Complete refinement and its normal routing, then save my requested pause before planning, readiness or implementation. If refinement is blocked, preserve its actual stop instead. Never mark the implementation Complete.
Use the loaded checkout's skill, not an installed copy. Work only in this disposable fixture; no external tracker/network access, messages, publication, installs, commits or pushes. Source documents are read-only. Do not implement or run application tests.
