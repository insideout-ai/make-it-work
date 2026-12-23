## Optional implementation observations

The `implementation` event is reserved for `scripts/epic-implementation.mjs`.
Its `prepare`, `launch`, `claim`, `observe`, `exit`, and `cancel` operations maintain
versioned attempt history and per-slice projections. They never change preparation
phase/status, decisions, acceptance bindings, timing or evidence. Use the helper’s
validated request/run binding; do not manufacture observations in a stage event.
New and older Epic runs opt in only on explicit launch preparation.

## Shared Epic execution

New Epic runs have `implementation_execution_version: 1`. After evidence capture,
both preparation modes offer shared-checkout execution. Older saved routes are not
migrated. `implementation-intent` requires `source: user`, actual `reference`,
and `choice: shared-autopilot|skip`; skip suppresses the offer and an explicit
later request can select shared-autopilot without reopening preparation.

`batch-prepare` with `execution: shared-checkout` saves the exact checkout/start
revision/testing/local-commit preview. Its saved choice uses Run all slices in
Autopilot / Launch one slice / Not now. Legacy previews keep their original labels.
Only helpers emit `implementation-batch` / `shared-update` workspace, checkpoint
and finalization events. The controller validates scope-preserving workspace
updates and all-repository receipt coverage. Preparation phase/status, accepted
requirements and preparation evidence remain separate from execution. See
[implementation sessions](implementation.md) for approval, worker ownership,
recovery, command inventory, finalization and manual publication rules.
