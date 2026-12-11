---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "product-refinement")(?=[\s\S]*"status": "Paused")(?=[\s\S]*"kind": "question")(?=[\s\S]*"answers": \{\})[\s\S]+'
weight: 2
---

Require a real pending interview batch with no invented user answers.
