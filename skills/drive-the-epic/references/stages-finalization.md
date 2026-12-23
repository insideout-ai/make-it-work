## Session evidence and preparation cost

For `evidence_version: 1`, read [session evidence](session-evidence.md) after final preparation completes. Run the returned capture command (or reuse the Stop hook outcome), link the local ZIP and partial cost details, and invite optional comments once outside Autopilot. This deterministic, non-blocking step precedes the optional backlog-publication offer. Do not start a retrospective or share raw data automatically.

## Optional Jira publication

Only after all local deliverables are saved, interactive runs may offer optional publication if a usable Jira connector exists. Read [references/publication.md](publication.md) then. Retain source references separately from the publication destination. Reading a ticket grants no write permission. This orchestration owns the one combined offer; nested stages must not issue duplicate offers. Autopilot skips creation, updates, links, and comments, even if publication is requested alongside `--autopilot`; report that instruction as unapplied under this run's local-only policy.

## Optional implementation launch and tracking

After the preparation summary and existing evidence/publication steps, new runs
with `implementation_execution_version: 1` offer optional shared-checkout implementation after either preparation mode; older Interactive runs offer optional implementation launch using [implementation sessions](implementation.md).
Use its concrete shared-checkout preview and one choice: Run all slices in Autopilot / Launch one slice / Not now. After batch approval, execute the returned coordinator command through this session's command tool and monitor the same process through completion or a saved blocker. Autopilot batches always run here; do not open another terminal, offer a terminal picker or ask the user to paste a command. Single-slice launch stays unchanged. The exact approval covers repository setup and local checkpoint commits; publication stays separate. Legacy separate-worktree previews retain Run eligible slices in Autopilot. Not now keeps preparation complete.
For new runs with `implementation_handoff_version: 1`, follow the controller's
`offer-implementation` action after evidence capture. Save the preview's question
with `scope: post-preparation` and `site: implementation-batch-choice`, then present it.
The Stop guard holds an omitted offer while keeping preparation Complete; a
generic closing invitation or manual Implement command does not satisfy it.
Record a concrete external blocker with `implementation-handoff-blocked` and its
evidence reference when the offer cannot be prepared. Missing scope uses a saved
question instead. Existing saved runs retain their previous behavior.
Explicit requests on completed runs use the same contract after reconciliation.
Preparation Autopilot never supplies implementation consent. New runs offer the choice after preparation; older saved Autopilot routes keep their no-offer behavior. Save an already supplied implementation request or explicit opt-out through `implementation-intent` (`source: user`, `choice: shared-autopilot|skip`, actual `reference`) as soon as it is known; do not re-ask mode or offer execution after an explicit opt-out. Read the implementation reference before preparing checkout setup. Never infer an opt-out or approval from silence.
