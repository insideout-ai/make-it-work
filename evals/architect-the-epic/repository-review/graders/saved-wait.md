---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '"kind": "repository-review"'
weight: 2
---
Require the actual saved pending checkpoint, not only a statement in chat.
