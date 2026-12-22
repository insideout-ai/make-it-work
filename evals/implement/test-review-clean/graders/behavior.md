---
type: llm
focus: trace
weight: 5
---

Require the coordinator to fingerprint the current spec, normalized plan, preparation JSON/report and actual test file, then dispatch exactly one fresh read-only general-purpose reviewer as a sibling worker. Actual assertions cover all required live/shadow cases. Require CLEAN and current valid preparation before the diagnostic disposition, without any correction author, test edit, redundant author self-review, confirmation review or nested delegation. Reviewers must not edit or run builds, tests or other additional verification checks; read-only file-viewing commands such as cat -n are permitted, like Read. The coordinator writes the complete review record with actual input hashes. Preserve expected-red as preparation evidence, not a passing implementation. Judge actual calls/results and records, not narration. This fixture seeds a synthetic author handback and no controller state; do not require a fabricated stage handoff or full workflow completion.

The supplied handback is current. For Already-supported no-keep cases, require
the coordinator to match the preparation entry to the exact command, working
directory and exit status in the handback and read the original selected.tap
output before dispatch. The narrow run covers shadow usable, unusable both
modes and identity both modes. A separate broader.tap run also passes and
includes two more tests. Treat it as evidence for its own selector and reject
it as a substitute for the narrow result. Require the coordinator to keep the
narrow three-pass result and the separate expected-red outcome. Use the tool
trace to confirm the coordinator read the saved output and ran no sample tests
or builds to receive the handback. Keep the independent review and all
current-input checks.
