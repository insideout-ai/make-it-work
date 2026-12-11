---
tags: [slice-the-epic]
allowed_tools: [Write]
max_turns: 24
timeout_seconds: 420
runs: 1
---

/make-it-work:slice-the-epic --autopilot

Epic: Save and recover drafts. Goal: writers can continue their own unfinished work after restarting the browser.

Use the already chosen functional approach and these stable boundaries: S-1 Create draft; S-2 Resume draft; S-3 Audit recovery. No other slices are needed. S-2 requires S-1's persisted draft record; S-3 requires S-2's recovery result. Do not invent a direct S-1 -> S-3 edge. Record a recommended-only S-1 before S-3 relationship to get creation feedback early; it is not another hard edge. The first useful release is S-1 and S-2.

These are the complete accepted requirements and design constraints for this exercise; there are no separate design documents or delivery phases to fetch. POST /drafts persists {id, version, content, ownerId}. GET /drafts/{id} supplies that record to resume after a browser restart. Resume verifies ownerId against the signed-in writer; a different owner's draft is unavailable and its content is never exposed. Existing draft IDs and versions remain compatible. Deleted drafts are unavailable. Editing content and restoring deleted drafts are excluded from S-2. Successful resume emits {draftId, version, outcome: "resumed"}; S-3 consumes that result for recovery auditing. This is an accepted interface contract, not a proposal. S-2 has an external prerequisite: the recovery environment must support browser-restart simulation. Retention duration remains an explicitly unresolved product decision: do not invent a TTL or promise indefinite storage. Keep this question in the affected brief and qualify readiness.

Write the complete local backlog and individual briefs using these facts. The individual S-2 file must be understandable by a reader given only that file. No Jira access or publication is requested.
