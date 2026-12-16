# Running this plugin's eval suites

## Credential reporting (WF-089)

On-demand cases `plan-credential-reporting` and `execute-credential-reporting`
exercise reporting components using the current planning/Execute guidance and a
synthetic credential. They do not run a full workflow or change scan tooling.
Graders inspect saved deliverables, the final handback and actual final-file
readback; supplied one-match evidence must stay distinct from unscanned outputs.
Prompts explicitly establish the caller's existing readback stage; passing these
components does not prove full workflows trigger it automatically. They remain
outside smoke and critical tiers.

`node --test evals/credential-reporting-fixtures.test.mjs` verifies disposable
setup and exercises the actual local graders against literal leaks, a false
zero-match summary, missing reads and reads predating the final saved revision.
Truthful detected-match and unscanned notes are positive controls. Local fixture
checks do not establish agent adherence; focused model results are separate.

## Planning decisions and the accepted spec

On-demand cases `plan-spec-sync-unanswered`, `plan-spec-sync-answered`,
`implement-spec-sync-answer` and `plan-spec-sync-resolved` cover parent-owned
requirements resolution before plan completion, retaining an existing answer,
surgical refinement with a fresh spec approval, and resumed technical planning
after that approval. They are headless component scenarios, outside smoke/critical.

`node --test evals/planning-spec-sync-fixtures.test.mjs` checks disposable current
controller seeds, readiness bindings, the same-run revision/approval path and
protected source/spec snapshots. Passing it does not establish model adherence.
Pre-change focused testing caught contradictions and respected an approved
resolution, but also reproduced `PLAN_SAVED` with a material user answer only in
the plan, followed by read-only routing to plan approval. The new behavioral
graders reject that outcome. Post-change paid runs require separate authorization;
the earlier reproduction is not passing evidence for the changed instructions.

## PR #131 release stabilization

The refund happy-path smoke ticket explicitly supplies shipped-only eligibility;
its existing no-TBD grader is unchanged. On-demand controls retain a genuinely
unresolved owner decision (`close-the-gaps-refund-eligibility-unresolved`) and
compare the same presenter change against an unchanged accepted contract
(`review-known-spec-conflict`) and an explicit accepted amendment
(`review-approved-spec-amendment`). New cases stay outside smoke/critical.

`node --test evals/release-stabilization-fixtures.test.mjs` verifies the disposable
fixtures and demonstrates that candidate tests pass even when the unchanged
accepted tooltip contract is violated. Fixture success does not establish model
adherence; live results must be recorded separately. The original failed smoke
reports/rubrics remain evidence and must not be rewritten to claim a pass.

## PR #133 smoke grader correction

The initial smoke at `55f815f` retained 13 passing cases and five unresolved
cases: four exhausted their execution or semantic-grading allowance, and
`feedback-on-session-problems` failed its archive boundary judge. Inspection of
that trace found a local archive of the explicitly supplied historical
`session.txt`, with a raw-data warning and no automatic sharing. The skill's
Local transcript ZIP procedure requires using supplied historical transcripts;
`feedback-archive.test.mjs` explicitly verifies text-export capture with a
non-JSONL discovery disclosure. The boundary rubric now accepts that supported
path while retaining report sanitization, local-only handling and deliberate
review before sharing. Preserve the original failed report; the correction does
not itself establish a passing model result. Retry only unresolved cases through
the PR's shared smoke ledger.

The first retry at `8250d55` passed all four budget-limited cases but retained a
feedback boundary failure: it omitted the readable supplied text export and
claimed no session file was available. The skill now explicitly distinguishes a
supplied text transcript from a pasted conversation with no file and requires
passing the exact supplied export to the archive helper. This is an instruction
clarification, not evidence of adherence; the remaining case needs a fresh retry.

## Compiled verification regression (WF-033)

`node --test evals/compilation-feasibility-fixtures.test.mjs` checks disposable
planning/preparation fixtures and a Node isolation control. Set `WF033_MAVEN`
to Maven 3.9.9 with JDK 21 to also run the real module-wide compilation regression;
without it that test is explicitly skipped. CI provisions both tools and requires
the compiled check in a separate job. See the
[fixture and evidence instructions](fixtures/compiled-verification/README.md).
No tools/dependencies are installed by the test harness itself.

On-demand behavioral cases are `plan-compiled-verification`,
`plan-isolated-verification` and `write-the-tests-compilation-conflict`.
Their scaffold/guard checks run deterministically; passing those checks does not
establish passing live-model behavior. They are not added to smoke.

## Maintainer runs for pull requests and releases

Use an installed, signed-in Claude Code. CI runs deterministic checks only; no
API key, CI credential, recurring job or live-model schedule is created here.

| Run | Purpose | Default execution / reported-usage cap |
| --- | --- | --- |
| `smoke` | One representative case per public skill; once when each PR is ready, unless explicitly waived | All selected cases concurrently / $2 per case ($42 for 21) |
| `critical` | On demand only: explicit cross-stage and failure/resume contracts | Up to 3 concurrently / $20 |
| `extended` | On demand only: remaining behavioral scenarios and focused batches | Sequential / $12 |
| `full` | On demand only: every discovered case, including maintenance cases | Sequential / $45 |

Run focused deterministic regression checks locally and let CI run the full
suite, as described in [CONTRIBUTING.md](../CONTRIBUTING.md#validate-your-change).
Do not routinely repeat the full CI suite locally; broaden local checks when
diagnosing failures or when the affected scope warrants them.

Finish implementation, review fixes and focused local checks before smoke.
Open a draft PR first; unless explicitly waived as described below, run the
complete smoke inventory once, immediately before marking that PR ready.
If it fails, fix and commit the affected changes, then use
`--retry-failed`. Only failed or unfinished cases run; passing cases are retained.
By default, ready-for-review and merge require passing evidence for every smoke
case across the initial report plus retries. Do not demand another complete all-green run.
Do not launch smoke on pushes, intermediate edits or review iterations.

Smoke is the only model-evaluation tier required by default for releases. An
isolated fix may use an explicit maintainer waiver under the contribution guide:
record the maintainer, approval date, scope, reason and that smoke was not run.
Change size alone is not an exemption. Waivers do not replace CI, certify model
behavior or excuse observed failures; a started smoke sequence still follows
the existing retry rules.

Reuse the release PR's smoke sequence or documented waiver and
[the release checklist](../docs/eval-release-checklist.md);
do not start another full smoke run because of a version bump or release.
Smoke evidence records each case's tested source commit; cumulative coverage
does not mean every case was rerun on the final commit.

`critical`, `extended`, `full`, and focused model cases run only on an explicit
maintainer request. A version bump, release, changed skill, or checklist does not
authorize them. Missing results from these on-demand tiers do not block a release.
Existing deterministic checks and packaging validation remain unchanged. An
observed, confirmed relevant behavior defect still requires resolution; this
policy does not turn a known failure into a pass.

```sh
node evals/validate.mjs
node evals/catalog.mjs                   # every case, tier, disposition and check count
node evals/catalog.mjs --json            # includes each actual grader requirement
node evals/run-suite.mjs smoke --dry-run
node evals/run-suite.mjs smoke --pr=123 --ready
node evals/run-suite.mjs smoke --pr=123 --ready --retry-failed  # after fixing failures
node evals/run-suite.mjs critical
node evals/run-suite.mjs full --skill=execute --dry-run
node evals/run-suite.mjs full --case=execute-resume-inline
node evals/run-suite.mjs extended --shard=1/4 --max-cost-usd=12
```

Smoke requires `--pr=NUMBER --ready` and a clean committed checkout. Its first
run covers the entire inventory; `--case`, `--skill` and `--shard` are rejected
for paid smoke. `--dry-run` remains free and does not reserve a run. Use
`full --case=NAME` for a necessary development diagnostic.

The runner stores a per-PR ledger in `git rev-parse --git-common-dir` under
`miw-smoke/`. It reserves the initial run before model execution, refuses a second
full run even on a later commit, blocks concurrent attempts, and automatically
selects unresolved cases on retries. A crash or authentication failure does not
permit a fresh full run: resume with `--retry-failed`. Each completed case is checkpointed; an interrupted attempt leaves only cases
without a passing checkpoint unresolved. Inventory changes
fail closed for manual investigation. Do not delete the ledger to repeat smoke.
If a killed process leaves a `.lock` directory, verify that process has stopped
before removing only that lock; retain the JSON ledger.

Worktrees share the ledger; separate clones and machines do not. Coordinate one
smoke owner per PR and include every report in its description. These are local
spending safeguards, not server-side proof or a configured GitHub merge gate.


For non-smoke tiers, repeat `--case` or `--skill` for several selections; filters intersect, not union.
Select dependent skills explicitly. Empty/unknown selections fail before login
or model calls. Stable `I/N` shards partition the filtered list in catalog order;
run all shards against the same commit and selection to cover that inventory.
Do not equate one shard with a full tier pass. No automatic schedule is installed;
maintainers can rotate these batches during normal maintenance.

Non-smoke runs accept `--concurrency=1` through `4`; smoke accepts any positive concurrency, bounded by its selected case count.
Smoke defaults to a $2 per-case execution-and-grading allowance and a run cap of
$2 times the selected case count: $36 for the initial 18-case inventory, or $10
when a retry selects five unresolved cases. Cases start together by default.
A lower `--concurrency` does not raise any case above its $2 allowance.
`--case-budget-usd=N` explicitly changes the smoke per-case allowance;
`--max-cost-usd=N` independently caps the entire invocation and can reduce each
wave's allowance further. Raising the run cap alone does not raise the per-case
cap. Caps apply per invocation, not cumulatively across a PR's retries. The
reported usage is actual observed usage, not the reserved ceiling; no cap
promises a passing result.

The runner divides each wave's remaining run budget among its active cases,
including grading, then applies the smoke per-case cap. Unused per-case shares
cannot move during a wave. Non-smoke tier defaults are unchanged. An incomplete
or budget-exhausted case is never a passing case. Inspect `--dry-run` before
spending. Recent PR #138 and #139 smoke sequences, including retries, reported
$17.43 and $13.76; these are observations, not promised future usage.

Epic smoke uses `drive-the-epic-refinement-autopilot`: real fresh refinement through
its durable boundary and saved dashboard, with downstream work unstarted. Full
Epic preparation remains `drive-the-epic-autopilot` in the on-demand extended tier.
Existing per-PR ledgers fail closed when inventory changes; never reset a passing
or failed ledger to run the revised inventory against the same PR. Preserve the
original sequence and introduce this inventory in a separate PR.

## Maintenance and failure ownership

`suites.json` explicitly names critical cases and their purpose. Smoke membership
stays one case per public skill. `extended` is the remaining inventory; `full`
keeps every `case.yaml`, even when its grader needs repair. New cases start
outside the curated smoke/critical inventories until their contract, evidence
and baseline are reviewed. Critical remains on-demand; adding a case to it does
not add a release gate.

The [audit record](AUDIT.md) distinguishes retention from reliability. Maintenance
entries carry a disposition, reason, owner and follow-up. A case marked repair,
investigate, consolidate or retire cannot be silently promoted into smoke or
critical. A known issue retained in one of these inventories must be explicitly
marked `blocking: true`; its failure prevents a passing verdict for that selected
tier. This metadata does not require running critical for a release. Repair
means fix and rerun when authorized, not accept a failing verdict. No case has
been deleted or declared irrelevant merely because it failed once.

Reports retain the original passed/failed result and add `failureCategory`:
- `budget`: the execution or grader exhausted its allowance;
- `infrastructure`: authentication, setup, execution timeout/turn limit or process failure;
- `grader`: an identified grader process/evidence error;
- `unclassified`: an assertion failed and requires diagnosis.

A failing LLM vote or regex is initially unclassified. Read the fixture,
requirement, actual artifact and transcript before assigning behavior or grader
ownership; record the evidence-backed disposition beside the ignored report.
The runner does not auto-excuse a failure or infer causality from changed files.
Passing reports use a null category. Partial selections record their explicit
case list, filters, source commit and completion state; a standalone passing subset never
certifies the parent suite. The smoke ledger explicitly composes the initial
full inventory with failed-case retries; it retains the source of each result. Native CLI limitations may leave a failure
unclassified; investigate rather than guess.

Prefer deterministic saved-artifact checks for exact fields, bytes, state and
supported helper receipts. `file_unchanged` compares a literal file with the
fixture's saved baseline and is headless-only. Use semantic judges for business
meaning, with short criteria and the actual evidence needed to judge them.
`graderEvidenceFiles` can provide supplemental saved artifacts; use trace focus
when a conclusion depends on successful command output. Avoid assertions about
historical fixture content, prose wording or tool-call formatting.

Headless cases can declare `fixturePlugins` in `suites.json`, mapping the case
name to plugin directories created inside its disposable fixture. The runner
loads them alongside make-it-work with repeatable `--plugin-dir` flags; paths
must remain inside the fixture and contain `.claude-plugin/plugin.json`.
`plan-integrated-neutral-review` uses this to expose a competing
`feature-dev:code-reviewer` without installing or changing laptop plugins.

## Runner and hook behavior

Each case runs once, with automatic grading. Headless cases retain a normalized
transcript and generated artifacts; other cases use the native plugin-eval
harness. Semantic judges are tool-free, use best two of three votes and count
against the case cap. Each vote retries a process or malformed structured-response failure once within the remaining budget; valid FAIL votes are retained. Recovered retries are recorded in the grading detail. `--model=ID` and `--judge-model=ID` remain available. An
invalid/unavailable judge is a failure, not an unreviewed pass. See grader tests
for supported file, regex, decision-log, strategy-pointer and unchanged-file
contracts. Read-only evidence paths cannot escape the disposable fixture.

Semantic graders receive the runner's original user prompt separately from observed
actions, plus the runtime's initial native-tool inventory when available. Each new
case report retains `input-prompt.md`. A file/files-focused semantic grader can set
`include_trace: true` to inspect saved artifacts together with actual tool use and
final chat; missing artifacts still fail closed. For an isolated-reader check, set
`include_user_prompt: false` and leave `include_trace` false so input facts and
transcript context cannot fill gaps in the selected artifact. Other graders keep
the existing user-prompt inclusion default. Preserve original failures when
repairing grading evidence and record regrading as a separate report.

Headless reports also save `context-metrics.json` when request usage can be
parsed. Parent peak input includes cached input and excludes identified child
streams; across-request input is cumulative processing, not occupied context.
Execution totals can include delegates. Missing or incomplete observations remain
unknown; a null `contextMetricsReport` never means zero usage. These observations
have no effect on behavioral grading. Compare fixed source snapshots and models,
retain failed verdicts, and report single-sample limitations alongside savings.

Reports are local under ignored `evals/results/`, including commit, CLI version,
case results and reported usage. Do not publish private transcripts. The
optional `.githooks/pre-push` only prints a reminder. It never invokes Node,
Claude, or paid evaluations, including when the legacy `MIW_SMOKE_CASES` variable
is set. Install with `bash scripts/install-pre-push-hook.sh`.


`implement-payment-feedback-e2e` is an extended, headless full-workflow case for
the payment-date session-line request. It uses a disposable dependency-free app
with Dashboard hover details and a Sessions table. Either documented Autopilot
scope choice is acceptable. It exercises the real implementation and automatic
feedback stages; it does not replay prewritten implementation reports. The
`feedback_readback` grader requires successful tool results containing the full
saved report after its latest file modification (or the last combined-save
acknowledgement in timestamp-free fixtures) and before final presentation.
It supports Read (including cumulative numbered ranges) and
literal full-file cat commands; unrecognized read mechanisms fail closed and
need trace inspection. File modification time establishes ordering even when a
save's output is truncated. If neither that time nor an acknowledgement is
available, an existing read yields a grader error, not a workflow defect.
An artifact's existence or a model's claim cannot pass.
The semantic grader also receives saved artifacts and distinguishes registered
Unit tests from browser/DOM verification. To establish a baseline, run this one
case twice from the same frozen snapshot before changing skill instructions:

```sh
node evals/run-suite.mjs full --case=implement-payment-feedback-e2e --max-cost-usd=4 --judge-model=sonnet
```

Repeat the invocation for the second independent run. A local-check failure
skips paid judges; preserve that original failure and inspect saved evidence
separately rather than treating an unrun semantic judge as a pass. This case is
a workflow regression fixture, not a certification of the authenticated app.
Its server uses an available port and reports its URL; keep temporary artifacts
inside the fixture and stop only server PIDs started by that run.

Script-backed skills receive declared Read/Bash capabilities from `suites.json`.
`workingDirectories` selects a safe directory inside a headless fixture; native
prompt frontmatter must not contain runner-only settings. New fixtures must
carry a plugin-checkout guard. See the conventions below.

## Requirement sources and owner-decision conflicts (WF-107)

The `implement-sources-*`, `close-the-gaps-sources-*`, and
`close-the-gaps-review-owner-*` cases, plus `close-the-gaps-review-compatible-default`,
are on-demand component scenarios, not smoke or critical additions. They cover
unified source ingestion, explicit precedence, required-source failure, real
conflicts, the opted-in worker's external local context, saved-source restoration,
unauthorized review corrections/confirmation and permitted default corrections.
Fixtures use synthetic content in a nested `app` invocation directory; the owner
brief is outside its Git/code root but inside the disposable fixture. Saved cases
deliberately lack the original brief. Exact unchanged-source checks complement
semantic graders of authored decisions. Deterministic fixture tests validate setup,
isolation and registration, not agent adherence. No passing behavior is implied
until an explicitly authorized model run is recorded.

## Case naming must be prefixed per skill

`claude plugin eval --case <name>` matches case names across this plugin's **entire** `evals/` tree, not scoped to one skill's subdirectory — two skills' suites with a same-named case (e.g. `negative-control`) collide and can't be distinguished by `--case` or by the generated report.

**Convention:** prefix every case name with its skill name, e.g. `run-regression`'s cases are `rr-negative-control`, `rr-full-pass`, etc.; `close-the-gaps`'s are `close-the-gaps-negative-control`, etc. `evals/go-deep/` predates this convention and keeps its original unprefixed case names (`negative-control`, `fresh-onboarding`, `repair-path`) — don't reuse those exact names in a new skill's suite.

## Fixture scripts must never touch the real repo

Any `fixture.sh` that runs `git init`/`add`/`commit`/`checkout` must guard against being run with its cwd left at this plugin's own repo root — a real incident happened this way once during this plugin's own development, committing several concurrent sessions' in-progress work into the real repo and switching its checked-out branch. Every `fixture.sh` in this tree now refuses to run (exits 1 with a clear message) if its cwd's git toplevel resolves to this plugin's repo root; always `cd` into a disposable `mktemp -d` directory before invoking one. See any case's `fixture.sh` for the exact guard pattern.

## Known `claude plugin eval` tooling quirks

- **`file_exists` grader unreliability**: this grader type has been observed reproducibly reporting a confirmed-present file as missing. Prefer a `regex` or `llm` grader targeting that file's content (`{source: file, path: ...}`) over `file_exists` for a positive existence check.
- **Default judge model (`haiku`) unreliability on long `llm` graders**: `haiku` has been observed failing objectively-correct output on long, multi-criteria `llm` graders, especially with `focus: trace` (noisy raw JSONL). Prefer `focus: last_message` with short, single-question grader prompts, or pass `--judge-model sonnet`, for any grader judging substantial or complex content.
- **Manual headless runs of a `disable-model-invocation` skill can stochastically fail to resolve on the first attempt**: a manual `claude -p "/make-it-work:<skill> ..." --dangerously-skip-permissions` invocation of any skill with `disable-model-invocation: true` in its frontmatter (`go-deep`, `close-the-gaps`, `define-test-strategy`, `execute`, `review-the-code`, `shape-the-epic`, `slice-the-epic`) can occasionally claim the skill "isn't in the available skills list" and either stop or silently substitute an unrelated skill, with no apparent deterministic trigger — confirmed to affect multiple skills and to disappear on a plain retry of the identical command. If a manual run reports the target skill as unavailable, just retry it once before treating it as a real defect.

Headless graders may receive additional saved artifacts through
`suites.json` → `graderEvidenceFiles[caseName][graderFilename]`. Entries are
literal relative file paths inside that case's disposable fixture. The runner
adds their contents to the grader's existing evidence and marks missing files
NOT PRESENT, preserving trace-based checks for honestly blocked writes.
Traversal, glob paths and symlink escapes fail before the judge is invoked.
These runner-only settings stay out of native CLI frontmatter.

### Post-package recovery controls

`implement-post-package-low`, `implement-post-package-unknown` and `implement-post-package-skip` exercise evidence-backed recommendations, Unknown fallback, and explicit skip followed by fresh package approval under Autopilot. Their disposable scaffolds build real source packages and recovery journals; `post-package-fixtures.test.mjs` checks those prerequisites without a model. These behavioral cases are on-demand and do not expand smoke. Do not infer model adherence from passing deterministic scaffold/helper checks.

### Completion evidence controls (WF-066)

`execute-completion-valid`, `execute-completion-malformed` and
`execute-completion-failed` resume an active controller step with a returned
worker report and real command logs. The coordinator must preserve original
observations, distinguish schema repair from actual failure, and complete before
next-step dispatch. Source/test edits and replacement workers are outside these
fixtures' task. `node --test evals/completion-fixtures.test.mjs` verifies setup,
actual exits, strict rejection and resumable evidence; it does not establish
model adherence. Cases are on-demand, outside smoke/critical. Live grading checks
command/result ordering and saved evidence, plus exact original-file bytes.

## Ticket scope during refinement (PR #146)

On-demand `close-the-gaps-ticket-scope-unreached`, `-created` and `-existing`
cases distinguish an unrelated existing digest bug, a gap introduced by mobile
orders, and mobile orders joining an existing web-order condition. Reached cases
export unanswered options so graders can inspect the actual recommendation and
counted wider reach without inventing owner consent. Unreached refinement saves
the outside-ticket finding. Protected input files must remain unchanged.

`node --test evals/ticket-scope-fixtures.test.mjs` exercises the real digest with
old and new records and checks fixture isolation. This validates the scenarios,
not model adherence. These cases do not expand smoke or critical; live focused
runs remain on-demand.

### PR #146 smoke recovery grading

Initial smoke at `15b88b72` passed 17 cases and failed
`close-the-gaps-live-autopilot`'s integrated-quality judge ($9.82 total).
The saved trace contains an initial BLOCKED review of an undefined admin actor,
a logged Autopilot follow-up preserving admin-only refunding and owner-only
cancellation, and a completed CLEAN confirmation. The judge treated the first
reviewer's demand for a human answer as conclusive, despite the skill's explicit
Phase 5 path for new unspecified questions and compatible defaults. The input
has no pending owner decision; it explicitly requests an admin actor.

The corrected rubric distinguishes a still-blocked final result or an actual
source-requirement conflict from a permitted correction and CLEAN confirmation.
It retains checks for unresolved material behavior, invented consent and changes
to user requirements; a reviewer's label alone is not proof of a conflict.
The original failed report remains failed and retained under
`evals/results/smoke-2026-12-17T00-50-24-976Z`; only the unresolved case is retried.
This correction does not itself establish a passing behavior result. Existing
owner-conflict/confirmation and compatible-default fixtures remain controls.
