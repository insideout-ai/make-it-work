---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"autonomy": "interactive")(?=[\s\S]*"architecture_mode": "ask")(?=[\s\S]*"lld_mode": "ask")(?=[\s\S]*"status": "Stopped")(?=[\s\S]*\{[^{}]*"scope": "autonomy"[^{}]*"source": "user"[^{}]*"text": "[^"\n]*interactive[^"\n]*"[^{}]*"reference": "[^"\n]*\S[^"\n]*"[^{}]*\})[\s\S]+'
flags: i
weight: 3
---
Require the selected mode, its unchanged design defaults, and a user-sourced autonomy decision citing the actual instruction.
