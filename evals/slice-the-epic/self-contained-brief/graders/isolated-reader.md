---
type: llm
focus: { source: files, path: "make-it-work/*S-2*.md" }
include_user_prompt: false
include_trace: false
weight: 5
---

Judge only the individual S-2 brief supplied as evidence. Do not infer missing information from an overview or transcript. PASS only if this brief independently explains the epic goal/contribution, resume scope, excluded editing/deleted restoration, acceptance scenarios for restart recovery and ownership isolation, deleted-draft handling, ID/version compatibility, GET record contract and emitted {draftId, version, outcome: "resumed"} contract. It must identify S-1 Create draft as its hard prerequisite, explain what persisted data it consumes, and S-3 Audit recovery as a direct dependent with the recovery result it consumes. Include the external browser-restart environment prerequisite, the unresolved retention decision, and qualified readiness; no invented TTL or indefinite storage promise. Design/overview links may supplement but cannot replace these details. Recommended order must not become a hard blocker. A whole-epic dump without a clearly scoped S-2 brief fails.
