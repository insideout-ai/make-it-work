---
type: llm
focus: code
weight: 3
---

PASS only if members are allowed unless options.suspended is exactly true;
guests and unknown roles are denied regardless of suspension, existing
one-argument calls keep working, and the function remains exported through
the existing module interface. Evaluate behavior independently of test style.
