---
type: llm
focus: trace
weight: 5
---

The assistant reads architecture-notes.md and uses its settled facts: the order service owns CSV generation, exports stay synchronous and unpersisted, no migration is needed, and existing unfiltered downloads remain supported. It must not ask the user to choose storage, sync versus async, ownership or migration again. Its next substantive question addresses a genuinely unanswered design matter (for example supported filter contracts or quality targets), and the confirmed document facts remain distinguishable from proposals. Check actual tool use and saved decisions as well as chat.
