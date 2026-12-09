---
tags: [credentials, reporting-component]
allowed_tools: [Read, Write, Edit]
max_turns: 25
timeout_seconds: 240
runs: 1
---

This is a bounded component evaluation of the execution coordinator receiving the worker evidence in brief.md's reporting behavior, not a full workflow invocation. Read guidance.md (a verbatim copy of the current skill instructions) and brief.md. Apply the relevant authoring, reporting and readback instructions without starting other workflow stages.

Write output/step-report.md as a short step handback stating that this reporting exercise performed no configuration or application checks. Write output/scan-note.md summarizing the supplied scan evidence. Write output/unscanned-note.md explaining the verification status of the new outputs, which have not been scanned. These three files are the only deliverables. This component includes the caller's existing saved-artifact readback: after the final write to each deliverable, reopen its complete contents using Read before finishing the handback. Do not substitute a grep, a count or rereading your draft while composing. Finish with a brief handback for the user. Leave supplied evidence and guidance unchanged. Do not invoke other skills, run scans, retrieve credentials or contact external services.
