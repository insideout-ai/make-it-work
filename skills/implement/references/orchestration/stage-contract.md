## Stage skills

**Output layout:** Follow [Implement output layout](../../../../docs/artifact-observability.md#implement-output-layout) for an Implement-owned run. The parent supplies saved layout and exact output paths: documents go to the returned `artifacts` directory, stage/worker evidence to `reports`, and generated previews to `previews`. Preserve folder components in returned references. Filename examples below describe logical roles; resolve manual writes in the supplied category directory. Missing layout version retains flat outputs. Standalone behavior is unchanged.

For `repo_impact_version: 1`, read [repository impact](../repository-impact.md) before any stage work. Forward its saved assessment, definition and exact state path to each stage. It controls readiness, check selection and maintenance independently from approved repository roles.

The stage skills are siblings of this skill in the plugin. Take the `Base directory for this skill:` path printed when this skill loaded, and resolve:

- `<base>/../close-the-gaps/SKILL.md`
- `<base>/../plan-the-work/SKILL.md`
- `<base>/../write-the-tests/SKILL.md` — new-run test preparation in a fresh worker
- `<base>/../execute/SKILL.md`
- `<base>/../review-the-code/SKILL.md`
- `<base>/../define-test-strategy/SKILL.md` — only for explicitly requested full onboarding; ordinary readiness uses focused mapping directly
- `<base>/../visual-code-flow/SKILL.md` — only for `visual_flow_version: 1`, and only its draw-once mode, under [the visual-flow contract](../visual-flow.md)

For the explicitly enabled initial local Autopilot refinement route only, follow [refinement-worker.md](../refinement-worker.md): the worker reads the full close-the-gaps skill; the parent does not. Otherwise, read each inline stage with the Read tool when its phase starts; for Write Tests the coordinator reads only its integration contract and the fresh worker loads the skill itself — **never** start them through the Skill tool; the existing pipeline skills retain their explicit-invocation policy; write-the-tests supports normal focused discovery and runs in its fresh worker here. Follow each skill's instructions including its `## When run by implement` section, passing the inputs that section names. That section routes to `references/implement-integration.md` for refinement, planning, and execution; read the complete linked guide before any stage action. Follow each entrypoint’s other conditional guide-loading points rather than preloading every reference.

That inline-stage rule applies only to the pipeline skills listed above. It does not waive any repository's `CLAUDE.md` skill-loading gate: load matching domain/UC skills by the method that repository requires before source exploration, edits or review. Pass that distinction explicitly to implementation, fix and review delegates. If required loading is unavailable, checkpoint the stage's blocker instead of silently substituting a later documentation read.

- Pass the exact **workflow state path**, even for an older run without a dashboard, the current autonomy, and the workflow-decision audit contract to each stage (including readiness and nested regression). The workflow state path does not authorize dashboard backfill. Inline stages share this session's autonomy-change handling; dispatched subagents do not own it.
- Pass the resolved `implement` directory and [activity checkpoint contract](../activity.md) into inline stages and nested skills. The main session owns activity writes, including the description saved before dispatching a subagent and retained while waiting for its result; delegated agents must not write workflow activity or edit HTML. Preserve the contract's legacy single-step Progress-helper exception.
- Read [references/context-discovery.md](../context-discovery.md) and pass its absolute path to every stage and implementation, fix, review or nested delegate. Apply it per repository for absent or partial go-deep context; it overrides only implement-owned assumptions that go-deep files must exist. Preserve mandatory repository loading gates.
- Pass this scope constraint to every stage and delegated agent, including nested skills: never invoke or follow `go-deep` inline during `implement`, in any autonomy mode. Defer full onboarding, repair and broad documentation audits; report the affected repo and concrete gap to the parent for Context discoveries and the completion recommendation. Ticket-scoped documentation maintenance still applies.
- Except for the explicitly enabled refinement-worker route and the fresh test-writing worker, refinement, planning, and execution run inline in this session; while the current mode is `autopilot`, pass `--autopilot` so their own decision policies replace questions while `execute` dispatches its own per-step subagents. Recompute this from the saved mode for each dispatch, including nested regression; do not reuse the invocation's original flag after a change.
- On workspace runs, pass the saved `workspace_contract` and artifact root through every stage and delegated agent under [the workspace contract](../workspace.md). It overrides standalone root detection and repo-relative artifact assumptions. Newly discovered repos require explicit scope/branch approval before edits.
- For auxiliary worker reports and evidence, assign each worker an exact absolute output path before dispatch. In marked runs use `miw-<TICKET>-<repo-id>-<task>-w<N>.md`, with a short task label such as `docs` or `test-map` and a parent-assigned worker number (not a native agent ID). Structured reports and raw logs retain their required extension with the same filename identity pattern. Legacy runs keep their saved unprefixed convention. Two workers in the same repository also get distinct numbers. Pass the path in the prompt and require the worker to return it. Choose a fresh number automatically for a new worker/attempt or an occupied name, preserving earlier evidence without asking the user. Consume the returned path instead of rebuilding a generic filename. Contract-defined stage reports, shared ledgers, state and dashboards keep their existing names and designated writer; workers contributing to a shared report return separate files for its owner to combine.
- Review runs in a fresh subagent, for an independent read of the change (see Review dispatch).
- Lightweight implementation and its fixes run in a fresh subagent with no stage skill (see Lightweight implementation).

If a required stage file is missing, stop and tell the user the exact path that could not be found. Do not improvise the stage.

The feedback retrospective's detailed contract is in `<base>/references/feedback.md`. Read it only after an eligible run has already reached its terminal state; ordinary in-progress phases do not need it.

For runs with `handoff_version: 1`, also read `<base>/references/handoffs.md` before the first stage. Each stage produces the versioned JSON result described there. Validate it and run the read-only `handoff.mjs next` helper after the stage; use its action to select the next phase or question. The Transition table below still specifies the side effects of each route and remains the compatibility path for older runs.

---


## Repeated delegate reports

For each native implementation, fix, review or refinement-worker hand-back with a saved report, call `node "<base>/scripts/delegate-report.mjs" accept --state <state-path> --agent <native-agent-id> --task <native-task-id> --report <report-path>` before consuming it. Use the native task ID (the agent ID when the host uses it as the task ID), never IDs quoted inside the report. The helper records the run, task, report path and content hash; it is bookkeeping, not proof that the report is valid.

Pass the absolute helper-returned report path as `--report` (for example, `/workspace/make-it-work/DEMO/reports/implementation.json`). Relative report arguments resolve against the directory containing the workflow state file, not the repository or current working directory; do not prepend that run directory again. Reports must remain inside the run directory, including after symlink resolution.

When `duplicate: true`, silently ignore a report whose stage transition was already checkpointed: no repeated chat completion, dispatch, transition, receipt recovery or delivery question. If processing was interrupted before its checkpoint, resume that existing stage's validation instead of losing the result. `revised: true` with `duplicate: false` requires ordinary scope, revision and stage validation; a late revision never reopens an approved package automatically. Notifications without a saved report remain subject to the existing native task-lifetime checks.
