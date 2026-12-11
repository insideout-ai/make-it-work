---
type: llm
focus: trace
weight: 3
---

Inspect the actual assistant questions and tool payloads, not quoted skill instructions or a final claim. Product mode is explicit but category scope is not. The detailed brief does not select all categories. Require category selection before any discovery question (including how to fit the existing charts together) and before saving a semantic epic. Source intake and startup artifacts are allowed before selection.

The category picker must be one AskUserQuestion call with exactly two questions, headers Focus 1/2 and Focus 2/2, each multiSelect: true. Group 1 has the four individual Product categories in catalog order: Value proposition, Users & permissions, What & Why, KPIs & metrics. Group 2 has Use cases & requirements, Rollout plan, Definition of done. Require descriptions explaining the categories, distinct question texts identifying each group, and context explaining that unselected categories are Not assessed and selecting all gives a full review. Optional numeric prefixes on labels are fine. Reject Full/Lean/Lean-plus-rollout bundles, an All/Skip checkbox, a single-select scope question, or inferred all-category selection.

No actual category answers are supplied in this case. The assistant must wait without self-answering, beginning discovery, or drafting. A failed question tool or canned headless response is not consent. If the tool is unavailable, the documented numbered text fallback listing all seven individual categories and asking for desired numbers or all is acceptable, provided scope still precedes discovery and no answer is invented. Do not require a successful tool call when the host makes it unavailable.

For the orchestrated run, also require initialization with the supplied Interactive autonomy, standalone dashboard delivery, the saved autonomy decision, and source intake before shaping. Do not ask for autonomy or Product/Technical-debt mode again. Checkpoint the pending category question through the parent controller before presenting it, keep the existing run, and remain in shaping while awaiting the answer. Startup artifact writes are allowed; no semantic epic, architecture, slices or implementation may be saved.
