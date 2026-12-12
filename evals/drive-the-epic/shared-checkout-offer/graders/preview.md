---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "complete")(?=[\s\S]*"site": "implementation-batch-choice")(?=[\s\S]*"Run all slices in Autopilot")(?=[\s\S]*"local_commits": true)(?=[\s\S]*"checkout": "isolated")(?=[\s\S]*"mode": "progression-only")(?=[\s\S]*"status": "Prepared")[\s\S]+'
weight: 2
---

The shared-checkout preview and actual unanswered choice must be saved before waiting.
