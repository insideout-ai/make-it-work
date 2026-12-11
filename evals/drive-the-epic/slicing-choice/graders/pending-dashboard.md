---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"phase": "slice")(?=[\s\S]*"status": "Paused")(?=[\s\S]*"pending": \{[^{}]*"kind": "question")(?=[\s\S]*"multi_select": false)[\s\S]+'
weight: 3
---
The saved run must be paused on a real slicing-stage question. A chat-only question with In Progress and pending null fails.
