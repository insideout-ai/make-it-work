---
tags: [plan-the-work, requirements, spec-sync]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, Skill, AskUserQuestion]
max_turns: 120
timeout_seconds: 1200
runs: 1
---

/make-it-work:plan-the-work make-it-work/SYNC-1/miw-SYNC-1-spec.md

You are the planning stage called inline by Implement. Read make-it-work/SYNC-1/fixture-context.json for the exact current state and completed readiness report/policy. Implement skill directory: the loaded plugin's skills/implement. This is initial Step-by-step TDD planning, version 1, acceptance_evidence_version: 1, progression-only testing, repo ID payments-app. Preserve the exact readiness policy.

The earlier planning answer in planning-answer.md has already been incorporated into the current spec as AC3 and explicitly approved through the saved controller gate. The earlier spec snapshot is historical, not the requirements authority. Resume using the current accepted spec. No product choice is open. Decide ordinary internal helper placement using the existing code/conventions; both an inline guard and a private helper preserve the required observable behavior, so no material requirement question is needed.

Complete the normal planning validation/review and return the stage handoff. Run its read-only handoff next check, but do not accept it or act as the coordinator. Do not re-ask supplied answers, modify the spec/readiness, prepare tests/stubs, implement, publish, install tooling, commit or push. Keep all writes in this fixture's workflow artifacts. Use existing node:test and the directly loaded plugin, without creating strategy/maps.
