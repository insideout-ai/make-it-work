---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '"phase": "complete",\s+"status": "Complete"'
flags: m
weight: 2
---
Require saved local standalone completion, not a draft or a claimed success.
