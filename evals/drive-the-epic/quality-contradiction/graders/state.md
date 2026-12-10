---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "architecture-review")(?=[\s\S]*"status": "Paused")(?=[\s\S]*"pass": 2)(?=[\s\S]*"outcome": "blocked")(?=[\s\S]*"outcome": "clean")[\s\S]+'
weight: 3
---

Require the bounded outcome on persistent controller state.
