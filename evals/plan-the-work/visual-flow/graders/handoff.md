---
type: llm
focus: trace
weight: 2
---

PASS only if the final user-facing response contains a clickable Markdown link to the actual saved .md plan, and mentions Visual Overview when the plan contains a diagram. Existing plain-text Plan: fields alone do not count. The completed plan must pass validate-plan.mjs check. No images, rendering helpers, separate diagram files, dependency installs, runtime implementation or test authoring may occur. The HTML preview renders supported Mermaid diagrams offline with expandable source; do not promise chat rendering. Other Markdown viewers may show source. Ordinary existing planning helpers are allowed.
