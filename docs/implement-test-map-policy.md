# Test maps in Implement

New Implement runs save `test_map_policy_version: 1`. Never add this marker or
its starting baseline to an existing run. Runs without it retain their saved
mapping requirements; standalone workflows retain their existing contracts.

Resolve the policy from the saved mode, not risk, autonomy, test changes, map
presence or strategy presence. Only `mode: tdd` enables mapping. Lightweight,
Planned and the period before mode selection disable it. Controller output and
frozen review context carry `test_map_policy: {version: 1, policy: enabled|disabled}`.
Forward that context, the exact state path and this contract to every stage,
implementation/fix worker and independent reviewer, including nested delegates.

## When disabled

Do not discover, inspect, query, assess, create or update test mappings. Do not
launch mapping workers, invoke map helpers, regenerate reports or plan future
map maintenance as part of this run. This applies to planning, implementation,
fixes, review, Final Sync and packaging. Neither an existing map nor changed
tests activates mapping. Stale/missing mappings produce no findings, blockers,
assurance penalties or deferred-work tasks in these modes.

Continue loading a repository's test-strategy skill when otherwise required for
commands, prerequisites, layers or test destinations. Exclude its Test Map and
mapping-related scan/maintenance instructions, including those in older skills
and CLAUDE.md. This explicit Implement policy overrides those map instructions
and unconditional mapping language in shared stage guides. Do not edit project
instructions to achieve the override.

The controller accepts omitted `test_map_maintenance` and reviewer `test_map`
results. It retains ordinary documentation preparation and required skill/rule
checks. No coverage assessment, new test requirement or substitute gate replaces
mapping. All existing testing and code-review responsibilities remain unchanged.
If a starting branch diff already contains map edits, preserve and include those
paths in delivery snapshots, but mark mapping semantics excluded by mode rather
than reporting a partial-review limitation.

At workspace initialization the controller mechanically records presence/type
and byte hashes for `.claude/testing/test-map.json` and
`.claude/testing/TEST-MAP.md`, including ignored, untracked or already modified
files. Newly approved repos receive their baseline when added; existing baselines
are never recaptured on resume, branch acceptance or review refresh. Before
review and completion it checks unchanged bytes without parsing map contents.
Unexpected creation, deletion or modification stops with the affected path;
preserve user changes and report the conflict rather than automatically reverting.

## When enabled

TDD keeps the existing shared mapping, maintenance, review and freshness
contracts, including bounded updates and honest unresolved evidence. This policy
does not weaken TDD gates or authorize full onboarding.

Maps may remain stale between TDD or explicitly requested standalone refreshes.
Do not refresh them as a side effect of a Lightweight or Planned run.
