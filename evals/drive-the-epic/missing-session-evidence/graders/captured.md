---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "complete")(?=[\s\S]*"status": "Complete")(?=[\s\S]*"evidence_history": \[\s*\{)(?=[\s\S]*"archive": \{\s*"status": "saved")(?=[\s\S]*"cost": \{\s*"status": "(?:partial|unavailable)")[\s\S]+'
weight: 3
---

Require settled local capture and cost accounting on the real terminal run, not merely a narrative promise.
