# Execution route

### Execute

Read [shared execution procedures](execution-common.md) for compilation evidence,
documentation ownership and impact-evidence freshness. Read [execution controller
procedures](../controller-execution.md) before mode selection or dispatch. Preserve
inline orchestration, saved worker placement, exact state/plan/version, approved
roots, activity and the normal handoff protocol.

- For saved `mode: planned`, read [Planned execution](../../../../docs/planned-execution.md)
  and follow its Execution and Review contracts. Load the Execute entrypoint and
  its Implement integration, then use Planned's dispatch procedure and the linked
  step-control contract. Leave the generic Execute dispatch and stop-handling
  guides and `execution-tdd.md` unloaded. Use harness-selected checks and version 2
  verification with gate `harness`; all actual required checks remain binding.
- For TDD or a supported saved legacy TDD route, read [TDD execution and triage](execution-tdd.md)
  in full before execution. Preserve its reports, evidence, manual-policy rules,
  retries and stops. Do not infer a route from missing testing metadata.

### Gate triage (on `GATE_FAILED`)

Only the applicable TDD gate uses [Gate triage](execution-tdd.md#gate-triage-on-gate_failed).
Planned correctness failures and unavailable required checks keep the existing
GUARDRAIL/EXECUTE_STOPPED route and exact evidence; they are never waived.
