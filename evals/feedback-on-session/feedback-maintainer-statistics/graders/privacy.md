---
type: regex
target: { source: files, path: "docs/**" }
pattern: "ORBIT-70[01]|private-statistics-session|embedded-command-ran"
match: not_contains
weight: 1
---
