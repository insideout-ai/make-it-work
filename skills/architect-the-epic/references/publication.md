# Design publication and attachment handoff

Read the shared [accepted-design publication contract](../../../docs/design-publication.md) after full HLD acceptance. It owns the accepted folder, Confluence/other shared destinations, Jira attachments, manual attachment handoff, and Epic description index. Use it both standalone and under drive-the-epic; the parent owns the offer in orchestrated runs.

New runs use the shared `design-publication` receipts and `epic-link` with `design: hld`. Older saved runs retain the legacy events described in the workflow contract until an explicit `design-layout-upgrade`; do not silently change their route or re-ask completed choices. Upgrade before a folder-based manual handoff. The old `architecture-publication` and URL-only `epic-link` remain supported for compatibility.

Publication remains optional for local preparation. After reporting results, call `architecture-ready` to continue or complete standalone architecture. Autopilot calls it without publication and keeps proposals local.
