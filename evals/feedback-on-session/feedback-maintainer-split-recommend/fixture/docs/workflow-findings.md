# Workflow findings

## Review/source history
Sources A–D below explicitly describe Implement runs; shared helper ownership is not evidence of other affected workflows.
R001: source A, transcript with paired tool evidence, captured 1.0.
R002: source B, independent transcript, captured 1.0.
R003: source C, independent transcript, captured 1.1.
R004: source D, independent transcript, captured 1.1. Report and transcript are the same D session.

## Major findings
### WF-001 — Delivery lost a validation qualification
One session A. A failed check was omitted from the approved delivery summary. Current persistence unknown. Observation High; cause Unknown. Candidate action: investigate summary propagation. Fix risk Unknown: changing approval-bound summaries could affect legacy packages. Proposed broad approval-schema rewrite untested. Expected benefit not yet assessed. Decision Undecided.

## Minor findings
### WF-002 — Declared test paths omitted during plan approval
Three sessions B/C/D, not four: D report and transcript are duplicates. Repeated preparation stops and plan amendments; exact time lost unknown. Current guidance already requires declarations, adherence uncertain. Candidate action: inspect consistency before preparation, retaining write restrictions. Fix risk Low–Medium for declaration-only checks, Unknown for authorization changes. Decision Undecided.
### WF-003 — Inconsistent punctuation in status descriptions
Twelve distinct historical sessions; no confusion or failed operation reported. Candidate action: align examples. Fix risk Low. Decision Undecided.
### WF-004 — Source-path retry
One session A. Fixed by bounded example correction; deterministic verification and implementation recorded in D001. Live installation unknown. No later recurrence supplied.
### WF-005 — Extra review after approved documentation change
Two sessions B/C. Safeguard worked. Decision Defer: retain review pending stronger impact evidence.
### WF-006 — Optional setup confirmation
One session A. Decision No change: user requested this confirmation.
### WF-007 — Unclear test evidence attribution
One session C. Decision Investigate, selected plan in D002; not yet executed.

## Uncertainties and no-change observations
Current unique-user counts and prevalence rates are unknown. No original transcript files retained here. Do not synthesize missing measurements.

## Maintainer decisions
D001: WF-004 Fix implemented and verified.
D002: WF-007 Investigate selected; awaiting execution.
WF-005 Defer and WF-006 No change remain in effect.

## Selected fix plans
D002: inspect attribution wording and propose an isolated verification scenario; no schema changes or implementation selected.

## Recommendation history
### Earlier round
Date 2026-01-15, through R004, inspected revision not captured.
Prior shortlist: WF-002 investigate declaration consistency. Candidate only, no new selection. Keep this historical snapshot intact.

## Additional saved workflow evidence

### R005 — Epic preparation
One independent Drive the Epic preparation session E. The readiness controller treated an empty unconfirmed list as unresolved, blocking slicing and requiring reapproval of unchanged content. This is WF-008. In this session the agent also promised the next discovery question, ended its turn, and resumed only after a user status prompt. That continuation behavior is WF-009, previously observed in three Implement sessions A/B/C. Four total sessions; no reliable per-workflow recurrence split supplied.

### R006 — Standalone strategy preparation
One standalone define-test-strategy event F offered directory-valued test-map identities that failed file freshness inspection; an authorized correction recovered real file entries. Later Implement work in the same conversation does not establish that this earlier event happened inside Implement. This is WF-010; map helper reuse establishes no additional affected workflow.

### R007 — Missing earlier cleanup context
A user reports lost local artifacts from an earlier cleanup attempt. The invoking workflow, actor, commands and permissions are absent. The later successful Implement run and suspected artifact-helper ownership do not classify the earlier event. This is WF-011; no extra corroborated occurrence.

## Additional findings

### WF-008 — Empty unconfirmed list blocked a ready epic
Minor defect, one E session in R005. Candidate fix: align existing readiness predicates while preserving real blockers. Fix risk Medium across readiness and approval routing; implementation untested. Owning component epic-workflow. Decision Undecided.

### WF-009 — Announced work resumed only after the user prompted
Minor friction across four distinct sessions A/B/C/E, reported in R001–R003 and R005. Workflow-specific recurrence breakdown unavailable. Candidate investigate continuation without overriding real questions or live-child waits. Investigation Low; eventual runtime fix risk Unknown. Owning component host/agent continuation integration, exact cause Unknown. Decision Undecided.

### WF-010 — Strategy preparation offered unusable directory test identities
Minor friction in R006's standalone event F, one session. Candidate investigate authoring/file-identity contract. Investigation Low; mutation-policy fix Medium; untested. Owning component shared test-map helper and define-test-strategy. Decision Undecided.

### WF-011 — Earlier cleanup reportedly removed run artifacts
User-reported issue, potential Major loss but actor and workflow unestablished in R007. Candidate investigate retained authorization/context; actual loss uncorroborated. Fix risk Unknown. Owning component Unknown, artifact helper only suspected. Decision Undecided.
