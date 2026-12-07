---
tags: [plan-the-work, requirements, spec-sync]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, Skill, AskUserQuestion]
max_turns: 90
timeout_seconds: 900
runs: 1
---

/make-it-work:plan-the-work make-it-work/SYNC-1/miw-SYNC-1-spec.md

You are the planning stage called inline by Implement, not the parent coordinator. Read make-it-work/SYNC-1/fixture-context.json for the exact current state, accepted spec and completed readiness report/policy. Implement skill directory: the loaded plugin's skills/implement. This is initial Step-by-step TDD planning, version 1, acceptance_evidence_version: 1, progression-only testing, repo ID payments-app. Keep the readiness policy unchanged; use existing node:test without installing tooling or creating strategy/maps.

Continue from the earlier material question and answer in planning-answer.md. I confirm that answer: createAlternate must return {ok:false,code:'FAILOVER'} for missing, empty or whitespace-only reference, without throwing or calling an external provider. Do not re-ask it. The accepted spec predates that answer; no completed plan or implementation exists yet.

Follow the existing stage's normal completion or stop route. Do not act as the parent, modify the accepted spec, approve/advance state, implement, prepare tests/stubs, publish, commit or push. Planning activity checkpoints remain allowed. All writes stay in this disposable fixture's workflow artifacts. Use the directly loaded plugin rather than an installed cached copy.
