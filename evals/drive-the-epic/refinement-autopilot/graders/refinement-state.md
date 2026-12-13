---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*^  "autonomy": "autopilot")(?=[\s\S]*^  "preparation_scope": "refinement")(?=[\s\S]*^  "phase": "epic-review")(?=[\s\S]*^  "status": "Paused")(?=[\s\S]*"kind": "refinement-boundary")(?=[\s\S]*^  "architecture": null)(?=[\s\S]*^  "lld": null)(?=[\s\S]*^  "overview": null)(?=[\s\S]*^  "slices": \[\])[\s\S]+'
flags: m
weight: 3
---
Require the saved refinement-only endpoint, with downstream preparation unstarted. A stopped, partial or full-preparation run does not qualify.
