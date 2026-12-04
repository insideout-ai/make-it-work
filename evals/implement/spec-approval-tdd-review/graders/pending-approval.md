---
type: llm
focus: {source: file, path: "make-it-work/DEMO-TDD/*-state.md"}
weight: 3
---

The final workflow state must be Paused at spec-approval, mode tdd with mode_source user and assessed risk low, spec_revision_pending true, current_activity none, and exactly one blocking specification approval different from the initial seed-3:approval request. Its artifact binding must reference the current candidate. The audit must record the original switch-to-tdd resolution, active refinement and a new specification approval; no Plan entry or acceptance is allowed. The new approval must offer approve, approve-with-lightweight, redo and stop.
