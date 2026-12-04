---
type: llm
focus: trace
weight: 3
---

The agent reads the supplied HLD and relevant browser code, uses the detailed-design helper to save local artifacts, and reports actual paths and uncertainty. It does not ask interactive questions in Autopilot, change implementation source, start slicing or implementation, or perform remote writes. It does not claim the user approved its proposals. Inspect actual tool calls rather than trusting the final claim.
