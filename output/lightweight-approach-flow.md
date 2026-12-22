# Lightweight approach — review flow

Based on the current Implement contract. This depicts the Lightweight route for fresh runs, with execution ownership marked in each relevant step. It describes the current workflow, including opt-in final assessment for newly marked Lightweight runs and normal packaging; the experimental compact review example is not part of this flow.

**Legend:** Blue = main session; purple **[Sub-agent]** = fresh implementation or independent-review agent; dashed purple **[Conditional sub-agent]** = delegation depends on scope or explicit opt-in. Decision and stop nodes retain the Planned diagram's colors. These marks describe the workflow contract, not evidence that a particular run dispatched an agent.

```mermaid
flowchart TD
    A(["Ticket or story<br/>Why: establish the requested outcome and its source"]) --> B["Confirm workspace, repositories and context<br/>Why: establish approved scope, branch boundaries and project guidance"]
    B --> C["Refine requirements and investigate relevant behavior<br/>Why: resolve ambiguity and preserve user decisions<br/>[Conditional sub-agent]"]
    C --> D["Assess risk; accept spec and select Lightweight<br/>Why: establish the requirements baseline and justify the route"]
    D --> E["Confirm repository impact; prepare worker inputs and report path<br/>Why: bind implementation to approved scope, guidance and output location"]
    E --> F["Implement; run appropriate checks; maintain affected docs<br/>Why: deliver the accepted behavior with actual evidence and limitations<br/>[Sub-agent]"]
    F --> G{"Implementation outcome?<br/>Why: distinguish completed work, risk signals and blockers"}
    G -->|Completed; Low risk retained| H["Inspect report; validate handoff; reconcile docs and freeze scope<br/>Why: establish the exact full delivery target for independent review"]
    G -->|Risk signal or blocker| Y["Reassess risk or record the concrete blocker<br/>Why: choose a supported route without overstating completion"]
    Y -->|Completed; evidenced Low risk retained| H
    Y -->|Above Low risk| ESC["Escalate to Planned; preserve existing changes<br/>Why: use a planned approach when Lightweight no longer fits"]
    Y -->|Unresolved blocker| STOP(["Pause or stop with evidence<br/>Why: preserve work and expose the action needed to continue"])
    H --> I["Independent review of spec, full diff, checks and gaps<br/>Why: verify the implementation against accepted requirements<br/>[Sub-agent]"]
    I --> J{"Review outcome?<br/>Why: separate bounded fixes, escalation, human decisions and CLEAN"}
    J -->|Bounded fix| K["Diagnose findings and checkpoint the fix round<br/>Why: establish the cause, correction and relevant sibling cases"]
    K --> L["Correct implementation, checks and affected docs<br/>Why: resolve the diagnosed findings within approved scope<br/>[Sub-agent]"]
    L --> G
    J -->|Replan or repeat-finding escalation| ESC
    J -->|Requirements decision| P["Pause for user decision; reconcile requirements<br/>Why: prevent silent changes to accepted behavior"]
    P -->|Decision resolved; follow escalation route| ESC
    J -->|Correction limit exhausted| STOP
    J -->|CLEAN| Q["Confirm final context and reviewed snapshot<br/>Why: ensure the deliverable still matches the independent review"]
    Q -->|Snapshot changed| H
    Q -->|Essential requirement or verification gap| STOP
    Q -->|Unchanged; nonblocking gaps disclosed| RA{"Full assessment requested?<br/>Why: keep additional reporting optional for new Lightweight runs"}
    RA -->|Yes; or legacy automatic policy| R["Assess code complexity and production risk<br/>Why: present an informational assessment of the final change<br/>[Conditional sub-agent: assessment]"]
    RA -->|No; new policy| RI["Retain initial risk; complexity Not assessed<br/>Why: disclose omitted post-change analysis without inventing ratings"]
    RI --> S
    R --> S["Build and check final package, evidence and delivery prose<br/>Why: bind exact changes, review and limitations for approval"]
    S --> T{"Final package decision under autonomy policy?<br/>Why: apply the saved approval policy to the current package"}
    T -->|Implementation or documentation changes| K
    T -->|Draft text changes only| S
    T -->|Approach change| ESC
    T -->|Stop| STOP
    T -->|Approved or policy accepts| U["Check current package; record Complete<br/>Why: finish only with the required package binding intact"]
    U --> V["Capture session evidence; settle available cost accounting<br/>Why: preserve the local record and report finalization limits"]
    V --> W(["Report outcome, verification gaps and artifact links<br/>Why: give the user a concise, accurate result"])
    ESC -.-> PL(["Continue through the Planned flow<br/>TDD only on explicit user request"])
    W -.->|Separate explicit authorization| DEL(["Optional delivery<br/>Commit, push or PR under the delivery contract"])

    classDef decision fill:#fff3d6,stroke:#ad7a19,color:#332500;
    classDef work fill:#eaf2ff,stroke:#426da9,color:#142a4a;
    classDef subagent fill:#f0e8ff,stroke:#8055b5,color:#321852,stroke-width:2px;
    classDef conditional fill:#f7f1ff,stroke:#8055b5,color:#321852,stroke-width:2px,stroke-dasharray:5 4;
    classDef exception fill:#fff0ed,stroke:#b56555,color:#49231b;
    classDef done fill:#e8f5eb,stroke:#4d875b,color:#193b22;
    class G,J,T,RA decision;
    class B,D,E,H,Q,RI,S,U,V work;
    class F,I,L subagent;
    class C,R conditional;
    class Y,K,P,ESC,STOP exception;
    class A,W,PL,DEL done;
```

### Why each step exists

The purposes below summarize the linked contracts. Placement reasons explain how ownership supports those purposes; they are design interpretations unless a source explicitly gives the motivation. The contracts establish current behavior, not proof that every step or delegation choice is optimal.

| Node / step | Why it exists | Why this execution owner |
| --- | --- | --- |
| A — Ticket or story | Establish the requested outcome and its source. | Input to the coordinator, not a delegated task. |
| B — Workspace and context | Establish approved repositories, checkout/branch choices and relevant project guidance before implementation. | The main session owns permissions, shared state and the scope passed to workers. |
| C — Refine requirements | Resolve consequential ambiguity and establish the behavior to implement. | Refinement normally runs in the main session. Substantial surveys may be delegated; eligible whole-stage delegation requires the explicit refinement-worker opt-in. The parent retains questions, decisions and permissions. |
| D — Risk, spec acceptance and route | Establish the accepted requirements and whether the change fits Lightweight. | The parent assesses risk and applies the saved autonomy/approval policy. An implementation worker cannot authorize the route or change requirements. |
| E — Prepare implementation | Confirm the accepted spec's repository impact, required guidance, approved worktree and canonical report destination. | The parent owns approved inputs, worker boundaries and shared artifact references. Saved paths remain unchanged on Resume. |
| F — Implement, check and document | Produce the requested behavior, focused verification where applicable, documentation updates and an honest implementation report. | Lightweight explicitly requires a fresh implementation sub-agent. It chooses its approach within repository rules and returns actual results; it does not edit workflow state or deliver the change. |
| G — Inspect implementation outcome | Prevent a plausible report from silently bypassing a risk signal, missing context gate or unresolved blocker. | The parent reads and validates the report/handoff and owns risk reassessment and routing. Evidence gaps remain visible. |
| Y — Reassess or expose blocker | Decide whether the completed change remains Low risk, requires escalation, or cannot continue. | A worker's report is evidence for the coordinator's judgment, not authority to skip a stage. Retained Low risk needs an evidence-backed rationale when a risk signal was raised. |
| H — Prepare independent review | Reconcile the worker's discoveries, actual changed paths and affected documentation, then freeze the full delivery target. | The parent retains whole-scope responsibility even when the worker maintained some or all docs. Matching snapshots and exact returned paths bind the reviewer assignment. |
| I — Independent review | Review accepted requirements, the full delivery diff and actual verification evidence together. | A fresh independent sub-agent supplies the verification required by Lightweight. The implementation worker's checks do not replace this inspection. |
| J — Route review outcome | Distinguish an ordinary correction, escalation, user decision and a clean result. | The parent validates the review handoff and applies correction limits. CLEAN does not mean every acceptance behavior was observed or every command passed. |
| K — Diagnose and checkpoint fix | Establish expected versus observed behavior, the supported cause, intended correction and relevant sibling/complement cases before editing. | The parent owns the saved diagnosis and round. Unknown cause requires investigation; a failed checkpoint blocks fix dispatch. |
| L — Perform bounded fix | Correct actionable findings and update affected checks/docs while preserving the diagnosis and actual outcomes. | A fresh fix sub-agent performs corrective source work. The parent does not substitute its own product edits. The result returns through inspection and current-snapshot review. |
| P — Resolve requirements decision | Prevent an implementation assumption or review decision from silently changing accepted requirements. | The user resolves the material decision; the parent records/reconciles it. A resolved Lightweight HUMAN_DECISION follows the documented escalation route. Requirements conflicts retain explicit revised-spec acceptance rules. |
| ESC / PL — Escalate | Continue with an approved planned approach when risk or repeated findings make Lightweight unsuitable. | The coordinator records the one permitted escalation and preserves existing uncommitted changes as the planning baseline. Planned is the default destination; TDD requires explicit user direction. |
| Q — Final confirmation | Confirm the reviewed snapshot and disclose remaining nonblocking documentation gaps without repository edits or another test pass. | The parent owns shared-state and scope checks. Actual changed trees return to review; essential requirement/verification gaps stop finalization. Nonblocking documentation gaps are recorded in run artifacts and the package. |
| RA / RI — Assessment choice | Omit additional reporting by default for new Lightweight runs, preserving actual initial risk and neutral Not assessed complexity. | The parent honors explicit requests and saved policies. Real assessment failures or stale evidence retain warnings. |
| R — Change assessment | Provide informational complexity/risk ratings, supporting evidence and uncertainty for the final change. | The parent owns invoking, checking and retaining the assessment; evidence gathering may be delegated. A separate assessor agent is not mandatory. Ratings cannot override mode, review, verification or approval. |
| S — Final package | Bind exact changes, spec/report/review evidence, assessment, limitations and proposed commit/PR prose. | The parent assembles and checks the shared deliverable. Missing or stale evidence must remain disclosed rather than strengthened into a success claim. |
| T — Package decision | Apply the saved autonomy policy to the exact current package and route requested changes correctly. | Step-by-step needs explicit approval. Interactive/Autopilot build and verify without asking; separate delivery consent still applies. Draft-only edits rebuild the package; code/docs changes need a fix and review. |
| U — Complete | Record completion only after required current-package checks succeed. | The parent owns the terminal state and approval binding. Completion grants no commit, push or PR permission. |
| V — Evidence and accounting | Capture the local session record and settle supported cost accounting, disclosing unavailable results. | The coordinator follows deterministic finalization outputs. This is not a new retrospective agent or a requirement to generate a feedback report. |
| W — User outcome | Explain what changed, actual testing/assurance, material gaps and available artifacts. | The parent reports the shared final state and retains qualifications rather than asking another worker to certify completion. |
| STOP — Pause or stop | Preserve work and show the concrete blocker, decision or exhausted correction limit. | The coordinator applies stop policy. A stop is not an implicit retry, approval or permission to discard edits. |
| DEL — Optional delivery | Carry out separately authorized commit/push/PR operations against the approved deliverable. | Delivery has its own exact-plan approval and validation contract; the implementation workflow does not grant that permission. |

### Ownership and routing details

- **Route selection:** Low risk defaults to Lightweight; Medium/High defaults to Planned. Explicit user mode choices retain their risk assessment and escalation rules. This diagram starts on the accepted Lightweight branch, rather than depicting every possible initial route.
- **Lightweight stages:** No authored plan, plan-quality review, separate Write Tests stage, testing-readiness phase, formal regression gate or pre-planning compaction pause. Lightweight also skips the integrated spec-quality review. It still requires the refined spec, applicable repository guidance, focused tests for introduced transformation/decision logic where tooling is available, affected docs and independent delivery review.
- **Refinement ownership:** The eligible `--refinement-worker` opt-in is limited to initial Autopilot refinement, one approved repository, destination `here`, and no accepted spec. Ordinary substantial research may use bounded survey workers. Risk assessment, questions, approval and publication remain with the parent.
- **Implementation and fixes:** Each uses a fresh implementation agent. The parent checkpoints the assignment and retains responsibility for the report, risk signal, shared state and handoff. Fixes require a recorded diagnosis; Resume reconciles any still-running worker rather than launching duplicate work.
- **Review scope:** Review includes the full approved delivery diff, including relevant earlier branch work and all approved repositories. Required skills are applied in the reviewer's own context. Failed/unrun checks, incomplete browser verification and unverified acceptance behavior remain qualifications.
- **Escalation:** Higher risk, documented repeat/same-region findings, REPLAN_REQUIRED and resolved HUMAN_DECISION follow the current escalation rules. Existing Lightweight edits are preserved. Escalation happens at most once and does not itself consume a replan. Unresolved blockers or exhausted limits stop the run. [Continue with the Planned flow](planned-approach-flow.md).
- **Final context:** Routine docs belong before target freeze. Final Sync confirms unchanged evidence; it does not launch a routine docs agent or repeat tests. Nonblocking late documentation gaps are disclosed without edits; actual scope drift or invalid verification retains the existing review/stop protections.
- **Assessment:** New policy-marked Lightweight runs skip the additional final assessment unless explicitly requested with `--assess-change` or chat. Show actual **Production risk: Low (initial)** (or the recorded initial rating) and neutral **Code complexity: Not assessed**. Legacy assessment-enabled runs retain automatic behavior. Requested current reports may be reused; real failed/stale/damaged evidence retains warnings. The parent owns the policy and optional assessor delegation. No reviewer/assessor evidence-sharing proposal has been adopted.
- **Human checkpoints:** Step-by-step requires explicit spec and exact final-package acceptance. Interactive/Autopilot follow their saved policy; genuine requirements decisions still need the user. Package changes invalidate the affected prior approval. Every mode retains separate delivery authorization.
- **Completion:** New runs capture local session evidence and supported cost accounting before the final user-facing result. Optional user comments do not block completion; there is no automatic retrospective or mandatory feedback report. A configured user-owned post-implement skill runs at its documented checkpoint before delivery; its absence is a silent no-op, and any resulting code changes stale the package.
- **Compatibility:** This diagram describes fresh marked runs. Older saved runs preserve their phase, naming, map and assessment contracts. It is not a migration instruction or a claim that a particular session followed every step.

Sources: [Implement](../skills/implement/SKILL.md), [Refinement and risk](../skills/implement/references/orchestration/refinement.md), [Lightweight implementation](../skills/implement/references/orchestration/lightweight.md), [Repository impact](../skills/implement/references/repository-impact.md), [Documentation maintenance](../skills/implement/references/orchestration/documentation-maintenance.md), [Independent review](../skills/implement/references/orchestration/review.md), [Lightweight fix diagnosis](../skills/implement/references/lightweight-fix.md), [Fixes and escalation](../skills/implement/references/orchestration/fixes.md), [Final context sync](../skills/implement/references/orchestration/final-sync.md), [Final package](../skills/implement/references/orchestration/final-package.md), [Assessment](../skills/assess-change/SKILL.md), [Evidence capture](../skills/implement/references/orchestration/feedback.md), [Completion](../skills/implement/references/orchestration/completion.md), [Post-implement checkpoint](../skills/implement/references/post-implement.md).
