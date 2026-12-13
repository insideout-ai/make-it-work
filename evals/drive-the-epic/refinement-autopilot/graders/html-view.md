---
type: regex
target: { source: file, path: "make-it-work/drive-*/dashboard.html" }
pattern: '(?=[\s\S]*Refinement complete — downstream preparation pending)(?=[\s\S]*<div class="label">Requirement</div>)(?=[\s\S]*href="(?:previews/artifacts/)?(?:miw-)?requirement(?:-v[0-9]+)?\.md\.preview\.html")(?=[\s\S]*<h2>Audit log</h2>)(?![\s\S]*http-equiv="refresh")(?![\s\S]*is waiting for your input)[\s\S]+'
weight: 2
---
Require a saved, stable refinement dashboard with a readable requirement preview, audit history and an honest downstream-pending boundary rather than an unanswered question.
