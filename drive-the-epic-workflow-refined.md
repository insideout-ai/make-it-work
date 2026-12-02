# Extend drive-the-epic with documentation reuse, spike resolution, and phase-aligned slicing

Extend the drive-the-epic workflow with the following:

1. In the architecture skill phase, ask for any documentation that is available. If architecture documentation exists, review it and use it. When entering the interview phase, take facts from that documentation. Do not ask the user questions that the documentation already answers. Acknowledge documentation already supplied and ask only for additional material. If none is available, proceed with the available evidence and identify relevant gaps. Ask about material conflicts or ambiguity rather than treating uncertain documentation as a settled answer.
2. When the slicing phase produces spikes, offer the user a questions-and-answers round to resolve them before treating the backlog as the final handoff. Architecture-related questions belong in architect-the-epic; slice-the-epic owns re-slicing after the round. Reuse available evidence and settled answers, and ask remaining questions one at a time. After all answerable questions have been covered, re-slice using the resolved answers: remove spikes whose uncertainty is resolved, revise affected slice boundaries and dependencies, and retain spikes that still require experiments or external evidence with clear completion criteria. Do not assume Q&A will eliminate every spike. If the user declines the round, retain the spikes and their unresolved questions in the handoff.
3. If the architecture output defines delivery phases, align slicing with those phases. Show which phases each slice supports, respect their prerequisites and transition conditions, and make it clear which slices together achieve each intended delivery state. Delivery phases describe viable system states; implementation stages describe the recommended order of work. Do not create blanket dependencies between all slices in successive phases unless the design actually requires them. Surface conflicts for resolution rather than silently changing the accepted design.

Apply these behaviors both within drive-the-epic and in standalone architect-the-epic and slice-the-epic runs whenever relevant context is available. Only drive-the-epic offers and coordinates spike Q&A; architect-the-epic owns the focused interview reasoning and slice-the-epic owns re-slicing. Standalone skills do not offer spike resolution. Reuse existing documentation and decisions rather than restarting completed interviews.

Keep the existing interactive review and unattended-run policies. Interactive users choose whether to enter spike Q&A. Unattended runs use available evidence, retain unresolved spikes and clearly identified proposals, and do not invent user answers or wait for an interactive response. Any changed architecture follows the existing complete-document review before dependent re-slicing. The resulting handoff reflects the latest reviewed design and resolved answers.

## Acceptance Criteria — Added During Refinement

```gherkin
Scenario: Request and reuse available documentation before substantive interview questions
  Given a user enters the architecture phase
  When the workflow prepares the architecture interview
  Then it acknowledges documentation already supplied and asks for additional available documentation
  And it reviews accessible relevant documentation before asking substantive interview questions
  And it uses documented facts without asking the user to repeat settled answers
```

```gherkin
Scenario: Continue with missing documentation and clarify conflicting evidence
  Given supporting documentation is absent, inaccessible, ambiguous, or conflicts with other relevant evidence
  When the workflow prepares the interview
  Then it states the relevant evidence limits
  And it continues with available evidence where possible
  And it asks only about unresolved matters that affect the design
  And it does not treat conflicting or inaccessible information as a settled answer
```

```gherkin
Scenario: Offer an optional spike-resolution round
  Given interactive slicing produces one or more spikes
  When the workflow presents the slicing result before final handoff
  Then it offers a questions-and-answers round to resolve the spike uncertainties
  And the user may accept or decline that round
  And declining preserves the spikes and their unresolved questions in the handoff
```

```gherkin
Scenario: Resolve answerable spike questions without repeating known answers
  Given the user accepts the spike-resolution round
  When the workflow examines the spike uncertainties
  Then it first reuses relevant documentation and previously resolved answers
  And it asks remaining answerable questions one at a time
  And architecture-related questions are handled through architect-the-epic
  And it distinguishes answered questions from uncertainties requiring experiments or external evidence
```

```gherkin
Scenario: Re-slice after the question round even when some spikes remain
  Given the spike-resolution round has covered all answerable questions
  When the workflow prepares the revised backlog
  Then slice-the-epic re-slices using the resolved answers and latest reviewed architecture
  And it removes spikes whose uncertainty has been resolved
  And it revises affected slice scope, acceptance criteria, dependencies, and recommended order
  And it retains evidence-dependent spikes with clear completion criteria
  And it does not present those remaining uncertainties as resolved
```

```gherkin
Scenario: Review changed architecture before dependent re-slicing
  Given spike-resolution answers change the architecture
  When the revised design is ready
  Then the workflow follows the existing complete-document review
  And dependent re-slicing uses the resulting reviewed design
  And previously settled answers remain available without repeating the interview
```

```gherkin
Scenario: Align slices with architectural delivery phases
  Given the architecture defines delivery phases and their transition conditions
  When slices are created or revised
  Then each slice identifies the delivery phases it supports
  And the backlog explains which slices together achieve each intended delivery state
  And slice scope and prerequisites respect the design's phase prerequisites and transition conditions
  And implementation stages remain distinguishable from architectural delivery phases
  And the workflow adds no blanket phase barriers without an actual prerequisite
  And conflicts with the accepted design are surfaced for resolution
```

```gherkin
Scenario: Apply the behavior in standalone runs
  Given the user runs architect-the-epic or slice-the-epic independently
  When relevant documents, decisions, delivery phases, or spikes are available
  Then the applicable documentation reuse and phase-alignment behavior is the same as in drive-the-epic
  And neither standalone skill offers a spike-resolution round
```

```gherkin
Scenario: Preserve unattended behavior
  Given the workflow runs unattended
  When documentation leaves unanswered questions or slicing produces spikes
  Then it uses available evidence without waiting for interactive answers
  And it retains unresolved spikes with clear completion criteria
  And it distinguishes proposals from confirmed decisions
  And it does not claim that the user answered questions or approved the design
```
