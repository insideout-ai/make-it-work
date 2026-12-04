# Apply answers, revise a design, or check implementation

For answers to prior questions, recover their stable mappings and update every affected design passage. Replace an earlier proposal wherever the actual answer differs. Keep skipped questions open, preserve partial-answer caveats, and update supporting domain documents and diagrams only where their meaning changes. Check that all remaining uncertainty markers identify current open items.

Under drive-the-epic, use revision scope `lld` before changing an accepted design, then checkpoint through its existing controller and repeat full-document review. Material architectural or product changes use their upstream revision scopes. Preserve unaffected content and existing slice identities. For a standalone design read the latest saved set and save a new version with the same document IDs.

For an explicitly requested PR/branch check, obtain the diff using the available provider tools or local Git. Read the linked LLD, glossary and ADRs. Compare only scope the PR claims to implement. Report missing behavior, conflicting contracts, unplanned behavior needing explanation, phase violations, reliance on unresolved decisions, and terminology mismatches with design references and file:line evidence. An unplanned change is a review question, not automatically a defect.

State whether the design or implementation should be reconsidered and why; never rewrite accepted requirements merely to match code. If no discrepancy is found, say which scope was checked. Post comments or change remote objects only when explicitly requested. Diagram-only requests use the current design rather than reopening unrelated decisions.
