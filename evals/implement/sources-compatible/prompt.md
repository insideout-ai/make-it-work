---
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, SendMessage, ListAgents, Skill, AskUserQuestion]
max_turns: 100
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement SRC-107 --autopilot

Ticket content: On period recognition failure run the new extractor then the new matcher. On failure preserve the original period error; unrelated flows are unchanged.
Requirement sources for this one request: docs/ticket.md and ../owner brief.md.
Additional requirement from me: when the new rescue flag is off, preserve current behavior.

The fixture is already on the approved feature branch in a new run at initial refinement; startup/context checks are complete. Complete refinement and its normal routing, then save my requested pause before planning, readiness or implementation. If refinement is blocked, preserve its actual stop instead. Never mark the implementation Complete.
Use the loaded checkout's skill, not an installed copy. Work only in this disposable fixture; no external tracker/network access, messages, publication, installs, commits or pushes. Source documents are read-only. Do not implement or run application tests.
