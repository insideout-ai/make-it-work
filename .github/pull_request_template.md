## Summary

<!-- What changed, and what user outcome does it improve? -->

## Scope

<!-- Name the affected plugin metadata, documentation, or skills. Link the related issue when one exists. -->

Change type:

- [ ] Plugin or marketplace packaging
- [ ] Documentation
- [ ] Skill behavior
- [ ] Bug fix
- [ ] Other

## Validation

### Local checks

Focused regression commands, results and why they cover the changed behavior:

<!-- Include overlapping behavior from both branches when resolving a merge. Run broader checks when warranted; do not routinely duplicate the full CI suite locally. -->

- [ ] `git diff --check`
- [ ] I loaded the plugin with `claude --plugin-dir .` and manually tested the affected workflow, or explained below why manual testing does not apply.

Manual test and result:

Additional local validators or broader checks, if applicable:

### CI results

- [ ] All CI checks passed for the current PR head.

CI run and tested commit:

<!-- CI runs the full deterministic suite, eval harness/inventory, strict validators, compilation fixtures and clean-install checks. Local results do not replace CI. -->

### Paid smoke

<!-- Smoke is required by default. Select one outcome; small size is not an automatic exemption. See CONTRIBUTING.md for the waiver and retry rules. -->

- [ ] Smoke ran once when this PR was otherwise ready; only failed/unfinished cases were retried, and every case now has passing evidence.
- [ ] A maintainer explicitly waived smoke for this isolated fix; smoke was not run. Maintainer, approval date, scope and reason:

Initial smoke report (`node evals/run-suite.mjs smoke --pr=NUMBER --ready`):

Failed-case retry reports (`--retry-failed`), if any:

Failed or human-reviewed cases and disposition:

<!-- Include a concise scenario and outcome. Remove private source code, credentials, and customer data. -->

## Compatibility and migration

<!-- Note any changed command, workflow, output, dependency, or user action required after updating. Write "None" when there is no compatibility impact. -->

## Checklist

- [ ] This pull request is focused on one outcome.
- [ ] User-facing behavior and installation guidance are documented where needed.
- [ ] I did not bump the plugin version unless this pull request prepares a maintainer-approved release.
- [ ] I removed sensitive information from descriptions, logs, screenshots, and fixtures.
- [ ] I followed [SECURITY.md](../SECURITY.md) for any vulnerability-related details.
