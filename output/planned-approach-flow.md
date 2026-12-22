# Planned approach — review flow

Based on the current Implement contract. This depicts the Planned route for fresh runs, with execution ownership marked in each relevant step.

**Legend:** Blue = main session; purple **[Sub-agent]** = fresh independent reviewer; dashed purple **[Conditional sub-agent]** = delegation depends on scope, opt-in or execution mode. Decision and stop nodes retain their existing colors. These marks describe the workflow contract, not evidence that a particular run dispatched an agent.

```mermaid
flowchart TD
    A(["Ticket or story<br/>Why: establish the requested outcome and its source"]) --> B["Confirm workspace, repositories and context<br/>Why: establish approved scope and project guidance"]
    B --> C["Refine requirements<br/>Why: resolve ambiguity and preserve user decisions<br/>[Conditional sub-agent]"]
    C --> CR["Review spec quality<br/>Why: catch requirement gaps and contradictions before planning<br/>[Sub-agent]"]
    CR --> D["Accept spec and select Planned route<br/>Why: establish the requirements baseline and workflow"]
    D --> E["Settle pre-planning compaction pause when applicable<br/>Why: save recovery context and allow compaction before planning"]
    E --> F["Assess repository impact and investigate affected code<br/>Why: ground the approach in code and declare affected scope<br/>[Conditional sub-agent: substantial surveys]"]
    F --> G["Plan steps, observable outcomes and requirement coverage<br/>Why: turn the spec into bounded, ordered, verifiable changes"]
    G --> H["Validate plan in main session; review plan quality<br/>Why: catch structural errors and requirement gaps before execution<br/>[Sub-agent: quality review]"]
    H --> HA["Accept plan under autonomy policy in main session<br/>Why: establish the plan execution may follow"]
    HA --> I["Execute steps sequentially; select and run appropriate checks<br/>Why: implement approved changes and observe each step's outcome<br/>[Conditional sub-agent: fresh agent per step]"]
    I --> J{"Required checks pass and steps complete?<br/>Why: block advancement on incomplete or failing work"}
    J -->|No| X["Stop with evidence; diagnose and resolve within correction limits<br/>Why: preserve failures and choose a supported, bounded correction"]
    X -->|Bounded correction| I
    X -->|Plan change needed| G
    J -->|Yes| K["Record actual evidence and unverified requirement clauses<br/>Why: distinguish observed behavior from remaining evidence gaps"]
    K --> L["Maintain affected docs; freeze full delivery scope<br/>Why: align documentation and define the exact target for review"]
    L --> M["Independent review of spec, full diff, evidence and gaps<br/>Why: assess the whole delivery against requirements and evidence<br/>[Sub-agent]"]
    M --> N{"Review outcome?<br/>Why: distinguish fixes, requirements decisions and a clean result"}
    N -->|Fix or replan| O["Diagnose; append fix steps or create revised plan<br/>Why: address findings or replace an approach that no longer holds"]
    O --> H
    N -->|Requirements decision| P["Pause for user decision; revise accepted spec<br/>Why: prevent silent changes to accepted requirements"]
    P --> F
    N -->|Clean| Q["Confirm final context and reviewed snapshot<br/>Why: ensure the deliverable still matches what was reviewed"]
    Q -->|Snapshot changed| L
    Q -->|Essential requirement or verification gap| STOP["Stop and report the concrete blocker"]
    Q -->|Unchanged; nonblocking gaps disclosed| R["Assess change and package results with limitations<br/>Why: present exact changes, evidence, risks and gaps for approval"]
    R --> S(["Final approval under autonomy policy; complete<br/>Why: apply the final gate and report the actual outcome"])

    classDef decision fill:#fff3d6,stroke:#ad7a19,color:#332500;
    classDef work fill:#eaf2ff,stroke:#426da9,color:#142a4a;
    classDef subagent fill:#f0e8ff,stroke:#8055b5,color:#321852,stroke-width:2px;
    classDef conditional fill:#f7f1ff,stroke:#8055b5,color:#321852,stroke-width:2px,stroke-dasharray:5 4;
    classDef exception fill:#fff0ed,stroke:#b56555,color:#49231b;
    classDef done fill:#e8f5eb,stroke:#4d875b,color:#193b22;
    class J,N decision;
    class B,D,E,G,HA,K,L,Q,R work;
    class CR,H,M subagent;
    class C,F,I conditional;
    class X,O,P exception;
    class A,S done;
```

### Why each step exists

The purposes below summarize the linked contracts. Placement reasons explain how the ownership rules support those purposes; they are design interpretations unless the source explicitly states the motivation. The contracts establish current behavior, not proof that every step or delegation choice is optimal.

| Node / step | Why it exists | Why this execution owner |
| --- | --- | --- |
| A — Ticket or story | Establish the requested outcome and its source. | Input to the coordinator, not a delegated task. |
| B — Workspace and context | Establish approved repositories, working boundaries and applicable project guidance before investigation or edits. | The parent owns workspace authorization and the context passed to workers. |
| C — Refine requirements | Resolve ambiguity and preserve user decisions in an authoritative spec. | The main session normally owns the conversation. Survey delegation bounds research context; eligible whole-stage opt-in isolates detailed investigation while the parent retains decisions and permissions. |
| CR — Spec quality review | Catch missing, contradictory or unsupported requirements before planning depends on them. | A fresh read-only reviewer supplies an independent check against authoritative inputs; corrections remain with the producer. |
| D — Accept spec and choose route | Establish the requirements baseline and select the workflow appropriate to risk and user direction. | Acceptance and routing are parent-owned policy decisions, not worker permissions. |
| E — Compaction pause | Provide a recovery checkpoint and an opportunity to reduce accumulated context before planning. | The parent owns the saved continuation and user wait. The recorded run that motivated this boundary found it was previously too late; the pause does not prove compaction occurred. |
| F — Impact and investigation | Ground the approach in actual code, identify affected repositories and declare intended edits and required checks. | The parent owns impact reconciliation. Substantial surveys use isolated workers and bounded reports; a targeted lookup stays inline to avoid an unnecessary handoff. |
| G — Author plan | Turn the accepted spec into bounded, ordered changes with observable outcomes and requirement coverage. | Planning runs inline so the parent integrates findings and retains decisions; exploration can already have been delegated at F. |
| H — Validate and review plan | Catch malformed structure, inconsistent steps, requirement gaps and unsupported assumptions before execution. | Scripted validation stays with the producer; a fresh reviewer assesses semantic adequacy independently. |
| HA — Accept plan | Establish the plan that execution may follow under the saved autonomy policy. | The parent applies approval policy and binds acceptance to the actual plan. A reviewer cannot authorize implementation. |
| I — Execute and check steps | Implement the approved changes and establish an actual passing observation for each completed step. | Subagent-Driven mode isolates each step's context; Inline preserves the chosen session workflow. Sequential dispatch is an explicit first-release Planned constraint; the contract does not establish that it is always preferable to parallelism. |
| J — Completion gate | Prevent advancement while steps or required checks remain incomplete or failing. | The coordinator evaluates returned evidence and owns shared progress; workers cannot certify overall completion. |
| X — Stop and diagnose | Preserve failure evidence and choose a supported correction within retry and scope limits. | The parent enforces stop/routing limits; corrective implementation follows I's execution mode. This node does not imply every diagnostic probe must stay inline. |
| K — Record evidence and gaps | Distinguish observed behavior from acceptance clauses that remain unverified. Evidence is also recorded during execution, not deferred until this node. | One coordinator writes shared progress and verification records, avoiding conflicting worker updates. |
| L — Docs and frozen scope | Bring affected documentation into agreement with the implementation and establish the exact full delivery target to review. | The parent reconciles the whole scope and freezes it; a worker's limited assignment cannot establish that all affected documentation is covered. |
| M — Independent delivery review | Assess the accepted spec, full diff, evidence and remaining gaps together, including earlier branch work in delivery scope. | A fresh sub-agent provides a separate inspection of the implementation; per-step checks and artifact reviews do not replace it. |
| N — Route review outcome | Distinguish an implementation correction, a requirements decision and a clean result. | The parent validates the review result and applies workflow policy; reviewer prose alone cannot advance state or grant permission. |
| O — Fix or replan | Address findings through a diagnosed bounded amendment, or revise an approach that no longer holds. | The parent preserves prior evidence and enforces correction budgets; revised plans receive validation/review at H and implementation returns to I. |
| P — Requirements decision | Prevent the implementation or a plan assumption from silently changing accepted requirements. | Only the user can resolve a material requirements decision; the parent records it and obtains revised-spec acceptance before dependent work. |
| Q — Final confirmation | Confirm the reviewed snapshot and disclose nonblocking documentation gaps without repository edits. | The parent compares the shared artifacts and scope. Changed snapshots return to review; essential requirement/verification gaps stop finalization. Unchanged snapshots proceed with deferred documentation gaps recorded in the package. |
| R — Assessment and package | Present the exact changes, risk assessment, review, verification and limitations as a reviewable delivery package. | The parent assembles and checks the shared snapshot. Assessment is informational and does not override review or approval. |
| S — Approval and completion | Apply the final autonomy gate to the current package and report completion with its actual limitations. | The parent owns the approval binding and terminal state. Completion itself grants no commit, push or PR permission. |

Purpose sources: [Workspace](../skills/implement/references/workspace.md), [Refinement](../skills/implement/references/orchestration/refinement.md), [Planned execution](../docs/planned-execution.md), [Artifact quality review](../docs/artifact-quality-review.md), [Context-isolation evidence](../docs/implement-context-isolation.md#targeted-compaction-and-context-loading), [Bounded survey handbacks](../docs/survey-handbacks.md), [Review](../skills/implement/references/orchestration/review.md), [Fixes](../skills/implement/references/orchestration/fixes.md), [Final sync](../skills/implement/references/orchestration/final-sync.md), [Final package](../skills/implement/references/orchestration/final-package.md).

### Ownership and routing details

- **Refinement:** The stage normally runs in the main session; substantial surveys use sub-agents. Whole-stage delegation requires the eligible opt-in `--refinement-worker` route: initial Autopilot refinement, one approved repository, destination `here`, and no accepted spec. Risk assessment, questions, approvals and publication remain with the parent.
- **Planning:** The main session assesses impact and authors the plan. Substantial code surveys use fresh sub-agents; single targeted lookups stay inline. Spec and plan quality reviews each use a fresh read-only reviewer, with the documented self-review fallback only when delegation is unavailable. Plan validation, corrections and acceptance stay with the producing/main session.
- **Execution:** Subagent-Driven mode dispatches a fresh agent per step; Inline mode performs the work in the main session. Planned steps remain sequential in either mode. The coordinator owns shared progress, verification evidence and the completion gate; workers return actual observations.
- **Final review:** A fresh independent sub-agent reviews the full delivery scope. Documentation reconciliation, scope freezing, review routing, final context sync and packaging remain main-session responsibilities.
- **Route selection:** Medium/High risk defaults to Planned; the user can explicitly select it. Low risk defaults to Lightweight, which can escalate to Planned.
- **Testing:** The harness chooses checks using repository guidance and explicit user constraints. Planned has no separate Write Tests stage or mandatory Test Plan. Actual failing checks cannot be relabeled as gaps. A passing execution gate does not prove every acceptance clause.
- **Human checkpoints:** Step-by-step requires plan and final package approval. Interactive/Autopilot use their existing acceptance policy. Fresh Step-by-step/Interactive runs pause once before planning; runs started as Autopilot do not.
- **Exceptions:** Requirements conflicts or omissions discovered at any stage pause dependent work and return through the user-decision/spec-revision path. Unavailable required checks, exhausted correction limits and unresolved blockers stop the run.
- **Fixes:** Bounded fixes preserve completed steps and evidence; replans use a new plan version and fresh evidence. Both go directly from accepted planning to Execute.
- **Completion:** The package includes the accepted spec, plan, execution report, version 2 verification ledger, full-scope review and limitations. Commit, push and PR delivery require separate explicit authorization.

Sources: [Planned execution](../docs/planned-execution.md), [Review](../skills/implement/references/orchestration/review.md), [Fixes](../skills/implement/references/orchestration/fixes.md), [Final context sync](../skills/implement/references/orchestration/final-sync.md), [Completion](../skills/implement/references/orchestration/completion.md).

Delegation sources: [Refinement worker](../skills/implement/references/refinement-worker.md), [Planning investigation](../skills/plan-the-work/SKILL.md#step-4--investigate-the-codebase), [Artifact quality review](../docs/artifact-quality-review.md), [Execution dispatch](../skills/execute/references/dispatch.md).
