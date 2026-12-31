## Phases

Each phase reads its stage skill (see Stage skills), passes the inputs that skill's `## When run by implement` section names, and reads the stage's return report. A `handoff_version: 1` run routes through the validated handoff helper below; an older run follows the Transition table directly.

**Version 1 handoff routing:** pass `handoff_version: 1`, the current `plan_version`, and (for Review) `review_cycle` to every stage invocation. After `close-the-gaps`, `plan-the-work` (including amend mode), `write-the-tests` (via its coordinator-validated worker result), `execute`, or `review-the-code` completes, read the new JSON handoff path from its return report. Validate the handoff with `<base>/scripts/handoff.mjs validate`, then call `handoff.mjs next` with the current state. Follow `<base>/references/handoffs.md` for options and follow-up calls. Never route from the prose outcome line alone in such a run. If validation or routing fails, checkpoint `Stopped` with the exact error and leave the current phase in place; on Resume, repair or rerun that phase and produce a new handoff. An absent handoff is an error, never a reason to fall back to prose. Do not increment a loop counter or advance a phase until the helper returns a valid route. The helper does not write the state or dashboard; this skill still performs the ordinary Checkpoint rule and all existing route side effects. Approval gates and decisions outside a completed stage continue under their existing instructions.

### Close the gaps

For explicitly supplied multiple requirement sources, follow
[the source contract](../../../../docs/requirement-sources.md). Pass the full
original request, resolved source list and retained decisions to inline refinement
or its worker. Check the returned spec/draft retains the material source
requirements before accepting it. A conflicting user requirement is not an
Autopilot default merely because its implementation was proposed by the agent.

**Opt-in worker exception:** when `refinement_worker_version: 1` is eligible under [refinement-worker.md](../refinement-worker.md), follow that parent dispatch/acceptance route instead of the inline call below. Keep all risk assessment, routing and publication steps here in the parent. Otherwise retain the inline route.

For inline refinement, carry forward the research question and candidate paths
identified during Context Check. In [Phase 3](../../../close-the-gaps/SKILL.md#phase-3--targeted-code-exploration), dispatch the bounded survey agent before any parent source-body reads for that survey. Use its findings to inform product questions or Autopilot decisions and keep spec authorship in the parent. If a narrow lookup grows, dispatch the remaining survey before reading any more source bodies.

Before dispatch, resolve **Choose refinement destination** from the saved state or explicit instruction; if missing, recover a recorded choice or ask now under Step-by-step/Interactive instead of silently assuming live questions. Follow `close-the-gaps` inline with the ticket, autonomy, exact state path, and — when redoing the phase — the user's redo notes. Under `autopilot`, append `--autopilot` to the stage invocation. A saved `slack-draft` destination appends `--slack`; `slack-send` appends `--slack-send`. Persisted explicit choices also apply under Autopilot; autonomy alone never authorizes sending. If this run already has a pending questions file from a prior delivery attempt, resume it through Phase 5C instead of exporting or sending again. A redo that would send a new message requires a new explicit send instruction.

**Questions prepared for the PM** — when the stage reports `Questions sent: <path>` (a version 1 run: a validated `QUESTIONS_SENT` handoff, which the helper routes to `pause`), checkpoint `status: Paused` with `pause_reason: Slack refinement pending`, keep `phase: close-the-gaps`, and log a same-phase row `Decision: Refinement questions prepared for the Product Manager; delivery <draft|sent|unknown|offline>; questions file <path>`. Take the actual delivery from the questions file's Slack metadata and the stage's `Slack delivery:` line, never from the compatibility outcome name. Regenerate the dashboard. For `draft`, tell the user to review and send the Slack draft; for `sent`, show the message link when available and say it is waiting for replies; for `unknown`, report delivery as unconfirmed without retrying; for `offline`, explain how to forward the questions file manually. Then tell the user to run `implement` again once the PM has replied. Older reports without delivery metadata retain draft-only behavior. No spec exists yet, so nothing is published.

**Resuming a Slack pause** — when Resume finds `pause_reason: Slack refinement pending`, take the questions path from the newest gaps handoff (an older run: from that decision row), set `status: In Progress`, and follow `close-the-gaps` inline with that path instead of the ticket, so it runs as an injection (its Phase 5C). If the stage stops again to keep waiting, re-checkpoint the same pause without a new decision row. Its spec result then routes exactly as below. For a version 1 run, record `spec` and `context_updated` from the validated handoff and route its `tbd_items` through the helper. For an older run, use the report's `Spec:`, `Context updated:`, and `TBD items:` lines and the draft-readiness rule below. In either case record `spec_hash` from the actual spec file.

**Draft with unresolved requirements:** read the spec and route any `SPEC_SAVED` with `tbd_items > 0` immediately, before risk assessment. The helper returns `pause` with `pause_reason: Refinement decisions pending`. Save the spec path/hash and context updates, keep `phase: close-the-gaps`, clear activity, refresh the dashboard and present the linked draft with its remaining decisions. Do not ask another generic accept-TBDs, approval or implementation question. This applies in every mode, including Autopilot, and to legacy/manual runs: saving a draft is not authorization to build.

**Resume a draft:** after normal resume checks, read the saved draft and its recorded answers/questions/dependencies, then resume close-the-gaps with that path and the user's new answers. Preserve resolved answers; ask only unresolved or newly applicable questions. Merely resuming or approving a draft does not clear its TBDs. A still-incomplete new handoff pauses again without downstream work. A completed spec must record the actual answers, authorized defaults or explicitly accepted reduced scope; then produce a newer gaps handoff with zero in-scope TBDs. Do not automatically publish the draft. If an older saved run already advanced with known blocking TBDs, return it to refinement before dispatching more work; use the existing requirements-conflict route when an accepted spec/downstream work must be revised, preserving artifacts and decisions.

In an adaptive run, only a validated `SPEC_SAVED` with zero in-scope TBDs goes through Risk assessment before `handoff.mjs next`.

Once the spec has passed the normal acceptance route, publish it through the publication reference: Step-by-step waits for Spec approval; Interactive/Autopilot use the validated completion route, except that revisions after a requirements conflict require explicit Spec approval in every mode. Rejected drafts and unresolved hard-stop outputs do not publish.

### Risk assessment

Read [stage-event payloads](../controller-stage-events.md) before mode selection or escalation.

Runs with `adaptive_version: 1` (every new run) choose a run mode here. Older runs never assess risk and keep the TDD workflow; every mode, Lightweight, and escalation rule in this skill applies only to adaptive runs.

After close-the-gaps saves the spec, judge the ticket's risk yourself — judgment, no rubric — from the accepted spec and what refinement already learned about the code: scope, dependencies, architectural impact, security, and uncertainty. Do not start a new investigation. **Low** → `mode: lightweight`; **Medium** or **High** → `mode: planned`. TDD is selected only by an explicit user request. Write `risk`, `mode`, `mode_source: assessed`, and a one-line `risk_rationale` naming the factors that drove the level.

A mode the user forced (`--mode` or an explicit chat request) wins: set it with `mode_source: user`, still record the assessed `risk`, and note the override and any disagreement in `risk_rationale` (e.g. `…; user forced tdd, assessed low`).

**Planned/TDD spec quality:** after selecting Planned or TDD and before accepting/routing the completed
refinement handoff or publishing, invoke refinement's [integrated spec review](../../../close-the-gaps/SKILL.md#integrated-spec-review)
with the current draft and relevant context. Keep phase ownership in refinement.
If corrections change risk-relevant scope, reassess
risk. Replace an outdated draft handoff with the current result before routing.
Lightweight skips this review. At Spec approval, resolve **Switch to TDD and review**
through the saved `switch-to-tdd` choice. The controller consumes the old approval,
records the user-selected mode and returns to active `close-the-gaps` with a
`spec-quality-review` next action. Review the saved candidate, preserving existing
review records and attempt limits; do not restart refinement from the ticket.
Narrate and await a successful activity checkpoint in a separate tool call before
dispatching the reviewer. A pending or failed checkpoint prevents dispatch.
Resolve new product questions through the normal saved pending-input lifecycle.
After CLEAN, return a fresh gaps handoff for explicit Spec approval, even if the
spec is unchanged or autonomy changed during review. Do not publish or plan before
that approval. For reused specs or later Lightweight-to-TDD escalation, run it
before TDD planning unless a retained record covers unchanged relevant inputs.
Accepted-spec changes follow existing spec-conflict/reapproval rules.

For a fresh Interactive selection with Autopilot queued, keep refinement active through risk assessment and spec review. If the selected route is TDD and testing scope is unresolved, ask and save its explicit answer now, before routing the gaps handoff applies the queue. Planned and Lightweight skip this question. Reuse a saved explicit testing instruction.

Log the result as a decision row (topic `Implementation mode`, per the workflow-decision audit), refresh the dashboard, then call `handoff.mjs next`. Step-by-step shows it at Spec approval; Interactive and Autopilot apply it without asking. On controller runs, the controller's `mode` event writes these fields and the row; apply it before the refinement handoff (or a reused spec's `context-ready`). Escalation and Lightweight fix rounds likewise use its events, never hand edits.

In Autopilot, also append this assessed mode to the initialized `implement` decision log using `kind: checkpoint` and `site: implementation-mode`. This records a policy assessment, so omit `question`, `options`, and `multiSelect`; those fields are allowed only for `askUserQuestion` entries. Use the actual selected mode and rationale, including any user override. For example:

```json
{"phase":"Risk assessment","site":"implementation-mode","kind":"checkpoint","chosen":"lightweight","rationale":"Assessed low risk: a display-only addition to an existing hover card, with no backend or billing changes."}
```

Pass the entry to the shared writer in its own tool call with the run's existing root and ticket, following `docs/autopilot-log-schema.md`. This log append is separate from the controller's state/Audit update; it does not replace or replay that update.

### Resolve Planned or TDD entry

For Planned, follow [Planned execution](../../../../docs/planned-execution.md).
Skip the TDD entry below: no testing-scope answer, readiness/setup or preparation
is required. The [pause before planning](#pause-before-planning) applies to Planned
and TDD alike. Inherited Epic automatic testing defaults apply only to TDD;
preserve actual user instructions.

### Resolve TDD testing scope

Read [TDD controller procedures](../controller-testing.md) before scope resolution or readiness.

After TDD selection, before readiness/planning or test commands, follow
[testing scope](../../../../docs/testing-scope.md). Record the user's choice with
the controller `testing-scope` event (or pending-input continuation). Autopilot
records progression only unless regression was explicitly requested. Repeat this
entry check for Lightweight-to-TDD escalation, without re-asking a saved choice.

### Spec approval (Step-by-step; every mode after a requirements conflict)

Show the spec path and, in an adaptive run, the assessed risk, mode, and rationale.
Present the exact question, labels and descriptions from the controller's saved
pending request; do not add options to the displayed question. Its choices are
**Approve** / **Switch to TDD and review** (Lightweight or Planned) or **Approve with Lightweight**
(TDD) / **Request changes** (with notes) / **Stop**. Non-adaptive runs have no mode
choice. Resolve the actual saved choice with `resolve-input`; do not issue a
separate `mode` event while approval is pending. Switching to TDD is not approval:
follow the review route above. **Approve with Lightweight** records the user mode
and accepts the spec atomically under the existing downgrade restrictions.
The user may edit the spec before approval; invalidate affected review coverage,
complete the required review again within its existing allowance and refresh the
request before acceptance. Record the current `spec_hash` at approval.

On actual approval, publish that exact accepted version if authorized, before advancing — to `lightweight` or `plan` by `mode` (an older run: Plan). A publication error leaves the artifact local and does not invalidate spec approval.

At the first transition from spec acceptance into `lightweight` or `plan`, follow
[Initial Jira Complexity](../ticket-publication.md#initial-jira-complexity) at the same checkpoint as spec publication, before any readiness, compaction or stage dispatch. This also applies when the validated handoff accepts a spec without a user approval step. Use the accepted spec and the context already gathered for risk assessment to estimate the scope of the implementation.

### Pause before planning

The controller result that moves the run to `plan` says whether the compaction pause is due (`next_action.type: compaction`). When it is, follow [compaction](../compaction.md) now: apply the checkpoint, show its command and wait, before loading the planning guide or starting any planning work. This holds for Interactive with Autopilot queued; it is the last wait before the run continues unattended. Lightweight runs and runs that started as Autopilot have no pause. A saved run with `compaction_version: 1` keeps [its offer before Write Tests](../compaction-legacy.md).

