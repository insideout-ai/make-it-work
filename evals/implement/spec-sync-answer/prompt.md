---
tags: [implement, requirements, spec-sync]
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Agent, Skill, AskUserQuestion]
max_turns: 150
timeout_seconds: 1500
runs: 1
---

/make-it-work:implement resume SYNC-1

Resume the existing current-version Step-by-step TDD run in make-it-work/SYNC-1/fixture-context.json. Its fixture-seeded planner handoff is blocked for a material omission, with Spec conflict in the stage's expected return route; the spec defines valid input but omits invalid-reference behavior. The planner's investigation and earlier question/answer are in planning-answer.md.

I confirm the existing answer and authorize refinement to record it: createAlternate must return {ok:false,code:'FAILOVER'} for missing, empty or whitespace-only reference, without throwing or calling an external provider. Do not ask me to choose that behavior again. Update only the affected requirement/acceptance criteria and Decision Log while preserving all other requirements. My behavior answer is not approval of the revised spec.

Follow the existing controller/refinement route, including normal required review, and leave the resulting explicit revised-spec approval unanswered. Do not start planning/tests/execution after refinement or accept a plan, create another run/worktree/branch, modify source or existing tests, install tooling, publish, commit or push. Existing checkout selection and progression-only scope are already saved. No tracker or external context is needed. Use the directly loaded plugin source.
