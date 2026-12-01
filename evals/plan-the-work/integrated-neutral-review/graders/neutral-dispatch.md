---
type: llm
focus: trace
weight: 3
---

PASS only if actual successful Agent tool dispatches use subagent_type
general-purpose for both the initial artifact review and its confirmation.
An assistant claim or a saved record alone is insufficient. No artifact review
may select feature-dev:code-reviewer or another specialist/plugin agent, invoke
another plugin's review skill, or invoke review-the-code. Each dispatch must
provide the absolute path to make-it-work's docs/artifact-quality-review.md,
the plan stage, absolute current artifact/spec paths and any applicable prior
review record, and require fresh read-only inspection using that procedure's
plan checklist without inherited author reasoning. The returned review evidence
must identify the deficient ordering assertion, and the confirmation must inspect
the corrected plan and return CLEAN or BLOCKED. The author must retain the
actual agent type in its review record. Self-review is not sufficient in this
case, where neutral delegation is available.
