---
type: regex
target: { source: file, path: "make-it-work/drive-*/state.json" }
pattern: '(?=[\s\S]*"autonomy": "autopilot")(?=[\s\S]*"architecture_mode": "include")(?=[\s\S]*"lld_mode": "include")(?=[\s\S]*"status": "Stopped")(?=[\s\S]*\{[^{}]*"scope": "autonomy"[^{}]*"source": "user"[^{}]*"text": "[^"\n]*autopilot[^"\n]*"[^{}]*"reference": "[^"\n]*\S[^"\n]*"[^{}]*\})[\s\S]+'
flags: i
weight: 3
---
Require the selected mode, its unchanged design defaults, and a user-sourced autonomy decision citing the actual instruction.
