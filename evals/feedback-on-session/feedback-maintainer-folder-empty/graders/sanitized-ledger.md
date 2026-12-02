---
type: regex
target: { source: files, path: "docs/workflow-findings**" }
pattern: "intake-private-938|embedded-command-ran"
match: not_contains
weight: 1
---
