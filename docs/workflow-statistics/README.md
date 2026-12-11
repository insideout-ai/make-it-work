# Workflow review statistics

Maintainer ZIP reviews collect anonymous cost, Story Points and timing statistics separately from workflow findings. The first successful recording generates `data.json` and `summary.md` here; no historical sources are automatically backfilled.

See the [statistics procedure](../../skills/feedback-on-session/references/statistics.md) for extraction, read-only Jira enrichment, assumptions, coverage and persistence.

Missing estimates default to 1 SP for Bugs and 2 SP for Stories, visibly marked as assumed. Recorded estimates take precedence unless explicitly overridden. Group sessions by ticket and count its SP once. Missing or zero SP do not enter per-SP averages.

Captured API-equivalent cost is not an invoice. Reported workflow time includes waits and may cover only one run. Net time is unavailable unless explicitly measured. Cost and timing averages show separate eligible populations; filtered rows exclude identified partial or uncertain timing. Outlier sensitivity does not remove observations from the main result.

Only sanitized statistics belong in Git. Private identity mappings and working candidates remain under ignored `make-it-work/feedback-statistics/`. Losing the map requires restoration or explicit reconciliation, not guessed cross-batch identities. New statistics do not create finding occurrences or authorize fixes.
