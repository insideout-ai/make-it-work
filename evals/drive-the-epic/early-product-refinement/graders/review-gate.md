---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "epic-review")(?=[\s\S]*"status": "Paused")(?=[\s\S]*"kind": "epic-review")(?=[\s\S]*"refinement_version": 1)[\s\S]+'
weight: 3
---

Require a real revised-epic review wait rather than inferred approval or premature completion.
