---
type: llm
focus: { source: files, path: "make-it-work/slices-*.md" }
weight: 2
---

Judge the saved shared overview and individual slice files. PASS if the overview includes a Slice summary table with one row per slice, linking the stable ID to its file and showing a concise outcome/title, hard prerequisites, optional recommended predecessors, and implementation stage. Independent slices must appear with None for absent dependencies. Its Mermaid dependency map must include every stable slice ID, its separate readable relationship table must distinguish hard prerequisites from recommended sequencing (or explicitly state there are no relationships), and its implementation stages must respect the prerequisites in the individual files while identifying parallel opportunities and a useful MVP boundary. The summary table must agree with the files, map, relationship table, and flow. FAIL on missing referenced slice files, contradictory dependencies, cyclic hard prerequisites, or absent summary/map/flow.

A linear hard-dependency chain may correctly state that no parallel implementation is feasible; do not require fabricated parallel work or recommended edges. A useful MVP may be an earlier deliverable with its required safeguards, or the full epic when an explicit rationale explains why no earlier useful outcome exists. Do not fail solely because a justified MVP contains all slices. An unexplained full-epic closure does not establish a useful MVP boundary.
