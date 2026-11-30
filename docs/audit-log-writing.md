# Writing user-facing audit messages

Apply this standard to Implement and epic audit logs, including activity,
decisions, report results, fixes, stops, and publication outcomes.

- Lead with what happened or what is happening. Prefer one short sentence;
  add a second when the user needs a reason, consequence, or next action.
- Keep failures, skipped checks, missing evidence, partial or stale results,
  and required user action visible. Never shorten an entry into a stronger claim.
- Use familiar terms. Say “tests could not be identified” instead of “unmapped”,
  and “requirements verification checked” instead of “verification ledger validated”.
- Preserve meaningful repository names, steps, rounds, versions, and counts.
  Distinguish commands from test cases and planned coverage from observed results.
- Attribute choices accurately: “You chose…”, “Autopilot selected…”, or
  “Policy default…”. Preserve permission scope, refusals, and revocations.
  Requesting permission, granting it, and completing publication are different events.
- Put lengthy selection rationale, diagnoses, commands, and evidence into the
  existing relevant test, implementation, execution, review, assessment, epic,
  or slicing report. Link to that report with a meaningful label and section
  where available. Do not create an audit-details page or another report type.
- Keep necessary information in the entry when no suitable report exists.
  Do not truncate arbitrary prose or invent a summary from its first sentence.
- Preserve the complete saved audit evidence used by recovery and feedback.
  Display translations do not change recorded events, approval meaning, or times.
- Only link historical entries to evidence for that event. Missing or overwritten
  evidence must remain explicit; the latest report is not an earlier result.
- Keep narration to one meaningful work chunk. Avoid logging individual tool calls,
  repeated explanations of workflow mechanics, internal identifiers, and hashes.

Examples:

| Event | Message |
| --- | --- |
| Baseline | Tests before changes passed for app. View test report. |
| Test gap | Completion tests passed. For one requested check, tests could not be identified. |
| Fix | Fix attempt 2 for step 3: permission check missing. Next: validate the caller. View diagnosis. |
| Interruption | Review round 2 ended without a report. Review must run again. |
| Automatic choice | Autopilot continued to slicing without user approval. |
| Preparation | Slice preparation complete. Implementation has not started. |

There is no hard character limit. Accuracy and a clear required action take
precedence over a shorter line. Existing unfamiliar historical messages remain
available rather than being reinterpreted.
