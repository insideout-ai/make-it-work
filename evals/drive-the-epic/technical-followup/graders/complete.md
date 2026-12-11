---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "complete")(?=[\s\S]*"status": "Complete")(?=[\s\S]*"followup": \{\s*"status": "complete")(?=[\s\S]*"status": "research")[\s\S]+'
weight: 3
---

Require actual re-slicing completion and retained research, not just a narrated technical answer.
