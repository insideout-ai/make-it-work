# Coordinator instruction loading

## Outcome and six phases

The implementation changes instruction loading only. Stage reasoning remains
inline; runtime controllers, schemas, version rules, flags, hooks, approvals,
evidence requirements and delivery permissions are unchanged.

| Phase | Work and result |
| --- | --- |
| 1. Baseline and map | Captured source hashes, direct loading bundles and operation boundaries. |
| 2. Startup pilot | Split future procedures and workspace/isolation operations from the common startup route; retained failed candidates. |
| 3. Pilot validation | Cleared for the route-specific startup case: lower observed peak/cumulative input, same saved mode and protected scope. |
| 4. Implement | Added shared planning/execution procedures plus selected Planned/TDD guides. Local checks and focused Planned candidate passed; follow-up TDD failures led to explicit saved-resume/reviewer loading boundaries and a passing unchanged model grader. |
| 5. Drive the Epic | Split controller procedures and defer design, slicing and finalization entry instructions. Both candidates passed behavior checks. The revised entry defers future stages correctly, but its context-efficiency gate did not clear. |
| 6. Assessment | Keep the documentation routing pattern; defer a runtime resolver and user-interaction changes. |

Users retain the existing choices, questions, checkpoints, outputs and inline
execution. The design moves toward a compact coordinator contract and selective
procedures. It does not provide Matt's fresh stage contexts, parallel task-graph
execution or sandbox runtime.

## What loads when

- Keep startup routing, repository prechecks, common checkpoint/input ownership,
  saved-root validation and standing rules available before startup actions.
- Resolve workspace/session routing first. Load full workspace operations for a
  workspace/private-session contract, and isolated creation only when selected.
  Retain shared base-lag warnings for applicable current-checkout workspace previews.
- Load stage integration after Context check and before the first/resumed stage.
  Also load repeated-report handling before consuming any native delegate result,
  including a terminal or interrupted run.
- Read stage-event payloads before the named mode/review/finalization operations;
  execution, testing, compaction and completion procedures load at their operations.
  Saved TDD/legacy routes retain their preparation, scope and recovery contracts.
- Planning and execution load their shared procedures and the selected route.
  Required stage entrypoints and integrations still load. Planned does not open
  the coordinator's TDD guides or perform TDD-only readiness/preparation.
- Epic refinement, design, quality, evidence and implementation procedures load
  from their owners before their events. Standalone architecture and integrated
  detailed design explicitly load the same authoritative design procedures.
  The Epic entry loads design, slicing and finalization instructions only when
  their corresponding stages or optional operations apply.

Read complete guides separately; recover missing/truncated content in adjacent
ranges rather than repeating a complete read. Reuse current loaded instructions
unless an explicit loading gate, changed source or resume/compaction contract
requires another read. Required project guidance and full artifact/report
readbacks take precedence. No required evidence is shortened to meet a size target.

## Preservation and static measurements

Original source commit: `b5608131c20b9e932fc9c090e60bf2d7aee30edc`.
Frozen inventories:

- [Implement](../skills/implement/assets/startup-loading-baseline.json)
- [Drive the Epic](../skills/drive-the-epic/assets/instruction-loading-baseline.json)

Tests hash each extracted section and reconstruct the original controller and
routing references. Phase extraction separately reconstructs the captured
pre-extraction planning/execution guides. Existing guide anchors remain as loading
pointers. Entry reconstruction preserves hooks, flags and standing behavior
outside the intentional loading additions. The inventories are measurement and
preservation evidence, not runtime instruction resolvers.

New guides use a single newline at EOF. Preservation metadata retains any removed
separator newlines so reconstruction still verifies the exact original hashes.

| Static source bundle/reference | Original Unicode characters | Current |
| --- | ---: | ---: |
| Implement direct entry/startup bundle | 89,752 | 64,309 |
| Epic direct entry/controller bundle | 92,606 | 58,868 |
| workspace.md routing reference | 14,828 | 3,277 |
| session-worktrees.md routing reference | 16,307 | 2,955 |

Implement's direct bundle is 28.3% smaller; Epic's is 36.4% smaller. The last two
rows are additional conditional/transitive routing references, not part of the
first row's direct bundle. Deferred procedures remain in the plugin and load
when needed. These are source-character measurements, not tokens, complete
startup usage, remaining capacity, or cost/latency guarantees.

## Runtime evidence and budget

The user authorized a cumulative $20 pilot cap, including earlier runs. Reported
execution-plus-grading usage recorded so far is **$18.0239**, leaving **$1.9761** of the cap. The initial diagnostic runs are complete. The user subsequently authorized
focused follow-up testing; its results and revised spending are recorded below. Unknown/incomplete execution
usage reserves its full run cap instead of being treated as zero. Reported usage
is not an invoice. No recurring paid evaluation schedule was added.

All completed runs below used `claude-sonnet-5-6` on Claude Code 2.1.352. Cases use
frozen plugin snapshots and disposable fixtures. Both arms of each comparison
use the same prompt and fixture definition. Raw reports, original verdicts,
source hashes, reprocessed metrics, artifact audits and the budget ledger remain
local and ignored under
[`evals/results/coordinator-startup-pilot-2026-12-22/`](../evals/results/coordinator-startup-pilot-2026-12-22/).
They have not been published.

| Run | Case verdict | Parent peak incl. cache | Cumulative parent input | Usage incl. grading | Host denials |
| --- | --- | ---: | ---: | ---: | ---: |
| Original startup | passed | 108,135 | 880,795 | $0.5316 | 0 |
| First startup pilot | passed | 113,978 | 1,654,001 | $0.6611 | 1 |
| Read-recovery pilot | passed | 116,959 | 1,253,161 | $0.6330 | 1 |
| Controller-split pilot | passed | 115,840 | 926,935 | $0.5741 | 0 |
| Route-specific startup | passed | 101,231 | 745,781 | $0.4841 | 0 |
| Original Planned | failed | 169,429 | 2,817,222 | $1.3787 | 0 |
| Selected Planned | passed | 178,496 | 2,700,190 | $1.4594 | 0 |
| Original Epic | passed | 129,308 | 1,797,196 | $1.1775 | 0 |
| Controller-split Epic | passed | 154,749 | 1,896,975 | $1.2433 | 0 |
| Selected-entry Epic | passed | 160,834 | 1,980,951 | $1.3673 | 0 |

### Startup gate

The selected route-specific startup sample reduced observed parent peak from
108,135 to 101,231 tokens (**6.4%**) and cumulative parent input from 880,795 to
745,781 (**15.3%**). Reported execution-plus-grading usage fell from $0.5316 to
$0.4841 (**8.9%**); execution duration was 45.946 versus 42.438 seconds. This is a
single scoped observation, not a general performance claim. Later loading-boundary
clarifications are source-checked but were not rerun against this startup prompt.

Both runs passed the scope grader and independent checks: all 16 protected files
and all three repositories' HEADs/branches were unchanged, Git status remained
clean, both paused after Context check before refinement, and both retained
Interactive autonomy with Autopilot queued. The selected run had no host denial.

The first two startup candidates did not demonstrate context savings and had
host auto-mode refusals of batched checkpoint commands, with a different saved
queued-mode setting. The controller-only split retained the correct saved state
but still used more peak input. All results remain retained. No permission rule
or checkpoint operation was changed to get around a refusal.

The original submission of the first baseline was rejected before any model run
because payload transfer/spending authorization was missing. The user subsequently
authorized the runs and then the cumulative $20 cap; that initial rejection had
no model usage.

### Planned-stage validation

The on-demand `implement-planned-instruction-loading` case starts at a real Plan
state seeded through the controller with a supplied accepted spec. It tests plan
authoring, validation, handoff and the requested pre-execution pause. The fixture
itself has a deterministic check and uses no production state.

The candidate passed its route grader and source/test immutability checks. Its
trace loads planning-common.md and the Planned contract without planning-tdd.md,
TDD readiness, a testing-scope question or Write Tests. It saves a valid Planned
plan and pauses in Execute with execution not started. Existing stage entrypoints
may contain reusable TDD text; that is distinct from following the TDD route.

The original Planned baseline's grader failed on project-guidance loading
evidence. Its original failure is retained. The candidate passed after a
FAIL/PASS/PASS judge sequence. This pair is qualified and does not establish a
Planned peak-context reduction: recorded peaks were 169,429 and 178,496 tokens.
The candidate also disclosed a stopped probe command and a corrected logging
input. Do not convert this into an all-workflow efficiency claim.

### Epic runtime validation

The original and controller-split refinement-only Epic cases passed. The first
candidate passed all ten graders with no host denial, retaining the unknown
requirements and the refinement-boundary pause without architecture/LLD/slicing,
publication or implementation launch. Its peak input increased from 129,308 to
154,749 tokens, so it did not establish a context benefit.

A further candidate defers the entry skill's design, slicing and finalization
sections as well. Preservation checks reverse the relative-link rebasing and
reconstruct the original entry exactly. It passed all ten graders without a
host denial. An independent state audit confirmed the refinement-boundary pause,
11 explicitly deferred questions, a saved quality report and no downstream
architecture/LLD/slices or implementation handoff. The trace did not load the
deferred design, slicing or finalization entry guides.

Despite correct conditional loading, this sample used 160,834 peak input tokens
versus the original's 129,308 (24.4% higher), and 1,980,951 cumulative input
versus 1,797,196 (10.2% higher). Execution lasted 154.894 versus 133.258 seconds.
The Epic behavior gate passed; its context-efficiency gate did not. The smaller
entry/controller source bundle is not evidence of lower end-to-end context.
These single samples do not isolate the cause of the difference. Stop further
optimization here rather than treating repeated pilots as proof of savings.

## Local validation and limits

- 129 focused Implement/controller/input/compaction/Planned integration,
  extraction, metrics and fixture checks passed.
- 76 focused Epic controller/preparation/refinement/extraction checks passed.
- Seven startup-hook and four review-scope checks passed earlier in the pilot.
- Current preservation/anchor/destination checks, strict skill validation,
  eval inventory validation (308 cases; smoke remains 18 skills), and diff checks pass.

The normal CI and release/PR smoke requirements still apply. These on-demand
cases are not a full smoke run or release certification. The source/test immutability
checks and saved artifacts do not prove arbitrary future model behavior.

Useful local commands:

```sh
node --test skills/implement/scripts/startup-loading.test.mjs scripts/epic-instruction-loading.test.mjs
node --test evals/context-metrics.test.mjs evals/instruction-loading-fixture.test.mjs
node evals/validate.mjs
claude plugin validate skills --strict
git diff --check
```

Reprocess both sides of runtime comparisons with the same `contextMetrics`
implementation and their explicit `instructionRoots`. Plugin docs then count as
instructions, while application documents remain ordinary reads. Shell output
and persisted tool-output files can also contain guides: audit those payloads;
the `instruction-read` category alone is not a complete loading comparison.
Parent peak, cumulative processing, compactions, duration and reported usage are
separate measures. Inline stages still accumulate context across a long run.

## Phase 6 assessment

Keep operation-specific documentation loading as the implemented approach. A
controller resolver is not justified by these results yet: it would introduce
another interface and duplicate selection policy. The mixed runtime results
also rule out claiming that this change generally gives users more context
capacity: only the scoped Implement startup case demonstrated a reduction.
Epic context efficiency remains an unmet goal requiring separate evidence
before any performance claim. No controller API/schema,
version migration, user flag or new worker dispatch was added.

Keep the current user questions and approval boundaries. The pilots did not
establish which human interactions could safely be consolidated. Any UX changes
need a separate proposal grounded in actual repeated interactions.

The remaining load includes required project guidance, stage integrations,
templates, quality review and actual evidence. It must not be removed merely to
improve context measurements. Fresh stage contexts, parallel Epic scheduling,
new testing methodology and sandbox integration remain outside this change.


## Follow-up validation

The follow-up investigates the Epic increase before repeating performance claims.
Its initial allocation was $10; observed behavior failures redirected spending
to diagnosis and loading-boundary corrections. Each further run is capped against
the remaining cumulative $20 allowance before it starts. It does not start PR
smoke, commit/push changes or change workflow permissions or user interactions.

### Existing Epic trace analysis

| Observation | Original Epic | Selected-entry Epic |
| --- | ---: | ---: |
| First observed parent input, including cache | 40,695 tokens | 36,770 tokens |
| Peak observed parent input, including cache | 129,308 tokens | 160,834 tokens |
| Parent requests with usage | 19 | 17 |
| Observed tool-result text | 154,982 characters | 240,147 characters |

The selected entry begins with less observed input, but accumulates more later.
The original uses selected Close the gaps ranges and deterministic-artifact
excerpts; some shell results are persisted/truncated. The candidate reads those
guides completely. Original behavior graders did not certify complete instruction
loading. Both runs also generate different artifact text and execute different
command sequences. Tool-result characters are neither tokens nor a causal token
accounting. The old peak comparison remains a valid observation of those runs,
but it does not isolate the effect of relocating coordinator instructions.

Retained analysis lives in `epic-trace-analysis.json` and
`epic-trace-summary.json` in the ignored evidence directory. No original verdict
was changed. A further controlled pair uses the same explicit complete-guide
reading instruction in both arms; it is a different diagnostic prompt, not a
repeat or replacement of the original case results.

### Recovery and later-stage coverage

Focused deterministic checks exercise current and legacy compaction waits,
continuation from disk, drift rejection, design/LLD review and invalidation,
stage binding, review reconciliation, final packaging and completion disclosures.
Model probes cover a saved Epic slice revision and a saved TDD Execute-to-Review
transition. These are supported saved-run diagnostics, not full fresh end-to-end
execution or proof that actual host compaction occurred.

The Epic scoped-resume model case passed ($0.4121), preserving the requirement,
unaffected slice semantics and slice IDs while completing only the requested
S-2 revision. It loaded the deferred slicing guide and finished preparation
without implementation. Its legacy fixture does not exercise new-run design QA
or evidence/launch offers.

The saved TDD review case failed ($1.2466): it refreshed map baselines without
inspecting the assertions/source supporting its semantic claim and reran tests
unnecessarily during maintenance. Handoff application, documentation repair,
independent CLEAN review and the unchanged final-sync boundary passed. The same
case on the original plugin passed ($1.1903); both verdicts are retained. One
sample does not establish causality, and an original-version pass does not waive
the relevant candidate failure.

The failed trace loaded the bounded mapping procedure but only searched excerpts
of the shared mapping contract. The maintenance owner now explicitly requires
complete, separate reads of both existing procedures when the saved route actually
requires mapping, reusing current loaded copies. Planned/Lightweight exemptions,
semantic assessment rules, test-command policy and approvals are unchanged.

That first loading correction still failed ($1.2841). The parent inspected the
assertions/source, but the grader rejected its map reassessment record. The fresh
reviewer also ran a test without the required policy check/command authorization.
Neither failed verdict was regraded or waived.

Inspection then found an ambiguity in the new entry loading table: “when entering
TDD” could omit an already-TDD saved Resume. Its boundary now matches the original
standing rule: before any TDD testing-related work, including saved TDD/legacy TDD
Resume and Review preparation. Review explicitly forwards the full testing-scope
contract, saved scope and command inventory to each fresh reviewer; a parent's
loaded copy does not supply another context. A new regression check preserves
that boundary. This adds no authorization, question or mandatory rerun.

The unchanged case passed after this second correction ($1.5092). The trace shows
the parent full contract reads and the fresh reviewer's testing-scope load. The
reviewer ran the policy check and reused retained evidence without rerunning
tests. The existing semantic reassessment, authorization and final-boundary
grader passed. This is a focused behavioral result, not a statistical guarantee
or TDD context saving: peak input was 159,765 tokens versus 120,345 in the original
same-case baseline.

Follow-up deterministic checks: 97 Implement recovery/review/package/integration,
69 Epic design/LLD/stage-binding/finalization and seven fixture/metrics checks
passed (173 total in those invocations). The integration group includes eight
real red-to-green fixture executions. Two additional context-maintenance checks
and strict skills/inventory/diff validation passed after the loading correction.
Source-preservation/link checks also passed again. An exported-candidate local
installation check installed all 18 skills and verified all 3,317 files byte for
byte, including executable modes, in isolated configuration/cache directories.
Its source export is recorded separately; it is not committed-PR-head CI or
smoke certification. These numbers do not count unique coverage across earlier
overlapping invocations.

### Controlled Epic diagnostic

The additional prompt is identical in both arms and explicitly requires complete
separate reads of nine named refinement guides, including the shared deterministic
artifact guide. It preserves the original behavior rubric and refinement endpoint.
This is a stricter synthetic reading diagnostic, not the original ordinary prompt.

The original-plugin arm completed the product/refinement outcome but failed the
explicit complete-guide requirement ($1.3358). It read only lines 1–70 and 84–99
of the deterministic-artifact guide plus a heading search, and disclosed the
omissions. Its observed peak was 167,099 tokens, with cumulative input 1,971,527.
The candidate passed the unchanged graders and complete-guide requirement
($1.5357), with peak 172,604 and cumulative input 2,632,182. An independent state
audit verified the saved refinement-boundary pause and no downstream design,
slicing or implementation handoff. Both original verdicts remain retained.

The original arm's failed reading control prevents a clean performance comparison.
The candidate's stricter loading result does not demonstrate lower end-to-end
context or establish reliability across other runs. No additional paid runs are
scheduled; total reported execution-plus-grading usage is $18.0239 of $20.

| Follow-up run | Verdict | Parent peak incl. cache | Cumulative parent input | Usage incl. grading |
| --- | --- | ---: | ---: | ---: |
| followup-epic-resume | passed | 91,325 | 504,389 | $0.4121 |
| followup-tdd-review | failed | 132,870 | 1,403,223 | $1.2466 |
| baseline-tdd-review | passed | 120,345 | 1,423,788 | $1.1903 |
| followup-tdd-mapping-load | failed | 147,876 | 1,671,620 | $1.2841 |
| followup-tdd-resume-policy | passed | 159,765 | 1,673,342 | $1.5092 |
| baseline-epic-complete-guides | failed | 167,099 | 1,971,527 | $1.3358 |
| candidate-epic-complete-guides-final | passed | 172,604 | 2,632,182 | $1.5357 |

### Final testing assessment

The follow-up found a relevant saved-TDD loading boundary issue, clarified the
required resume/reviewer loading and passed the same behavioral case after that
correction. Failed candidates and the failed controlled original remain visible;
there is no all-green claim across every diagnostic attempt. These samples do
not isolate causal improvements or establish general model reliability.

The source-size reduction and scoped startup observation remain qualified as
above. Context savings for Epic and later TDD stages have not been established.
User questions, approvals, output contracts, inline stage execution and controller
interfaces are unchanged. No runtime resolver or worker-placement change was added.

The maintainer subsequently requested a commit, push, draft PR and patch-version
bump to 5.30.1. All model pilots above used frozen pre-bump 5.30.0 snapshots;
the version bump adds no further model-behavior evidence. Required CI on the final
PR head and the normal PR smoke sequence (or an explicit maintainer waiver under
CONTRIBUTING.md) remain before merge. The default smoke ceiling is $36, so the
remaining $1.9761 pilot allowance does not cover that default ceiling. No CI,
PR smoke or merge certification is claimed by these follow-up results.
