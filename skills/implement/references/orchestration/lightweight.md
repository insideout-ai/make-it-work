**New-run mode override:** Follow [the Implement test-map policy](../../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

### Lightweight implementation

Follow [implementation checks and preparation](../../../../docs/execution-efficiency.md)
and pass it to initial and fix workers. Preserve worker choice of supplemental
checks; do not add blanket checks in the dispatch prompt. Keep focused logic
tests, required project/user checks, evidence inspection and handoff validation.

Phase `lightweight`, legal only with `mode: lightweight`. There is no plan, testing readiness, test-first step, or regression gate; the plan fields keep their defaults (`plan: none`, `plan_hash: none`, `plan_version: 1`, `execution: not-started`, `gate: none`, `execute_report: none`, `testing_readiness: none`). The Lightweight worker runs applicable checks before handoff. Independent review assesses the recorded evidence.

For an opted-in project check on initial and fix dispatches, pass the trusted base, approved checker and authorized test paths to the implementation worker. Check changed test fixtures and selectors before running checks, then recheck after edits and before returning. Keep unrelated changes and product decisions on their existing review routes. This adds no TDD plan, receipt, permissions or approval.

**Route before dispatch, including Resume:** when `fix_cycle > 0`, use **Lightweight fix** below before any corrective edit or agent launch. Recover its saved diagnosis checkpoint first; do not restart initial implementation or patch source in the parent session. Both initial implementation and fixes require a fresh implementation subagent.

**Resolve the report before dispatch:** for a new report, use the saved run's
[output layout](../../../../docs/artifact-observability.md#implement-output-layout)
and resolve the ticket-qualified logical filename in its returned reports directory:

```sh
node "<base>/../../scripts/artifact-output.mjs" resolve --root "<artifact-root>" --directory "<run-relative-to-artifact-root>/<returned-reports-directory>" --name "<TICKET>-lightweight.md"
```

Pass the returned absolute `file` to the worker unchanged. Retain its returned
`relative` value for `implementation_report` and the implement handoff's
`artifacts.report`; both are relative to the artifact root, not the product
worktree. For a saved flat-layout run without `artifact_layout_version`, resolve
in the saved run directory instead. On Resume or a fix, reuse an existing saved
report path in its existing location and naming convention.

Before initial or fix dispatch, narrate the implementation work and checkpoint that exact sentence with category `coding`:

```sh
node "<base>/scripts/dashboard-checkpoint.mjs" activity --state "<exact-state-path>" --activity "<exact narrated implementation sentence>" --category coding
```

This is the existing required before-work checkpoint, not a new approval. It measures the delegated implementation chunk, including checks the delegate embeds in that work; it does not claim typing/CPU time. If the parent does a separate investigation or verification chunk, checkpoint `investigation/setup` or `tests/verification` before that work. Use `unclassified` for mixed parallel work. On return, checkpoint the report/handoff inspection as `investigation/setup` before inspecting it, closing the coding interval. Use helper-returned `miw-` report and handoff filenames in new runs; preserve saved legacy paths.

Dispatch one fresh subagent (Agent tool, `general-purpose`). Its prompt must:

- give the absolute spec path and tell it, in effect, "implement this spec" — the way a developer handing it to Claude Code would: its own approach, following each affected repo's `CLAUDE.md` and rules, running whatever checks it chooses, or none;
- forbid committing, pushing, opening a PR, asking the user anything, and editing `make-it-work/` other than its report, optional command-capture input files and helper-owned capture outputs when the parent supplies the context in [compilation evidence](../compilation-evidence.md). Never hand-author capture records or edit workflow state. A missing or contradictory requirement stops it with the reason in its report;
- have it write to the exact absolute report path supplied above, with `## Summary`, `## Changed paths` (grouped per repo root), `## Checks` (each check it ran and its actual result, or `none`), `## Discoveries` (facts about the existing system and remaining documentation obligations for review preparation), `## Risk signal` (`none`, or why the change is riskier than Low — e.g. it touched a shared contract, security, or data, or the spec implied more than it seemed), and `## Blocked` only when it could not finish;
- ask it to return the report path.

Include [documentation maintenance before review](documentation-maintenance.md) in initial and fix dispatches: the worker completes affected documentation within its assigned ownership before returning.
Keep documentation assignments scoped to affected existing guidance, rather than
only files containing an old label or symbol. If the implementation agent owns
only some documentation, have it return remaining relevant obligations in its
existing Discoveries/handback; the parent retains responsibility for reconciling
them during [review preparation](review.md#review-dispatch). A narrow assignment
does not establish that the rest of the affected documentation is current.

Include [report-writing guidance](../../../../docs/report-writing.md) in that
dispatch. Start the existing `## Summary` with the report’s purpose: explaining
what changed and what was checked in this implementation. Then cover outcome,
practical changes, actual next action, and verification limitations. Keep all required sections and raw
check results. Implemented code is not yet an independent review approval;
state which checks were not run rather than implying verification succeeded.

Require the report to name the repository skills loaded before editing and how they were loaded, plus any loading failure. If it admits skipping a required gate, return to that delegate to load the missing context and reassess the change before accepting `IMPLEMENTED`; passing tests do not repair a missed context check.

For checks that already fail on the branch, separate unchanged baseline diagnostics from introduced diagnostics and checks not run. A similar error elsewhere does not make an error in a new file pre-existing. Resolve new failures, or retain an evidenced qualification for independent review; never summarize a failing command as wholly pre-existing from its total error count alone.

Pass [compilation evidence and branch provenance](../compilation-evidence.md) to initial and fix delegates. Inherited failures may be outside ticket fix scope while the branch build still fails. Retain actual compiler status/full output, unknown destination provenance, unavailable command startup and separate emitted-JavaScript test results in the report; no baseline build is required.

When the Lightweight change introduces transformation or decision logic, have the agent cover the accepted normal, boundary and rejected/complement behavior with focused tests using the project's existing runner when available. Require evidence-backed data discoveries and representative test inputs under [context discovery](../context-discovery.md). For an affected UI, the initial or fix worker can check the changed behavior and relevant states before handoff using the repository's existing browser setup within approved scope. If setup is unavailable, record the concrete reason and unchecked behavior. Creating a harness requires separately approved scope. In the current report's Checks or fix-round section, record each executed command or manual procedure, the repository and revision or checked worktree contents, and the actual result or observation. Name mocked data or unavailable dependencies when they limit the result. Explicitly record required or material checks that could not run. This does not add a regression gate or turn a text-only edit into a test-writing task.

Set `implementation_report`, re-record `head` and `worktree_fingerprint`, and append the report's discoveries to Context discoveries. Then write the `implement-<N>.json` handoff yourself per `<base>/references/handoffs.md` (`IMPLEMENTED` with the report's changed paths, checks, discoveries, and risk signal; or `status: blocked` with its reason), validate it, and reassess per Escalation: a risk signal or block may warrant `--escalate`. When `risk_signal` is non-null and not `none`, either pass `--escalate` or add `data.risk_reassessment` to the handoff with the parent’s evidence-backed rationale for retaining Lightweight, including unresolved verification limits. Routing rejects an unexplained risk signal and records a retained-mode rationale in the transition reason. A small diff or feature flag alone does not establish low impact. Otherwise `handoff.mjs next` routes `IMPLEMENTED` to Review; a block without escalation stops with its reason, as the helper returns.

**Lightweight fix** (operation `fix`, `review → lightweight`) — follow [the Lightweight fix checkpoint](../lightweight-fix.md) before dispatch, including on Resume. Apply the diagnosis requirement under [Fix](#fix), then use `scripts/lightweight-fix.mjs checkpoint` to save it in the existing report and audit log. `inspect` must confirm the current round's checkpoint before launching one fresh fix subagent; a missing or failed checkpoint blocks corrective edits and dispatch. The parent may inspect evidence but never substitutes its own source edits for that agent. The controller increments `fix_cycle` on entry; do not increment it again on resume. The legacy entry row lists the finding regions and diagnosis summary, as Fix does.

Checkpoint the narrated corrective implementation as `coding` using the command above before dispatch. Pass the spec, fix source, Decided findings, existing report, and checkpointed diagnosis to the fresh subagent. Have it preserve the diagnosis, fix every actionable finding at its root cause, cover sibling cases and the complement of any guard it adds, then append changes, paths and actual checks/results under the existing `## Fix round <n>` section and update `## Risk signal`. Route its handoff exactly as above; the controller rejects a completed fix without the saved report/audit checkpoint or with stale spec/fix-source bindings. A validator cannot prove agent dispatch or causal correctness, so the required dispatch and review still apply. The final package's **Request changes** uses the same procedure with `<TICKET>-final-feedback.md` as the fix source.

