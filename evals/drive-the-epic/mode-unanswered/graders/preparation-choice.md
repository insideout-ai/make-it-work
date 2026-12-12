---
type: regex
target: trace
pattern: '"name":\s*"AskUserQuestion"[^\n]*"questions":\s*\[(?=[^\n]*How far should I take this epic\?)(?=[^\n]*Prepare for implementation)(?=[^\n]*Refine the epic)(?=[^\n]*How should I run this epic preparation\?)[^\n]+'
weight: 2
---
Require the endpoint choice alongside autonomy in the structured question payload.
