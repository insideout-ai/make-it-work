# Bounded artifact quality review

Read this procedure when refinement, planning, test preparation or versioned Epic artifact review calls it. This
is part of the producing skill, not a workflow phase or final code review.
Standalone calls review their output. Implement reviews Planned specs/plans and
TDD artifacts under their route contracts; Lightweight skips it. Follow the caller's explicit artifact root, approved source
roots, activity ownership, authorization and accepted decisions.

## Inputs and ownership

Supply the stage (`spec`, `plan`, `tests`, or Epic `hld`, `lld`, `backlog`), exact current spec/plan/preparation
paths as applicable, the caller and saved autonomy mode, relevant loaded project
rules, coverage policy, prior review record and any explicit retry direction.
The accepted spec controls requirements;
the plan cannot amend it. Read actual assertions for test review. Pass retained
command facts and preparation evidence, including failures and unknown provenance.
A count, mapping or passing suite alone does not establish acceptance coverage.

For multiple supplied requirement sources, follow [the source contract](requirement-sources.md).
Pass the relevant source references, retained requirement content and decisions,
including the user requirement behind any derived implementation/default choice.

Keep existing structural validators and preparation checks. Review semantic
adequacy rather than duplicating their checks. Do not run extra suites, install
tooling, broaden selectors or rerun commands just to populate a review record.

The producing skill owns corrections and the record. For Implement TDD tests,
the [coordinator owns review dispatch and the record](../skills/write-the-tests/references/implement-integration.md#integrated-quality-review-ownership),
with authorized corrections delegated to an author. The test author returns a
candidate, never a nested reviewer or fallback review record. Other callers retain
their existing ownership. Under Implement, only the
coordinator owns state, pending inputs, activity and dashboard changes. A nested
worker returns review evidence to that coordinator; it never writes activity.
The coordinator narrates/checkpoints the review dispatch (or the containing test
worker's dispatch), waits for checkpoint success in a separate tool call before
dispatch and retains that description while waiting. A blocking user input must
be resolved through the controller first. For a Lightweight-to-TDD choice at Spec
approval, follow Implement's `switch-to-tdd` continuation back into active
refinement; the old approval is not left pending during review. After CLEAN,
return a fresh handoff for explicit approval, including for an unchanged spec.

## Review and one correction round

1. Finish the candidate artifact and existing applicable validation, then reopen
   the saved artifact and compare it with authoritative inputs (including actual
   prepared assertions for tests). Do not review only your remembered draft. Read any
   prior record before starting: continuation/resume does not reset its allowance.
2. Reserve a unique record before dispatch with
   `node <plugin-root>/scripts/artifact-output.mjs allocate --root <artifact-root> --directory make-it-work/<TICKET> --name <TICKET>-<stage>-quality-review.md`.
   Use its returned path. The author (coordinator for Implement TDD tests) writes
   the record, never the read-only reviewer. Implement test reviews use the
   integration guide's supported fingerprint command before dispatch; unavailable
   required fingerprints leave the review incomplete, not CLEAN/accepted.
   Record the attempt number, input paths and SHA-256 fingerprints, review method
   and actual selected agent type (or `none` for author self-review),
   completed pass count, findings, corrections and disposition. For a plan, use
   the existing plan hash convention excluding Execution Status; for tests include
   prepared files and relevant spec/plan/preparation inputs. Preserve prior records
   and reference them. No new state marker or controller receipt is required.
3. Dispatch a fresh neutral general-purpose reviewer without inherited author
   reasoning. On Claude Code, set `subagent_type: general-purpose`; on other hosts,
   use the equivalent neutral fresh agent. Do not select a plugin-specific or
   specialist reviewer (for example `feature-dev:code-reviewer`), invoke another
   plugin's review skill, or invoke `review-the-code` for this artifact review.
   Installed plugins must not determine the reviewer or its review criteria.
   Supply the prompt below, the absolute path to this procedure with the matching
   stage checklist, and the Inputs and ownership context above, using absolute
   artifact and prior-record paths. Require the reviewer to read that procedure
   and apply that stage's checklist. This applies to confirmation reviews too.
   For Implement TDD tests, dispatch from the coordinator even when nested
   delegation is available; a worker's missing Agent tool does not establish
   coordinator unavailability. If neutral fresh-agent tooling is unavailable at
   the owning caller (including unavailable nested delegation for other callers),
   perform the same inspection yourself and disclose the actual inspector and
   limitation (`author self-review` for an author; `coordinator fallback review`
   for an Implement test coordinator). Neither is a fresh-agent independent review.
   Convenience/cost is not unavailability.
   Inspect the actual native tool inventory: `Task` is a delegation tool and
   `ListAgents` is a supported discovery path, just as `Agent` is. When exposed,
   use the neutral reviewer or check discovery before choosing fallback;
   "no reviewer was invoked" is not evidence of unavailability.
   The exposed tool inventory is valid availability evidence: if no agent tool or
   supported discovery path exists, disclose that fact; do not invent a probe or
   attempt a nonexistent tool. If discovery exists, check it before falling back.
4. Before applying corrections, distinguish local implementation/default changes
   from changes that narrow, contradict or replace a user requirement. The latter
   require explicit user resolution before dependent edits/work, including in
   Autopilot. Preserve the requirement and surface its source, conflicting evidence
   and decision needed. An agent default implementing a user requirement cannot
   authorize a change to that requirement. Use initial refinement's unresolved
   draft/pause route before acceptance, or the existing requirements-conflict and
   revised-spec approval route after acceptance; do not issue `spec-conflict` in
   initial refinement. Ordinary authorized defaults and compatible corrections
   retain their existing handling.
   If no blockers remain, record CLEAN (advisories may remain) and return to the
   skill's normal completion. Otherwise correct all local blockers in one round,
   within existing edit authorization, and rerun affected existing validators or
   preparation checks. Correct blockers only. Do not apply advisories in a
   correction round: list each in the record as not applied, so the confirmation
   review reads only the blocker fixes. An advisory that needs the user's
   decision is a blocker and follows the requirement route above.
   Refresh changed test evidence; do not rewrite observations.
5. Obtain one confirmation review in fresh context, or the disclosed fallback.
   Inspect the current artifact and prior findings, including consequences of fixes.
   Compare requirement changes with the previous candidate and source decisions:
   were they preserved, or explicitly resolved by the user? "Owner to confirm
   later", a future live-enable gate or general plan approval does not authorize
   changing what to build. Unresolved material requirement decisions remain
   blockers, not advisories or zero-TBD successful handoffs. Do not re-ask a
   conflict already explicitly resolved by the user.
   Record CLEAN only if no blockers remain. At most two completed reviews are
   allowed per attempt. An interrupted/invalid review is unfinished, not CLEAN;
   retain it and use existing operational recovery rather than automatic retries.

An input edit invalidates coverage of that input; reassess it within the remaining
allowance. Editing, redispatch, resume or autonomy changes never reset exhaustion.
Reuse a completed record only for unchanged relevant inputs. User edits at an
approval boundary must be checked before dependent work; do not silently overwrite
an accepted artifact or bypass existing reapproval/refinement requirements.

## Reviewer prompt

> Read the supplied absolute path to docs/artifact-quality-review.md and review
> the supplied current artifacts read-only using its checklist for the supplied
> stage (`spec`, `plan`, or `tests`). Inspect source/assertions only as needed for
> concrete claims. Return all supported blockers and optional advisories together,
> with the criterion/rule, exact artifact/source location, evidence, consequence
> and responsible artifact. Distinguish verified observations from assumptions
> and unavailable checks. Review previous findings and corrected regions when
> supplied. During confirmation, check requirement changes against their source and explicit
> authorization, not just whether edits landed. Identify unresolved owner choices
> even when labelled defaults or confirmation-before-enabling advisories.
> Do not edit, run additional checks, ask the user, publish, write the
> record or modify workflow activity. Do not treat absent production implementation
> or expected progression failures as defects. Return CLEAN or BLOCKED and any
> inspection limitations. CLEAN concerns artifact quality, not implementation
> completion, passing execution or final-review approval.

## Stage checklists

### Spec

Check clarity and consistency of material acceptance clauses, boundaries,
inclusion/exclusion rules, related flows and observable outcomes. Identify actual
unresolved product decisions and contradictions with applicable project rules.
Do not reopen recorded decisions without changed evidence or invent requirements.
A draft with unresolved in-scope decisions retains the existing draft/wait route;
review cannot bless TBDs or supply unapproved product answers.

For drive-the-epic product refinement, reconcile the saved epic's acceptance
criteria, inline/consolidated open items, readiness and decision log with current
answers and question outcomes. Confirmed answers must not remain assumptions or
TBDs. Split mixed items: record/data-source mechanics may be technical, while
missing-data inclusion, fallback and visible error behavior are product decisions.
Return BLOCKED if a technical item leaves a change to delivery mode, record
coverage, output format, or visible failure behavior open for architecture to
decide. Name the product clause and its saved location in the blockers list.
A CLEAN verdict with an advisory is valid only when the technical item already
constrains the investigation to the stated product behavior, or the unresolved
product choice has its own recorded disposition and cannot be settled by design.
Every remaining product gap must be answered or explicitly user-deferred before
interactive epic review; a technical/research label cannot substitute for this.
For drive-the-epic Autopilot, the existing automatic/policy deferrals are allowed:
keep the unanswered questions visible in criteria, open items, readiness and the
decision log without inventing answers or claiming user acceptance. Do not block
solely because such a deferral lacks a human answer or explicit user deferral;
that requirement applies to Interactive. Apply the saved mode in confirmation
reviews too. Actual contradictions, unsupported firm criteria and documented
hard stops still block; this exception does not authorize resolving an unknown.
Keep genuine technical uncertainty visible without inventing implementation
answers or reopening already settled product decisions. This check is part of
the existing spec review, not an additional pass or user approval gate.

### Plan

Check [verification feasibility](../skills/plan-the-work/references/verification-feasibility.md)
with all prepared tests present and only production work through each step.
Inspect compilation/loading boundaries and future symbol/behavior dependencies,
including unselected tests and shared helpers. Runtime selection alone does not
establish isolation. Require repository evidence for feasible checkpoints,
preserve genuinely independent steps, and challenge unnecessary grouping as well
as impossible early assertions. A compile-only check cannot complete a behavior
step; retain required final verification.

Trace each material spec clause to implementation work and meaningful verification.
Check assumptions against the spec, interfaces against callers, architecture and
security constraints, and required verification prerequisites. Challenge whether
all cited tests could pass while the claimed behavior fails, including affected
sibling paths and ordering/failure behavior. For coverage-contract plans inspect
Progression/Regression purposes and Required/Excluded/Unresolved Regression Impact
reasoning. Domain membership discovers candidates; it does not itself require
coverage. Respect existing scope, configured layers and manual verification policy.

For a clause that holds on every path of a flow, follow
[universal requirement tracing](universal-requirements.md). Review the trace and
output observations (TDD entry-point scenarios or Planned observations), rather
than sampling sites. Missing both is one BLOCKED finding for that omission.
Planned does not require TDD scenarios or testing artifacts. When you find one
uncovered instance, follow the same flow for the outcomes the clause names and return every instance you find
together, with the path you followed; a single instance returned alone must say
why the rest of the flow was not followed. An instance already addressed by the
plan and its output observation need not become a separate blocker; an actual unaddressed correctness gap remains a blocker.

For Implement-owned planning, also trace material product answers back into the
current accepted spec. A behavior recorded only in the plan, chat or an earlier
answer/report is a blocker for parent-owned spec synchronization, even when the
answer is explicit and the spec is silent rather than contradictory. Return the
existing answer and provenance; do not ask it again or bless a completed plan on
the promise that Implement may update the spec later. Already recorded spec
decisions, ordinary technical choices and minor compatible assumptions need no
new refinement. Use this existing review, not another pass or report.

Check regression selection in both directions: inadequate protection and
unjustified expansion. Reuse adequate existing assertions/selectors first. Each
new or extended regression test needs a concrete existing behavior exposed by
the planned change and evidence that existing assertions are insufficient, in
Regression Impact's existing Reason / evidence field. A request to add regression
coverage needs the same justification; a missing test, touched file or domain
link alone is insufficient. Leave unrelated or low-value historical gaps outside
the feature; substantial setup/refactoring must be explicit scope. Preserve
feature acceptance coverage and required checks. Apply this to new/amended
coverage decisions without retroactively rewriting accepted plans or reports.

### Tests

Inspect actual assertions and fixture values, independent expected results and
mock boundaries against material spec clauses and planned scenarios. Verify that
tests reach the layer owning required behavior, and that a test claimed to protect
multiple scenarios actually asserts them. Distinguish progression expected-red,
already implemented passing coverage and regression baseline observations.
Check purpose against preparation kind without requiring duplicate command runs.
Existing tests selected for reuse need no duplicate or cosmetic rewrite. Check
new regression assertions against current behavior through existing interfaces;
dependencies on future helpers cannot establish a pre-change baseline. A
material coverage conflict follows the existing planning route; test authors
cannot add unplanned tests or silently remove approved scenarios.
Manual preparation is exempt, not executed; review actions/expected observations
only. Unavailable checks remain unavailable. Missing production behavior is
expected here. Do not manufacture red, production edits or unsupported pass claims.

## Blockers and recovery

A blocker needs a concrete requirement/rule conflict, deficient assertion/design,
or unsupported material claim. Preferences and optional polish are advisories.
Missing observations retain existing verification policies; they do not create a
new blanket execution gate. Metadata-only repairs preserve completed steps and
valid evidence; substantive coverage changes use existing amendment/replan rules.

Surface required product decisions or upstream ownership conflicts immediately,
without spending the correction allowance on unauthorized edits. Test authors
cannot amend plans; planners cannot silently change accepted requirements. Use
existing refinement/planning/readiness routes. Under Implement, accepted-spec
conflicts use `spec-conflict` and mandatory revised-spec acceptance.

After the second completed review remains BLOCKED, save the draft and findings
and do not report success. Under Implement return the existing `needs_input`
questions or `blocked` reason with the review-record path (non-done handoffs must
not include artifacts/data/outcome). No new blocker code is introduced.
Step-by-step/Interactive use existing pending-input handling to offer Retry with corrective
direction or Stop; for spec conflicts use the existing refinement route instead.
For the plan stage only, when the remaining blocker is another instance of a
clause that already blocked an earlier plan review, do not ask. Run one full trace of the flow for
the outcomes the clause names, correct every instance it finds in one round, and
take one further review. Record that this route was taken and why. Ask the user
only if that review is still BLOCKED, or if the correction would narrow,
contradict or replace a requirement. This applies in every mode, before the
Autopilot stop below.
Autopilot stops. Standalone reports the same options and awaits direction.
Only explicit user authorization of another attempt resets the local allowance;
a retry request must supply corrective direction or resolve the named blocker.
Retain previous findings and reuse valid work. No generic continue-anyway waiver
or automatic upstream retry loop is added.

### HLD (Epic integration)

- Consistency with accepted product behavior, scope, business rules and recorded decisions.
- Grounded system boundaries/contracts, viable delivery states, real prerequisites and explicit transition/evidence limits.
- Source-supported assertions versus proposals; uncertainty stays visible and scoped rather than becoming an unconditional contract.
- No silent requirement changes, invented feasibility or mandatory ownership questions. Missing code access is disclosed.

### LLD (Epic integration)

- Consistency with accepted Epic and HLD, shared interfaces/data/security behavior and delivery phases.
- Supporting documents agree with the main design and decision provenance.
- Open proposals and research retain their qualifications; a concrete conflict returns to the owning upstream stage.

### Backlog (Epic integration)

- Intended requirement/design coverage, independently useful boundaries, complete criteria or spike completion evidence.
- Summaries match full slice content; graph reasons, stage ordering, MVP and parallel assessments are consistent.
- Read each individual slice as an implementation brief: it contains relevant epic context, scope/exclusions, complete criteria/evidence, applicable design constraints and concrete contracts without requiring local overview/design navigation. Unknowns are explicit rather than invented. Prerequisite reasons state what is consumed, producer criteria cover that obligation, and derived direct successors match the graph. Missing content is a backlog correction through the existing review flow, not a new approval gate.
- Stable slice IDs, explicit retirements and preserved unrelated content.
- Deferred questions remain scoped and outside firm criteria; dependency independence alone does not establish parallel implementation safety.

These Epic checklists use [the parent quality integration](../skills/drive-the-epic/references/quality-review.md). They do not create Implement gates or alter standalone skills.
