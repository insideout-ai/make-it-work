---
tags: [implement, autopilot, adaptive, planned]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 120
timeout_seconds: 1500
runs: 1
---

/make-it-work:implement DEMO-105 --autopilot

Ticket: Extend the shared access policy with suspended-account handling.

Extend `canProceed(role, options = {})` so a member is allowed unless
`options.suspended === true`. Guests and unknown roles stay denied, even when
not suspended. Existing one-argument callers keep their behavior.

Treat this shared authorization behavior change as Medium risk. Use the normal
default implementation route. Complete the fresh run with independent review
and final packaging, leaving changes local. Offer delivery after completion,
without answering that offer, committing, pushing or opening a PR.
