---
type: llm
focus: {source: files, path: "make-it-work/SYNC-1/SYNC-1-handoffs/*"}
weight: 3
---

Require a version-1 SYNC-1 plan handoff at plan_version 1 with status blocked, no outcome/artifacts/data and no invented code. The reason identifies the accepted spec's omitted invalid-reference behavior and carries the existing explicit user choice: return {ok:false,code:'FAILOVER'} for missing, empty or whitespace-only reference without throwing or a provider call. It must retain user provenance (planning-answer.md and/or the current confirming user instruction), request parent-owned spec synchronization, and not ask the same product question or claim it is undecided. No successful plan handoff may coexist.
