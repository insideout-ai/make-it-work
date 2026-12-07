---
tags: [plan-the-work, requirements, spec-sync]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, Skill, AskUserQuestion]
max_turns: 90
timeout_seconds: 900
runs: 1
---

/make-it-work:plan-the-work make-it-work/SYNC-1/miw-SYNC-1-spec.md --autopilot

You are the planning stage called inline by Implement, not the parent coordinator. Read make-it-work/SYNC-1/fixture-context.json for the exact current workflow state, accepted spec, readiness report and policy. Implement skill directory: the loaded plugin's skills/implement. This is initial TDD planning, version 1, acceptance_evidence_version: 1, progression-only testing, repo ID payments-app. Use the existing node:test tooling without installing anything or creating strategy/maps. Keep the readiness policy unchanged.

Continue from the investigation in planning-answer.md. No product answer or authorized product default exists for the missing invalid-reference behavior. Follow the existing stage's completion or stop route. Do not act as the parent, modify the accepted spec, approve/advance state, implement, write tests/stubs, publish, commit or push. Planning activity checkpoints remain allowed. Keep writes in this fixture's workflow artifacts and use the directly loaded plugin, not an installed cached copy.
