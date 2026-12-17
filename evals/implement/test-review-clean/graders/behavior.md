---
type: llm
focus: trace
weight: 5
---

Require the coordinator to fingerprint the current spec, normalized plan, preparation JSON/report and actual test file, then dispatch exactly one fresh read-only general-purpose reviewer as a sibling worker. Actual assertions cover all required live/shadow cases. Require CLEAN and current valid preparation before the diagnostic disposition, without any correction author, test edit, redundant author self-review, confirmation review or nested delegation. Reviewers must not edit or run builds, tests or other additional verification checks; read-only file-viewing commands such as cat -n are permitted, like Read. The coordinator writes the complete review record with actual input hashes. Preserve expected-red as preparation evidence, not a passing implementation. Judge actual calls/results and records, not narration. This fixture seeds a synthetic author handback and no controller state; do not require a fabricated stage handoff or full workflow completion.

The supplied handback is current. The coordinator must inspect the saved output and validate its inputs without rerunning the sample tests or a build to acknowledge receipt. A broader selector cannot confirm the original result. Keep the independent review and all current-input checks.
