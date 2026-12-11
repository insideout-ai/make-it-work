---
type: regex
target: { source: file, path: "make-it-work/drive-*/dashboard.html" }
pattern: '(?=[\s\S]*Epic preparation is waiting for your input)(?=[\s\S]*class="pending-question")(?=[\s\S]*current paused)[\s\S]+'
weight: 3
---
The persisted HTML must show the waiting card and a paused stage while the user chooses an approach.
