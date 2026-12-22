Pass [compilation evidence and branch provenance](../compilation-evidence.md) through Execute to step executors when reporting existing checks. This clarifies evidence and qualifications only; it adds no gate or unrelated fix work.

Pass [documentation ownership](documentation-maintenance.md#ownership-and-preparation-boundary)
to Execute and its step/fix workers. Planned documentation edits stay within the
approved plan and worker permissions. Return other affected-documentation
obligations in existing discoveries/reports; the parent completes them during
Review preparation before freezing the target. Do not invent extra Execute steps
or defer known updates to Final Sync.

Planned edits to impact-evidence files can require the bounded `refresh-evidence` procedure in repository-impact.md after a durable step checkpoint. Do not restore older file bytes to satisfy freshness. A correctness-stop handoff remains recordable while evidence is stale; use its normal stop/replan route, then reassess there. Stale evidence still blocks successful dependent work.
