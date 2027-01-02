# Durable step control

For a controller-enabled implement run, use `<execute-base>/scripts/step-control.mjs` as the required boundary for dispatch, fix attempts, and completion. Standalone/legacy plans retain their existing Progress behavior unless explicitly opting into this helper. Its journal is `<plan-path>.execution.json`, bound to plan content excluding Execution Status. A replan uses its new plan path; do not erase a stopped/changed journal to bypass a guardrail or retry cap.

After completing a step when the saved Inline policy requires user review, the main session must checkpoint `await-input` with `kind: step` under [the pending-input contract](../../implement/references/controller.md#pending-input-lifecycle) before pausing. The default choice IDs are `continue` and `stop`: Continue resumes the same Execute phase; Stop checkpoints Stopped. Neither changes Progress or evidence. Execution-mode/backfill/verification questions use the same lifecycle. Autopilot's documented no-pause policy still applies; do not create a new interactive wait for an automatic default.

Before dispatch, run `inspect --plan <plan> --ledger <verification-path> --ticket <ticket> --plan-version <n>`. It returns the next eligible step, verified completion count, saved `diagnoses` keyed by attempt ID, any recorded `active_steps`/`active_dispatch`/`started_at`, and checks evidence for already-complete steps. A recorded start is not proof that an agent process is still alive: on resume reconcile the existing agent/result before redispatch. Reusing the start event repairs a checkpoint; it never authorizes launching a duplicate agent. Dependency references and consecutive numbering are validated. For concurrent fix rounds call the exported `executionControl` inspect with `parallel: true` (or place `{ "action": "inspect", "parallel": true }` in an event input). Only mutually marked, contiguous, dependency-ready steps with disjoint declared files form a batch; semantic independence remains a planning obligation.

For mutations run `step-control.mjs apply --plan <plan> --input <event.json> --ledger <verification-path> --ticket <ticket> --plan-version <n> [--dashboard-state <state>]`:

Run each `start` or `complete` checkpoint in its own tool call with explicit arguments (or a real argument array), retaining its original output and exit status. Do not pack flags into a shell scalar or append verification/dispatch with `;` or a success-printing wrapper: a failed checkpoint must not be followed by step work. After a failed start, repair/retry that same event and await success before running the step's Verify, even if the intended work is read-only. After a failed completion, resolve the error before starting the next step. This preserves the existing checkpoint boundary; it adds no extra inspect or gate.

- Immediately before launching a step's agent or starting its Inline work: `{ "action": "start", "id": "step-4-dispatch-1", "steps": [4] }`. A real parallel batch records all member numbers in one start event before launching any member. Supply the existing dashboard state path when participating. The helper validates eligibility, records the active step/batch and its start time, and refreshes the HTML with the plan titles and verified count before returning. For timing-enabled runs, a single implementation step is categorized as coding (including checks embedded in that step); mixed parallel batches remain unclassified. Separately checkpointed regression runs use tests/verification. Starting does not change Progress, verification evidence or fix-attempt counts. A failed command blocks dispatch. Retry the identical event ID to recover the checkpoint; do not create a second start while work is already active. Earlier journals without start metadata remain readable; adopt an already-running unfinished step only after reconciling its actual agent state, without repeating its work.
- Before each code-fix attempt to make a failing check pass: `{ "action": "begin-attempt", "id": "step-1-fix-1", "step": 1, "diagnosis": { "failure": "Expected one result; received two", "evidence": "Scoped test output and src/results.js:42", "cause": "The fallback appends an already selected result", "next_change": "Use the fallback only when selection is empty", "expected_result": "The duplicate case returns one result; empty selection still uses the fallback" } }`. Reuse the ID only when retrying the same checkpoint call; a new actual fix uses a new ID. For a member of an eligible concurrent batch add `parallel: true`. Count implementation attempts, not every test invocation or initial baseline check. A sixth attempt is refused across invocations. Every new corrective attempt requires those nonempty, single-line diagnosis fields; after an earlier attempt on the same step, also supply `prior_result` explaining what the previous outcome taught you and why this correction is justified. Unknown causes call for read-only diagnostic probes before another correction, without consuming attempts. Diagnoses are persisted before an idempotent audit result is written to the supplied workflow state (even without an HTML dashboard), or an automatically discovered active dashboard state. A failed audit/render checkpoint blocks the correction: replay the same ID to recover, without incrementing the count or changing its saved diagnosis. Older journals remain readable; their historical attempts need no invented diagnosis, but new attempts do. Resolving a stop archives diagnoses with the old budget.
- On guardrail or exhaustion: `{ "action": "stop", "reason": "guardrail", "detail": "<the actual discrepancy requiring user guidance>" }` or `retry-limit`. Persist this before returning the fixed stop report. A stopped journal permits no later dispatch or completion. The helper records a stable stop ID, captured timestamp and active step/batch. Repeating the same stop checkpoint retains its identity and timestamp.
- On terminal agent/tool failure after a recorded start: `{ "action": "stop", "reason": "execution-failed", "detail": "<concise observed failure>" }`, then return the existing `EXECUTE_STOPPED` outcome with the actual error. Ordinary failed checks being retried are not terminal stops. Stop checkpoints clear the running display and update activity without claiming completion. The parent still checkpoints the workflow's Stopped state; do not invent verification evidence or a new handoff outcome.
- A fresh invocation after explicit user guidance may use `{ "action": "resolve-stop", "source": "user", "via": "chat", "reason": "<actual guidance>" }`. It retains stop/attempt history and starts a new attempt budget; edited unfinished steps may be rebound only if already-complete steps are unchanged. Autonomy/defaults never resolve a correctness stop. A replan instead uses its new plan-version path.

Stop resolution retains the original detail, affected steps, stop/resolution
timestamps and actual user source/channel alongside the attempts and diagnoses.
Older history remains readable; missing historical metadata stays unavailable,
not reconstructed from current context. With a supplied workflow state (or a
matching active dashboard), guardrail stop/resolution records also become
idempotent result notes in its Audit log. They preserve the parent's status and
Progress and never authorize continuation themselves. Supply `--dashboard-state`
on `inspect` as well as mutations when participating in implement, especially
while the parent is Stopped. Inspect/start repairs a journaled audit checkpoint
before further dispatch; after a resolution checkpoint failure, inspect the
saved journal rather than resolving an already-resolved stop again. Existing
HTML is refreshed but a missing legacy dashboard is never created.
- After actual Verify and named checks pass, use the completion example below. Checks use the existing [verification schema](../../implement/references/verification.md) (`type`, `subject`, `command`, `result`, `note`). Supply every member together for a real batch, only after all returned. One failed member means do not call completion; leave ledger and Progress unchanged and record the stop. Participating controller runs require the exact started step/batch. The helper validates/persists evidence, clears the running state, then calls plan-status to advance Progress and refresh the dashboard with the verified count and readiness for the next step/gate. Subagents write their actual checks to their evidence file, as the next section describes; the orchestrator alone runs this completion command. Do not also write the ledger or call complete-step/complete-batch directly.

### Worker evidence and coordinator completion

Before dispatch, reserve an evidence file for each controller-enabled step worker. Use [Planned execution](../../../docs/planned-execution.md#execution) for a Planned run or [dispatch](dispatch.md) for the other routes. Include its path, this evidence contract and the applicable verification-schema requirements in the worker's prompt. When its Verify and named checks pass, the worker writes its completion payload, in the shape below, to that file. It hands back a short summary, not the checks: files changed, any deviation from the step, every check that failed or did not run with the reason, raw-result references, and the evidence file's path. Aim for 3,000 characters; never drop material information to reach it. Workers never write the shared verification ledger or Progress, including for a single step. The coordinator alone records completion through this helper.

Pass the worker's file to `--input` as written. Do not copy its checks into chat or type them into a new file. Read it only when the helper rejects it, when resuming without the worker's hand-back, or when the summary gives a reason to doubt a recorded pass. A correction goes in a separate payload file; the worker's file stays as written. A missing or empty file is not evidence: have the same worker write it. For a real batch, combine the members' files into one separate payload with a command, in the order the batch was started, without printing them:

```bash
node -e 'const fs=require("fs");const [out,...files]=process.argv.slice(1);fs.writeFileSync(out,JSON.stringify({action:"complete",steps:files.flatMap(f=>JSON.parse(fs.readFileSync(f,"utf8")).steps)}))' <batch-payload.json> <member-file>...
```

For an actually executed, passing automated check, the completion payload has this shape (replace every example value with retained observations):

```json
{
  "action": "complete",
  "steps": [{
    "number": 1,
    "checks": [{
      "type": "automated",
      "subject": "Price calculation returns the expected total",
      "command": "node --test test/price.test.js",
      "result": "pass",
      "note": "Named assertion passed; raw result retained in the worker's raw log"
    }]
  }]
}
```

`compile` and `unit` describe command purposes. Executed compiler and test commands use `automated`. For clause evidence, use the exact planned scenario or Planned Observation as `subject` and record the actual clause assertions. Use `note` for the command's purpose. Compilation success alone provides compilation evidence. Keep the existing `manual`, `exempt` and separately authorized `skipped` rules.

Run the completion command directly, preserving its full output and exit status; do not pipe/project it or treat a downstream command's success as completion. Inspect that result before dependent dispatch. On a schema rejection, repair only the representation supported by retained observations and retry completion in this same active step/batch. Do not repeat implementation, redispatch its worker or consume a code-fix attempt merely to correct JSON. Never blindly convert types or turn a failed, unavailable or unrun check into pass; use the existing correction/blocker route for actual verification failures. If the failure cannot be resolved from retained evidence, report the concrete blocker. This does not add a mandatory second inspect or change saved evidence automatically.

Repeat an identical completion event after a dashboard failure; its receipt validates saved evidence and recovers without duplicate Progress. Any command failure prevents the next dispatch. Changed plan content requires resolving/replanning through implement; the helper never guesses which prior evidence remains valid. Manual observations and semantic test adequacy are not proved by a JSON validator.

An append-only fix amendment retains prior step evidence but clears the old completion gate. The amended plan must run its gate again before a terminal passing handoff. New AC traceability rows begin unverified; a change to prior traceability is a reassessment blocker.

## Explicit waiver of unavailable supplemental manual verification

Only after implement's `waive-manual-verification` controller event succeeds, apply `{ "action": "waive-manual" }` with the same plan, ledger, ticket/version and `--dashboard-state`. The helper reads the saved authorization; an event's assertion of user consent is insufficient. It permits only the final `Verify manual scenarios` step after the implementation evidence is recorded. It archives an unavailable-verification execution stop, records each named check as `type: skipped`, `result: skipped` with the actual user authorization, and advances Progress without editing the plan's requirements. Replaying the action recovers the checkpoint idempotently.

Skipped checks never satisfy an acceptance assertion and cannot establish `VERIFIED_MANUALLY`. The helper refuses stale authorization, correctness stops and failed gates. Do not dispatch a subagent for this record-only operation. After it succeeds, run the configured automated completion gate and normal handoff; report the manual scenarios as not performed and their acceptance clauses as unverified. All-manual policies retain their required verification gate.
