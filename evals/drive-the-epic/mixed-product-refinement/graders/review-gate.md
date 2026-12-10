---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "epic-review")(?=[\s\S]*"status": "Paused")(?=[\s\S]*"kind": "epic-review")[\s\S]+'
weight: 3
---

The current refined epic must await explicit approval; the original shaped draft
or a merely updated question registry is not completion.
