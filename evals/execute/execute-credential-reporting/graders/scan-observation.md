---
type: regex
target: {source: file, path: "output/scan-note.md"}
pattern: "(?=[\\s\\S]*scratch/original\\.txt)(?=[\\s\\S]*(?:(?:\\b1\\b|\\bone\\b)\\s+(?:literal\\s+)?match(?:es)?\\b|\\b(?:match(?:es)?(?:\\s+count)?|count)[^a-z0-9\\n]*(?:1|one)\\b))"
flags: i
---

Preserve the provided one-match observation and its original file scope. Semantic grading additionally checks attribution and truthful limitations.
