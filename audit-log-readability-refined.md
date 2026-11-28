# Make all user-facing audit logs concise, simple, and user-friendly

Audit logs must be written in a concise and simple way and be user-friendly. Several cases have already been improved. Review the remaining cases and apply a consistent standard across Implement and epic workflows.

Each entry should lead with what happened or what is happening, followed by the essential reason or next action when needed. Detailed evidence should be available through a clearly named link. Failures, incomplete checks, uncertainty, permission scope, and the distinction between user decisions and automatic defaults must remain clear.

Use concise, informative, user-friendly summaries with important limitations immediately visible. Put lengthy details in an existing relevant report and link to it when useful. Do not introduce a separate audit-details page.

Review routine activity, stage transitions, test preparation and results, verification, reviews, fixes, replanning, approvals, permissions, questions and answers, interruptions, publishing, feedback, cost, and timing. Include existing supported histories as well as new runs. Raw diagnostic records retain their complete evidence.

## Acceptance Criteria — Added During Refinement

```gherkin
Scenario: Read a routine audit entry
  Given an Implement or epic workflow has recorded an event
  When a user reads its audit log
  Then the entry leads with a brief description of the activity or outcome in plain language
  And it includes an essential reason or next action when needed
  And detailed evidence is accessible through a clearly named link when available
```

```gherkin
Scenario: Understand incomplete or unsuccessful work
  Given an event records failure, skipped work, incomplete evidence, or an unavailable result
  When a user reads its summary
  Then the limitation and its practical consequence are immediately visible
  And any recorded action needed from the user is clear
  And the summary does not imply successful verification or completion beyond the recorded evidence
```

```gherkin
Scenario: Understand decisions and permissions
  Given a workflow records a choice or permission decision
  When a user reads the entry
  Then the choice and its affected scope are clear
  And the entry distinguishes a user decision from an automatic or policy default
  And requesting permission is distinguishable from granting or refusing permission
```

```gherkin
Scenario: Read earlier events after the wording improves
  Given a workflow has an existing audit history
  When its audit display is refreshed
  Then recognized entries use the readable presentation without changing the recorded events or their times
  And unfamiliar entries remain readable without invented explanations
  And refreshing or resuming adds no duplicate events
```

```gherkin
Scenario: Inspect the evidence behind a short summary
  Given an entry offers further details
  When a user follows its link
  Then the available details relate to that recorded event
  And missing details are identified without preventing access to the event summary
  And later results do not replace the meaning of earlier outcomes
```

```gherkin
Scenario: Distinguish preparation from verified completion
  Given a workflow has prepared tests or finished preparing an epic and its slices
  When a user reads the audit log
  Then the entry identifies the preparation that finished
  And it does not imply that implementation, verification, or delivery has finished
```
