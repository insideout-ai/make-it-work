# Detailed-design artifact input

Use `node "<plugin-root>/scripts/epic-details.mjs" check|render|write --input INPUT.json [--directory DIRECTORY]`. Standalone saves use `write`; parent runs use the controller's `lld` event, which invokes the same writer. Never hand-maintain another rendered LLD.

Input version 1:

- `title`, `hld_reference`: substantive text. Use a readable link to the actual HLD.
- `repositories`: confirmed repository names, in saved order; an empty array is legitimate when code is unavailable.
- `phase_ids`: existing `AP-n` IDs, in architecture order. For a standalone external HLD without these IDs, record a local mapping to its actual phases; if no intermediate delivery states are defined, use AP-1 for the intended system state. Do not invent extra delivery phases. Parent-owned runs retain the exact existing IDs.
- `sections`: keys `scope`, `domain`, `structure`, `data`, `interfaces`, `security`, `failures`, `operations`, `validation`, `delivery`. Each is `{applicable: true, content: "..."}` or `{applicable: false, reason: "..."}`. Each checkpoint supplies the complete current semantic snapshot, retaining settled content and question mappings. Draft checkpoints may omit unfinished sections; complete review submissions must cover every section.
- `decisions`: `{id: "LD-1", topic, decision, rationale, status: "Confirmed|Proposed|Deferred", source: "user|project-policy|automatic", reference}`. Confirmed decisions need actual user/policy evidence. Every unconfirmed decision must have an open item with the same ID.
- `open_items`: `{id: "LD-2", question, proposal?, blocking: true|false, phases: ["AP-1"], sections: ["interfaces"]}`. Scope every item to actual phases and sections. Mark dependent content with `⚠️ LD-2`; complete designs need a marker in an affected section for every open item.
- `documents`: `{id: "map-vocabulary", kind: "glossary|context|adr|diagram", title, repository?, content}`. IDs are stable lowercase slugs, not paths. Glossary/context documents need explicit repository ownership when multiple repos are involved. Cite canonical existing documents rather than copying their contents into a second authority.
- `questions`: `{id: "Q1", decision_id: "LD-1", question, status: "open|answered|deferred", depends_on?: ["Q1"], answer?, reference?}`. Answered questions need an answer and evidence reference. Preserve partial answers with their caveats and dependency IDs; dependency cycles and unknown questions are rejected.

Read this complete contract before constructing the input. When no repository is available, supply `repositories: []` explicitly; omitting the field is not an empty scope. If validation rejects a payload, retain and inspect that payload against the named field, repair it, and resubmit before overwriting the reusable parent event with `lld-ready` or another transition. A missing field does not establish that the writer rejects an allowed empty array.

The writer versions one set containing the main LLD and its supporting documents, links them together and returns actual paths. Use those paths in subsequent messages and handoffs. The state records review acceptance; a document alone must not claim it was approved. Draft updates preserve older versions. Do not create empty domain documents to satisfy a file count.

Before review, check the HLD's decisions and open questions are accounted for, field rules and failure semantics are concrete, later-phase behavior is labeled, terms are consistent, and all proposed behavior is visibly qualified. Suggested delivery transitions must not pre-empt slicing's story boundaries or implementation stages.
