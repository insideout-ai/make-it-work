**New-run mode override:** Follow [the Implement test-map policy](../../../docs/implement-test-map-policy.md)
when `test_map_policy_version: 1` is present. Only TDD performs mapping.
Lightweight/Planned skip the map requirements below (including maintenance
records and review assessments), retain ordinary documentation/testing/review,
and add no replacement coverage task. Forward the resolved policy to workers.
Existing runs without the marker retain their saved contracts.

# Ticket-scoped context discovery

This contract applies only to implement-owned runs, in every autonomy mode, independently for each approved repository. Complete go-deep context retains existing behavior. Absent or partial go-deep context uses available guidance plus bounded investigation; it never launches go-deep or full onboarding/repair.

## Sources and blockers

Read applicable AGENTS.md, CLAUDE.md, README, existing docs/ADRs, rules and matching skills. Honor explicit skill-loading timing and method before source exploration. Missing optional go-deep files are limitations, not blockers. An explicitly mandatory referenced skill/rule that cannot be loaded remains a blocker; report its locator and requirement. Unreadable or malformed inventory inputs are errors, not evidence of absence.

During startup, follow the [Context Check source boundary](orchestration/startup-fresh.md#context-check) for both complete and incomplete repository context. Carry substantial research to the next owning stage.

For discoveries about data representation or contracts, cite the relevant code path or contract that establishes the claim. Trace transformations across the affected boundary; an intermediate representation alone does not establish what is persisted, transmitted or consumed. Label unverified inferences as assumptions rather than carrying them forward as facts.

## Stages and independent review

In refinement and planning, investigate the affected code, callers, shared dependencies, state transitions and tests through the stage's exploration and delegation rules. Distinguish documented requirements, observed behavior and assumptions. Retain sources and material gaps in Context discoveries and stage artifacts. Resolve essential unknowns through existing question policies and preserve requirements-conflict and approval rules. Implementation and fixes load the same applicable rules before edits. No domain/UC vocabulary means record None with a reason; do not invent tokens for test mappings. Testing readiness, validation and risk assessment remain unchanged.

When designing or adding tests, derive representative inputs from the boundary under test and its actual producers or declared contract. Account for relevant serialization, normalization and other transformations; synthetic intermediate values alone do not cover the external representation. Include boundary cases where those transformations can change the expected behavior. This guides tests already in scope; it does not require new test infrastructure or a broader regression gate.

The reviewer independently loads available guidance and traces callers and affected sibling flows, especially shared infrastructure; the implementer's summary is an input, not proof. Preserve business correctness, regression safety and standards passes. Use requirements and concrete code/test evidence where UC/domain docs are absent. Report sources, assumptions, scope and unresolved limitations in Coverage. Do not invent conventions or findings solely for absent go-deep files. An unknown essential business tolerance is a question/blocker under existing routing, not a fabricated rule or severity. Preserve all review scope and browser verification requirements.

## Documentation maintenance and reporting

Refinement, planning, implementation and [review preparation](orchestration/documentation-maintenance.md) maintain affected existing documentation using its established format before the independent review target is frozen. Final Sync confirms the reviewed result and discloses later nonblocking documentation gaps without editing repository files. Actual defects or invalid verification retain existing stop/correction safeguards. Keep correct go-deep docs current where present, but do not create missing onboarding tables, orientation files or skill trees merely to complete the pipeline. Without an established destination, retain discoveries in run artifacts and recommend separate go-deep work when useful. A reasoned no-documentation-change outcome is valid; Final Sync still runs and records confirmation of existing evidence.

Test-strategy/test-map creation and maintenance keep their existing contracts even without go-deep product vocabulary; no invented tokens or false completeness. Unrelated partial onboarding stays deferred. Record material limitations in stage reports, Context discoveries, the final package's existing limitation/validation text and completion summary. Missing optional structure alone does not imply unsafe code, and passing tests does not establish undocumented business rules. Do not waive genuine validation/review stops.
