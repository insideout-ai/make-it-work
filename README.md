# Make It Work

**From idea to delivery, grounded in your codebase.**

Workflow skills for Claude Code that connect project knowledge, requirements, implementation, verification, and review. Built for engineering teams working on large, complex codebases with domain rules and history worth understanding.

![Make It Work by InsideOut AI: a rough idea becomes a structured blueprint, code, verified work, and a delivered package.](docs/assets/make-it-work-banner.png)

[Workflows](#three-ways-into-make-it-work) · [Quick start](#quick-start) · [Skills](#skills) · [Detailed guide](#how-it-works) · [Example workflows](#example-workflows) · [Licensing](#licensing)

> Open source under the [MIT License](LICENSE). Free for individuals and organizations, including commercial use.

## Three ways into Make It Work

Build reusable project context, prepare an epic, or implement a story. Choose the workflow that matches where you are today.

![Three boxed workflows: onboarding builds project knowledge and a test strategy; Drive the Epic shapes, refines, reviews, optionally designs, and slices an epic, with an optional handoff to launch one slice or run slices sequentially in Autopilot; Implement refines a story and assesses risk: low risk defaults to Lightweight coding; medium/high risk defaults to Planned (plan-the-work then execute); an explicit TDD choice adds write-the-tests between planning and execution. All routes prepare documentation, review changes, and produce a final package. TDD uses progression by default; regression requires opt-in. Delivery requires separate explicit approval.](docs/assets/workflow-overview.png)

### Onboarding: give the work a foundation

**Start with an existing repository.** [go-deep](skills/go-deep/SKILL.md) maps its architecture, product behavior, domains, and use cases into a knowledge base. [define-test-strategy](skills/define-test-strategy/SKILL.md) then records how testing works and maps tests to the behaviors they cover.

```text
/make-it-work:go-deep
/make-it-work:define-test-strategy
```

**You get:** reusable project guidance, domain and use-case skills, and a test strategy and map that later work can consult. Run both once per repository, then refresh them as the project evolves. Onboarding is recommended; `implement` can also work from existing repository guidance and focused code/test discovery.

### Drive the Epic: turn an idea into stories

**Start with an idea, brief, or epic.** [drive-the-epic](skills/drive-the-epic/SKILL.md) coordinates shaping, product refinement, full-epic review, optional architecture and detailed design, and slicing. It carries requirements and decisions into independently valuable stories, with dependencies and a recommended starting point.

```text
/make-it-work:drive-the-epic path/to/brief.md
```

New epic runs refine the shaped draft with `close-the-gaps` before epic approval. After slicing, an interactive review offer groups pending product questions first, then architecture questions; existing detailed-design questions use `design-the-details`. You can explicitly defer questions, and research needs remain spikes. Answers update the owning documents and affected slices. Autopilot preserves unresolved decisions without live review. Existing saved runs keep their original checkpoints.

New runs report preparation elapsed time and recorded user waits by dashboard stage, excluding idle gaps between completed revisions. These are elapsed durations, not measured processing time.

New runs also capture a local transcript/artifact ZIP after preparation and show a partial preparation cost estimate by dashboard stage. Each completed revision retains its own snapshot; overlapping estimates are not summed. Capture and cost failures do not block handoff. Raw ZIPs require review before deliberate sharing.

**You get:** a prepared epic, design documents when included, ordered story files, and saved progress with an HTML dashboard. Open questions stay visible; affected stories are marked as needing refinement. After preparation, choose **Run all slices in Autopilot**, **Launch one slice**, or **Not now**. Shared-checkout Autopilot reuses one Epic branch/worktree per repository across fresh slice sessions, creates local checkpoint commits, and prepares one combined package. Multi-repo execution is supported; publication remains a separate manual handoff. You can also start `implement` directly with a chosen story file later.

### Implement: take a story through reviewed changes

**Start with a ticket or story file.** [implement](skills/implement/SKILL.md) checks project context, refines requirements with `close-the-gaps`, then assesses risk. Low-risk work follows the **Lightweight** route; Medium- and High-risk work follows **Planned** through `plan-the-work` → `execute`. The harness decides testing and verification. **TDD** remains an explicit option through `plan-the-work` → `write-the-tests` → `execute`. Lightweight work can escalate to Planned if the change proves more involved.

```text
/make-it-work:implement APP-123
```

Both routes prepare relevant documentation before independent review, handle requested fixes within capped loops, and confirm the final project context. TDD defaults to checking the requested behavior; regression testing requires explicit opt-in.

**You get:** reviewed local changes, updated project documentation, verification evidence, and a final package with saved progress and an HTML dashboard. Changes remain uncommitted. After implementation, [deliver](skills/deliver/SKILL.md) can commit, push, and create or update a PR with your separate, explicit approval.

## Skills

16 skills, from codebase onboarding to delivery. Invoke any skill as `/make-it-work:<skill-name>`; the links below open its full workflow.

| What you need | Skill | What you get |
| --- | --- | --- |
| Understand an existing codebase | [go-deep](skills/go-deep/SKILL.md) | Project guidance, architecture and product context, domain and use-case skills |
| Establish how to test it | [define-test-strategy](skills/define-test-strategy/SKILL.md) | Test strategy, runnable commands, and a map from features to tests |
| Take an idea through shaping and slicing | [drive-the-epic](skills/drive-the-epic/SKILL.md) | A reviewed epic, ordered slices, and resumable progress |
| Take a ticket through implementation | [implement](skills/implement/SKILL.md) | A refined spec, reviewed changes, synced documentation, and a final package |
| Define or improve an epic | [shape-the-epic](skills/shape-the-epic/SKILL.md) | Product or technical-debt requirements with explicit open questions |
| Design an Epic architecture | [architect-the-epic](skills/architect-the-epic/SKILL.md) | Confirmed repository scope and phased HLD with key contracts |
| Specify shared design details | [design-the-details](skills/design-the-details/SKILL.md) | An LLD with domain rules, schemas, contracts, supporting decisions and explicit uncertainty |
| Break a requirement into smaller work | [slice-the-epic](skills/slice-the-epic/SKILL.md) | Independently valuable stories, dependencies, and a starting slice |
| Locate the affected repositories | [find-the-repos](skills/find-the-repos/SKILL.md) | An evidence-backed repository and ownership assessment |
| Resolve gaps before development | [close-the-gaps](skills/close-the-gaps/SKILL.md) | Clarified requirements and Gherkin acceptance criteria |
| Turn a spec into an implementation plan | [plan-the-work](skills/plan-the-work/SKILL.md) | Small steps, verification criteria, and acceptance traceability |
| Prepare an approved plan’s tests | [write-the-tests](skills/write-the-tests/SKILL.md) | Written/reused coverage and revision-bound preparation evidence |
| Carry out an agreed plan | [execute](skills/execute/SKILL.md) | Verified steps and the plan's completion-gate result |
| Check for regressions | [run-regression](skills/run-regression/SKILL.md) | Full or scoped test results, with unavailable checks made explicit |
| Assess completed change complexity and risk | [assess-change](skills/assess-change/SKILL.md) | Revision-bound ratings, evidence, completeness, and linked reports |
| Review changes against project intent | [review-the-code](skills/review-the-code/SKILL.md) | A verdict and findings grounded in requirements, code, and project guidance |
| Publish a completed implementation | [deliver](skills/deliver/SKILL.md) | An approved commit, push, and new or updated PR |
| Review a session and provide workflow feedback | [feedback-on-session](skills/feedback-on-session/SKILL.md) | Evidence-backed findings and your perspective in a local, shareable report |

## Quick start

Requires [Claude Code](https://code.claude.com/docs/en/overview), installed and authenticated. You can paste requirements directly; fetching ticket IDs requires a configured tracker integration.

> Available under the [MIT License](LICENSE), with no trial limit or subscription fee. Preserve InsideOut AI’s copyright and license notice when distributing copies or substantial portions.

Install from the publisher's marketplace:

```text
/plugin marketplace add insideout-ai/make-it-work
/plugin install make-it-work@insideout-ai
```

For reusable project context, onboard each repository once (recommended):

```text
/make-it-work:go-deep
/make-it-work:define-test-strategy
```

Then start with an epic or a ticket:

```text
/make-it-work:drive-the-epic path/to/brief.md
/make-it-work:implement APP-123
```

Implement also accepts a natural-language list of requirement sources for one
scope: a ticket plus local document paths, supported URLs, and pasted instructions.
For example, follow the invocation with `Requirements: APP-123, docs/brief.md` and
any additional requirements. It combines them into one spec, retains source and
decision provenance, and pauses for unresolved material conflicts even in
Autopilot. Source order does not establish priority; state any intended
supersession explicitly. See [requirement sources](docs/requirement-sources.md).

If you know the repository, start `implement` there. Unsure which repository owns the ticket? From your multi-repo workspace, run `/make-it-work:find-the-repos APP-123` first and review its evidence-backed shortlist before starting refinement or implementation. Use an identified workspace boundary; sibling repositories alone do not establish ownership. See [workspace usage](#implement-across-repositories) for running `implement` across repositories.

Choose the skill that matches your work; these are separate entry points. [Installation details](#install) cover existing marketplace installs and plugin reloads. [Usage](#usage) lists options, and [example workflows](#example-workflows) show how the skills fit together.

---

## The problem

Claude reads code well. But on a large, long-lived codebase it misses things - domain rules buried in old commits, implicit constraints never documented, business logic spread across layers. It guesses. The bigger the repo, the worse it gets.

`make-it-work` solves this at the source.

## How it works

### `/make-it-work:go-deep`

`go-deep` maps your codebase and builds a structured knowledge base that Claude loads before doing any work:

- **How and what** (always loaded) - two rule files: `architecture.md` is the *how* (domains, components, code areas), `product.md` is the *what* (use cases, actors, business rules).
- **Skills** (loaded on demand) - one per functional domain, one per use case. Each skill is a precise, minimal description of one area of your code - enough for Claude to navigate, not so much it bloats the context.

**The cross-reference map**

Every domain skill points to the use cases it affects. Every use case skill points to the domains it touches. Claude uses these cross-references automatically - when planning a feature it follows links to understand which domains are involved; when planning tests it traces which use cases are affected by a domain change, covering progression and, when explicitly requested, regression without you having to map it out.

**Context efficiency**

Skill descriptions are written to be minimal but precise. Claude reads the description and decides whether to load the skill - it never pulls in unneeded information. The bigger the codebase, the more this matters: Claude gets exactly the context it needs for the task at hand, nothing more. No hallucinating, no misunderstanding, whether planning or executing.

**Staying in sync**

Part of what `go-deep` builds is a hard enforcement rule in CLAUDE.md: before every commit, Claude checks whether any skill or doc needs updating. New domain? Create the skill. Existing domain changed? Update it. Nothing ships without the knowledge base staying in sync with the code.

Run `go-deep` once when you onboard a project.

Fresh projects get numbered domain skills such as `domain-01-authentication`, alongside numbered UC skills. IDs stay stable as domains are added. Existing projects retain their domain naming convention, including unnumbered names; go-deep does not migrate or rename them. The generated CLAUDE.md tells future feature work how to name new domains using that convention.

**What the code can't tell you**

During `go-deep`, Claude asks targeted questions so the how and what files capture what can't be learned from reading the code alone - giving Claude the full picture of the project, not just its structure.

Interactive runs end their turns with written reviews at four checkpoints: scope, project documentation (`CLAUDE.md`, `product.md`, and `architecture.md`), sample skills, and final review. Each includes the actual review material, explains what happens next, and asks you to approve, request changes, or pause through a chat reply. Repair confirmations use the same pattern. Discovery questions still use the available question tool; `--autopilot` keeps its unattended behavior.

The questioning phase reveals what Claude misunderstands about your code - surfacing domain concepts not obvious from reading files, business rules that live only in developers' heads, and assumptions baked into the architecture that were never written down. Answering those questions produces documentation no static analysis tool can generate: the *why* behind the *what*.

The skills produced are also useful outside Claude Code. Product managers can read domain and use case skills to understand what the system actually does, making them a live source of truth for writing requirements.

---

### `/make-it-work:define-test-strategy`

`define-test-strategy` is the onboarding step after `go-deep`: it builds one repo's test-strategy skill, `.claude/skills/test-strategy/SKILL.md`. The skill records where that repo's tests live — including in other repos, such as a separate QA automation repo — how to run each suite and what it needs (env vars, services, CI-only suites), and where new tests of each layer belong. It also builds `.claude/testing/test-map.json`, shared project metadata connecting repo-qualified use cases/domains to tests in any registered repo. Separate, embedded and documentation tests use evidence from assertions, documentation and traced behavior; no source/test files, comments or filenames are changed for mapping. It adds a single `/test-strategy` row to the `CLAUDE.md` Skills Reference and reports current mapped relationships, unresolved scope and confirmed gaps. Freshness checks reuse unchanged mappings and reassess changed tests, code evidence or documentation; unknown impact broadens discovery only where needed. Onboarding/test preparation/implementation save meaningful map updates; standalone regression/review and report-only requests refresh in memory. These mappings describe test relationships, not sufficient behavioral coverage or passing results. Re-run it and choose "Coverage report only" any time for a fresh view.

`implement` can build the same shared map ticket by ticket without running full onboarding. It inspects relevant test assertions and code/documentation, records focused relationships, and leaves untouched inventory explicitly unassessed. Without a strategy, commands and prerequisites stay in readiness evidence; no strategy or CLAUDE.md pointer is generated. Required progression scenarios still come from the ticket: existing tests are reused or extended and missing tests are created and verified. Mapping never reduces required coverage or authorizes regression execution. Explicit `define-test-strategy` onboarding later inventories every confirmed location and reconciles the partial map, preserving user decisions and reporting genuine uncertainty. Focused saves use schema v2 with independent assessment baselines; v1 stays readable, and installed helpers must be upgraded together before reading v2.

Each indexed test records its strategy layer (such as Component or Backend behavior; uncertain or older classifications appear as Unknown). Onboarding, test preparation and implementation also regenerate `.claude/testing/TEST-MAP.md` after saving the JSON. The developer report shows counts by layer, feature behaviors and test files, unresolved mappings, and an optional collapsed evidence catalog. It is a snapshot of saved metadata, not a test execution or freshness result. The portable `scripts/test-map-report.mjs` prints Markdown by default, writes the report only with `--write`, and checks for drift with `--check`; projects can install it with its `test-map.mjs` dependency and expose `npm run test:map`. Read-only coverage/regression/review requests leave these files unchanged.

When no real tests exist, it discusses the testing strategy as part of onboarding, even if a runner is already configured. It distinguishes current coverage, recommended target coverage and a feasible first adoption phase, then discusses meaningful scope and environment choices before prioritizing individual tests. Every selected layer appears in Layers, Where New Tests Go and Coverage Decision Guidance with `configured`, `planned` or `deferred` status; intended directories can be recorded before they exist. Missing tooling becomes a prerequisite to discuss, with deferred risks and revisit conditions; proposed production refactoring is kept separate from test setup. Test Locations and runnable commands describe actual configuration, while setup commands remain proposals. Planning surfaces required missing layers for readiness, and regression runs configured suites only. Existing suites can receive a focused review when gaps justify it; `--autopilot` chooses and logs defaults, while coverage-report-only skips the discussion. This skill does not install tooling or create tests.

Run it once in each repo, right after `go-deep`; pass `[repo]` to onboard a repo from a workspace root. If `go-deep` hasn't run there, it offers to run it first, or to continue with UC/domain mapping left pending. For older tag-based setups, re-run it to regenerate the strategy/map from current tests and documentation. There is no automatic migration: tag relationships and old rules are not imported, and obsolete rules/pointers require manual cleanup. Existing source/tests remain untouched.

---

### `/make-it-work:run-regression`

`run-regression` runs a project's regression suite - the full suite, one repo's suite (`full:<repo>`), or tests mapped to repo-qualified use-case and domain tokens (e.g. `payments-api:UC-08`, `payments-api:domain-velocity`). One call can mix tokens for several repos. It reads each repo's test-strategy skill for its test locations, commands and prerequisites, queries the maintained map, reuses unchanged relationships and reassesses affected tests/evidence in memory. Missing/malformed maps under the current strategy use temporary discovery without modifying project files; older tag-based strategies need regeneration before scoped selection. Embedded tests use supported runner selectors; when precise selection is unavailable, it discloses the smallest supported enclosing module/package/suite before execution. Unresolved or unselectable embedded portions remain visible even when other mapped tests pass. It falls back to `package.json`/`Makefile`/CI discovery for the full suite when a repo has no strategy. A bare `full` runs each repo's own suite only. Suites that can't run locally (CI-only, missing env vars or services, no tests in the repo) are reported as not run, never as failures. Results are reported live in chat, with nothing persisted to disk.

Use it directly during day-to-day development to check a change against the regression suite, full or scoped. When regression is explicitly enabled, it is also the shared implementation `execute` calls as its completion gate at the end of a plan.

---

### `/make-it-work:drive-the-epic`

New runs ask **How far should I take this epic?** alongside Interactive/Autopilot. Choose **Refine the epic** to run shaping and `close-the-gaps`, then stop after the applicable epic review, or **Prepare for implementation (recommended)** to continue through configured design and slicing. Explicit answers skip their corresponding question; `--stop-after close-the-gaps` selects refinement scope. Refinement-only runs save a resumable pause labelled **Refinement complete — downstream preparation pending**, with unresolved items visible. `/make-it-work:drive-the-epic --resume <run-folder>` extends that run to full preparation without repeating completed refinement or review.

Orchestrates **source intake → shape-the-epic → close-the-gaps → full-epic review → optional architect-the-epic → optional design-the-details → slice-the-epic → grouped follow-up when needed → prepared handoff**, with saved, resumable progress and an offline HTML dashboard. Accepts ideas, document paths, or a Jira ticket key/URL, including combined inputs. Interactive mode waits for your acceptance of the full epic before slicing; `--autopilot` runs preparation unattended and stays local. Optional Jira backlog publication is offered only after interactive local preparation completes.

New runs ask you to choose **Interactive (recommended)** or **Autopilot** before creating the dashboard, unless you already selected a mode with `--autopilot` or a clear instruction. Interactive asks discovery questions and pauses for reviews. Autopilot records assumptions and unresolved items, includes architecture and detailed design by default unless skipped, and never publishes or launches implementation. An unanswered choice does not start a run. Resume keeps the saved mode without asking again.

Within Drive the Epic, shaping, refinement, architecture, detailed-design, and follow-up interviews group independent choice questions into batches of up to four. Dependent questions wait for later batches, and saved partial answers are retained on resume. Repository confirmation, supporting-document intake, and approval checkpoints keep their existing order. See [interview batching](skills/drive-the-epic/references/interview-batching.md).

```text
/make-it-work:drive-the-epic APP-123
/make-it-work:drive-the-epic path/to/brief.md --autopilot
/make-it-work:drive-the-epic --resume make-it-work/drive-order-exports-<timestamp>
```

Every run keeps its epic, optional architecture, overview, complete slice files, `miw-state.json`, and `miw-dashboard.html` in a dedicated `make-it-work/drive-<title>-<timestamp>/` folder. The dashboard reflects saved progress and waits, links Requirement and Slicing summary plus Architecture when included, and places its decision/transition audit directly after them. Slice detail, dependencies, and parallel candidates live in the summary Markdown and linked slice files. The dashboard refreshes every 15 seconds while active or waiting, then stops refreshing at completion, a refinement endpoint, or a stop. The state file retains inputs, decisions, and history; one temporary event file is removed after successful checkpoints. Resume reuses decisions and revisits only affected work when requirements change.

After full preparation, new Epic runs offer **Run all slices in Autopilot / Launch one slice / Not now** after either preparation mode. The concrete preview covers all repositories, checkout paths, branches, starting/base revisions, testing policy and authorization for local checkpoint commits. Autopilot reuses one Epic branch/worktree per repository and runs fresh slice sessions sequentially through a local coordinator executed and monitored in the current `drive-the-epic` session. No terminal selection, new window or manual command is needed. Explicit current-checkout reuse is available. A single-slice launch retains its normal autonomy and checkout approvals. Linked checkpoints update implementation progress separately from preparation.

Shared-checkout Autopilot validates each completed slice before committing its local checkpoint. A dependent slice can then use those commits without pushing or merging to a base. Partial multi-repo commits block continuation and recover from saved intent. After all slices, an independent worker checks the combined tree and full diffs and produces one package for manual publication; it never pushes, opens a PR, merges or deploys. Progression checks remain the default; regression requires explicit opt-in. Missing required decisions and unresolved failures pause execution. Existing separate-worktree batches and older saved routes retain their behavior. An explicit preparation-only instruction suppresses the implementation offer. See [implementation sessions and batch recovery](skills/drive-the-epic/references/implementation.md).

Generated Markdown names stay short because the run folder already identifies the epic:

```text
make-it-work/drive-order-exports-<timestamp>/
  miw-dashboard.html
  miw-state.json
  miw-run.json
  artifacts/
    miw-requirement.md
    miw-slicing-summary.md
  slices/
    miw-S-1-export-orders.md
    miw-S-2-date-filter.md
  reports/     # Assessments, reviews, timing, cost and session evidence
  previews/    # HTML previews mirroring source paths
```

New Epic runs group documents, slices, reports, and previews as shown; directories are created when needed. Existing runs keep their layout on resume and revision. Full titles remain inside the documents. Preserved revisions use `-v2`, `-v3`, and later suffixes; dashboard, overview, and prerequisite links use the actual generated paths. Existing artifacts keep their names until a new version is generated.

Preparation ends with **preparation complete** and a recommended starting slice. Unresolved requirements remain visible. Optional implementation progress is tracked separately from preparation. Implementation completion and delivery are separate outcomes; delivery requires its own explicit approval. Parallel orchestration remains deferred.

---

### `/make-it-work:shape-the-epic`

Shapes an epic for any work management tool (Jira, Azure DevOps, Linear, Shortcut) in **Product** or **Technical-debt** mode. Choose the readiness categories to focus on, then work through the discovery interview and gap-check. After the interview, it generates the complete Markdown epic directly for consolidated feedback, without a category-by-category content approval round. Real unknowns remain scoped TBDs; unselected categories are marked **Not assessed**.

Product mode covers value proposition, users and permissions, KPIs, use cases, rollout, and completion. Technical-debt mode centers on evidence and impact, desired outcomes, testable acceptance criteria, verification, and scope boundaries. Material agreed constraints or external dependencies are optional. The skill does not collect ownership; implementation planning is outside the default technical-debt epic. `--autopilot` resolves selection and interview questions unattended and adds an audit log.

When explicitly instructed to update a Jira ticket, it publishes the entire saved epic, including the complete Decision log, open items, and readiness checklist, and verifies the updated description. The separate autopilot JSONL audit file is included only if specifically requested.

---

### `/make-it-work:design-the-details`

Turns an HLD into shared implementation-level design before slicing: domain rules, data models, interfaces, security and failure handling, proportionate to the actual application. It reuses project evidence and settled architecture decisions, supports iterative answers, and records proposed decisions explicitly. It does not prescribe a backend stack or write story implementation steps.

Invoke with an HLD path, URL or pasted content and optional `--autopilot`. Standalone saves a versioned design set under the project's `make-it-work/`. In drive-the-epic it uses the same resumable run, keeps all supporting documents there, and asks for one full-document review. New interactive runs offer it after architecture; Autopilot includes it by default. Use `--lld` or `--skip-lld` to choose upfront; `--lld` implies architecture unless conflicting `--skip-architecture` is supplied. Skipping architecture skips detailed design, and existing runs retain their saved route.

### `/make-it-work:architect-the-epic`

Define the architecture and key contracts of a shaped Epic before slicing. It starts with repository discovery and presents the proposed set for confirmation or adjustment, explains the relevant current architecture, then asks for supporting documents before an adaptive architect interview. Output is a separate HLD with coherent architectural delivery phases, decisions, diagrams, evidence limits, and scoped blockers.

Interactive runs review each complete design once. Both HLD and LLD then offer Confluence (or another supported shared destination) with links in the associated Epic description, or Jira attachments. When upload is unavailable, the user is directed to `artifacts/design/` to attach the current accepted designs and supporting documents manually. Drafts and superseded revisions stay outside this folder; full designs are never posted as Jira comments. Publication and attachment status are tracked separately from local preparation. Local output remains available when publication is declined or unavailable. Autopilot includes design by default within new `drive-the-epic` runs but never publishes. Use `--skip-architecture` to retain direct shaping-to-slicing, or `--architecture` to explicitly include it. Existing saved runs keep their previous path unless architecture is explicitly added.

Invoke standalone with `/make-it-work:architect-the-epic <shaped-epic-file> [--autopilot]`, or resume with `--resume <run-folder>`. Architecture phases describe system states; later slicing determines stories and implementation waves.

### `/make-it-work:slice-the-epic`

Offers 2–3 tailored slicing techniques or combinations, recommends one, and lets you choose before generating the backlog. Each slice has a stable ID and acceptance criteria or technical completion evidence, with a default sizing guideline of half a sprint when team expectations are unknown.

Saves a complete review overview at `make-it-work/slices-[epic-title]-[timestamp].md` and one Markdown handoff file per slice. The overview's slice index links to the full stories/objectives, Given/When/Then criteria or completion evidence, readiness, open items, prerequisites and design context below. The same slice data generates both views. Dashboard → Slicing summary opens the HTML review, with internal slice navigation, a full-backlog table containing the complete criteria and review context, and links to the individual files. The overview includes a Mermaid dependency map with unlabeled arrows and a legend, a compact implementation-flow table with the dependency reasons, assessed parallel work and a proposed first useful release (MVP). HTML previews show diagrams without source disclosures; the original Markdown keeps Mermaid. The terminal prints the same index values with links to individual files.

After saving, interactive runs offer optional Jira creation when a usable integration is available. Proposes Story for user-facing slices and Task for technical work, lets you adjust, asks for missing mandatory values, and offers the source Jira Epic as parent when applicable. The creation offer includes native **blocks / is blocked by** links for the hard dependencies, showing their direction and count. It creates approved links once both tickets exist, reuses existing links, and keeps recommended sequencing informational. When you approve creating the slice tickets under the original Jira ticket, it also posts the entire saved overview there as a comment, converting the Mermaid diagram to a readable plain-text dependency list. All tables, assumptions/open questions, implementation flow, MVP, and ticket/link results remain included; local Markdown retains Mermaid. A source reference alone does not trigger a comment, and older creation-only consent does not silently authorize links. Reports ticket, link, and comment results separately; retries require your request and preserve successful operations. `--autopilot` saves all files and skips Jira creation, linking, and commenting without prompting.

Use it when a ticket or epic feels too big and needs to become sprint-sized stories. Tell Claude things like "this ticket is too large," "break this into smaller pieces," or "help me write user stories for this epic," or invoke it directly with `/make-it-work:slice-the-epic`.

---

### `/make-it-work:find-the-repos`

`find-the-repos` first checks whether the ticket's exact identifiers, endpoints, and UI labels already exist, leading the report with **verify and finish** when implementation is found. It then shortlists repos using docs, domain/use-case skills, and bounded code searches; specific code evidence can establish **Definite** even without docs. Workspace detection accepts catalog metadata, repo lists, and workspace configs as well as CLAUDE.md. It assesses **all repos by default**, even in a large sibling-repo workspace without grouping metadata; no repo-selection round is required. You can explicitly narrow the scope. Genuine workspace/scope choices use AskUserQuestion when available, without giant checkbox lists. One report, `<TICKET>-repos.md`, holds all assessment details, ownership sources/conflicts, and external routing; comments, revisions, and confirmation update that same file. The terminal shows only a compact **Definite repos / Owner(s) / Evidence** table, with supporting types `product.md`, `architecture.md`, `context skills`, and/or `code`, plus a report link and review prompt. Pasted tickets can use a provisional slug without borrowing related ticket keys.

Unlike the fixed `close-the-gaps → plan-the-work → write-the-tests → execute → review-the-code` pipeline, `find-the-repos` ships standalone: nothing else in this plugin calls it yet. Run it on its own, before that pipeline starts, whenever a ticket's home repo isn't already obvious.

---

### `/make-it-work:close-the-gaps`

When Slack channel search is connected, `close-the-gaps` first offers **Search Slack** or **Skip** for related ticket context. Opting in searches all accessible channels by default; you can optionally narrow the scope. It summarizes relevant discussions with message links before gap-analysis questions, treats conflicts as questions to resolve, and continues normally if search is unavailable or finds no useful context. This read-only permission is separate from drafting/sending questions to the PM. Autopilot skips unless you explicitly request research, and resume reuses saved context.

`close-the-gaps` acts as a Product Analyst before development begins. It loads the project skills relevant to the ticket, digs into the affected code, and surfaces every gap - unclear language, missing edge cases, conflicting requirements, unstated assumptions - then walks you through them one question at a time. A gap in another flow that the ticket's change does not reach is listed in the spec under **Noticed Outside This Ticket** instead of being asked; when the change reaches an existing condition, the question recommends keeping additions correct within ticket scope and shows how far the wider fix reaches. If the ticket creates the gap, closing it for the ticket’s additions is recommended. It can also run in an **offline mode** — export every question to a file to answer outside the session, then re-invoke pointing at that file to inject the answers and resume — for when the person who can answer isn't available live. **Slack modes** prepare every question as a direct message to the ticket's Product Manager: `--slack` saves a draft for you to review and send; `--slack-send` explicitly authorizes sending directly to the confirmed PM. Both use a friendly greeting, a clickable ticket link when available, thread-reply instructions, and a short disclosure that the message was generated by make-it-work, an AI workflow by InsideOut AI. Re-invoking with the saved questions file reads the PM's thread replies. Without a mode flag, the initial choice is **Answer here**, **Draft in Slack**, **Send via Slack**, or **Export to a file**, with Slack options shown when supported. In Step-by-step and Interactive, `implement` asks where refinement questions should go separately from autonomy, discovers deferred Slack tools, and offers supported Slack actions. When Slack is unavailable, it explains the limitation and asks whether to answer here or stop for Slack setup. It saves the destination independently; refinement asks for a missing choice before asking product questions, including on older interrupted runs. Both Slack choices pause for replies. Autopilot defaults to answering here unless Slack was explicitly requested; sending is never chosen automatically. Delivery metadata distinguishes drafts, confirmed sends, and uncertain results, so resume does not send duplicates.

The output is a Gherkin-ready refined spec. Unknown unknowns become explicit. Requirements are solid before a single line of code is written.

Teams use it before refinement meetings so developers arrive with focused questions rather than discovering gaps mid-discussion. Or post the output directly to the Jira ticket for product to review asynchronously - no meeting needed for straightforward tickets.

The cost of a vague ticket is paid in rework. `close-the-gaps` closes the gaps before the first line of code.

---

### `/make-it-work:plan-the-work`

Turns an agreed spec or refined ticket into an execution-ready implementation plan. It loads relevant project guidance, investigates affected code across repositories, resolves technical/scoping gaps, and writes atomic steps with concrete coverage requirements, expected outcomes, test paths, commands and prerequisites. It resolves progression-only or progression-plus-regression scope before planning tests, then defines the selected automated/manual scenarios without writing tests, stubs or production implementation. Regression selection and gate coverage are planned only after explicit opt-in.

Pass a ticket ID or a spec path, or let the skill derive the ticket from the current branch. Use it after `close-the-gaps` and before implementation so another engineer or agent can execute the work step by step without guessing.

---

### `/make-it-work:write-the-tests`

Prepares the approved plan's coverage before execution: reuses adequate existing tests, writes missing tests, verifies expected progression failures and, when explicitly enabled, regression baselines, and saves numbered Test Preparation reports tied to the plan revision. Expected red confirms missing behavior; unavailable checks remain explicitly unverified. Test files stay uncommitted. Embedded tests and external QA repositories retain their declared placement and authorization boundaries.

Pass a ticket ID or explicit plan path. In `implement`, this stage runs in a fresh worker after plan acceptance. The coordinator retains approvals and dashboard ownership. Standalone `execute` stops with guidance if required preparation is missing or stale; it never invokes test writing automatically. Manual-only plans record not-applicable preparation, while Lightweight skips the stage. Plugin upgrades require a fresh run and newly generated plan; paused runs from earlier versions are not migrated.

The HTML dashboard shows **Plan → Write Tests → Execute**, separate preparation timing/activity, and a **Test Preparation** report in Artifacts with formatted preview and original-file access. Preparation outcomes appear in the audit log with a link to the report. Preparation does not advance implementation progress or establish completion. Replans and fix amendments repeat preparation only for affected coverage, preserving report history.

---

### `/make-it-work:execute`

Implements a plan `plan-the-work` already wrote, step by step: it writes each step's code, re-runs that step's tests until they pass with a 5-attempt retry limit before asking for help, and halts the whole plan - rather than guessing - whenever a failing test looks like a real product-behavior question instead of a test bug. Once every step is green, progression-only execution validates its named progression evidence without running regression. With explicit regression opt-in, it runs `run-regression` as a completion gate — the tests mapped to the plan's touched domains/use-cases across registered locations, plus the full suites required by its existing product-repo verification policy, or just the full suite when the plan records no tokens or none of their repos has a test strategy — and stops for your triage on a gate failure instead of trying to auto-fix it. It never commits on your behalf, leaving all finished work in the working tree for you to review.

Pass a ticket ID or a path to a plan file, or let the skill derive the ticket from the current branch. Use it after `write-the-tests` prepares the plan to turn an execution-ready plan into actual code, completing the `close-the-gaps` → `plan-the-work` → `write-the-tests` → `execute` → `review-the-code` pipeline.

---

### `/make-it-work:review-the-code`

`/make-it-work:review-the-pr` remains available as a deprecated alias for this command.

Acts as a reviewer grounded in the project's own documentation instead of generic intuition. Runs three passes - business correctness against the `uc-*` skills, regression safety against the `domain-*` skills and architectural constraints, and coding standards against `CLAUDE.md` - then a docs-sync check to confirm skills were updated alongside behavior. A relevant new or changed test missing from the shared map, or with a stale relationship, is flagged as Minor. Review refreshes relevant relationships in memory without saving project metadata; source annotations are never required, and uncertain scope remains unresolved. Emits a verdict-first, evidence-dense report, both as a pasteable file and a scannable chat summary.

Use it to review a pull request or diff in any repo that keeps the `go-deep` knowledge base (`CLAUDE.md` plus `uc-*`/`domain-*` skills and `.claude/rules` docs). Within `implement`, it reviews uncommitted working-tree changes before a PR exists. The accepted refined spec is the requirements source of truth; the plan cannot override it. Conflicts requiring a requirements decision return to refinement, and the revised spec requires explicit approval in every autonomy mode.

Code review uses existing verification evidence. It inspects test assertions and results for the reviewed revision, and reports what remains unverified. The Lightweight worker or Execute owns verification runs, including browser walkthroughs. In standalone PR review, the reviewer asks the author for any missing evidence that blocks approval.

---

### `/make-it-work:implement`

New Implement runs organize documents in `artifacts/`, evidence and transcript ZIPs
in `reports/`, and HTML readers in `previews/`, below their ticket run directory.
The dashboard, state and workflow controls stay at its root. Existing runs keep
their saved layout. See [Implement output layout](docs/artifact-observability.md#implement-output-layout).

When fresh inline refinement loads a ticket, the session draws one small
sketch of the original requirement and saves it for the HTML dashboard with
a single local command. Refinement continues after that call. The sketch uses
the session's existing model access and requires no separate image service or
API key. A ticket run gets one attempt.

New Planned and TDD runs in Step-by-step and Interactive pause once when refinement is finished, before planning starts. The run saves a recovery point and shows a `/compact` command: run it, then say **continue**, or just say **continue** to go on without compacting. This is the point where the session carries the most material that planning does not need, and where you are still at the keyboard; Interactive pauses here before it continues as Autopilot. A run started as Autopilot does not pause and relies on Claude Code’s native auto-compaction. Lightweight runs skip the pause. Runs started before this change keep their earlier offer before test preparation.

With the command, the pause shows the latest recorded context percentage, window capacity when available, and capture timestamp using [optional session telemetry](docs/artifact-observability.md#version-and-optional-usage). Without valid telemetry for an explicitly bound session, it shows **Context usage unavailable** and pauses the same way.

Orchestrates the whole pipeline for one ticket: it inventories available project context, runs `close-the-gaps`, assesses the ticket's risk, implements it in the matching mode, reviews it with `review-the-code`, and finishes by syncing the project's existing documentation with what was actually built. It stays thin — each stage skill keeps owning its own reasoning; `implement` decides what runs next, reads each stage's outcome, and enforces the loop limits.

`implement` never runs `go-deep`, including through nested stages, in any autonomy mode. It keeps documentation updates scoped to the ticket and recommends a separate `go-deep` run at completion when broader documentation gaps remain. Absent or partial go-deep documentation uses existing repository guidance and ticket-scoped code/test discovery. Explicit mandatory loading requirements and unresolved essential facts still stop the workflow; material context limitations remain visible in the final package and completion summary.

Once the refined spec is saved, fresh runs assess Low, Medium or High risk and record the rationale. Low defaults to **Lightweight**: direct implementation from the spec, followed by independent review. Medium and High default to **Planned**: `plan-the-work` → `execute` → review. The harness decides what testing and verification are appropriate, without a testing questionnaire, mandatory Test Plan or preparation stage. **TDD** is an explicit choice and keeps its existing testing-scope, test-preparation and execution contracts. All routes retain refinement, independent review, final context sync and truthful verification reporting. Lightweight escalates once to Planned when greater risk, repeat findings or replanning require it. Force a route with `--mode lightweight|planned|tdd` or an explicit chat request before planning. These changes apply to fresh `/implement` runs and callers such as Epic children; standalone defaults are unchanged. There is no historical migration or new mid-run route-switching/resume support. See [Planned execution](docs/planned-execution.md).

Fresh interactive Implement runs offer isolated worktrees or an explicit branch
action in the current checkout. `--worktree` selects isolation; `--continue-here`
selects the current checkout. Single-repo worktrees live under
`<repo>/.claude/worktrees/<session>/`, with private reports under
`<repo>/.claude/miw-sessions/<session>/`. Multi-repo sessions create each selected
checkout under its source repo’s `.claude/worktrees/<session>/`, with shared
reports at `<workspace>/.claude/miw-sessions/<session>/`.
Fresh Autopilot runs default to isolated worktrees without a checkout-choice
question. `--continue-here` or an explicit current-checkout instruction opts out.
Creation still uses the existing exact repository/branch approval, including in
Autopilot; existing runs retain saved paths. Isolation setup failures are reported
rather than silently falling back to the source checkout.
See [session worktrees](skills/implement/references/session-worktrees.md).

Test-strategy repository IDs remain stable across renamed checkouts and Git worktrees. Existing strategy/map IDs are preserved; fresh linked worktrees use the main checkout’s identity rather than a temporary folder name. Regression lookup runs tests in the selected checkout, and conflicting IDs or ambiguous matches require explicit resolution.

Before planning (TDD mode), new runs resolve testing readiness for each affected repo. When a strategy is missing, Interactive and Autopilot discover and use existing automation without generating a strategy/map; if no usable setup exists, they record manual verification as the default before planning. They do not install tooling automatically in this branch. Existing strategies retain their readiness/setup flow, and Step-by-step retains its setup choice. Explicit user/project requirements and saved decisions take precedence. With regression enabled, setup includes a passing behavior baseline; progression-only readiness checks tooling without running an existing behavior baseline and defers progression red to test preparation. Setup files become the planning baseline. A failed setup cannot silently switch to manual mode. The plan records each repo's verification policy; all-manual execution can complete with observed scenario/AC evidence and `VERIFIED_MANUALLY`, while mixed execution requires manual evidence plus the selected automated progression checks, and full suites only when regression is enabled. Manual completion is reported separately from whether regression was requested. Completion briefly notes missing strategies and recommends running `define-test-strategy` separately. Older paused runs require a fresh run under the updated plugin.

```mermaid
flowchart TD
    Start(["/make-it-work:implement TICKET"]) --> Gaps["close-the-gaps"]
    Gaps --> Risk{"Risk assessment"}
    Risk -- "Low: Lightweight" --> Light["Lightweight implementation"]
    Risk -- "Medium / High: TDD" --> Scope["Choose testing scope"] --> Plan["plan-the-work"]
    Plan --> Tests["write-the-tests: fresh worker"] --> Execute["execute"]

    Light --> Review
    Review -- "changes requested (Lightweight)" --> Light
    Review -- "repeat findings or new risk" --> Escalate["Escalate to TDD"] --> Scope

    Execute -- "passed" --> Review["review-the-code"]
    Execute -- "tests failing or stuck" --> FixPlan["fix the plan"]

    Review -- "clean" --> FinalSync["Final context sync"] --> Complete(["Complete"])
    Complete -. "optional" .-> Deliver["deliver: commit, push, PR"]
    Review -- "changes requested" --> FixPlan

    FixPlan -- "steps added" --> Tests
    FixPlan -- "plan needs rethinking" --> Replan["Replan"] --> Plan
```

You choose the autonomy level before the branch decision on a new run. **Step-by-step** pauses for your approval after the spec — showing the assessed risk, mode and rationale, with an option to approve with the other mode — and after the plan; a Lightweight run has no plan gate. Escalations are shown and logged, not asked. **Interactive** asks every initial refinement question and, for TDD only, the testing-scope question, then continues as Autopilot: later stages take their recommended option and record it instead of asking, and it stops where Autopilot stops. In Step-by-step, every question a stage asks still comes to you. **Autopilot** defaults to an isolated worktree with explicit repository/branch creation approval, then runs implementation unattended with each stage's documented safe defaults and leaves all resulting changes uncommitted. An explicit current-checkout choice retains automatic feature-branch creation from the base branch. It stops with a saved, actionable reason rather than guessing when a required fact is missing, contradictory, or needs a product decision. **`--autopilot`** skips the initial autonomy question and selects the same mode without granting ticket-write permission. For an explicitly supplied, resolved tracker ticket with usable write capabilities, the startup choices also include **Autopilot + update ticket**. It uses the same Autopilot execution mode and saves the disclosed ticket-update consent without a second prompt; local-spec or unavailable-connector runs keep the three ordinary choices.

The startup menu lists **Interactive (Recommended)** first, followed by **Step-by-step** and **Autopilot**. It waits for your choice unless you already supplied an explicit mode; existing saved runs keep their internal mode values and resume normally. The former Guided and Autonomous names remain accepted as chat aliases.

During a run, type **"switch to Step-by-step"**, **"switch to Interactive"**, or **"switch to Autopilot"** in the same Claude Code session. The requested mode is saved and shown as queued; it takes effect at the next phase transition. The current phase, including any open question or approval, keeps its existing mode and still needs its normal answers. A later request replaces the queue; requesting the current mode cancels it. Effective and queued modes persist across interruptions and resume, with no task restart or bypass of workspace/correctness checks. The audit records both queueing and application, and an existing dashboard shows both states. Completion drops an unused queue without changing the mode that governed validation. Workflow autonomy does not change Claude Code's permission mode or delivery approvals. Messages sent during tool calls may wait for delivery; there is no server or extra skill to invoke.

Workflow completion is separate from acceptance verification. For runs with an acceptance ledger, the final package, dashboard and completion summary show **Partially verified** when some criteria still need verification, with the pending count and recorded reasons. Passing manual checks count as verified. Criteria are counted once even when they map to multiple scenarios; a passing suite alone does not verify every criterion.

In Step-by-step or Interactive, when you supply a tracker ticket and a suitable connector is available, `implement` offers once to keep that ticket updated: **Allow these updates**, **Comments and attachments only**, or **Keep everything local**. With permission, it preserves each nonempty description being replaced in an **Original description before refinement** comment before updating it with the accepted close-the-gaps spec (or publishes the spec in comments/attachments-only mode), publishes accepted plan snapshots, attaches the final HTML dashboard to Jira once at completion when uploads are supported and authorized, and posts significant blockers plus final review and verification summaries. The dashboard stays local when uploads are unavailable; it is never pasted into comments or re-uploaded after delivery. For specs and plans, attachments are preferred; when upload tools are absent, publication falls back to readable comments under the scope disclosed in the consent offer. Older consent limited to blocker/completion comments is not silently expanded; an explicit fallback request supplies the added scope. Oversized spec/plan artifacts use clearly labelled summaries while the complete files remain local. Original-description backups are complete snapshots; if a backup cannot fit or cannot be confirmed, the description stays unchanged. Step-by-step artifact approvals precede publication. Consent applies to that ticket/run, persists on resume and can be revoked in chat; autonomy never supplies consent. Autopilot stays local without explicit authorization, including the combined startup choice; a resumed run retains its saved consent. Local-spec/pasted-content runs need an explicit tracker destination before publication is offered. Unsupported or failed operations retain local artifacts, and a journal preserves the original description, checks for concurrent edits and prevents blind retries of uncertain writes. Standalone stage skills keep their existing behavior; ticket updates never change status, assignment or worklogs.

When review asks for fixes, or an explicitly enabled final regression run breaks a test tied to the ticket's own requirements, the fixes are added to the plan as new test-first steps, and execution continues from there. Regressions unrelated to the ticket are documented in the summary, not fixed. A project without an automated test suite can continue with the plan's manual test walkthrough instead. Fix rounds are capped at 3 and reviews at 4 per plan version (one initial review plus one re-review per fix-plan round), and replans at 2 per run, so a run never loops indefinitely.

New runs keep their artifacts in `make-it-work/<TICKET>/`, with `miw-<TICKET>-` filenames inside. Progress is saved to `make-it-work/<TICKET>/miw-<TICKET>-state.md` at every step, so running `implement` again resumes where it stopped — and if the repository changed in the meantime, it shows you what changed instead of assuming it's still safe to continue. Alongside it, a per-ticket progress dashboard (`make-it-work/<TICKET>/miw-<TICKET>-status.html`) is created when a run starts and refreshed at every checkpoint, so you can see the run's phase, cycle counts, transition history, and — whenever it's waiting on you — what to do next, without reading the raw state file. Step-by-step/Interactive offer isolated worktrees first; Autopilot defaults to isolation. Both retain the exact worktree/branch creation approval. On an explicitly selected current-checkout route, Autopilot creates the safe suggested feature branch when starting from base. Neither mode commits implementation changes, pushes, or opens a PR. Existing flat artifacts are left untouched; this version discovers nested runs only.

Every explicit user workflow decision is recorded in the run's Audit log and dashboard, including Jira permission grants or refusals, Slack selection, autonomy and execution preferences, approvals, resume/redo choices, and delivery decisions. Entries identify the source, choice and scope, with artifact versions or permission-journal references where applicable. Later changes preserve the earlier history; automatic defaults and skipped gates are identified separately from user approval. Permission journals continue to enforce authorization, and post-completion decisions preserve implementation timing.

A separate header badge shows **Ticket updates: Allowed**, **Off**, or **Unknown**, independently of the autonomy badge. It reads the saved consent journal, refreshes on permission changes, and lists the exact scope in its tooltip. It reports authorization rather than connector availability or publication success; an unverifiable referenced journal shows Unknown.

New `implement` runs also save a small, versioned JSON result after each stage. A local validator checks the result and its artifacts, and a read-only transition helper selects the next phase from that result and the saved state. Runs started before this handoff format continue with their original reports and routing rules until they finish.

New runs also retain a verification ledger as Execute follows the existing test-first plan: each completed step records the checks it actually ran before its progress checkpoint, and the existing completion gate records its result. The ledger maps the plan's acceptance criteria to passing automated or manual checks, or marks them unverified. Review and the final package read this evidence; no extra validation phase or duplicate test run is added. Older runs continue without a ledger.

After a clean review and final documentation sync, new runs build a local final-approval package containing the changed-file list, binary-safe diffs, validation and review evidence, known regressions and review nits, plus draft commit and PR text. Step-by-step runs ask you to approve that exact package; Interactive and Autopilot leave it ready for your later review. A changed working tree or evidence invalidates the package and any prior approval. The workflow still does not commit, push, or open a PR.

At completion of a package-enabled run with a current package, `implement` asks whether to prepare delivery, including in Autopilot. Skipping or leaving that question unanswered does not change the completed result. Opting in starts the separate `/make-it-work:deliver <TICKET>` workflow, which previews the exact repositories, branches, paths, commit message, and PR text and requires a separate explicit approval before committing, pushing to `origin`, or creating or updating PRs. New PRs default to Ready for review. Request a draft when opting into delivery, or choose **Adjust PR readiness → Draft** in the preview’s approval question; the workflow shows the updated readiness and requires approval of the new plan. Existing PR readiness is preserved; an explicit conflicting request stops preparation. The dashboard shows Deliver as an optional step after Complete; its completion banner stays focused on the implementation result. Delivery supports GitHub (authenticated `gh` CLI) and Bitbucket Cloud (token supplied outside chat), tracks partial multi-repo progress for safe retries, and never merges or posts to Jira. The origin may use HTTPS or SSH on `github.com` or `bitbucket.org`; SSH origins may also use `ssh.github.com`, `ssh.bitbucket.org`, `altssh.bitbucket.org`, or an SSH config alias for any of these. For Bitbucket Cloud, set `MAKE_IT_WORK_BITBUCKET_TOKEN_JSON` in the environment before starting the session, as `{"auth":"bearer","token":"…"}` or `{"auth":"basic","user":"…","token":"…"}`. Before asking whether to prepare delivery, `implement` checks these locally and reports any blocker, such as an unsupported origin or a missing token. When every changed repository is blocked it reports the blockers instead of offering delivery. Unsupported remotes and sensitive file paths require manual delivery.

The same dashboard follows delivery through the choice, approval, running, partial/failed, and delivered states. The helper refreshes existing HTML at delivery checkpoints and shows each repo's actual commit, push and PR results with links; the implementation remains Complete with its original timing. The page polls while delivery is pending or running, then stops on a terminal delivery result. Selecting Not now records that delivery was not requested. Older delivery journals are supported by regenerating the HTML once; an already-open page from the older renderer needs one reload afterward. Delivery never creates a dashboard for an older run that did not have one.

Displayed durations are **elapsed time (includes waits and pauses)**. Active processing time is not measured.

The HTML reflects delivery actions recorded by make-it-work. Commits, pushes and pull requests completed outside the plugin are not automatically reflected; the saved delivery status can therefore remain failed or partial after external delivery succeeds.

After final approval and completion, `implement` prepares a local **transcript ZIP** without running a retrospective. The same capture runs at exhausted fix, review or replan limits. Pauses, user-requested stops and other early endings do not capture automatically. No automatic conversation/dashboard analysis, retrospective agent, sanitized report or cumulative feedback entry is required.

The `miw-session-debug-<UTC-timestamp>-<unique-suffix>.zip` contains available main and nested sub-agent transcripts, direct run artifacts, and `miw-manifest.json` with captured run version/identity, hashes, timestamps and missing/skipped-file limitations. Existing artifact scope, naming and byte limits apply; transcripts take priority. Capture is a snapshot, excluding later messages and finalization updates. Replays reuse the saved outcome. Capture failures are disclosed without blocking completion or delivery. Existing cost estimation runs after capture settles and remains optional and bounded.

The completion message links **Local transcript ZIP** and invites optional user comments once, except under Autopilot. It never waits for feedback. The ZIP contains raw, potentially sensitive data: review it before deliberately sharing. Nothing is uploaded or sent automatically. Later comments are separate feedback unless you explicitly request an updated ZIP.

For a sanitized report instead, explicitly invoke `/make-it-work:feedback-on-session`. Standalone reviews retain report verification and optional report-sharing links, and prepare a local ZIP alongside their report. Existing reports and cumulative history are preserved. Maintainer review accepts ZIPs with or without a feedback report.

For explicit maintainer triage, use `/make-it-work:feedback-on-session --maintainer-review [input...]` with transcripts (ZIP, JSONL, text or Markdown), folders of feedback ZIPs, user feedback text/files, or a combination. This separate mode inspects relevant make-it-work sources, records sanitized findings and recurrence in the compact `docs/workflow-findings.md` ledger with linked evidence/history under `docs/workflow-findings/`, and presents proposed fixes with their change risks for your decision. It prepares plans only for explicitly selected items and never implements them. The current ledger summarizes every finding; detailed records are retrieved as needed. Exact file hashes identify already-reviewed inputs across renames, without adding recurrence. Standalone collection remains available explicitly; automatic Implement finalization uses evidence capture.

Maintainer analysis also gathers [review statistics](docs/workflow-statistics/README.md): API-equivalent cost, read-only Jira issue type/Story Points, labeled missing-estimate assumptions (Bug 1 SP, Story 2 SP), and gross workflow timing with partial-run exclusions. Anonymous cumulative data is tracked separately from findings; private identity mappings stay Git-ignored. Net time is unavailable unless explicitly measured. Missing connectors or metrics do not block findings review. Standalone collection and `--recommend` do not perform this enrichment.

Start without inputs to collect entries interactively, or supply files and user feedback upfront:

```text
/make-it-work:feedback-on-session --maintainer-review

/make-it-work:feedback-on-session --maintainer-review session.zip
User feedback: “It finished correctly, but I found the final steps hard to follow.”

/make-it-work:feedback-on-session --maintainer-review session.zip user-feedback.txt

/make-it-work:feedback-on-session --maintainer-review ./feedback-zips
```

A folder is a complete batch: review regular ZIP files directly inside it in filename order (including `.ZIP`), skipping symlinks, subfolders and unrelated files. Request recursive discovery explicitly to include subfolders. Folder review uses attributed feedback from the ZIPs or explicitly paired external feedback; missing user perspective is recorded without prompting. Unreadable ZIPs are disclosed while readable entries continue. It reviews entries sequentially, deduplicates against the batch and ledger, and produces one merged update and summary. Empty or inaccessible folders produce no new ledger records. To collect more inputs interactively instead, request that explicitly.

For individual inputs, the review reads supported ZIP members and keeps user reports separately attributed from transcript observations. For each entry, it requests the file, asks for the corresponding user feedback or Skip if missing, then asks whether you want to add another entry. Repeat as many times as needed. After you say No/Done, it reviews each pair in sequence, merges overlapping findings across the batch and existing ledger, and saves one combined update and summary. No analysis or ledger writes occur during collection. You can explicitly say “These are all the inputs” upfront to bypass the continuation question, and skip user feedback for specified entries. Later feedback updates the same review without counting another session.

The dashboard shows **Finalizing session** while the local ZIP is prepared, then records saved or unavailable capture. Automatic finalization does not inspect dashboard HTML or require an analysis agent. Capture failure is disclosed without blocking completion or delivery; answering delivery never restarts capture. Implementation state and package approval remain unchanged.

Use it when you want one command to take a ticket from request to a reviewed, documented implementation, in a repo that has been onboarded with `go-deep`.

Explicit standalone feedback reviews save and verify a sanitized report before offering **Email feedback** beside its download link. The optional email link opens a composer addressed to `insideoutaitech@gmail.com`; the user reviews the report, attaches it and decides whether to send. Automatic capture has no sanitized-report email links. Raw transcript ZIP sharing requires separate deliberate review. No email service, automatic attachment, upload or sending is involved.

---

## Keep improving

When Claude gets something wrong, don't just correct it - ask why it missed. What was unclear in the skills or rules? Update them so it doesn't happen again. Every misunderstanding is a chance to make the knowledge base more accurate. Over time the system gets sharper, not stale.

---

## Usage

```
/make-it-work:drive-the-epic path/to/brief.md # Shape an epic, review it, and prepare ordered slices
/make-it-work:go-deep                        # Scaffold full project docs from scratch
/make-it-work:define-test-strategy [repo]    # Build a repo's test-strategy skill and non-intrusive test map; run once per repo
/make-it-work:run-regression [full | full:<repo> | <repo>:UC-<id> | <repo>:domain-<name> ...]  # Run the regression suite, full or scoped
/make-it-work:shape-the-epic                 # Write a complete epic from scratch or improve an existing one
/make-it-work:slice-the-epic                 # Slice a large requirement into sprint-sized Gherkin user stories
/make-it-work:find-the-repos TICKET-123  # Shortlist which repo(s) in a multi-repo workspace a ticket affects
/make-it-work:close-the-gaps TICKET-123      # Refine a ticket by ID
/make-it-work:close-the-gaps                 # Paste ticket content directly
/make-it-work:close-the-gaps TICKET-123 --offline            # Export gap-analysis questions to a file instead of asking live
/make-it-work:close-the-gaps TICKET-123 --slack              # Draft the questions to the ticket's Product Manager in Slack
/make-it-work:close-the-gaps TICKET-123 --slack-send         # Send the questions directly to the confirmed PM
/make-it-work:close-the-gaps make-it-work/TICKET-123/TICKET-123-questions.md  # Resume and inject answers from that file
/make-it-work:plan-the-work TICKET-123       # Turn a refined spec into an implementation plan
/make-it-work:plan-the-work path/to/spec.md  # Plan from an explicit local spec
/make-it-work:write-the-tests [TICKET-ID | path/to/plan.md]  # Prepare the planned coverage
/make-it-work:execute [TICKET-ID | path/to/plan.md]  # Execute a plan step by step, then run the completion gate
/make-it-work:review-the-code                  # Review code changes against the project's own skills and CLAUDE.md
/make-it-work:implement TICKET-123           # Run the whole pipeline for a ticket, with saved state
/make-it-work:implement TICKET-123 --autopilot # Run the pipeline unattended using safe documented defaults
/make-it-work:implement TICKET-123 --mode tdd # Force a run mode (lightweight, planned or tdd) instead of the assessed one
/make-it-work:implement path/to/spec.md      # Start the pipeline from an existing spec
/make-it-work:implement                      # Resume an in-progress implement run
/make-it-work:deliver TICKET-123             # Preview and approve commit, push, and PR creation
```

## Requirements

- [Claude Code](https://code.claude.com/docs/en/overview), installed and authenticated.
- A project workspace, ideally a Git repository. `go-deep`, `define-test-strategy`, and `review-the-code` inspect the repository's code and documentation. `plan-the-work` inspects relevant context and defines coverage; `write-the-tests` writes and verifies the planned tests, left uncommitted in the working tree.
- For ticket IDs such as `TICKET-123`, a separately installed and configured issue-tracker integration. You can always paste the ticket content instead.

`review-the-code` is most effective after `go-deep` has created the project's `CLAUDE.md`, `.claude/rules` documentation, and domain/use-case skills.

## Install

> The current repository is available under the [MIT License](LICENSE). No trial registration, license purchase, or subscription is required.

### InsideOut AI marketplace

Install through the publisher’s marketplace:

```text
/plugin marketplace add insideout-ai/make-it-work
/plugin install make-it-work@insideout-ai
```

### Existing community marketplace installs

At the last recorded check on 2026-11-03, the community catalog pinned
[`aac589f`](https://github.com/insideout-ai/make-it-work/tree/aac589f62e2eded9333767a0490c0a1b1751cd0e),
containing MIT-licensed version 1.0.0. This licensing change does not update that
external listing. Use the InsideOut AI marketplace for the current publisher version.
Existing users retain the terms of the version they received.

When switching channels, select one plugin copy in `/plugin` to avoid duplicate
workflows.

Reload Claude Code after installation if the skills do not appear immediately:

```text
/reload-plugins
```

## Update

For the InsideOut AI channel, update the publisher's marketplace metadata,
then update the plugin:

```text
/plugin marketplace update insideout-ai
/plugin update make-it-work@insideout-ai
```

For an existing community installation, marketplace refreshes continue to use
that catalog's pinned version until its operator changes the listing. They do
not switch the installation to the InsideOut AI channel:

```text
/plugin marketplace update claude-community
/plugin update make-it-work@claude-community
```

Run `/reload-plugins` or restart Claude Code after updating.

## Example workflows

Onboard an established repository, create its project knowledge base, and define its test strategy (run both in each repo):

```text
/make-it-work:go-deep
/make-it-work:define-test-strategy
```

Prepare an epic and its ordered stories in one workflow:

```text
/make-it-work:drive-the-epic path/to/brief.md
```

Then start a separate implementation run with the recommended story's saved path:

```text
/make-it-work:implement path/to/S-1-first-story.md
```

For individual preparation stages, invoke `shape-the-epic` or `slice-the-epic` directly. The orchestrator adds saved progress, reviews, and the handoff between stages.

In a multi-repo workspace, shortlist which repo a ticket belongs to before refining it:

```text
/make-it-work:find-the-repos TICKET-123
/make-it-work:close-the-gaps TICKET-123
```

Refine a ticket, then turn the agreed spec into an implementation plan:

```text
/make-it-work:close-the-gaps TICKET-123
/make-it-work:plan-the-work TICKET-123
/make-it-work:write-the-tests TICKET-123
/make-it-work:execute TICKET-123
```

Run a scoped regression check against the domain you're actively working on:

```text
/make-it-work:run-regression payments-api:domain-velocity
```

Review the current pull request against the repository's documented product behavior and architecture:

```text
/make-it-work:review-the-code
```

Run the whole pipeline for a ticket, from refinement to a reviewed, context-synced implementation:

```text
/make-it-work:implement TICKET-123
```

## Data access and permissions

This plugin contains Markdown-based skills and local helper scripts for progress, feedback, validated stage handoffs, final packages, optional ticket publication, and optional delivery. It bundles no MCP servers or telemetry. When you invoke a skill, Claude may read files in the current project and may propose or write project documentation and review artifacts as part of that workflow; `run-regression` additionally runs the target project's own already-configured test command via Bash. `implement` also captures a local transcript ZIP at eligible run endings, but never uploads or submits it. With separate, explicit consent for the supplied tracker ticket, `implement` may preserve the original description in a tracker comment before replacing it with the accepted refined spec, publish finalized plans as attachments or explicitly authorized fallback comments, attach the final HTML dashboard to Jira once at completion, and comment on significant blockers, review/verification results and completion through available connector tools. Only the separate, explicitly approved `deliver` command commits, pushes, or creates/updates PRs.

With your explicit agreement to the disclosed scope, interactive `slice-the-epic` runs may create Jira tickets from the saved slices and native blocking links for their planned hard dependencies. Approval to create them as children of the original Jira ticket also covers posting the entire overview as a comment there, with a plain-text diagram. Earlier consent limited to ticket creation is not expanded to linking without authorization; an explicit request to add those links supplies it. The skill records ticket, link, and comment results locally and reports partial results. Saving Markdown or supplying a source reference does not authorize Jira writes, and `--autopilot` skips them.

`define-test-strategy` writes directly into the target project: it generates `.claude/skills/test-strategy/SKILL.md` and shared `.claude/testing/test-map.json`, generates `.claude/testing/TEST-MAP.md` from the saved map, leaves them uncommitted, and adds a `/test-strategy` row to the `CLAUDE.md` Other Skills table. Mapping never modifies source/test files, annotations or filenames, including tests in external repos. It never commits or cleans up old rule files, pointers or test scaffolds; obsolete metadata is left for manual cleanup.

`plan-the-work` writes planning artifacts and factual context updates, without test or stub edits. `write-the-tests` prepares declared tests and leaves them uncommitted. Standalone test preparation may create explicitly planned minimal new stubs to reach runtime assertions; implement workers cannot create production stubs through test-file authorizations and return that prerequisite to the coordinator instead.


`execute` goes further still: after planning and test preparation, `execute` writes the actual production code changes directly into the target project and runs its authorized progression test commands via Bash, invoking `run-regression` only with explicit regression opt-in — and, like `plan-the-work`, it never runs `git commit` on the user's behalf either; every change it makes is left uncommitted for you to review.

Unlike skills that only read files in the current project, `find-the-repos` also reads `product.md` — and, for a purely technical ticket, `architecture.md` — from sibling repos elsewhere in the workspace. It writes only its own `make-it-work/<TICKET>/miw-<TICKET>-repos.md` artifact; it never modifies any repo's code or docs.

`implement` changes the target project only through the stages it runs — `write-the-tests`' uncommitted test files, `execute`'s uncommitted implementation, or, in Lightweight mode, the uncommitted code and tests written by its own implementation subagent — plus its own final context sync, which writes the project's skills and `.claude/rules` files directly. `close-the-gaps` and `plan-the-work` may also write those files directly at the end of a run, but only to record facts about the system as it already is, never the ticket's planned behavior.

Issue-tracker access is not included in this plugin. Looking up a ticket by ID requires a separate integration that you install and authorize; pasting the ticket content requires no issue-tracker connection. Ticket publication additionally requires the relevant write capabilities and a saved opt-in for the specific ticket/run. Connector availability alone grants no permission.

Pipeline artifacts under `make-it-work/<TICKET>/`—including specs, plans, handoffs, verification ledgers, review reports, final packages, delivery progress, and status dashboards—are working documents, not deliverables. Add `make-it-work/` to your project's `.gitignore` so they're never committed by accident. If a project was onboarded with `go-deep`, its generated `CLAUDE.md` also reminds Claude to flag a ticket's stale artifacts for deletion right after that ticket's code is committed. The cumulative `make-it-work/miw-implement-feedback.md` file is also uncommitted working data, but it is not ticket-scoped: keep it when deleting a ticket directory if you intend to review or manually share the workflow feedback.

Fresh workflow reports open with the outcome, what matters, your next action,
and verification limitations, followed by full technical evidence. Review, test
preparation, readiness, implementation, assessment, and feedback reports follow
the [report-writing standard](docs/report-writing.md). A readable summary does
not change the workflow verdict or turn incomplete checks into verified results.
Reports from previous runs are not backfilled.

## Troubleshooting

- **A skill is not available:** run `/reload-plugins` or restart Claude Code, then confirm the plugin is enabled with `/plugin`.
- **Claude Code loads an older version:** update both the marketplace and the plugin using the commands above, then reload plugins.
- **A ticket ID cannot be found:** configure an issue-tracker integration or invoke `close-the-gaps` without an ID and paste the ticket content.
- **The PM hasn't answered in Slack yet:** re-invoking with the questions file reports an unsent draft, unconfirmed delivery, or no reply yet, then lets you keep waiting or answer the questions live. Resume reads the existing thread without sending again.
- **An offline questions file is stuck pending:** re-invoke `close-the-gaps` with that file's path to inject the answers and resume, or invoke the ticket again and choose to overwrite it and start fresh.
- **`plan-the-work` cannot find a refined spec:** pass an explicit spec path or run `close-the-gaps TICKET-123` first to create `make-it-work/TICKET-123/TICKET-123-spec.md`.
- **`review-the-code` cannot find project guidance:** run `go-deep` first, or confirm the repository contains the expected `CLAUDE.md`, `.claude/rules`, and domain/use-case skills.
- **`implement` reports incomplete go-deep context:** it continues with ticket-scoped discovery. Resolve any explicitly identified mandatory-context blocker or essential unknown; broader onboarding or repair can be run separately with `/make-it-work:go-deep`.
- **`implement` stopped mid-run:** read the stop reason in chat, in `make-it-work/<TICKET>/miw-<TICKET>-state.md` (`pause_reason`), or in `make-it-work/<TICKET>/miw-<TICKET>-status.html`'s "Waiting on you" section, address it, and run `implement` again — it resumes from the saved phase.
- **The plugin is installed twice:** remove or disable one copy in `/plugin` and keep the marketplace channel you want to follow.

If the problem persists, [open a GitHub issue](https://github.com/insideout-ai/make-it-work/issues) with your Claude Code version, installation channel, and the relevant error message.

See [SUPPORT.md](SUPPORT.md) for support and feature-request guidance. Report suspected vulnerabilities privately by following [SECURITY.md](SECURITY.md).

## Artifact identification and dashboard metrics

New workflow runs prefix generated filenames with `miw-` (for example `miw-DEMO-status.html`); existing runs retain their saved paths. Artifact writes ensure the directory is Git-ignored and stop if files are already staged/tracked. Plugin-managed delivery additionally checks outgoing history.

Both dashboards show the run's starting plugin version and optional context snapshots; epic dashboards also retain session-cost snapshots. Implement calculates a one-time estimate from its existing transcript archive by default (disable with `MIW_ESTIMATE_COST=0`), shown in the completion box with coverage qualifications. Finalizing and overall duration include feedback collection and any cost calculation. Completed Lightweight/Execute passes add a category-only elapsed-time breakdown to the audit. See [setup, compatibility and metric definitions](docs/artifact-observability.md).

## Licensing

The current repository and future releases are available under the [MIT License](LICENSE), copyright 2026 InsideOut AI. Individuals and organizations may use, fork, copy, modify, merge, publish, distribute, sublicense, and sell copies, including in closed-source commercial products. There is no trial limit or subscription fee for MIT-licensed versions.

Include InsideOut AI’s copyright notice and the MIT permission notice in all copies or substantial portions. No additional promotional credit is required, and modifications do not have to be published as open source. The software is provided “as is,” without warranty, as stated in the license. Third-party material retains its applicable licenses and notices, including the [vendored Marked notices](scripts/vendor/marked/LICENSE.md) and [Mermaid notices](scripts/vendor/mermaid/THIRD_PARTY_NOTICES.txt).

### Previously published versions and existing agreements

Historical releases retain their recorded licenses, including earlier MIT, PolyForm Internal Use, and commercial terms. Existing rights are not revoked, and existing customer agreements are not automatically cancelled. Use a historical release’s own license to determine its terms; the current MIT grant does not rewrite old releases or tags.

See the [MIT transition record](docs/licensing/MIT-TRANSITION.md) for the current decision and archived agreements, and the [historical commercial migration record](docs/licensing/MIGRATION.md) for the earlier transition.

## Development

Validate the manifest, bundled skills, and marketplace entry before opening a pull request:

```sh
claude plugin validate .claude-plugin/plugin.json --strict
claude plugin validate skills --strict
claude plugin validate .claude-plugin/marketplace.json --strict
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for local testing and pull-request guidance.

---

Built by [insideout-ai](https://github.com/insideout-ai)


### Implement across repositories

Launch `implement` from a folder of Git checkouts; no workspace-root `CLAUDE.md` or `.git` is required. From inside a service, pass `--workspace /path/to/workspace` to select the wider boundary. `implement` uses `find-the-repos` to assess relevance, then shows one repository-and-branch preview. **Explicit user confirmation is required before creating or switching branches, even in Autopilot.** Revisions to repositories or branch targets require renewed approval.

Workspace artifacts stay together under `<workspace>/make-it-work/<TICKET>/`. Each repository retains its own branch, base, context and test commands. HTML shows approved scope, proposed changes, selection evidence and per-repository Git snapshots alongside the shared pipeline. Single-repo runs retain their existing branch guard and artifact layout. See [the workspace contract](skills/implement/references/workspace.md) for resume, scope changes and delivery.

### Assess completed change complexity and risk

Use `/make-it-work:assess-change <explicit delivery scope or PR reference>` for revision-bound code complexity and production change risk reports. New Lightweight runs skip this additional final assessment by default: their badges show the actual initial production risk with `(initial)` and neutral `Code complexity: Not assessed`. Request the full assessment with `/make-it-work:implement <ticket> --assess-change` or an explicit chat request; no extra routine question is added. Planned/TDD and opted-in Lightweight runs assess after Final Sync within Finalizing and its elapsed total. Only at final approval or completion, the dashboard header shows Code complexity and Production risk badges on a second row below the workflow settings, with completeness and rationale tooltips, or an amber Assessment: Unavailable/Stale caution badge. The audit log shows a concise summary of ratings, assessment completeness and a report link without repeating the result on refresh or resume; reassessments get a new entry. Detailed evidence remains in the reports and final package. Saved runs retain their recorded assessment behavior; runs without assessment support use a separate explicit assessment. See [Lightweight policy and compatibility](docs/lightweight-assessment-policy.md). Missing evidence is disclosed; assessment never changes gates or approvals. The old `/make-it-work:assess-complexity` command remains a deprecated alias. See [evidence contract](docs/change-assessment.md).

### User-owned post-implement skill

To run your own follow-up automatically after successful implementation, create
`~/.claude/skills/miw-post-implement/SKILL.md` for personal use, or
`.claude/skills/miw-post-implement/SKILL.md` in your project:

```markdown
---
name: miw-post-implement
description: Follow-up work after Make It Work completes implementation.
---
Read the supplied final package and verification summary. Write a short local
handoff note covering the change and any remaining manual checks.
```

New Implement runs invoke this exact available skill once after completion and
session evidence/cost finalization, before offering delivery. The user controls
its contents; plugin updates never overwrite it. If missing, Implement silently
continues normally, without an installation prompt. Ordinary host skill resolution
and permissions apply; keep automatic model invocation enabled. Disabled or denied
skills are respected without an inline fallback. Runs without a skill and older
completed runs do not acquire follow-up work later on resume.

The skill receives the ticket, affected repositories, run directory, final package
and verification summary. Its outcome is separate from implementation success.
Code edits make the completed package stale and block delivery until requested
recovery/revalidation; old review and approval describe the earlier snapshot.
Failures and interrupted attempts are recorded, never automatically retried.
Post-implement timing is separate, and the existing transcript ZIP is preserved.
See [the checkpoint contract](skills/implement/references/post-implement.md).

### Repackage edits after completion

When you request repackaging or delivery after editing a completed package, the workflow can compare the exact reviewed result with your current files and assess the additional risk without running tests. It recommends revalidation, or skipping for a supported Low-risk change with unchanged behavior. You can explicitly skip new checks and independent review at any known assessed risk; Unknown impact, mandatory checks and unresolved new failures cannot skip.

Skipping produces a separate **Limited-assurance** package: the new edits are unverified, and earlier test/review results remain historical. You approve that exact package and then the separate delivery plan, including in Autopilot. The original completed run stays unchanged. The first version supports one repository, unchanged branch/HEAD/base and delivery not yet started; choosing revalidation keeps the existing same-conversation workflow. See [post-package recovery](skills/implement/references/post-package.md).

### Integrated artifact quality reviews

Refinement, planning and test writing review their artifacts before handoff, using
a fresh read-only reviewer or a disclosed self-review when delegation is unavailable.
One correction round and confirmation review are allowed; unresolved blockers use
existing questions/stops. Implement applies these checks to TDD, including spec
review after mode selection; Lightweight and final code review retain their flow.
Reviews assess actual requirements, designs and assertions without expanding test
commands for metadata. See [the procedure](docs/artifact-quality-review.md).

### TDD testing scope

When entering TDD, Implement and standalone planning offer **Progression only
(default)** or **Progression + regression** before test planning. Progression covers
the requested new or changed behavior, including the bug being fixed. The choice
is saved for test preparation, execution and review; Autopilot defaults to
progression only. Regression selection, new regression coverage and suite runs
require explicit opt-in. Opting in retains the existing regression workflow and
required full suites.

If progression cannot be isolated from existing regression tests, Interactive and
Step-by-step offer regression opt-in or stop; Autopilot stops. Completion reports
what actually ran and discloses omitted regression. Direct `run-regression` requests
authorize that invocation. See [the testing-scope contract](docs/testing-scope.md).
Plugin upgrades apply to fresh runs; older paused runs/plans are not migrated or
resumed under this contract.
