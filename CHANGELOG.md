# Changelog

All notable changes to `make-it-work` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project follows [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Add the visual-code-flow skill bundle. `visual-code-flow` draws the process behind a ticket, a request id or a pasted alert as a local page with flows, fixes to compare and a chat. `investigate-next` says what happened to one request, with cited evidence from logs, Mongo and MySQL through read-only helpers. `flow-kit` holds the page, its local server and the shared helpers.
- Keep everything about one organisation out of the repository: environments, known causes, playbooks and the service map live in local files that git ignores (`config.local.json`, `catalog.yaml`, `references/local/`, `flow-*.local.json`). `/visual-code-flow --init` writes their first version from the workspace, and `check-local.mjs` reports what is still missing.
- The flow page offers Implement only for a page that has a ticket. A page that began from an id or an alert and was diagnosed as a bug gets an **Open a ticket** button instead: the Claude session behind the page opens it in the organisation's issue tracker (Jira by default) and Implement appears once the ticket is on the page. A request that is not a bug offers neither.
- The skills never start an AWS SSO login themselves: they name the command and ask the person to run it. "Allow for this run" no longer covers shell commands in a run started from the page, and the page's Implement section works under a plugin install.
- The organisation's local files of the visual-code-flow skills (environments, known causes, playbooks, notes, the service map) are kept in `<workspace>/.claude/make-it-work-local/`, outside the skill folders, so a skills or plugin update never replaces them. Files an older install left inside the skill folders are still read, and `check-local.mjs` names them.
- `/visual-code-flow <TICKET> --spec <path> [--out <dir>] --no-serve` draws the page once from an accepted spec and ends: no server, chat, login or question, plus a short `handoff.md`. A page drawn this way never offers Implement.
- `/make-it-work:implement <TICKET> --visual-flow` draws the process around refinement, for a new run that asks for it. Before close-the-gaps it draws how the process works today (and the ticket's own solution, when it states one) and hands its open questions to refinement. After the spec is accepted it adds the agreed design to the same page and hands it to planning; a revised spec adds a revision. The run's dashboard embeds the page in a new Visual flow section and shows the first drawing as its own step before Refinement. When that drawing is ready, the run posts the dashboard link, opens the dashboard in the browser at the drawing, and waits before the first refinement question; Autopilot only posts the link. The dashboard reloads itself while a run is active; the framed page is reopened on the flow, fix, step and scroll position the person left it at. A drawing that fails never blocks the run, and no workflow phase or approval changes. Runs without the flag are unchanged.
- `/visual-code-flow <TICKET> --investigate --out <dir> --no-serve` is the new first draw-once pass: today's flows and the ticket's own proposal, with nothing proposed by the tool. `--spec` is now the second pass: it keeps what the first pass traced and adds the accepted design as a revision instead of redrawing the page.

## [5.30.2] — 2026-12-23

### Added

- Publish the final code complexity to an editable Jira Complexity field when the run has permission. Record Unknown in an empty field when risk was assessed and there is no current complexity rating.

### Fixed

- Use the approved remote starting commit for review, repository impact, assessment, and final packaging when creating a fresh worktree from that commit. Delivery checks freshness against the current PR destination.
- Check representative supported and rejected inputs during corrective work, and reconcile affected assertions when planning an escalated repair.
- Record passing Planned checks under the exact planned observation when they establish a clause, preserving partial probes and unobserved behavior in the evidence.

## [5.30.1] — 2026-12-22

### Changed

- Load Implement and Drive the Epic procedures when their stage or operation applies. Keep inline execution, existing questions, approvals and outputs. Split shared planning/execution guidance from the selected Planned or TDD route. Smaller startup instructions do not establish lower context use across complete workflows.

### Fixed

- Load the full testing-scope contract when resuming TDD into Review and pass it to each fresh reviewer, including the separate policy-check and command-authorization calls for needed live checks. Make the existing mapping-contract and current-evidence reads explicit, and reuse completed validation during documentation/map maintenance.
- Use literal absolute slicing-helper invocations so the existing preview hook can continue Autopilot into backlog generation; inline callers without active skill hooks continue directly after the visible preview. Keep Go Deep's completed or stopped phases explicit in its final summary.

## [5.30.0] — 2026-12-22

### Added

- Let projects opt in to a checker for draft tests. Test-driven preparation saves the approved base and file scope and verifies that the checker receipt matches the plan and every approved test or fixture. The requirement survives a restart. Lightweight runs can use the checker during authoring.

## [5.29.5] — 2026-12-22

### Fixed

- Save sequential execution when continuing a fix round with one new step or with inline execution. Leave the execution order unset when the user stops.

## [5.29.4] — 2026-12-22

### Fixed

- Show the expected current artifact path or filename when an Implement handoff names a historical report, wrong output category or wrong plan version. Show required flags immediately for invalid positional CLI arguments.

## [5.29.3] — 2026-12-22

### Fixed

- Check the test author’s exact command and saved output before independent TDD review. Skip redundant coordinator reruns when the evidence matches.

## [5.29.2] — 2026-12-21

### Fixed

- Resolve the ticket-qualified Lightweight report path before dispatch and reuse the returned absolute and artifact-relative paths, including saved flat-layout runs and fixes.

### Changed

- Keep implementation checks appropriate to the selected Lightweight, Planned or TDD route. Reuse supported unchanged worker evidence without automatic parent reruns or pristine-baseline work; preserve required project checks, TDD red/green observations, testing-scope decisions and honest failure reporting.
- Document reliable file-list arguments and command exit-status capture. Add focused check-selection and required-check evaluation cases, workflow diagrams, and sanitized maintainer review/statistics records.
- Clarify that Epic spec quality review uses the caller's saved autonomy: automatic product-question deferrals remain allowed in Autopilot, while Interactive still requires answers or explicit user deferrals.

## [5.29.1] — 2026-12-21

### Fixed

- Check each edited test's saved inputs against its approved scenario and fix duplicated inputs within the authorized test files before independent review.

## [5.29.0] — 2026-12-21

### Added

- Fresh worktree previews recommend **Use latest remote base** when every selected repository has a configured `origin` remote. Selecting it fetches the selected remote bases and refreshes the same session's preview from exact commits before creation approval, preserving the source checkout and local work. Failed fetches offer retry or explicit creation from the displayed start.

### Changed

- Rename the worktree preview's **Back** option to **Change checkout choice**, making its return to isolated-worktree/current-checkout selection clear. Preview notes distinguish a selected remote commit from a stale local base.

## [5.28.0] — 2026-12-20

### Changed

- Step workers save their check evidence to a file and hand back a short summary. The main session records the file as written instead of retyping it, so execution uses less context and each step is recorded sooner.

## [5.27.0] — 2026-12-19

### Changed

- Restrict test-map work to TDD in new Implement runs. Lightweight and Planned skip mapping, maintenance and mapping review without adding a replacement coverage task. Guard against unintended map/report edits, preserve pre-existing changes, and retain older runs' saved contracts.
- New Planned and TDD runs in Step-by-step and Interactive pause once when refinement is finished, before planning starts, and show the `/compact` command at once: run it and say **continue**, or just say **continue**. This replaces the offer that came after the plan was accepted, on TDD runs only. Interactive pauses here before it continues as Autopilot. Runs started as Autopilot and Lightweight runs do not pause. Runs started before this change keep their earlier offer.
- When a spec, plan or test review comes back blocked, the correction round fixes the blockers only. Advisories are listed in the review record as not applied, so the confirmation review reads only the blocker fixes. Before, advisory edits made in the same round could become the next review's blocker.
- New work for an artifact that a worker already handed back (a new plan version, a revision, a correction round) goes to a fresh worker that reads the saved artifact, instead of waking the earlier worker with its whole investigation.

## [5.26.0] — 2026-12-17

### Changed

- Interactive asks every initial refinement question and, for TDD only, the testing-scope question, then continues as Autopilot for planning, test preparation, implementation and review. Repository, branch, ticket-update and delivery approvals are unchanged. Choose Step-by-step to be asked every stage question.
- Refinement sorts each gap before asking. A gap in another flow that the ticket's change does not reach is listed in the spec under **Noticed Outside This Ticket** instead of becoming a question. When the change does reach it and the condition already exists, the recommended option is ticket scope, and the wider option states its counted reach.
- For a requirement that must hold on every path of a flow, planning traces the flow once from its entry point and plans a scenario that asserts on the output itself. Plan review returns every uncovered instance together.
- When a plan review blocks again on a clause that already blocked an earlier review, the workflow runs one full trace, corrects every instance and takes one further review before asking.

## [5.25.0] — 2026-12-16

### Added

- Introduce Planned execution for fresh `/implement` runs and their callers: plan the work, execute it, and independently review the result while leaving testing decisions to the harness. Planned skips TDD testing-scope questions, readiness and test-preparation stages, and records actual verification evidence and gaps.
- Support `--mode planned`, Planned dashboards and final packages, and Epic children with Planned plans. Standalone skill defaults remain unchanged; historical workflows are not migrated.

### Changed

- Default Medium- and High-risk implementation work, including automatic Lightweight escalation, to Planned. Low-risk work remains Lightweight; TDD remains available by explicit user choice with its existing contracts intact.

### Fixed

- Preserve the durable execution-start journal when a non-Planned dashboard checkpoint is missing, so retrying the same dispatch retains its original start time. Planned still requires valid owning state before any dispatch record is created.
- Read Maven 3.9.9's SHA-512 checksum from the official Apache archive when provisioning compilation CI; Maven Central does not serve that checksum URL.
- Allow retained architecture versions in the smoke grader and evaluate the final document identified by the execution trace.

## [5.24.2] — 2026-12-16

### Fixed

- Delivery accepts Bitbucket Cloud and GitHub SSH origins on `ssh.bitbucket.org`, `altssh.bitbucket.org` and `ssh.github.com`, SSH URLs with a port, and SSH config aliases for a supported host. An unsupported origin error now shows the origin it saw, without credentials, and the accepted forms.
- A base branch that exists only on the remote is saved as its branch name instead of a remote-tracking ref, so delivery checks and pull requests target the real branch. Workspace selection, single-repository startup, review scope, final packages, branch renames and revalidation resolve such a base through the locally known `origin/<base>`; the worktree preview says so. A tracking ref can no longer bypass the base-branch guard.

### Added

- The delivery offer checks locally whether delivery can work before the user opts in: origin form, push URL, and provider credentials (`gh` installed, or a well-formed Bitbucket token). Blockers are listed on the dashboard and replace the Prepare delivery question when every changed repository is blocked; an unknown remote base and a commit hook without installed dependencies are reported as warnings. Network checks remain in preparation.
- Document the accepted origin forms and the `MAKE_IT_WORK_BITBUCKET_TOKEN_JSON` shape.

## [5.24.1] — 2026-12-14

### Fixed

- Keep change assessments current when staging or committing unchanged new files by generating tracked and untracked file diffs in a consistent path order.
- Show the last verified ratings with explicit `(stale)` labels when the assessed snapshot changes. Failed reassessments remain Unavailable with their failure reason, without recovering archived ratings.

## [5.24.0] — 2026-12-14

### Added

- Offer Save to Jira / Keep local after accepted Interactive refinement-only Epic preparation. Update only the provided ticket description, preserving its issue type and sub-tickets; idea/document input can create one Epic.
- Keep publication consent separate from the refinement boundary, with interruption recovery, remote-description change checks, verified read-back, and reconciliation before retrying uncertain writes. Autopilot stays local.

## [5.23.5] — 2026-12-13

### Fixed

- Save corrected Epic requirement candidates without completing refinement, then hand off the exact saved artifact after its bounded confirmation review. Preserve incomplete attempts rather than substituting an author-only check.
- Keep feedback collection checks separate from recommendations about historical session problems; do not imply unseen workflow rules.

### Changed

- Use a fresh refinement-only Epic scenario for smoke while retaining full preparation in extended testing. Run smoke cases concurrently with a default $2 execution-and-grading cap per case and a run ceiling based on the selected case count, including failed-case retries.

## [5.23.4] — 2026-12-13

### Fixed

- Verify delivery of standalone Autopilot slicing previews before backlog generation, and require the saved slice summary verbatim in completion chat. Preserve explicit user choices, parent-owned re-slicing and recovery tools.

## [5.23.3] — 2026-12-12

### Added

- Offer refinement-only Epic preparation, with a saved review boundary and explicit continuation into full preparation when requested.
- Run an available user-owned `miw-post-implement` skill after successful implementation completion, with saved outcomes and explicit handling when the skill is missing.

### Fixed

- Capture Epic session transcripts from the host-supplied path immediately after preparation completes, before a manual capture without that path can save an unavailable cost result. Retain Stop-hook fallback and reuse saved outcomes.

## [5.23.2] — 2026-12-12

### Changed

- Run approved Epic Autopilot batches in the current drive-the-epic session, with fresh sequential slice workers and monitored coordinator execution. Use no terminal picker or external-terminal launching; preserve single-slice launch, approval boundaries and explicit recovery.

## [5.23.1] — 2026-12-11

### Fixed

- Preserve implementation cost results across interrupted subprocesses and dashboard failures, enforce the full finalization budget, and recover verified abandoned accounting ownership without recalculation.

- Share live stage timers and formatting across Epic and Implement dashboards, including Finalizing, paused/stopped stages and fixed completed durations.
- Reinforce independent refinement review and the slicing approach preview before saving artifacts.

- Keep slice dependency-map arrows unlabeled for readability, retaining full dependency reasons in the implementation-flow table and slice briefs.

- Let newly launched slice sessions ask for their implementation autonomy mode unless the user explicitly selected one at launch.

### Added

- Show aggregate slice implementation in the Epic dashboard circle flow, with launch/input waits, reconciliation, linked child dashboards and combined Epic finalization before shared-batch completion.

- Add opt-in multi-repo Epic Autopilot with shared Epic checkouts, validated local checkpoint commits, interrupted-checkpoint recovery, and independent combined validation/package generation. Keep standalone Implement stage gates and delivery behavior unchanged; Epic publication remains a manual handoff.

- Offer opt-in sequential slice Autopilot after interactive Epic preparation, with approval-bound scope, resumable local coordination, dependency blockers and separate dashboard progress.

- Optional sequential slice launch in interactive macOS Terminal sessions, with checkpoint-based progress in the epic dashboard and isolated, best-effort reporting from linked Implement runs. Standalone Implement retains its existing workflow and approvals.

- Self-contained slice briefs for standalone and orchestrated slicing, with epic context, direct downstream obligations, and full-content Jira description rules.

- Group new Implement documents, reports and HTML previews into category folders, preserving saved flat runs, exact evidence references, and workflow controls.

- Group new drive-the-epic outputs into artifacts, slices, reports and mirrored previews, preserving existing run layouts and nested links.

## [5.22.0] — 2026-12-10

### Added

- Review new orchestrated HLD, LLD and backlog candidates through bounded, revision-bound semantic QA before existing approval or handoff gates, retaining records and explicit deferrals.

- Report Epic preparation elapsed time, recorded user waits and stops by dashboard stage, excluding completed-to-revision gaps and preserving timing coverage limitations.

- Bind new Epic stage submissions to their revision and semantic inputs; reject stale work before writing artifacts while preserving informational updates and exact retries.

- Persist meaningful Epic activity descriptions and last-update timestamps without changing workflow gates or approvals.

- Capture local session evidence for new completed Epic runs and show partial preparation costs by dashboard stage, with bound revision snapshots, replay-safe finalization and non-blocking failure handling.

- Refine new orchestrated epic drafts with close-the-gaps before approval; offer grouped product and architecture follow-up after slicing, with source-tracked questions, explicit deferrals, resumable document review and scoped re-slicing. Legacy runs and standalone skills retain their existing routes.

- Accept natural-language lists of requirement sources in Implement, retaining
  source requirements and decision provenance through refinement and resume.

- Break down new implementation cost estimates by dashboard phase, including repeated rounds, launching-phase agent costs and an Unattributed bucket; preserve existing totals and older saved records.
- Support Draft / Ready for review choices in optional delivery, including an Adjust PR readiness question, approval-bound previews and verified GitHub/Bitbucket creation. Preserve existing PR readiness and historical delivery plans.

- Gather cost, Story Points and evidenced workflow timing during maintainer ZIP reviews, with labeled missing-estimate assumptions, anonymous cumulative statistics and partial-run exclusions. Keep private identity mappings Git-ignored and net time unavailable unless explicitly measured.

### Changed

- Organize maintainer findings by evidenced workflow, separately from component ownership; provide Implement, Drive the Epic and Shared recommendation shortlists while retaining standalone/unknown cases and existing history.

- Make slicing summaries complete review documents with internal slice navigation,
  reason-labeled dependency arrows, a compact implementation-flow table and a
  full-backlog HTML table. Use the available page width, retain complete Markdown
  handoff files, and remove duplicate preparation sections and diagram-source
  disclosures from HTML previews.

### Fixed

- Reconcile Epic refinement answers with current inline and consolidated open items before approval; split mixed product/technical gaps early and require explicit user deferral for unanswered interactive product decisions.

- Close unused stdin for headless evaluation commands after supplying the prompt,
  so completed CLI sessions do not keep waiting for interactive input.
- Clarify that standalone test preparation needs its saved quality-review record
  before reporting stage success or directing the user to Execute.

- Preserve exact historical final-package and exception-report formats across
  readability updates, while versioning new report presentation.
- Refresh saved delivery dashboards after later alignment, pushes and merges
  using separate observations; preserve original receipts and review limits.

- Reconcile architecture diagrams with observed source and review acknowledged
  spec exceptions before a clean verdict. Clarify refund smoke eligibility and
  add unresolved-decision and accepted-amendment controls without weakening graders.

- Check verification feasibility with all prepared tests present: use evidenced
  compilation isolation or combine dependent implementation work, preserve
  independent checkpoints, and return missed sequencing conflicts before Execute.

- Preserve unchanged, frozen test preparation across one explicitly approved spec revision without resetting original authorization evidence; retain normal plan approval, readiness and test edit boundaries.

- Pause review corrections that change user requirements until explicitly resolved,
  including Autopilot; confirmation review checks authorization, not only landed edits.

- Have the Implement coordinator dispatch independent test review after candidate authoring, preserving review limits and resume history; fingerprint current review inputs with a portable Node command before acceptance.

- Keep assessment-enabled Implement runs current across delivery commits when only HEAD changes. Preserve exact revision evidence, content/base/branch invalidation, and strict standalone and PR assessment checks.
- Preserve final spec-review coverage and require actual reviewer discovery before test self-review; reject slice stages that reverse their own recommended sequence.
- Automatically attempt cost estimation after feedback and transcript collection, with a ten-second limit and nonblocking failure warnings; reuse saved results and retain existing locks and delivery cutoffs.
- Reject unfinished refresh commands in saved test strategies before pointer registration; retain report links and resolved commands.

- Clarify credential-safe wording in plan prose, execution evidence and scan
  summaries, with final-text checking during existing readbacks and truthful
  scope/counts without adding scans or approval steps.

## [5.21.3] — 2026-12-08

### Changed

- Surface detected local-base lag in the existing startup approval and add a
  collapsed-by-default Notes column to repository previews and dashboards.
  Preserve applied comparisons as startup history without adding questions,
  automatic synchronization, or changes to approval binding.

- Explain the purpose of newly generated reports and dashboards in plain language
  for product managers, QA, and engineers. Clarify workflow terms, response
  locations, and how to interpret verification, timing, cost, and delivery records
  while preserving recorded results, workflow behavior, and historical evidence.

## [5.21.2] — 2026-12-08

### Added

- Build shared test maps incrementally during Implement without requiring a test-strategy skill or full onboarding. Keep focused evidence freshness separate from inventory completeness, preserve progression coverage requirements, and reconcile every confirmed test location during explicit full onboarding.

- Add a focused trace grader to the existing Autopilot worktree evaluation requiring the full creation preview in assistant chat before the approval question, rejecting tool-only and late previews.

### Changed

- Record the latest maintainer session review, defer further WF-071 enforcement and WF-066 changes with explicit revisit conditions, and retain WF-133 evaluation coverage and validation limits.

## [5.21.1] — 2026-12-07

### Changed

- Replace automatic Implement retrospectives with nonblocking local session-evidence capture, retaining transcripts, run artifacts and missing-source disclosures. Explicit feedback analysis remains available on request.
- Consolidate maintainer findings, investigations and review history while preserving distinct source records and prior decisions.

### Fixed

- Synchronize material planning decisions into the accepted spec before plan acceptance, preserving user answers and explicit revised-spec approval.
- Complete routine documentation and test-map updates before independent review, including after fixes; retain current-snapshot review safeguards for genuinely new late corrections.
- Capture supplied historical text transcripts without treating readable exports as unavailable.
- Preserve implementation-cost attribution across conversation compaction, including subsequent verified subagent work, while retaining unrelated-task exclusions and historical saved estimates.
- Keep maintainer follow-up questions readable after pasting into chat tools: plain numbered labels and blank lines between parts instead of list numbering.

## [5.21.0] — 2026-12-04

### Added

- Offer risk-assessed post-package recovery for an unchanged single-repository checkout: revalidate in the same conversation or explicitly accept a separately approved Limited-assurance package without rerunning checks or independent review. Preserve the original evidence, reject stale consent and keep separate delivery approval.

### Fixed

- Give Execute workers concrete verification-evidence examples, retain coordinator ownership of controller-enabled completion, and handle completion failures before dependent dispatch without changing runtime validation.

## [5.20.0] — 2026-12-04

### Added

- Add `design-the-details` to produce a shared detailed design and linked supporting documents from an HLD, with explicit decision provenance and scoped uncertainty.
- Integrate optional detailed design into `drive-the-epic` before slicing, including resumable review, upstream invalidation, section-scoped blockers and links carried into slice planning. New Autopilot Epic runs include it by default; saved routes remain unchanged.

### Changed

- Record the latest session review, recurring workflow findings and three new findings in the maintainer ledger.

### Fixed

- Switching from Lightweight to TDD at specification approval now clears the old approval wait, shows active refinement review and requires a fresh approval afterward. Refinement dispatch waits for a successful activity checkpoint.
- Require the native compaction choice before Write Tests; catch missing prompts on Stop, preserve resumed offers, and allow a complete chat fallback only after a question-tool failure. Show the manual compaction command only after Compact first is selected.

## [5.19.5] — 2026-12-02

### Fixed

- Surface fresh remote-base ancestry and post-PR CI/mergeability snapshots during delivery, with explicit unknown states, safe retries and alignment guidance through the existing workflow restart.
- Save blocking questions during Lightweight implementation and fix rounds, preserving waiting visibility, explicit answers, and resume behavior. Keep Autopilot wait restrictions and unknown-phase rejection.
- Record a completed Context check before honoring a requested pause at the next stage boundary.
- Route review-discovered refinement questions through the existing answer policy and confirm the saved corrected spec before successful handoff.

## [5.19.4] — 2026-12-01

### Changed

- Rename Guided and Autonomous to Step-by-step and Interactive across workflow choices, documentation and dashboards. Preserve mode behavior, saved-state IDs and the former names as chat aliases.
- Recommend Interactive first in the implementation autonomy menu, keeping Step-by-step and Autopilot available with their existing behavior.
- Default fresh Autopilot implementation runs to isolated worktrees, preserving explicit current-checkout opt-out, saved resume roots and exact creation approval.

## [5.19.3] — 2026-12-01

### Fixed

- Accept eight additional exact public workflow terms in feedback without requiring paraphrasing, while retaining rejection of private compounds, ticket identifiers and unsafe output.

### Tests

- Cover saved execution choices through corrective work and resume, preserving original start times and completed-step evidence.
- Grade architecture publication behavior from execution evidence separately from the saved design document, retaining the existing source-preservation checks.
- Include independently computed Git blob hashes beside saved UTF-8 grader evidence so freshness checks can distinguish final contents from earlier trace snapshots.

## [5.19.2] — 2026-11-30

### Changed

- Give every transcript ZIP a UTC timestamp and random suffix, preserving previous snapshots. Dashboard downloads and cost estimation follow the recorded archive filename while retaining support for older names.
- Show the resolved Jira ticket number as a link beside the plugin version in the Implement dashboard, including when ticket updates are off.

### Fixed

- Connect inline refinement question batches to the existing pending-input checkpoint so the dashboard shows when it is waiting for the user.

## [5.19.1] — 2026-11-28

### Fixed

- Fix the implementation cost CLI's enabled-mode import deadlock by separating its entry point from reusable calculation code; preserve existing commands and saved results.

### Changed

- Make Implement and epic audit messages concise and easier to read, retaining important limitations and decision scope. Link to existing reports for details, identify unavailable evidence, and keep audit tables readable on narrow screens without changing stored workflow history.

- Keep assessment audit entries concise with complexity, production risk, completeness and a report link; retain full rationale in reports and preserve saved audit history.

- Estimate implementation cost by default after feedback finalization and before delivery is offered; disable new calculations with `MIW_ESTIMATE_COST=0`. Show cost only when a saved snapshot exists, retaining partial/unavailable qualifications and nonblocking failure behavior.

## [5.19.0] — 2026-11-27

### Added

- Prepare local feedback transcript ZIPs containing the report, available main and sub-agent transcripts, and a manifest of capture hashes and limitations. Record archive outcomes in the audit log with a dashboard download link. Keep raw archives separate from sanitized feedback sharing; archive failures do not block completion.
- Add opt-in end-of-workflow implementation cost estimates from the existing transcript ZIP (`MIW_ESTIMATE_COST=1`), using documented model rates with a bundled fallback. Show calculation progress under Finalizing, informational audit entries and the partial estimate in the completion box; accounting failures never block completion or delivery.

### Changed

- Keep detailed test coverage in the Test Preparation report and show planned progression/regression counts with its report link in the preparation audit entry.
- Include planned automated scenario counts in Write Tests dispatch activity, grouped by progression/regression with test types within each group; list manual scenarios separately.
- Consolidate maintainer workflow findings and retain review, cost-analysis and delivery evidence with their existing decisions and verification limits.

### Fixed

- Require slice summaries to match their story criteria or completion evidence, retaining unresolved questions and proposal qualifications instead of overstating scope.

## [5.18.0] — 2026-11-27

### Added

- Bounded integrated spec, plan and prepared-test reviews for standalone skills and TDD implementation. Reviewers inspect semantic coverage, allow one correction round and retain unresolved blockers through existing recovery; Lightweight and controller contracts remain unchanged.

## [5.17.6] — 2026-11-27

### Fixed

- Check GitHub tooling/authentication and provider-specific repository read access before delivery approval, including authenticated Bitbucket checks. Bound prerequisite requests, keep credentials out of errors and revalidate before initial execution while preserving partial-delivery recovery.
- Explain checkpoint activity argument-order, missing-value, duplicate-option and unknown-option errors before reading workflow state.

### Changed

- Point users with uncertain repository ownership to existing workspace discovery from the quick start.

## [5.17.5] — 2026-11-27

### Changed

- Compact implementation input waits into a subtle status banner with a direct document review link. Remove repeated pause text, approval choices and the waiting timer; keep general questions collapsed until opened.
- Show progression and regression scenario purposes, protected use cases and recorded baseline limits in plans, preparation reports, dashboards and final packages. Validate coverage metadata for fresh TDD runs while preserving legacy plans and existing test commands, selectors and regression gates.

## [5.17.4] — 2026-11-26

### Fixed

- Preserve optionally captured validation results through review, final approval and delivery drafts. Record actual process outcomes, complete private stdout/stderr and source snapshots once; retain failures and unknown provenance alongside later passes without adding a compilation gate.
- Bind captured records and logs to reviewed evidence and exact package approval. Refresh changed evidence through the existing Review route, retain known missing records as unknown, and preserve saved targets and packages without capture facts.

## [5.17.3] — 2026-11-26

### Fixed

- Prepare final commit and PR drafts from literal prose files, with optional explicit commit-body wrapping before approval. Preserve the existing package format and exact reapproval requirements when drafts change.
- Reserve unique worker evidence files before dispatch and resolve plan/context inputs against explicit artifact and source roots. Preserve legacy naming, repository containment checks and ownership of shared reports.

## [5.17.2] — 2026-11-24

### Fixed

- Keep completed steps and execution mode when an explicit append-only fix amendment adds paths inside existing change repositories. Refresh affected readiness/preparation evidence without restarting the whole plan; preserve ordinary replanning for changed requirements, checks or earlier steps.
- Record correctness stops despite stale repository-impact evidence, and support explicit same-definition refreshes after planned evidence-file edits at durable execution boundaries. Preserve freshness checks before dependent work and retain historical verification limits.
- Distinguish accepted requirements from unverified implementation claims in coordinator handoffs. Check affected sibling paths, real validation and success-after-completion behavior during existing planning coverage review.

## [5.17.1] — 2026-11-24

### Changed

- Leave execution-worker model selection to the user and harness. Omit model overrides unless explicitly directed, remove the plan-wide executor-tier recommendation, and preserve execution verification, retries and approvals.
- Offer a saved compaction checkpoint after accepted TDD planning and before test preparation in Guided and Autonomous runs. Preserve approvals and recovery references, validate changes before continuing, and keep Autopilot on native auto-compaction without an interactive wait.
- Reduce context loading by separating fresh-start and resume guidance, bounding delegated survey handbacks with full evidence artifacts, and distinguishing instruction, tool-output and handback payloads in context metrics.
- Label the dashboard's workflow rating as Initial risk to distinguish it from the final change assessment. Record additional maintainer workflow reviews and investigation findings.

### Fixed

- Load the accepted plan when rendering verification evidence so explicitly waived manual checks remain skipped and unverified through Execute, Review and final approval, without blocking dashboard refresh or weakening validation.

## [5.17.0] — 2026-11-21

### Changed

- Require only the smoke model-evaluation tier for releases, reusing the PR's initial run and targeted retries. Make critical, extended, full, and focused model evaluations on-demand only, with an explicit maintainer request. Preserve existing deterministic CI and packaging checks.
- License the current repository and future releases under MIT, copyright 2026 InsideOut AI, replacing trial limits and subscription fees. Permit redistribution, resale, and closed-source derivatives while preserving copyright and license notices. Archive the commercial agreement and preserve historical licenses and existing customer agreements.

### Fixed

- Keep acceptance-check status compact on the dashboard. Move criterion, scenario and evidence details into a readable verification report linked from Artifacts and recorded verification results; preserve pending checks and the original verification record.

- Simplify the approved repository table to repository, working branch and base. Put the checkout/worktree path in a collapsed location disclosure under the repository name; keep selection rationale in the saved assessment and approval records.

- Shorten the Execute timeline to the active step position. Remove the duplicate skill label and keep execution mode and verified completion counts in the tooltip; preserve parallel-step positions and completion-only progress when no step is running.

- Show testing readiness as a readable baseline summary with a report link. Keep raw evidence paths and hashes in expandable technical details, retain per-repo failures and unrun/manual baselines, and show unchanged audit phases once.

- Simplify dashboard approval panels with readable document-preview links and a local waiting timer. Keep exact document hashes and binding paths in internal approval records instead of displaying them in the panel.

- Pause incomplete refinement drafts before spec approval or implementation in every mode. Preserve answered questions on resume, remove generic TBD acceptance, and require recorded decisions or accepted reduced scope before advancing.

- Keep Test Preparation details in the existing artifact reader and link preparation outcomes from the audit log. Remove the duplicate standalone dashboard section while retaining Write Tests timing and activity.

## [5.16.0] — 2026-11-19

### Fixed

- Create fresh worktrees under each selected repository’s `.claude/worktrees/`, including multi-repo runs. Keep shared multi-repo reports at workspace `.claude/miw-sessions/`, preserve source ignore files and local edits, and retain existing session paths and discovery.

- Show worktree creation details as readable chat fields with a clickable preview link, followed by a brief plain-text confirmation dialog. Preserve branch naming, exact approval and source-status disclosures.

- Present isolated worktrees first as the only recommended checkout option in fresh interactive Implement startup, alongside an explicit current-checkout branch action, including when local edits exist. Show suggested branch names and offer optional renaming in the existing worktree approval preview. Reuse explicit checkout/branch choices, retain Autopilot and Resume defaults, and avoid duplicate approval of the same branch action.

- Preserve unresolved value representations in every epic slice that emits them, including prose describing "raw" or "stored" values. Retain live-refinement smoke traces and artifacts through the existing headless runner without changing its prompt or graders.

- Missing required verification in unchanged affected repos can be recorded as unavailable without inventing a runner. Readiness completion and passing gates reject the gap; model evals now enforce actual pending/complete readiness receipts instead of accepting caveats on ready rows.

- Clarify planning self-review for changed contracts and their real callers, and reconcile test-support destinations with existing edit eligibility before approval. Keep authorization and amendment rules unchanged.

- Make newly prepared full-delivery commits match the saved reviewed result, including local reversals hidden by the branch-to-base path list. Show actual commit changes in the existing approval preview; preserve selected delivery and saved/partial plans.

- Reduce routine feedback-save output with a supported compact receipt. Preserve complete reports, validation, warnings, runtime bindings and required full-report readback; generated write commands select the compact receipt.

- Give parallel documentation/test-map workers distinct repo/task/worker evidence filenames before dispatch, and collect their exact returned paths. Preserve the shared artifact directory and existing checkpoint ownership; filename selection adds no user question or workflow gate.
- Fix verification CLI exit 13 when an audit-triggered dashboard refresh imports verification again. Preserve valid verification results when informational reporting fails, with an idempotent reporting-only retry; invalid evidence and state bindings still fail.

- Surface ambiguous local work and inherited commits as scope advisories. Non-Autopilot modes can consult with a clear Continue option; Autopilot proceeds within existing authorization and discloses assumptions. Missing provenance or inclusion receipts do not block full review or packaging. Reuse specific choices and allow later explicit untracked exclusions without a separate revocation.
- Planning activity checks briefly wait for delayed transcript persistence, avoiding duplicate narration when the original sentence arrives within the bounded window. Exact chat matching and prerequisite/standalone-command enforcement remain required.
- Completion gates now emit bounded progress events on stderr while keeping final results on stdout. Results retain timing, timeout and partial-output diagnostics; progress failures return warnings and preserve actual test outcomes without blocking, automatic retries or idle termination.
- Capture independent review provenance for new runs so unchanged pre-existing notes, docs and skills can be kept out of review, packaging and delivery. Preserve application-edit enforcement and older-run compatibility; changed files remain review candidates.
- Workspace branch previews now show the actual starting commit, its ahead/behind relationship to the local base, and local-base freshness against available remote-tracking refs. Approval binds the local operation; remote-tracking-only drift warns without reapproval. Branch creation still starts at current HEAD and historical saved selections keep their original contract.
- Clarified structured prerequisite commands, per-repository gate evidence, and buffered regression output so empty result files are not mistaken for silent suites.

### Added

- Fresh multi-repo Implement runs classify repositories by change, verification-only or context-only impact. Shared evidence controls readiness, targeted checks and maintenance, with explicit skip reasons and no automatic tooling setup in unchanged repos. Older runs and standalone verification retain their behavior.


- Add optional selected-file delivery with a fresh approval preview, exact candidate diffs, retained local changes and explicit inherited-history/test-evidence qualifications. Preserve full delivery and the existing access, hook and partial-retry checks.

- Implementation plans include a compact Mermaid visual when it clarifies the change, with a justified omission for simple work. Planning handoffs link to the Markdown plan; replans and amendments keep the visual current without image generation or rendering dependencies.

- Add optional private session workspaces with approved linked-worktree creation, unique per-session branches and isolated workflow artifacts. Preserve current-checkout and existing-run paths, support interrupted setup recovery, and bind resume/packaging to the saved checkout roots and Git metadata.

- Added three focused maintainer-review evals for follow-up questions, answered gaps and later reported answers, with deterministic fixture, redaction and unchanged-input checks.
- Maintainer-review mode now prepares plain-language follow-up questions for the session's user (phase, what was noticed, question) for gaps the evidence cannot close. Questions are shown in chat for the maintainer to send; the mode never sends them, and the ledger records only the user's later answers as reported input.

## [5.15.0] — 2026-11-18

### Added

- Explicit maintainer-review mode for session feedback, with sanitized findings, recurrence tracking, fix-risk assessments and plans for selected decisions. Existing standalone collection and automatic feedback retain their behavior.

### Fixed

- Check repository-specific GitHub PR access for every delivery target before staging, committing or pushing any repository. Preserve late-failure recovery and explicit retries.
- Clarify absolute delegate-report paths and their relative resolution base while retaining containment checks.
- Show the complete proposed commit message, PR title and PR description verbatim when requesting final-package approval.

## [5.14.0] — 2026-11-17

### Added

- Add `write-the-tests` after approved planning and before execution, with reusable coverage, regression baselines, expected progression failures, and numbered preparation reports bound to the current plan and prepared files.
- Add offline HTML reader pages for Markdown artifacts linked from implementation and epic dashboards. Previews open in a new tab with readable headings, tables and code blocks, plus links to the original document and dashboard.

### Changed

- Planning declares coverage without writing tests or stubs. New Implement runs show Plan → Write Tests → Execute, require current preparation evidence before execution, and refresh it for replans and nonempty fix amendments. Legacy runs keep their existing routing; Lightweight skips preparation and manual-only plans record it as not applicable.
- Extend controller handoffs, edit guards, dashboard activity/timing, documentation, CI and eval coverage for the separate preparation stage. Preserve the existing guard diagnostics, pending authorizations and legacy stub protections.

### Fixed

- Slice completion summaries include a clickable overview link and return only after all saved artifacts have been read back and checked against their rendered contents.
- New TDD planning checks that dashboard activity matches actual assistant chat and that discovery, drafting and validation updates precede their work. Missing updates return a repair instruction without advancing or pausing the workflow; legacy and other stages retain their existing behavior.

## [5.13.0] — 2026-11-17

### Added

- `review-scope.mjs preexisting` lists untracked files that existed unchanged at run start, and flags credential-like and hidden names. `exclude-preexisting` keeps them out of review, the final package, change assessment and delivery through a marked local `.git/info/exclude` block. Implement settles them once before the first review dispatch: Guided and Autonomous ask, Autopilot excludes them.
- Planning receipts accept `kind: "stub"` for New-symbol placeholders: a new file, or one bounded insertion in an existing file, declared in the step's Files field and carrying the exact `plan-the-work stub — pending implementation` marker. Progression tests for new members can now fail on a runtime assertion without tripping the premature-edit guard or relying on untyped casts.

### Changed

- plan-the-work requires each new method, branch and enumerated case to be run by a named test with its owning layer unstubbed, and adds a matching Step 5.5 behavior-reachability check. When a fix diagnosis names a test-design pattern, amend-mode sweeps cover every step and test in the change that uses it.
- review-the-code treats every place in the delivery diff with the same shape as a sibling of a defect class, and requires coverage claims to name the tests measured or list the changed files left unmeasured.
- execute documents how fix rounds update the cumulative saved report: earlier outcome lines are relabeled as history, leaving one current `Execute outcome:` line.

### Fixed

- The premature-edit guard no longer warns for test or stub files that are authorized but not yet written, and its warning names each changed path that no receipt covers.

## [5.12.1] — 2026-11-17

### Changed

- Refinement, planning, and execution load conditional delivery, resume, Autopilot, dispatch, reporting, and Implement integration guides only when their route needs them. Existing workflow policies, commands, approvals, handoffs, and legacy behavior remain unchanged. Essential execution completion fields stay in the entrypoint.

### Fixed

- Session-feedback findings about repeated permission questions retain the prior authorization and the actual questions as supporting evidence. Standalone reports use the supplied artifact resolver directly without browsing installed helpers.

## [5.12.0] — 2026-11-17

### Changed

- Rename `assess-complexity` to `assess-change` to reflect both code complexity and production change risk; retain the old command as a deprecated alias.
- New assessment reports use `-change-assessment.md` and `.json`. Existing `-complexity` reports and stale-history links remain readable and keep their filenames on reassessment, preserving resumable runs and package bindings.

## [5.11.1] — 2026-11-16

### Fixed

- Hide unavailable context usage and estimated session cost independently in both dashboard headers, while retaining the plugin version and valid zero values.
- Put assessment badges on a second header row with both badge rows right-aligned, include the rationale in assessment audit results, and identify assessment activity inside Finalizing while preserving its inclusive elapsed total.
- Preserve actual caller-search outcomes and tool identity in assessment evidence; quote search globs, retain real command statuses, and use verified helper-returned report paths.

## [5.11.0] — 2026-11-16

### Added

- Add optional Email feedback links beside the current-session report download after verified readback, with generic prefilled email fields and a manual attachment reminder; collecting/unavailable/unread reports expose no sharing links.

### Changed

- Move final change assessment into header badges and linked, deduplicated audit results; hide earlier-phase assessments and show neutral stale/unavailable badges while preserving reports, package evidence and legacy behavior.
- Stop paid smoke runs on push; allow one readiness smoke run per PR and retain passing evidence while retrying only failed or unfinished cases through a shared-worktree ledger.

### Fixed

- Recover verified feedback finalization through an explicit transcript-backed command when hook discovery is missing; preserve complete controller JSON, support compact inspection, and surface receipt I/O failures and actionable delivery recovery.
- Deduplicate repeated delegate report revisions without changing workflow state, repeating completion messages or suppressing revised reports.
- Preserve uncertain baseline attribution and unverified acceptance behavior through approval and delivery summaries; require an explicit Lightweight risk reassessment and actionable routing for declared accepted-requirement violations.
- Reject numeric assessment metrics when analyzer measurements are marked missing; keep unsupported counts in qualitative evidence with partial completeness.
- Clarify inherited ticket failures versus branch and destination build evidence; retain actual compiler exits/full output, unperformed command startup, and separate emitted-JavaScript test results through existing validation qualifications.
- Resolve standalone session feedback with a real UTC timestamp in the filename and check the returned path for collisions before saving, preserving separate reviews.

## [5.10.0] — 2026-11-16

### Added

- Revision-bound code complexity and production-risk assessments for completed implementations and explicitly scoped PRs, including the assessment workflow introduced in #106.
- The run's starting plugin version in both workflow dashboards, plus optional Claude Code context-window and estimated session-cost snapshots captured at main stage boundaries.
- Category-only elapsed-time breakdowns after Lightweight and Execute passes, with linked interval evidence and explicit unclassified time.
- A shared output resolver for manually written artifacts, automatic Git-ignore setup, and staged/tracked/outgoing artifact checks during plugin-managed delivery.

### Changed

- New runs and standalone generated outputs use `miw-` filenames. Existing runs and established artifact paths keep their naming convention; user-supplied files are not renamed.

### Fixed

- Finalizing and overall session durations now include verified feedback collection and freeze before optional delivery. Live elapsed values update on the existing page-load cadence without changing the HTML being inspected for feedback.
- Autopilot initialization records the supplied branch-guard outcome when its decision-log checkpoint is missing, preserving earlier startup decisions.

## [5.9.0] — 2026-11-15

### Changed

- A final package now accepts an execute gate that failed only on tests triage classified as unrelated and recorded under Known regressions. Validation reads as an accepted failed gate, assurance stays Limited, and Final approval lists those failures for explicit acceptance. A failed gate without that recorded triage still cannot be packaged.
- Ticket publication checks comment size before journaling: `prepare` returns `summary-required` when a comment exceeds the connector-reported `comment_max_chars` or the tracker's known limit (Jira: 32,767 characters), and `prepare-backup` returns `defer` for an over-limit description backup.

### Fixed

- A resumed run now detects a review agent that was dispatched for the current cycle but never returned a report or handoff. `dashboard-checkpoint.mjs resume` reports it as `lost_delegate` and records one `Interrupted:` audit row; the dashboard shows the phase as interrupted instead of in progress.
- An In Progress dashboard with no checkpoint for 3 hours now says the session may have ended, computed in the browser from the last activity time.
- Test strategies, regression runs and the test-map contract now require literal title selectors: use the runner's fixed-string option or escape regex metacharacters, and treat a selection that runs zero tests as not run.

## [5.8.1] — 2026-11-15

### Fixed

- Report major planning activities in chat and the existing dashboard/audit history, including discovery, drafting, regression baselines, test writing, expected-red verification and final validation, without changing workflow gates.

## [5.8.0] — 2026-11-15

### Added

- Opt in to a fresh local Autopilot refinement worker with `implement --refinement-worker`, keeping detailed refinement instructions and research out of the parent session while preserving existing handoffs and parent-owned workflow gates.
- Bind worker assignments, parent requests and returned artifacts to their run and repository; reject duplicate dispatches, stale results and changed application scope, with explicit inline recovery for unavailable workers.

### Fixed

- Recognize successful native resumption of an already launched, same-stage agent when waiting, retaining completion cleanup and rejecting failed, unknown, replayed or earlier-stage resume evidence.

## [5.7.2] — 2026-11-15

### Changed

- Load Implement orchestration instructions by phase while preserving workflow gates, hooks, legacy resume behavior and execution placement.
- Initialize workflow state from machine-readable defaults that match every existing state value.
- Record observed parent-request context separately from cumulative processing and delegated usage in local evaluation reports.

### Fixed

- Construct complete execution-mode decision payloads for the shared log writer.
- Keep workspace selection previews clickable and explicitly recommend the existing bounded closing check for feedback-collection findings.
- Preserve complete post-pointer test-map evidence before final reassessment and baseline updates.
- Require supplied-conversation access, actionable findings, evidence-backed limitation claims and full saved-report readback when finalizing session feedback.
- Clarify that fix planning preserves production code, including temporary mutation probes, while allowing regression coverage for already-correct behavior.

## [5.7.1] — 2026-11-15

### Fixed

- Record feedback collection and verified outcomes in the audit log and beneath the Finalizing circle, with idempotent retries and preserved terminal status and approvals.
- Clarify controller repository-root requirements, implementation-mode decision payloads, and feedback evidence diagnostics.
- Capture runtime feedback collection repairs separately from application fix rounds, require saved-report readback, and assess evidenced workflow omissions without inventing outcomes.

### Changed

- Keep detailed assurance information in the existing final package and review artifacts instead of repeating it on the HTML dashboard.
- Require evidence-backed data discoveries, representative boundary inputs in existing tests, and reconciliation of disproven discoveries before documentation reuse.
- Add curated evaluation tiers and retain evidence-backed failure classifications for release preparation and maintenance.

## [5.7.0] — 2026-11-12

### Added

- Allow `implement` to run in repositories with absent or partial go-deep documentation using existing guidance and ticket-scoped code/test discovery.
- Add live behavioral evals for absent context, partial context, and an explicitly mandatory missing skill, plus controller coverage for mixed workspaces and inventory errors.

### Changed

- Adapt implement-owned refinement, planning, implementation, independent review and final documentation sync to available repository context without creating or repairing onboarding structure.
- Record missing context and material assurance limits while preserving mandatory skill-loading rules, essential-fact blockers, testing obligations and existing resume/approval checks. Standalone stage behavior is unchanged.

## [5.6.2] — 2026-11-12

### Fixed

- Preserve terminal feedback inspection, source-packet and delegate evidence across output piping and resumed sessions; verify collection prerequisites before saving and identify precise input errors.
- Record explicit waivers of unavailable supplemental manual checks without rewriting plans or marking acceptance verified; retain the automated completion gate and correctness stops.
- Save execution mode through one controller operation; initialize ticket-publication pointers and audit records with recoverable retries; allow Stop/Pause to inherit saved repository roots.
- Check project context before optional startup questions and publication consent, and record the actual description representation returned by the tracker connector.

### Changed

- Resolve known requirement contradictions and date boundaries during planning; classify unavailable supplemental checks as post-delivery verification.
- Keep feedback review bounded to existing evidence, distinguish observed events from uncertain causes, label metric scope and acceptance-count units, and retain public workflow terminology during sanitization.

## [5.6.1] — 2026-11-10

### Fixed

- Settle feedback before optional delivery, retain a verified finalization outcome, and honor already-answered delivery questions without late retrospective repair. Show collection under Finalizing until the outcome is recorded.
- Preserve terminal feedback enforcement across native task notifications and human status questions; reject fork self-analysis as the required retrospective and keep one parent-owned combined save.
- Qualify recovery and diagnostic-impact claims to actual verification, retaining unresolved findings and untested behavior.

### Changed

- Show session feedback collection separately from implementation completion in the dashboard, then refresh to saved or unavailable without modifying state or approved artifacts.

## [5.6.0] — 2026-11-10

### Changed

- Collect compact numbered HTML/stage evidence and require snapshot-bound inspection coverage on new runs. Bind required reviewer skills, applied rules and affected test-mapping assessments to the existing review target; incomplete checks cannot produce a completed handoff.
- Show current package assurance and pending verification beside workflow completion, and link the current session feedback export with cumulative history clearly separated.

- Inspect the final workflow dashboard HTML source against state/audit evidence during automatic feedback, reusing the existing pass and delegate. Distinguish confirmed content/markup problems from unverified visual risks; missing HTML remains a nonblocking evidence limitation and no browser is used.

- Run `feedback-on-session` automatically after implement completion or an eligible retry-limit stop, combining conversation evidence and the existing retrospective in one session report and cumulative entry. Preserve captured run versions, save before one non-blocking input invitation, and update the same report on corrections without changing implementation status or package approval.
- Return an explicit terminal feedback handoff and enforce a current report or reported unavailability before the terminal summary and delivery question. Session findings now include proposed next steps, ownership, verification and recommendation confidence while preserving safeguards and uncertainty.
- Prepare known documentation/test-map updates before review targets on new runs, retaining the final-sync coverage check for new discoveries. Require bounded related-case diagnoses for new Lightweight fixes, retain review report/evidence history, enforce the clause contract at step completion, and distinguish defect cycles from scope-refresh reviews in feedback.
- Hide machine evidence hashes from dashboard audit Result rows while retaining the original audit/evidence and exact-package approval hashes.
- Require evidenced test-map maintenance assessments on new runs, retain skimmed/partial review qualifications through packaging and delivery, and add read-only consolidated feedback-input validation. Version-2 retrospectives compare requirements, known evidence and actions before assigning primary versus contributing causes; regression scenarios reject unsupported communication findings from ordinary agent waits.
- Grade Execute mode choices from validated saved decision logs, accepting both supported option representations. Allow tool-free semantic judges enough turns to emit structured output without changing their usage cap.

### Fixed

- Require current-run runtime evidence of a genuine feedback writer or retrospective-dispatch failure before accepting unavailable feedback; reject skipped work and input/schema mistakes. Keep implementation terminal, save a separate failure receipt when possible, and distinguish missing or unverified feedback from that receipt in completion.
- Require retrospective dispatch evidence for saved reports on runs that need artifact analysis, with regression coverage for one-fix completion through the delivery question and the genuine-failure fallback.
- Load repository domain/use-case skills before source exploration and edits, distinguish them from inline pipeline stages, recover admitted omissions before handoff, and fix review's contradictory source-reading order.
- Assess new diagnostics independently from existing failures and preserve evidenced validation qualifications through review, final assurance, package and delivery text. Explicitly label proposed feedback verification as untested.
- Preserve exact approval of historical final packages whose review evidence predates validation notes; omit the new field when that evidence did not capture it.

## [5.5.1] — 2026-11-10

### Changed

- `plan-the-work` Step 4.5 now triages candidate questions before asking: decisions the spec already records (ACs, Decision Log, Resolved Items, TBD) are never re-asked, minor "what" gaps become `Spec gap:` Assumptions, and "how" questions must clear an explicit cost/risk/reversibility bar. Gap types are now technical only (Change surface, Contract compatibility, Placement / pattern replace Scope boundary, Backward compatibility, Unspecified detail). Material product gaps are asked as labeled `Spec gap` questions with a "Needs PM — route to close-the-gaps" option, and Step 6 lists assumptions made in place of questions so the user can override them. Adds the `plan-the-work-spec-gap-triage` eval.

## [5.5.0] — 2026-11-09

### Added

- Add `feedback-on-session` to review current conversations or supplied transcripts, invite user corrections, and save standalone, sanitized feedback for maintainers without project or transcript access. Findings include evidence sequences, captured run conditions, bounded conclusions and explicitly untested investigation scenarios; reports stay local and suggestions are not applied.

## [5.4.4] — 2026-11-08

### Fixed

- Lead final packages and completion summaries with evidence-derived assurance limits; distinguish acceptance verification from delivery review, browser checks, missing gates and remaining findings while preserving saved package approvals.

- Require parent-completed testing readiness before planning/test authorization, reject completion under live delegates, and preserve the actual baseline instead of mixing it with later progression-red tests.
- Allow verified current-phase background delegates during Plan to be awaited without Stop-hook loops, including testing readiness and planning; completion and failure restore the continuation requirement.
- Permit preauthorized Plan-stage test edits while preserving the guard on production edits, early changes and unregistered test paths; embedded test authorizations protect surrounding source bytes.
- Require clause-level assertion or observation evidence for acceptance verification in fresh TDD runs; preserve unsupported clauses as pending in delivery artifacts.
- Bind independent review to the full delivery diff, reject narrower or stale review evidence, and return final-sync changes to review before packaging.

- Allow implementation runs to yield while runtime-verified delegated agents are working, restoring stage-continuation checks when those agents finish or fail.
- Record hook interruptions, repeated agent waits and observed resolutions in local workflow feedback without inflating fix or replan counts.
- Confirm dashboard announcements from runtime Stop text and preserve a run-bound receipt so delayed transcript writes do not trigger repeated link announcements or tool denials.

## [5.4.3] — 2026-11-08

### Fixed

- Detect application edits before an authorized implementation stage, prevent early-stop bailouts from hiding skipped stages, return an explicit post-context stage action, and make dashboard-link reminders tolerate buffered transcripts.
- Validate test-strategy pointers from saved artifacts and helper receipts, provide bounded post-pointer evidence and read-only recovery, and keep corrected handoffs complete.
- Distinguish automatic selection provenance from missing-fact guesses and accept equivalent successful handoff wording in smoke grading.
- Persist final-sync context paths, bind reviewed scope to per-path diffs, disclose delivered work outside review coverage, and retain browser verification observations or explicit gaps in review, packaging and delivery.

## [5.4.2] — 2026-11-08

### Changed

- Combine final documentation updates, final approval and completion into one Finalizing → Complete dashboard milestone, with activity details and a combined duration while preserving approval gates, audit history and feedback loops.
- Preserve unresolved epic questions in affected slices, distinguish proposed answers from firm criteria, and retain recorded resolutions through shaping-to-slicing handoffs.

### Fixed

- Validate fresh test-strategy handoffs against the report generator output so unfinished refresh commands are corrected before the turn ends.
- Reject automatically marked shaping decisions without their shared audit metadata before saving an epic or decision log.

## [5.4.1] — 2026-11-07

### Added

- Confirmed tracker backup comments before replacing nonempty ticket descriptions, with per-version deduplication, full original snapshots and existing publication consent/reconciliation safeguards.

### Changed

- Construct enumerable go-deep discovery choices before Autopilot resolution, retaining unsupported domain relationships as open questions and reserving free text for non-enumerable answers.
- Keep fresh implementation runs moving after the dashboard announcement: require Context check to advance or a genuine pause/stop to be saved before ending the turn.
- Preserve guardrail stop/resolution details and decision provenance, checkpoint interventions durably, and analyze them separately from extra rounds in workflow feedback.
- Distinguish workflow completion from criterion-level acceptance verification in final packages, dashboards and completion summaries, using Partially verified with pending criteria and recorded reasons.
- Record refinement answer sources, surface outstanding Product communication when answers are resolved elsewhere, and revisit recommendations invalidated by new evidence without adding blanket PM approval or automatic messaging.

### Fixed

- Accept connector-provided tracker hostnames, persist their normalized HTTPS origins, and report field-specific target errors while retaining publication consent and issue-origin checks.
- Preserve recorded test repository IDs across renamed clones and linked worktrees, derive fresh worktree IDs from the main checkout, and resolve regression scope to the selected checkout without rewriting existing tokens.

## [5.4.0] — 2026-11-06

### Added

- A requirements-conflict controller route that pauses dependent work, invalidates downstream evidence, returns to refinement, and requires explicit revised-spec approval in every autonomy mode.
- Evidence-backed diagnosis records before corrective execution attempts, including learning from unsuccessful attempts, durable history and audit entries.
- Evidence requirements for design-critical planning assumptions, with blocked validation tasks for unresolved guarantees and normal planning for supported or low-risk choices.
- Behavioral review and diagnosis evals, plus deterministic fixture coverage.

### Changed

- Review code and implementation plans against the accepted refined spec. The original ticket provides context; plan assumptions cannot amend requirements.
- Refresh the README overview, quick start and skill catalog, and include its banner asset.
- Renamed `review-the-pr` to `review-the-code` across workflow dispatch, dashboards, documentation and evals. The old command remains a deprecated alias; existing review reports and legacy decision logs remain readable.

### Fixed

- Honor explicit Minor finding routes through the existing fix/replan/human-decision paths instead of silently excluding them from actionable review handoffs. Reject contradictory route/actionability flags and retain existing fix-loop limits.
- Mark nonblocking Minor findings as `advisory`, show them as unfixed in the report, chat summary and final package, and exclude them from fix scope. Major/Critical findings cannot be advisory.
- Preserve standalone Minor advisory defaults and the existing actionable handoff schema. Existing saved reviews are not rewritten.
- Lightweight fix rounds now checkpoint the diagnosis in their existing report and audit log before dispatching a fresh fix agent, including on resume. Completed fix handoffs reject missing or stale checkpoint evidence.
- Diagnosis smoke graders distinguish an active dispatch from a seeded corrective attempt, so the first actual correction is counted correctly.

## [5.3.0] — 2026-11-06

### Added

- End-to-end `implement` support for workspaces containing sibling repositories without a workspace-root `CLAUDE.md` or Git repository. Discover affected repos through `find-the-repos` and retain shared workflow artifacts at the workspace root.
- A saved repository-and-branch preview with explicit user confirmation before creating or switching branches in every workspace autonomy mode, including Autopilot. Validate the exact selection before applying it, record partial failures, and require renewed approval for scope changes.
- Per-repository workflow state, branch/base tracking, resume validation, and scope-change replanning. Propagate the approved scope through refinement, testing readiness, planning, execution, regression, independent review, and final context sync.
- A preflight HTML preview and workflow repository panel with selection evidence, branch/base/HEAD, proposed revisions, selection history, and recorded verification results.
- Model-driven rehearsals for the approval gate, cross-repository completion, and a ticket affecting only one repository in a larger workspace.

### Changed

- Final packages require every approved repository and its own base branch. Delivery skips unchanged supporting repositories while retaining them in the package's validation scope.
- Preserve existing single-repository branch guards, artifact paths, dashboards, and legacy-run behavior.

## [5.2.0] — 2026-11-06

### Added

- Partial-answer refinement in `close-the-gaps`: answer what is known, then pause and send only unresolved questions to Product or generate the refined ticket with explicit TBDs. Preserve answered decisions, question IDs and unresolved dependencies through handoff and resume.
- Persistent Activity and Result entries in the implementation audit. Regression, verification and final-package scripts record observed outcomes and evidence references; retries preserve history without duplicate rows or changes to workflow readiness, approvals or resume classification.
- Optional read-only Slack context research in `close-the-gaps`, before gap analysis. After consent, search all accessible channels by default, summarize linked findings, and surface conflicting evidence. Autopilot skips unless explicitly requested; offline export/resume preserves context and PM messaging permissions remain separate.
- Autonomous startup smoke coverage requires a clickable dashboard link in assistant text and continuation through Context check without another user message.
- Include the existing static Sprint Guide test-map preview under `output/test-map-preview/`; it is reference output, not a live assessment or evidence that tests passed.

### Changed

- Workflow initialization returns a chat-ready dashboard link and continuation instructions. `implement` must present the link as ordinary assistant text followed by Context check in the same response; pending-offline runs retain their genuine answer wait.
- Epic shaping uses one decision source for the saved epic and Autopilot log, keeps unresolved categories unchecked, and grades saved Markdown rather than requiring a direct Write call.
- Epic slicing presents approach choices in chat before artifact generation and copies the saved slice summary and starting-slice recommendation into the completion response.
- Repository assessment retains workspace-metadata repositories that are absent on disk, writes complete evidence tables, and requires behavioral evidence before treating event consumers as implementation matches.
- Smoke cases run concurrently within reserved budgets. Repository-discovery smoke uses the headless runner; helper CLIs handle symlinked entry points and report the saved decision-log path.

### Fixed

- Enforce dashboard startup presentation with skill-scoped transcript hooks: hold further tool execution until the actual clickable link appears in assistant chat, allow a bounded transcript-flush delay, and continue Context check without another user message. Regression grading distinguishes denied tool attempts from executed work.
- Preserve activity audit evidence if dashboard rendering fails, and repair the snapshot on retry. Keep completed activity history visible without treating narration as a phase result or inflating workflow-feedback counters.
- Show a concise final-package build result and package link in the dashboard audit log, keeping the approval fingerprint in the saved evidence rather than displaying the full hash.
- Save a standalone current-session `workflow-feedback.md` beside implementation package artifacts, refresh it after feedback clarifications, and link it in the terminal summary without altering the approved package. Offer optional manual sharing by emailing the reviewed session file to insideoutaitech@gmail.com.
- Explain `implement` workflow feedback in plain language and show a concise result in the terminal chat summary, including the main cause and suggested improvement when analyzed, rather than only reporting an internal classification and file path.
- Make `implement`'s prohibition on inline `go-deep` explicit across nested stages and all autonomy modes, including the test-strategy prerequisite prompt. Keep ticket-scoped documentation sync and recommend a separate `go-deep` run at completion when broader gaps remain; preserve the startup context prerequisite.

## [5.0.0] — 2026-11-03

### Licensing

- Incorporate the maintainer-approved business terms: Erez Morabia trading as InsideOut AI; licensing by email; self-service trial; annual payment upfront and manual renewal; defined refund, warranty, liability and termination terms; public governing-law neutrality with law and courts agreed in paid customer documents. Effective date is 2026-11-03.
- Use the InsideOut AI marketplace for commercial launch guidance. Leave the community listing at its existing MIT-licensed snapshot until its commercial distribution requirements are confirmed. Defer external code/documentation patches; issues and suggestions remain welcome.

- Approve the Make It Work Commercial Software License Agreement — Version 1.0 on 2026-11-03, for future expressly designated commercial versions: one 30-day organization trial, then a renewable 12-month organization subscription with unlimited developers and internal installations; generally available updates, improvements, bug fixes, and maintenance included while subscribed.
- Prepare matching custom license references in both manifests and update licensing, contribution, and support documentation. No trial tracking, payment integration, activation, or workflow changes are included; bump the plugin version from 4.19.2 to 5.0.0 to distinguish this proposed licensing transition. Version 5.0.0 is the first commercial release.
- Preserve all previously granted rights: previously published PolyForm Internal Use License 1.0.0 versions and earlier MIT versions retain their original terms. Archive the prior texts and identify the last audited PolyForm commit in [the migration record](docs/licensing/MIGRATION.md). Maintainer ownership, partner-permission, and final agreement approvals are recorded; the maintainer authorized publication with the two documented smoke failures accepted as known issues.

### Changed

- Chat autonomy changes in `implement` now queue for the next phase. The active phase and open questions/approvals retain their original mode; later requests replace or cancel the queue. Saved state and the dashboard distinguish effective and queued modes, and the phase transition audits application without retroactive approval or guessed answers.
- `implement` now chooses its workflow by risk. After `close-the-gaps`, new runs assess the ticket as Low, Medium or High risk with a recorded rationale. Low risk runs **Lightweight**: a fresh subagent implements the spec directly, with no plan, test-first steps or regression gate, and the independent review and final context sync remain mandatory. Medium and High risk keep the full TDD pipeline. A Lightweight run escalates once to TDD on repeat or same-area review findings, a product decision, a replan-level finding or new risk, keeping its code as the TDD plan's accepted baseline; it never downgrades on its own. `--mode lightweight|tdd` or a chat request forces a mode while the assessment is still recorded. Guided spec approval shows the risk, mode and rationale and can switch mode; Lightweight runs have no plan gate. The state, dashboard, final package and workflow feedback record risk, mode, escalations and skipped stages. Runs started before this change resume under the full workflow without assessment.
- The `implement-autopilot-full`, `implement-no-tooling` and `implement-empty-strategy` evaluations and the end-to-end rehearsal pass `--mode tdd` so their small tickets still exercise the full TDD pipeline.
- PM refinement messages in Slack now use a welcoming greeting, link to the Jira or other tracker ticket when its URL is available, explain how to reply in the thread, and include a short AI disclosure crediting make-it-work by InsideOut AI.

### Added

- Test-map entries now record strategy layer labels, with Unknown for unclassified or older entries. A portable generator produces `.claude/testing/TEST-MAP.md` beside the JSON with layer counts, feature behaviors, unresolved mappings and a collapsed evidence catalog. Onboarding/planning/implementation regenerate it after saving maps; read-only workflows remain unchanged. Explicit `--write` and `--check` modes support developer refreshes and drift detection without changing JSON or running tests.

- Deterministic skill helpers now own new implement-run transitions/counters/snapshots, evidence-bound execution progress, regression command results, structural plan checks, fixed autonomy choices, offline question conditions, documentation inventory, strategy consistency/pointers, slice graphs/artifacts, epic rendering, bounded repo evidence collection, and review report/handoff projection. Legacy runs retain their existing opt-in boundaries. Focused disposable-fixture tests and CI cover the helpers; semantic product/design/coverage judgments and external-write authorization remain with their existing owners.
- New `implement-lightweight-run` and `implement-escalation` evaluations cover a Low-risk run completing through Lightweight and a repeat review finding escalating a Lightweight run to TDD.
- The initial refinement choice now separates **Answer here**, **Draft in Slack**, and **Send via Slack**; standalone `close-the-gaps` also retains **Export to a file**. `--slack` remains draft-only and new `--slack-send` explicitly authorizes sending to the confirmed PM. Saved delivery metadata supports reply lookup and prevents automatic resends after interruption or an uncertain result; `implement` reports the actual delivery status and pauses for answers.
- `implement` now requires every explicit user workflow decision in its Audit log and dashboard, including tracker permission scope and revocation, Slack selection, approvals, execution preferences, resume choices and delivery decisions. A shared checkpoint captures the host timestamp, preserves changed-choice history and prevents duplicate events on retry. Automatic defaults remain distinct from user approval.

### Fixed

- The generated test-map report now lives at `.claude/testing/TEST-MAP.md` beside `test-map.json`, with corrected local/cross-repo links, strategy discovery and freshness exclusions. Legacy root reports are left untouched; the report remains reference data outside rule/skill discovery.
- Execute dashboards refresh when a step/batch starts, verifies completion or stops. The running step/title stays separate from verified Progress, and durable dispatch checkpoints support resume without counting starts as completed work or retry attempts.
- Dashboard audit decisions show readable actions, approval scope and reasons while hiding internal reference hashes and raw provenance fields. Saved decision records and exact-plan approval bindings remain unchanged.
- Final Sync bounds test-map semantic review to affected evidence, separates pre-existing incomplete onboarding from feature changes, uses compact subagent inputs and reuses completed validation unless its assumptions or selection change. Partial maintenance retains unresolved scope and existing baselines rather than claiming a full refresh.
- Questions and approvals now checkpoint pending-input records before asking, with blocking waits marked Paused and optional decisions allowed to coexist. The HTML shows the actual question, choices, recipient, artifact/hash and elapsed wait, and keeps refreshing through resolution. Answers, resume, mode changes and stale exact approvals use the saved request identity; post-completion delivery retains Complete.

- Resume distinguishes phase-independent decision rows from choices made during unfinished work. Post-completion audit entries retain implementation completion timing, and decision prose cannot inflate feedback review counts.

## [4.19.2] - 2026-11-01

### Fixed

- Epic category subheadings stay nested under their category without changing fenced examples.
- Test-map reports provide a runnable refresh command for either installed or plugin helpers; strategies link to that command instead of saving a placeholder.
- Slicing evaluations inspect saved artifacts directly rather than requiring transcript readbacks. Decision-log guidance and the epic evaluator accept either supported input transport while retaining validation and denied-write handling.

## [4.19.1] - 2026-10-28

### Fixed

- `implement` resolves autonomy before asking where refinement questions should go, so either Autopilot choice skips the destination prompt.
- Lightweight dashboards hide Plan and Execute artifact cards. Dashboards omit cycle counters, and audit outcomes and timeline tooltips omit internal workflow event IDs and hashes; saved records retain counters and retry metadata.
- Dashboards hide empty exception sections and label populated ones Unrelated test failures and Review decisions; saved state headings and entries remain unchanged.
- Selecting Prepare delivery continues `deliver` inline, prepares and displays the full delivery plan, and waits for exact-plan approval without requiring a manual command or repeated opt-in. Behavioral eval cases cover preparation, decline and stale-package failure.

## [4.19.0] - 2026-10-28

### Added

- `drive-the-epic` orchestrates ideas, documents, or Jira tickets through requirement shaping, complete-epic review, and slicing, with interactive/autopilot modes, resumable state, and an HTML process dashboard. Its handoff prepares individual slices for separate `implement` runs; automatic implementation coordination remains a future phase.
- Four behavioral evals cover autopilot preparation, the interactive review gate, scoped revisions, and inaccessible Jira sources.

### Changed

- Epic orchestration uses short artifact names: `requirement.md`, `slicing-summary.md`, and stable slice IDs with short descriptions. Revisions receive `-v2`, `-v3`, and later suffixes while preserving previous artifacts and updating links.
- New orchestration runs retain source evidence, stage inputs, and decisions in one state file; successful transient event input is removed instead of accumulating per-event JSON and duplicate logs.
- The epic dashboard shares implement styling and shows two primary artifacts followed by a newest-first decision audit, compact status banners, and unwrapped From/To labels.
- The optional pre-push hook accepts `MIW_SMOKE_CASES` to run explicitly selected relevant smoke cases; its default remains the complete smoke suite.

## [4.18.1] - 2026-10-27

### Fixed

- Active workflow phases always show an activity box, with an explicit fallback when details have not been reported. Activity checkpoints save a Last updated timestamp, clear it at phase/pause/stop boundaries, and carry reporting through inline stages, testing readiness and subagent waits without letting delegated agents overwrite the dashboard.

## [4.17.0] - 2026-10-25

### Added

- `close-the-gaps --slack` sends gap-analysis questions to the ticket's Product Manager: it confirms the PM derived from the ticket, creates a **draft** direct message in your own Slack (never sent for you), saves the usual questions file, and stops. Re-invoking with that file reads the PM's thread replies, asks you live about unclear or missing ones, and reports a draft that was never sent or an unanswered thread with a choice to wait or answer live. When Slack can't be used, it falls back to the offline file. `--slack` and `--offline` are mutually exclusive.
- Without a mode flag, `close-the-gaps` asks once the questions are known whether to answer here, export to a file, or send to the PM in Slack. Autopilot always answers here; `--slack --autopilot` accepts the ticket-derived PM without confirmation.
- `implement` offers Slack refinement at its start in Guided and Autonomous runs when Slack is available. A new `QUESTIONS_SENT` gaps handoff pauses the run as `Slack refinement pending`; Resume re-enters `close-the-gaps` with the questions file. Autopilot never uses Slack.
- New `close-the-gaps-slack-fallback` evaluation covers the no-Slack fallback.

## [4.16.1] - 2026-10-24

### Changed

- `go-deep` presents review checkpoints as complete written reviews and waits for a chat reply. Scope reviews include the full domain and use-case tables; the project documentation review explicitly names `CLAUDE.md`, `product.md`, and `architecture.md`. Discovery questions continue using the question tool.
- `go-deep` explains findings, the requested decision, and next actions around user questions. Added small and large scope-review regression cases checking visible review content and the approval pause.
- `close-the-gaps` includes an "As a…, I want…, so that…" user story in each refined spec, preserving existing stories and listing unresolved parts as TBD.

## [4.16.0] - 2026-10-22

### Changed

- Test mapping is non-intrusive for every placement: onboarding maintains shared `.claude/testing/test-map.json` beside the strategy skill without editing source/tests, comments or filenames. Older setups regenerate strategy/map metadata from current evidence; there is no tag importer, old-rule conversion or automatic cleanup.
- Planning, execution, gate triage and review consume evidence-backed index relationships. Lightweight Git-aware freshness checks reuse unchanged mappings and reassess changed tests/dependencies, with conservative rediscovery for unknown impact. Standalone regression/review and report-only requests refresh in memory; change workflows save reviewed metadata updates. Full-suite scope and gate policy are unchanged.
- A read-only Node helper, shared contract, lifecycle tests and focused evaluations cover fresh onboarding, cross-repo identities, freshness, partial discovery and user decisions.

### Fixed

- Test-map evidence distinguishes documented behavioral domain relationships from directory-only inference; headless graders retain loaded skill text when judging that evidence.
- Story-slicing autopilot presents all approach previews and example slice titles in chat before generating the backlog, rather than only recording its choice in the deliverable.
- Test-map freshness supports safe in-repo symlinks and explicitly referenced Git-ignored tests, configuration and evidence without scanning unrelated ignored files. Final context sync reconciles mappings after documentation edits and before packaging/completion.

## [4.15.0] - 2026-10-22

### Added

- Eligible tracker-ticket runs offer **Autopilot + update ticket** alongside plain Autopilot. The combined choice saves explicit publication consent without a second prompt; both retain the same Autopilot execution mode.
- A separate dashboard permission badge shows **Ticket updates: Allowed / Off / Unknown** from the validated run journal, with the granted scope in its tooltip. Revocation and autonomy changes refresh it without conflating permission with publication success.
- Missing attachment tools no longer prevent authorized artifact publication: accepted specs/plans can fall back to readable comments, with review and verification summaries in the completion comment. Saved fallback consent is explicit and compatible with older journals; uncertain writes and successful publications are checked across both formats to prevent duplicates.
- `implement` offers ticket publication once for an explicitly supplied tracker ticket: description replacement with the accepted refined spec, finalized plan attachments, and significant blocker/completion comments. Comments-and-attachments-only and local-only choices are available; consent is scoped to one ticket/run, persists on resume and remains independent of autonomy and delivery approval. Autopilot defaults to local unless the user explicitly authorized updates.
- A local publication journal preserves the original description, checks for concurrent edits, records confirmed remote IDs, skips successful duplicate updates, and defers ambiguous writes for read-only reconciliation. Connector failures retain local artifacts and do not change implementation status. Focused tests/evaluations cover scope, resume, concurrency and partial support.

### Changed

- Completed implementation stages show only their checkmark, stage/skill label and duration in the dashboard timeline. Approval/publication explanations and completed fix-step progress remain in the audit log instead of repeating under the circles.
- The implementation dashboard shows the full current activity once inside the blue box. Removed the duplicated Activity details disclosure and two-line truncation, so refreshes cannot hide the activity text.

## [4.14.0] - 2026-10-20

### Changed

- `implement` accepts "switch to Guided", "switch to Autonomous", and "switch to Autopilot" in the active Claude Code chat. Changes apply at safe checkpoints, preserve progress and audit history, refresh existing dashboards, and persist on resume. Inline stages and nested regression use the current mode rather than a stale startup flag; pending approval gates follow the new policy without treating the switch as approval or a missing product answer.
- Test tagging now applies to separate test files, including colocated files. Embedded tests and executable documentation examples use evidence-backed module/behavior mappings without new tags. Strategy generation, planning, regression selection and PR review distinguish explicit, inferred and unresolved mappings; embedded runs use supported selectors and disclose any broader enclosing scope. Existing embedded tags are left untouched.
- The implementation dashboard keeps its logo and connected progress circles while showing current activity in a shared row below the timeline, with a two-line summary and expandable details. Tighter spacing and multi-column artifact tiles keep Artifacts and Audit log higher in IDE panels. Timeline skill names always start on a separate line beneath their phase names.

## [4.13.0] - 2026-10-20

### Added

- `define-test-strategy` discusses repo-specific test layers, boundaries, coverage priorities, execution and adoption before saving the strategy. It distinguishes current coverage, target coverage and the first adoption phase, asks focused questions with recommendations and tradeoffs, and records decision sources, assumptions and deferred risks. Autopilot resolves and logs defaults while preserving explicit user choices; coverage-report-only skips the discussion.
- Focused evaluations cover no-tooling proposals, existing runners without tests, mixed React/Deno applications, interactive scope decisions, coverage-only runs, refresh of saved layer selections and planning with a required layer awaiting setup.

### Changed

- Generated strategies list every configured or selected layer in `Layers`, `Where New Tests Go` and `Coverage Decision Guidance`, with `configured`, `planned` or `deferred` status and explicit prerequisites. Intended test destinations can be recorded before directories or tooling exist; runnable commands and `Test Locations` continue to reflect actual configuration.
- Strategy refresh upgrades old configured-only tables using saved user decisions. A consistency check prevents selected layers from disappearing, and verified setup promotes only the established layers while preserving other planned/deferred choices.
- Planning and implementation readiness identify missing setup for required selected layers even when another test runner is configured. Regression runs use configured commands, and older strategies without status columns retain their previous interpretation.
- Strategy recommendations treat missing tooling as a prerequisite to discuss, keep production refactoring separate from setup, and avoid testing detached copies of production logic as a substitute for backend coverage.

## [4.12.0] - 2026-10-19

### Added

- `slice-the-epic` offers 2–3 tailored slicing approaches with a recommendation and waits for the user's selection. It saves all stories in a Markdown file with stable slice IDs, a Mermaid dependency map, a relationship table, and staged implementation guidance identifying prerequisites, parallel work, and a proposed MVP boundary.

### Changed

- The implementation dashboard now follows the separate delivery workflow through approval, running, partial failure and completion using its delivery journal. Delivery checkpoints refresh existing HTML, expose per-repo commit/PR links and actual push results, retain implementation timing/Complete status, and remove stale uncommitted claims. Older journals can be displayed without rerunning delivery.
- Repos without test tooling receive a repo-specific proposed setup from `define-test-strategy`. New `implement` runs resolve testing readiness before planning, configure a minimal verified setup by default in Autonomous/Autopilot, or retain explicitly selected manual verification. Plans record per-repo verification policies; execution, review and final packages preserve actual automated/manual evidence, with `VERIFIED_MANUALLY` available for fully verified all-manual plans and no automatic downgrade of an unavailable automated gate.
- Story-slicing autopilot selects and logs the recommended technique, preserves explicit user choices, and flushes its decision log after delivering the saved backlog.
- `go-deep` uses numbered question-tool checkpoints for scope, documentation foundations, sample skills, and final acceptance, with approval, revision, and pause choices. Repair confirmations use the same interaction; unanswered prompts remain pending, and hosts without a permitted question tool receive an explicit confirmation prompt. Autopilot keeps its existing resolution and decision-log behavior.
- Fresh onboarding creates domain skills with stable numbered names such as `domain-01-authentication`, assigns IDs before parallel creation, and carries them through documentation tables and cross-references. Existing repositories keep their naming convention without migration or renaming; generated `CLAUDE.md` instructions preserve that convention when future feature work adds domains.
- Updated go-deep documentation and eval criteria for the checkpoint interaction, numbered domains, and repairs of existing unnumbered skills.

## [4.11.0] - 2026-10-17

### Added

- `evals/run-suite.mjs` takes optional `--model=ID` and `--judge-model=ID` flags, so every case and every semantic grader can run on a model the account can use.
- `scripts/decision-log.mjs` accepts `--input <file>` for shells that refuse the inline-JSON heredoc; the payload file is read, then deleted.

### Changed

- `define-test-strategy` is now a per-repo onboarding step after `go-deep` that takes an optional `[repo]` argument and offers to run `go-deep` first. It writes the repo's `.claude/skills/test-strategy/SKILL.md` — test locations across repos (such as a QA repo), commands, run prerequisites, and where new tests go — adds repo-qualified `@covers` comment tags to existing tests, uncommitted, adds one `/test-strategy` row to the `CLAUDE.md` Other Skills table, and reports coverage from a live tag scan. Projects onboarded with an older version must re-run `define-test-strategy` to migrate; until they do, consumers ignore the old `.claude/rules/testing-strategy.md` and scoped regression runs are unavailable.
- `run-regression` takes repo-prefixed tokens (`<repo>:UC-<id>`, `<repo>:domain-<name>`) for several repos in one call, plus `full:<repo>`, under one overall gate result. It finds tagged tests by grepping `@covers` comments across every test location, and reports suites that can't run locally, or repos with no tests, as not run rather than failed. A bare `full` still runs only each repo's own suite.
- `plan-the-work` writes new tests where the test-strategy skill says, tagged with `@covers`, adds a repo that only receives tests (such as a QA repo) to Affected Code as `(test scope only)`, and records the plan's tokens in a new `## Domains/UCs Touched` section.
- `execute`'s completion gate runs the plan's tagged tests plus the full suite of every product repo it changes, recorded as `scoped+full`, and falls back to the full suite when the plan has no tokens or no strategy; its report lists suites that were not run.
- `implement` triages gate failures using the plan's `@covers` tokens, warns (without stopping) when a repo has no test-strategy skill or only the old rule file, accepts the `scoped+full` gate in its state, handoffs, ledger and dashboard, and branches and packages a test-scope repo with the product repos when it has changes.
- `review-the-pr` reports a new or changed test with no `@covers` tag for a touched use case or domain, and a touched one left with no tagged test, as Minor findings.
- `go-deep` keeps the `CLAUDE.md` Other Skills table on fresh onboarding and ignores its rows and the test-strategy skill in repair checks.
- `define-test-strategy` and `go-deep` write files only with the Write and Edit tools. When a `.claude/` write is blocked they keep going and report the blocked paths; `define-test-strategy` prints the generated skill verbatim, keeps the old rule file and leaves `CLAUDE.md` unchanged. A repo with a test script but no tests yet records its command instead of the `none` row, and the go-deep warning covers test-only repos.
- `run-regression` finds repo directories by matching a file inside them, so read-only runs detect sibling repos and prefixed repos reliably.
- `find-the-repos` keeps a row for repos absent on disk, tiers README-only repos as No match rather than Excluded, treats a repo whose state the acceptance criteria constrain as Possible, and limits terminal output to the table, a report link and a fixed confirm prompt.
- `slice-the-epic` lists non-blocking open details as Open questions rather than assumptions; `shape-the-epic` writes each KPI as a list item and uses the decision-log `--input` fallback when the shell refuses the heredoc.
- Headless eval cases grade either the written or the blocked `.claude/` outcome, since headless runs can't write there. Semantic graders reason before their verdict, take the best two of three votes, and retry a crashed judge once.

### Removed

- `define-test-strategy` no longer scaffolds placeholder tests, adds a regression-check item to the `CLAUDE.md` "After Any Feature Change" checklist, or offers a git hook. Path-based (file-name) UC/domain tagging is replaced by `@covers` comments.

## [4.10.0] - 2026-10-15

### Added

- `shape-the-epic` offers Product and Technical-debt modes, with mode-specific categories, acceptance criteria, and output sections.
- Interactive epic shaping supports category selection through two multi-select questions; the discovery interview and gap-check focus on those selections, while unselected categories are marked Not assessed.

### Changed

- Epic shaping preserves the discovery interview and generates the complete draft directly afterward for consolidated feedback, removing the category-by-category content approval round.
- Technical-debt epics center on outcome-based acceptance criteria, evidence, verification, and scope boundaries. Ownership is outside the skill's scope; material agreed technical constraints and external dependencies are optional, and implementation planning is deferred unless explicitly requested or essential to an agreed constraint.
- Epic-shaping guidance is split into shared workflow and mode-specific references. Autopilot retains bounded discovery and post-deliverable decision logging, defaults to all categories when no subset is supplied, and logs checkbox selections as arrays without section-approval entries.
- `find-the-repos` drills into relevant domain/use-case skills and runs bounded code searches in every candidate, including repos without `product.md`. Shortlists include evidence pointers, assessment methods, possible existing implementation, and ticket-named external systems; concept-specific cross-repo references can extend discovery while generic service links cannot.
- Repo routing now starts with an exact implementation check and leads the report with verify-and-finish findings. It accepts catalog/workspace grouping signals, combines missing scope/ticket intake, distinguishes primary and related ticket keys, and reports owner-source conflicts and external coverage gaps.
- Repo routing assesses all repos in the resolved workspace by default, including large sibling-repo folders without grouping metadata. AskUserQuestion is reserved for genuine workspace ambiguity or explicit narrowing, not a mandatory repo-selection round; missing ticket content is requested directly.
- Repo routing maintains one `<TICKET>-repos.md` file through review, comments, and confirmation, updating its status in place instead of creating draft/final copies. Terminal summaries contain only a Definite-repo table with owner identifiers and supporting evidence types; full evidence, other tiers, ownership provenance/conflicts, and handoff details stay in the report.

## [4.9.0] - 2026-10-14

### Changed

- `implement` asks for autonomy before the branch decision. Choosing Autopilot interactively now creates the suggested branch without another prompt; choosing the suggested branch in Guided or Autonomous creates it immediately, while a separate choice accepts a custom name.
- After a package-enabled run completes, `implement` asks whether to prepare delivery even in Autopilot. Delivery remains a separate workflow and still requires approval of its exact plan before committing, pushing, or creating a PR.
- The dashboard shows Deliver as an optional step after Complete, keeps the final package in the artifact grid, shortens the completion banner, and gives cumulative workflow feedback its own note.

## [4.8.0] - 2026-10-11

### Added

- `implement` offers `deliver` as an optional final step, including in the completed HTML dashboard; delivery still requires separate approval.

### Changed

- New ticket runs save their spec, plan, state, dashboard, handoffs, verification, review, final package, delivery, and ticket-scoped decision logs under `make-it-work/<TICKET>/`. Existing flat artifacts are left in place and are not discovered by the new layout.
- The dashboard refreshes during active runs and flags audit timestamps later than the state checkpoint; eval fixtures and graders use the ticket-scoped layout.

## [4.7.1] - 2026-10-09

### Fixed

- Tightened skill instructions for ticket refinement, test strategy, execution, implementation feedback, PR review, epic shaping, and story slicing after regression findings.
- Corrected eval prompts and graders that could misclassify valid workflow output, and added feedback-writer validation tests.

## [4.7.0] - 2026-10-08

### Added

- Added an `implement` dashboard checkpoint helper that keeps activity and step progress synchronized with the rendered status page, with rollback on render failure.
- Added multi-case selection and argument tests to the local eval runner for bounded targeted regressions.

### Changed

- Autopilot decision logs now live under `make-it-work/` rather than `.claude/`; skill instructions, the shared writer, documentation, and evals use the same location.
- `implement` feedback preserves the run's plugin version and records terminal outcomes more consistently.
- Review, ticket-refinement, and regression-stop instructions make required reports and stop messages explicit.
- Eval grading handles headless `implement`, zero-tool cases, cross-file evidence, and legitimate fixture variations without relying on manual review or brittle LLM judgments where deterministic checks suffice.

## [4.6.0] - 2026-10-08

### Added

- New `implement` runs use validated, versioned stage handoffs and a transition helper; older runs retain their original routing.
- A content-bound final approval package shows the exact diffs, validation and review evidence, remaining caveats, and draft delivery text. Guided approval is invalidated by later changes.
- Added the separate, explicitly approved `/make-it-work:deliver` command to commit, push, and create or update GitHub or Bitbucket Cloud PRs without changing `implement`'s uncommitted default.
- Execute now records per-step verification, the existing completion gate result, and AC evidence in a durable ledger for new runs; Review and the final package use it without adding another validation phase.

### Changed

- CI runs all `implement` helper tests, and the smoke inventory covers the new public delivery skill.
- `define-test-strategy` now keeps its added regression checklist item numbered from `1`; its smoke grader checks the required behavior without requiring a specific label.
- `shape-the-epic` now explicitly flushes complete autopilot decisions through the shared log writer after saving the epic; its smoke grader accepts the documented write paths and checks the decision payload.
- Smoke now automatically grades headless cases with local checks and tool-free semantic judges, reporting only pass or fail; missing judge results fail closed instead of requiring routine manual review.

## [4.5.0] - 2026-10-07

### Added

- Added `/make-it-work:implement --autopilot`, an unattended ticket pipeline that forwards autopilot mode through refinement, planning, execution, regression, and review; it creates a ticket-named feature branch from the base branch, records orchestration decisions, and stops safely when required facts are missing or contradictory.
- Added a shared, schema-validating autopilot decision-log writer for all autopilot-enabled skills, with atomic init/append/replace operations and tests; each skill retains its existing log timing and permission behavior.
- `plan-the-work` and `execute` now use a deterministic script for the plan's `## Execution Status` bookkeeping: setting the step total, recording Mode and Inline pause mode, advancing verified progress, and correcting mistaken progress claims without hand-editing Markdown.
- `implement` now uses a deterministic feedback writer to count audit-log events, format minimal and non-minimal run blocks, and safely replace the matching run while preserving other feedback and user-authored text. Retrospective diagnosis and share-safe paraphrasing remain model-driven.

## [4.4.0] - 2026-10-07

### Added

- Added a deterministic `implement` dashboard renderer and HTML template, with tests for workflow states, timing, artifact paths, and safe output handling. The skill now updates its dashboard by running the renderer from its state file.
- Added a reusable eval environment wrapper that temporarily isolates symlink-containing Docker configuration and works around the macOS Git shim for Bash-granted evals. The `implement` and `run-regression` runners use it.

## [4.3.0] - 2026-10-06

### Added

- `implement` now records terminal-run feedback in a cumulative, anonymous, share-safe `make-it-work/implement-feedback.md` file. Minimal runs get a compact entry; runs with fix or replan rounds get an evidence-based retrospective and may ask post-terminal clarification questions when an answer would materially change the diagnosis. The file remains local and is never uploaded automatically.
- Added model-driven eval coverage for clean, non-minimal, and idempotent feedback runs.
- `implement` now escalates to a replan early, instead of burning the remaining fix cycles, when a review finding was introduced by an earlier fix, when two consecutive reviews flag the same function or file region, or when `plan-the-work`'s amend mode returns `Recommend replan:`. From the second fix round of a plan version, the fix-plan entry row also carries a one-line root-cause statement, and Guided mode asks whether to patch again, replan, or stop.
- `review-the-pr` now enumerates the state space of each changed function or path and reports every verified finding in that region in the same review. In implement-mode re-reviews, each finding carries an `Introduced by fix of: <#N | none>` field, so repeat offenders are visible.
- `plan-the-work`'s amend mode now requires a root-cause statement and a sibling-case sweep for each fix step, tests the complement of any guard a fix adds, and returns `Recommend replan:` when a fix regressed its own path or the same region was flagged in two consecutive rounds. Its replan mode now opens with a `**Design reset:**` line stating what the previous plan modeled wrongly.

### Fixed

- `implement` now checkpoints the transition into fix planning and resets the fix-round state before invoking `plan-the-work` in amend mode, keeping persisted state and dashboard recovery aligned if amend planning is interrupted.
- `implement`'s dashboard and Resume rules now handle the `fix-plan → plan` and early `review → plan` replan transitions.

## [4.2.0] - 2026-10-04

### Added

- `implement`'s dashboard now shows which stage skill backs each phase dot (e.g. `Plan (plan-the-work)`), for every phase a stage skill actually backs.
- Added a live `current_activity` field: a one-sentence, high-level description of what's currently being done, narrated in chat before any multi-tool-call stretch of work with no natural pause point, and mirrored on the dashboard under the active phase dot. Clears on a phase change and is hidden while Paused/Stopped.
- The dashboard's Fix Plan dot is now spliced into the phase timeline only once a fix-plan round actually starts, instead of always rendering as a dead placeholder slot on runs whose review comes back clean on the first pass.
- Completion now reminds the user that a ticket's `make-it-work/` artifacts are gitignored and safe to delete once no longer needed.

### Fixed

- The dashboard's masthead logo now sits on a dark backing plate, so it stays visible regardless of the source artwork's own coloring.
- Fixed the current-phase spinner ring clipping at the phase timeline's top edge.

## [4.1.0] - 2026-10-04

### Added

- Rebuilt `implement`'s per-ticket progress dashboard: a branded masthead (logo, title, autonomy pill with tooltip), a full-width layout, and a visual phase timeline that grows and folds dots to match the state file's own transition history instead of a plain phase pill. Added live step-progress and phase-duration annotations beneath the timeline's dots.
- Renamed the dashboard's Transition log to Audit log: a single, newest-first, locally-timestamped log broadened to record non-phase decisions (execution mode, autonomy level, fix-plan dispatch order) alongside phase transitions, with a completion banner whose stated duration always agrees with the Audit log's own Session-timing note, and a legacy-timestamp guard so a run resumed across this upgrade never computes a duration across a real/approximate timestamp boundary.
- `implement` now creates and announces its dashboard at the very start of a new run, immediately after the branch guard passes, instead of waiting for Context Check and Choose Autonomy to finish first.
- Added a branch guard that asks whether to create a feature branch, proceed on the base branch, or stop, instead of hard-stopping `implement` on the base branch.
- Added honest timestamp/cost handling throughout `implement`: every logged timestamp is a real captured moment, elapsed time is computed only from a real anchor, and cost is stated as unknowable rather than estimated.
- Added a one-time "stop after each step vs. run straight through" choice to `execute`'s Inline mode, with an autopilot-safe override that never lets a recorded preference hang an unattended run; Subagent-Driven mode no longer pauses between steps at all, matching its own `--autopilot` precedent.
- Added a Sequential-vs-Parallel dispatch choice to `implement`'s fix-plan rounds: a round's own added steps can now be dispatched as a genuine concurrent batch when the plan's markers and files allow it, with the orchestrating session — not individual subagents — owning the batch's progress, so a partial failure can never silently skip a step.
- Added a convention forking heavy or open-ended investigation to a fresh subagent in `close-the-gaps`, `plan-the-work`, and `implement`'s own direct investigation, instead of accumulating it inline.

### Changed

- `plan-the-work` no longer commits its red-state test files during planning; resume-ability now comes entirely from the plan and state files, not git history.
- Renamed the execute-report artifact to `<TICKET>-execute.md`, consistent with the other artifact names.
- The review-cycle limit is now derived from the fix-cycle limit (`fix_cycle` limit + 1) instead of an independently chosen constant, so the two can't drift out of sync.
- A write to the state file's Known regressions or Decided findings sections now regenerates the dashboard immediately instead of waiting for the next checkpoint.

## [4.0.0] - 2026-10-03

### Added

- Added `/make-it-work:implement`, which orchestrates the full pipeline for one ticket — context check → `close-the-gaps` → `plan-the-work` → `execute` → `review-the-pr` → final context sync — with two autonomy levels (Guided, Autonomous), saved and resumable workflow state in `make-it-work/<TICKET>-state.md`, material-change detection on resume, capped loops (3 fix cycles and 5 reviews per plan version, 2 replans per run), and a branch guard. It never commits implementation changes, pushes, or opens a PR.
- Added a per-ticket progress dashboard (`make-it-work/<TICKET>-status.html`) to `implement`, created at the start of a run and regenerated at every checkpoint from the same fields already tracked in `<TICKET>-state.md` — phase, status, autonomy, cycle counts, the transition history, and artifact links — plus a plain-language explanation of what the user needs to do next while the run is paused or stopped.
- Added a `## When run by implement` section to `close-the-gaps`, `plan-the-work`, `execute`, and `review-the-pr`, defining each stage's orchestrated inputs and return report. Standalone runs ignore it.
- Added replan and amend modes to `plan-the-work` under `implement`: replans write versioned `<TICKET>-plan-v<N>.md` files and build on the previous attempt's working tree; amend mode turns review fixes and spec-related completion-gate regressions into new test-first steps that `execute` resumes on.
- Added an `Execute outcome:` line to orchestrated `execute` runs, and an `Orchestrator outcome:` line, finding routes (`fix` / `replan` / `human`), and an uncommitted-working-tree review to orchestrated `review-the-pr` runs, which also report docs-sync gaps for the final sync instead of as findings.
- Added an end-of-run context update to `close-the-gaps` (Phase 7) and `plan-the-work` (Step 5.6) that records facts about the existing system learned during the run — never the ticket's planned behavior.
- Added `docs/autopilot-log-schema.md`, the canonical `--autopilot` decision-log schema (field shape, the `repo`-field exception, and the `[autopilot best-guess]`/`_(autopilot)_` marker convention) shared by all 10 autopilot-enabled skills.

### Changed

- `close-the-gaps` and `plan-the-work` now end with a `Context updated:` line, and may write the project's skills and `.claude/rules` files directly in their new context-update step.
- `close-the-gaps`, `define-test-strategy`, `execute`, `find-the-repos`, `go-deep`, `plan-the-work`, `review-the-pr`, `run-regression`, `shape-the-epic`, and `slice-the-epic` now point to `docs/autopilot-log-schema.md` for their `--autopilot` decision-log field shape instead of each documenting it inline; each skill's own log filename, write timing, and resolution table are unchanged.

## [3.0.0] - 2026-09-25

### Added

- Added an in-file `## Execution Status` section to `plan-the-work`'s generated plans, tracking the chosen execution mode and per-step progress so a plan resumed in a fresh session no longer has to guess or improvise an execution strategy.
- Added a plain-language `## What This Changes` section to `plan-the-work`'s generated plans, and an explicit no-code/no-file-path constraint on `## Approach`, so a non-implementer can follow the plan without opening Affected Code or Steps.
- Added before/after-mitigation overall risk scoring to `plan-the-work`'s `## Risks` section, plus a required phasing-alternative subsection when residual risk stays High.
- Added a `## Decision Log` section to both `close-the-gaps` and `plan-the-work`, recording every question asked during their interactive Q&A and how it was resolved.
- Added dependency-ordered, batched `AskUserQuestion` calls (up to 4 questions per wave) to `close-the-gaps` and `plan-the-work`'s interactive Q&A, replacing one-question-at-a-time asking where questions don't depend on each other's answers.
- Added a post-commit pipeline-artifact cleanup check to `go-deep`'s generated `CLAUDE.md`, reminding the user to remove a ticket's stale `make-it-work/*.md` files once its code is committed.

### Changed

- **Breaking:** renamed `/make-it-work:plan` to `/make-it-work:plan-the-work` to avoid colliding with Claude Code's own built-in `/plan` mode.
- **Breaking:** standardized pipeline-artifact file names on the ticket-first convention already used by `close-the-gaps`: `plan-the-work` now writes `make-it-work/<TICKET>-plan.md` (was `plan-<TICKET>.md`), and `review-the-pr` now writes `make-it-work/<TICKET>-review.md` (was `code-review-{TICKET}.md`).

## [2.1.0] - 2026-09-18

### Added

- Added `/make-it-work:plan`, which turns a refined spec into an execution-ready implementation plan grounded in the affected repositories.
- Added support, security, and contribution guidance.
- Added structured bug-report and feature-request forms plus a pull-request template.

### Changed

- Expanded the plugin and marketplace metadata to cover the complete SDLC workflow and improve discovery.
- Expanded installation, update, permissions, workflow, and troubleshooting documentation.
- Standardized the `close-the-gaps` saved-spec path as `make-it-work/<TICKET>-spec.md` for use by `plan`.

## [2.0.0] - 2026-09-18

### Added

- Added `/make-it-work:review-the-pr` for documentation-grounded pull-request review.

### Changed

- Renamed the former code-review workflow to `review-the-pr`.
- Strengthened plugin validation and interactive workflow guidance.

### Removed

- Removed the `close-my-loops` skill from this plugin.

[3.0.0]: https://github.com/insideout-ai/make-it-work/compare/v2.1.0...v3.0.0
[2.1.0]: https://github.com/insideout-ai/make-it-work/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/insideout-ai/make-it-work/releases/tag/v2.0.0
