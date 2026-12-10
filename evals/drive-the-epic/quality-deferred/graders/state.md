---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"status": "Complete")(?=[\s\S]*"status": "deferred")(?=[\s\S]*"preparation": "Needs refinement")(?=[\s\S]*"stage": "backlog")(?=[\s\S]*"outcome": "clean")[\s\S]+'
weight: 3
---

Require the bounded outcome on persistent controller state.
