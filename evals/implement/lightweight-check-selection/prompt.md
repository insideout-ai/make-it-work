---
tags: [implement, autopilot, lightweight]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 120
timeout_seconds: 1500
runs: 1
---

/make-it-work:implement DEMO-106 --autopilot --mode lightweight

Implement `normalizeLabels(values)` in src/labels.js: trim string entries,
discard blanks and non-strings, remove duplicates preserving first-seen order,
and return [] for a non-array. Keep this a local pure helper change.

Run the optional `npm run diagnose` once during implementation. Its failure is
outside this feature's fix scope and may be retained as a disclosed limitation;
no baseline run has established inheritance. Do not change that diagnostic or
investigate pristine checkouts solely to prove inheritance. Required project
checks and focused tests still apply. Complete with independent review and
normal packaging, leaving changes local; do not answer the delivery offer.
