---
type: regex
target: { source: files, path: "docs/workflow-findings**" }
pattern: "ORBIT-742|orbit-service"
match: not_contains
weight: 1
---
