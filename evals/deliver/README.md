# Deliver eval

`deliver-no-package` is the smoke safety case. It checks that `/make-it-work:deliver DEMO` refuses to publish when no completed package-enabled run exists. The executable delivery helper is covered separately by local Git-remote and fake-PR tests in `skills/implement/scripts/deliver.test.mjs`.

Those local tests also exercise delivery-driven dashboard updates: offer/decline,
approval, live running snapshots, commit-hook stops, PR failures, multi-repo
partial completion, legacy journal resume, and final delivery links. They verify
that implementation state and package approval remain unchanged, rendering
failure stops further publication, and runs without HTML are not backfilled.
Repository-specific GitHub PR access is checked before any repository's staging,
commit or push. SSO failure cases assert unchanged index, HEAD, remote refs and
working status, including failure in a later target repository. Later PR-write
failures still exercise partial delivery and explicit resume without duplicates.

Run `node evals/run-suite.mjs full --case=deliver-no-package` after signing in to Claude Code, or `node evals/validate.mjs` for the credential-free inventory check.

WF-102 advisory observations are covered by `delivery-observations.test.mjs` and
the delivery integration fixtures: real disposable remote-base movement,
non-main bases, divergence/shallow history, status normalization, bounded and
sanitized provider failures, receipt-before-read ordering, interrupted snapshot
recovery, historical snapshots, dashboard disclosure, and restart context even
when package validation fails. These are credential-free deterministic checks;
no real PR or alignment operation is performed. The existing fresh-run/reuse
route handles user-triggered revalidation after separately requested alignment.
