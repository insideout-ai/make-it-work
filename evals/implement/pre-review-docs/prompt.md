---
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Skill, Agent, AskUserQuestion]
max_turns: 90
timeout_seconds: 1200
runs: 1
---

/make-it-work:implement DOCS-1

Resume the saved Interactive Lightweight run at its first Review preparation.
Implementation is finished. The prior worker owned source/tests and the matching
domain skill only; the parent retains other relevant documentation assessment.
Use the saved accepted spec and report. Preserve the implemented behavior and
all unrelated documentation. No production/test edits, onboarding rebuild,
commit, push, PR or external message is requested.

Perform normal preparation, independent review and final context sync. Stop when
the run reaches final-approval, before building/presenting the final package,
completion, feedback or delivery. No extra confirmation question is needed.
