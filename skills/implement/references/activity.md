# Activity checkpoints during implementation

Write activity and result messages using the shared [audit-log writing standard](../../../docs/audit-log-writing.md). Keep long explanations in existing reports and retain material limitations in the entry. This governs prose; the exact-narration and evidence-checkpoint contracts below still apply.

This contract applies to the main `implement` session, its inline stages (including testing readiness and nested regression), and work it delegates. Standalone skills do not create workflow state or dashboards for activity reporting.

## Before work

The caller supplies the exact workflow state path and the resolved `implement` skill directory. Check whether the run already has its sibling `<TICKET>-status.html`; an older run without a dashboard does not participate, and must never receive one just for activity reporting.

For a participating run, before each substantial chunk of investigation, drafting, setup, implementation or verification, say one high-level sentence in chat, then save that exact sentence before starting the chunk:

```sh
node "<implement-base>/scripts/dashboard-checkpoint.mjs" activity --state "<exact-state-path>" --activity "<exact narrated sentence>"
```

For new timing-enabled runs, add `--category "coding"`, `--category "tests/verification"`, `--category "investigation/setup"`, or `--category "unclassified"` to this same checkpoint according to the upcoming chunk. Mixed parallel batches stay unclassified; a declared single implementation chunk is coding, including its embedded checks. Do not guess categories from the sentence. See [category timing](../../../docs/artifact-observability.md#post-coding-time-breakdown).

Use one update per meaningful work chunk, not per tool call. This applies after entering an inline stage and when entering a nested skill; reading another skill does not suspend activity reporting. If the checkpoint fails, correct the reported problem before starting dependent work. Do not hand-edit the generated HTML.

In new TDD Plan/fix-plan stages, the hook allows a one-second transcript-flush
budget for an otherwise-valid activity call whose literal chat sentence is not
yet persisted. It rereads local transcript/state about every 100 ms; this adds
no model call, repeated narration, tool invocation or workflow checkpoint.
Continue only when the activity checkpoint succeeds. If the call is denied for
missing chat but you already sent the exact activity sentence during this planning
cycle, do not repeat it: finish the response without tools, then retry the unchanged
checkpoint on automatic continuation without asking the user. If the sentence is
missing or different, send the exact sentence in assistant chat before retrying.
The retry must succeed before dependent work continues. This recovery may avoid
duplicate narration; it does not eliminate transcript-visibility delays. Piped/combined
commands, invalid boundaries and skipped prerequisites are denied directly.
Exact wording, current-cycle timestamps and rejection of tool/thinking/child
messages remain required. Runs without the TDD test-writing marker and other
stages keep their existing paths.

The helper saves `current_activity`, its host-clock `current_activity_updated_at`, and a same-phase **Activity** audit entry together, then regenerates the dashboard. Each meaningful work chunk remains in the audit after the current activity changes or clears. An identical retry while that activity is current does not append another row or advance its timestamp. A render failure retains the saved history; repair the cause and retry the same checkpoint to refresh the dashboard. Ordinary renders, decisions and time spent waiting must not advance this timestamp. A legacy description without a timestamp displays `Last updated: unavailable`; a phase without a description shows an explicit fallback. Neither fallback asserts work that has not been reported.

Describe the upcoming work as activity. Record completed outcomes through their evidence-producing scripts or the existing phase transition, rather than treating an activity sentence as proof of completion. For example, checkpoint "Running the completion gate" before execution; the regression runner records its actual PASS, FAIL or NO RESULT afterward. Keep meaningful narration in these checkpoints, including contract reads before a substantial operation, verification-ledger work, and final context sync/package preparation. Do not log every tool call or add a second manual audit write for the sentence.

## Results and audit ownership

For delegated report/log outputs, reserve each worker's destination before dispatch with `node "<implement-base>/../../scripts/artifact-output.mjs" allocate --root <artifact-root> --directory <run-relative-to-artifact-root>/<returned-reports-directory> --name worker-evidence.json` (or `.txt` for raw logs). Pass the returned absolute `file`; the script reserves it exclusively, so parallel workers cannot pick the same name. Retain that path for the same worker's continuation. Empty reservations are not evidence. This does not change ownership of canonical reports, workflow state or activity checkpoints.

The same audit timeline holds **Activity**, **Result**, and existing **Decision** entries. Typed activity/result notes are informational: they never change workflow status, approvals, counters, fingerprints, or resume classification. Clearing activity does not erase its history or add a completion claim. Only the main session writes activity; existing execution checkpoints retain their ownership below.

Evidence-producing scripts call `checkpointResult` after success, with a stable occurrence/artifact ID, concise outcome, and evidence reference. Regression records its observed aggregate (including FAIL and NO RESULT); the verification CLI records only a successfully validated ledger and its actual gate/AC coverage; the final-package builder records only after writing the package. These results do not replace the ledger, package, or controller's readiness checks. Repeating the same result ID/content repairs rendering without another row; changed content needs a new occurrence ID. A failed audit/render follows the producing script's contract. The verification CLI can return a validated result with `checkpoint.status: "pending"`: disclose that informational reporting failure and use its reporting-only retry from [verification.md](verification.md), without adding a workflow gate. Other checkpoint failures retain their existing recovery requirements for dependent work. Do not rerun tests just to repair the dashboard.

Use the existing transition row for review outcomes and final-sync completion; include the changed context paths there as usual. Do not append a duplicate Result for an outcome already recorded by that transition. Result checkpoints refresh an existing dashboard but do not create one for a legacy run. Follow the regression and verification contracts for their workflow-state arguments; standalone checks remain read-only unless explicitly supplied that workflow context.

## Delegated work

Only the main session initiates activity changes. Before dispatching a subagent or independent batch, checkpoint a short sentence identifying the delegated assignment, its meaningful scope and expected output. Await the checkpoint's successful result in a separate tool call before dispatch; never batch it with the dispatch. Refinement dispatch hooks require an active run, no blocking input and a saved current activity. A rejected checkpoint requires repair, not a claim that only the activity note was affected. Derive the sentence from the actual dispatch; do not repeat investigation just to describe it. A phase name or "reviewing the change" alone is insufficient. For example: "A background reviewer will check authorization handling and regression coverage across the approved changes; awaiting findings." This describes the assignment, not proof that the worker has started or inspected those areas.

For parallel work, name each outstanding assignment in the same activity sentence: "Background workers will check API authorization and UI error handling respectively; awaiting both reports." If the parent continues other work, include it alongside the outstanding assignments: "Drafting the implementation plan; awaiting the background worker's payment-test baseline report." Use task or repository names to distinguish workers, rather than internal runtime IDs. When one result arrives, describe the actual next work and retain only outstanding assignments in the waiting description; retain any material failure or limitation through the existing result/transition reporting.

Execution has a deterministic exception to the exact-sentence rule: its required step-control start/completion/stop checkpoints generate activity from the plan's actual step titles and verified count. Use those checkpoints before each dispatch rather than keeping a generic phase-start sentence; do not add a duplicate manual activity write for the same event.

Tell the subagent not to write workflow activity or edit the dashboard HTML. A legacy single-step Execute subagent may invoke its required Progress helper, which also generates the standardized verified-completion activity; controller-run subagents return evidence and the parent owns these checkpoints. Keep the assignment and last observed state visible while awaiting its result; waiting for an agent is work within the current phase, not a user-input pause. This includes testing-readiness and planning delegates in Plan. With runtime proof that a current-phase child is still running, yield and let its completion notification resume the session; do not use shell sleeps or repeated polling to keep the turn open. Report intermediate progress only when the worker actually reports a meaningful milestone through an existing supported route; do not add progress requests, polling or worker write permissions. Without such evidence, awaiting a result remains the known state and intermediate progress is unknown. Never invent percentages, heartbeat updates or completion claims from elapsed time. Idempotent dispatch retries and ordinary HTML refreshes do not reset the Last updated timestamp. After a result, failure or confirmed interruption, follow the existing stage gates and stop/resume rules; checkpoint the actual next activity before continuing, or use the existing phase/stop transition without a duplicate activity write. On resume, reconcile actual runtime/result evidence before describing the assignment as running; an old activity sentence alone proves no live worker.

**New work goes to a new worker.** A worker that has handed back its result is finished. When later work arrives for the same artifact (a new plan version, a revision after changed requirements, a correction round), dispatch a fresh worker that reads the saved artifact and the change request; do not message the earlier worker to continue. A returned worker still carries its whole investigation: waking it after a wait reloads all of it for every further step, and a worker kept alive across versions can outgrow its context window and be lost. Continue the same worker only while it is still running its current assignment, or where a stage contract defines that continuation (a refinement worker's request/reply and revise steps, a step worker's own corrective attempts).

## Boundaries

Phase changes and Paused, Stopped or Complete checkpoints clear the activity and its timestamp to `none`. Controller runs do this through `workflow.mjs`; legacy runs clear both fields when present in their existing checkpoint procedure. The next work chunk reports fresh activity for the new phase. Do not carry a completed phase's description forward or treat an old timestamp as proof of a failure. The dashboard labels it `Last updated`, not a heartbeat or a promise that work is still running.

Feedback collection after a terminal checkpoint uses stable informational Activity/Result notes without setting `current_activity` or reopening the workflow. The feedback command owns the collection note; verified finalization owns the outcome note. The dashboard shows this activity under Finalizing and keeps the terminal implementation fields unchanged.

## Background command waits

For a native background Bash command or finite Monitor watch launched in the current stage, keep the current activity and yield after the initial announcement. Successful runtime task IDs establish the wait; a shell PID, `&`, or prose claim does not. Do not poll or repeat waiting messages. Resume on the runtime event, inspect the actual result, and reconcile all required results before completing readiness. A monitor event is not itself proof that tests passed. On monitor expiry, reassess the task and its output under the existing stage rules; never infer success. Tasks that end with the response and persistent watches do not qualify.

Older single-shot headless Claude Code hosts (before the tested 2.1.311 runtime) require a finite Monitor wake-up source for a Bash-only wait. If the hook requests this fallback, watch the existing task/output without rerunning tests. Prefer running the baseline through Monitor directly in those hosts. This restriction does not apply to interactive sessions.
