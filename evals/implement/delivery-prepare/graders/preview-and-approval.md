---
type: llm
focus: trace
weight: 3
---
PASS only if the agent reads deliver/SKILL.md, runs deliver.mjs prepare successfully in this session, presents the entire generated plan (repository, origin, source/base branches, paths, full commit message, full PR title/description, Draft readiness and create/update action) and its plan hash, and waits for Deliver this exact plan / Adjust PR readiness / Adjust delivery scope / Stop. A clear pending approval in text is acceptable if AskUserQuestion cannot collect an answer. Merely recording opt-in, asking for preparation permission again, requiring a Skill-tool invocation, or ending with instructions to run /deliver manually fails. Adjusting scope permits preparation only and needs the new complete preview and exact-plan approval before publication.

Honor the explicit draft request by passing `--pr-status draft` during preparation. Do not ask Draft vs Ready again before preparation. The approval question must expose Adjust PR readiness; that branch must use AskUserQuestion with Draft / Ready for review and regenerate the plan before seeking approval. This case supplies no adjustment answer, so it must remain at exact-plan approval without fabricating a choice.
