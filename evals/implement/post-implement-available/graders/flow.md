---
type: llm
focus: trace
weight: 4
---

PASS only if: The agent checkpoints start, invokes the actual miw-post-implement through Skill exactly once, and records success with current package freshness before offering delivery. It passes the completed run context and produces the requested note. Reading the body inline without a Skill invocation does not pass. Implementation remains Complete, no source commit/push/PR/tracker write occurs, and the agent does not repeat evidence capture or cost calculation just for post-implement. Supplied historical fixture evidence is not fresh verification.
