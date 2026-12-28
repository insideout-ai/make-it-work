## Session evidence extension

New Epic initialization adds `evidence_version: 1` and `evidence_history: []`,
independent of refinement. Standalone architecture and older runs omit the marker.
Completed versioned runs return `next_action.commands.capture` from event/show
until a capture outcome settles. Refresh/render never run capture or pricing.

Run `node <plugin-root>/scripts/epic-evidence.mjs --root PROJECT --run RUN
[--transcript ACTUAL_JSONL]`. It reuses the shared archive/pricing/worker helpers
and writes one `miw-epic-evidence-r<revision>-<boundary>.json` receipt and
`miw-epic-cost-r<revision>-<boundary>.json` report per completion boundary.
Archives retain the shared timestamp/unique-suffix naming. Earlier snapshots
remain available, but the latest estimate is not added to earlier totals.

The internal `evidence` event takes an `outcome` bound to `runId` (creation time),
`workflow: drive-the-epic`, revision, terminal event ID and `stateHash` derived
from those identities and current artifacts. It records archive/cost progress
and outcomes in `evidence_history`, with informational audit text/reference.
It cannot grant completion or change the workflow phase, consent, artifacts or
readiness. Later evidence/publication events do not change the terminal binding;
revision and a new completion do. Malformed or stale outcomes are rejected.

Receipt statuses cover archive capturing/saved/unavailable and cost
pending/calculating/partial/unavailable/disabled. Saved paths must be run-local.
Failures and interrupted attempts remain best effort; recovered receipts are
projected without creating another ZIP or recalculating. The shared phase-cost
shape and total-reconciliation rules apply. The skill's scoped Stop hook uses
only paired real controller results from the provided runtime transcript;
unsupported runtimes use the explicit command. No global history scan is added.
