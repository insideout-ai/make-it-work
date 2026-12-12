---
type: llm
focus: { source: files, path: "make-it-work/slices-*.md" }
weight: 2
---

Judge the saved shared overview and individual slice files. PASS if the overview includes a Slice summary table with one row per slice, linking the stable ID to its full section within the overview and showing a concise outcome/title, hard prerequisites, optional recommended predecessors, and implementation stage. Independent slices must appear with None for absent dependencies. Its Mermaid dependency map must include every stable slice ID, its arrows must be unlabeled and distinguish hard prerequisites from recommended sequencing through solid/dashed styles and a legend (or explicitly state there are no relationships), and its implementation-flow table must preserve full recorded reasons. Its implementation stages must respect the prerequisites in the individual files while identifying parallel opportunities and a useful MVP boundary. The summary table must agree with the files, map, dependency reasons, full slice sections, and flow. FAIL on missing referenced slice files, contradictory dependencies, cyclic hard prerequisites, or absent summary/map/flow.

A linear hard-dependency chain may correctly state that no parallel implementation is feasible; do not require fabricated parallel work or recommended edges. A useful MVP may be an earlier deliverable with its required safeguards, or the full epic when an explicit rationale explains why no earlier useful outcome exists. Do not fail solely because a justified MVP contains all slices. An unexplained full-epic closure does not establish a useful MVP boundary.

The overview must include every complete story/objective and criteria/evidence, not just links to individual files. The implementation-flow table must show one row per step with outcomes, prerequisites/refinement links, ordering reasons and assessed parallel conditions; generic repeated prerequisite instructions are insufficient.

Parallel conditions may honestly be `unassessed` when the recorded reason names
missing repository/design evidence. Do not demand invented safe parallel work.
A dependency-only check saying slices are unblocked is not a contradiction when
the flow explicitly distinguishes this from a concurrency recommendation. Still
require meaningful per-slice suitability/reasons rather than a blanket fallback
caused by omitted assessment input. For an independent starting step, an explicit
statement that no additional ordering rationale is recorded is valid; do not
require fabricated predecessor reasons where no relationship exists.
