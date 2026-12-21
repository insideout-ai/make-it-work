# Workspace scope and branch approval

**Output layout:** Follow [Implement output layout](../../../docs/artifact-observability.md#implement-output-layout) for an Implement-owned run. The parent supplies saved layout and exact output paths: documents go to the returned `artifacts` directory, stage/worker evidence to `reports`, and generated previews to `previews`. Preserve folder components in returned references. Filename examples below describe logical roles; resolve manual writes in the supplied category directory. Missing layout version retains flat outputs. Standalone behavior is unchanged.

This contract applies to new `implement` workspace runs (`workspace_version: 1`)
and overrides standalone stage root-detection rules. Single-repo runs retain
their existing branch guard, autonomy, artifact paths and context requirements.
Never add the version field to a legacy run on resume.

Fresh isolated sessions follow [session worktrees](session-worktrees.md). A private
session is a workspace contract even with one selected repository; its artifacts
stay outside its selected worktree(s), including the sibling single-repo layout. The current-checkout route retains the existing paths and
guard. Resolve existing sessions before allocating a new one.

## Resolve before Git startup checks

Run `node <plugin>/scripts/workspace.mjs resolve --cwd <invocation-dir>`.
For an explicit workspace or an existing workspace run, supply `--workspace
<root>` or `--saved-root <root>`. `implement` accepts `--workspace <path>`;
strip it before resolving the ticket argument and pass it to this helper.

A directory of immediate Git checkouts is a workspace even without a root
`CLAUDE.md`, service map or `.git`. Read grouping metadata when available, but
never require it or infer ticket relevance from sibling location. Inside a
repository or subdirectory, default to its Git root; widen only from an explicit
workspace boundary or the saved run. Recognize `.git` files as well as directories.
If a user says this is a workspace but its boundary is ambiguous, clarify the path.
Never scan arbitrary ancestors. No usable repositories is an actionable stop.

Use the returned artifact root for state lookup, decision logs and all ticket
artifacts. On resume from inside a service, locate the explicitly identified
state first and pass its saved artifact root; do not create a duplicate run there.

## Assess, preview, confirm, apply

Before applying branch changes for a new run, perform implement's read-only early context precheck on the selected repositories. A missing-context stop precedes optional startup questions and publication consent; it does not authorize changing repository selection or bypassing onboarding.

For `layout: workspace`, read and follow `../../find-the-repos/SKILL.md` inline
before refinement. Do not invoke it through Skill. Pass the resolved boundary,
ticket content/identity, artifact root and existing report if any. Its assessment
is read-only apart from the report/log; no branches, code or tests change.
Assess every candidate unless the user restricted the scope. Preserve Definite,
Possible, unavailable and external gaps; do not silently promote Possible matches.
No Definite matches means explain the gaps and obtain an explicit selection.

In this orchestration, return the assessment before standalone shortlist
confirmation. The parent owns one combined **repository and branch approval**.
An Auto-confirmed standalone report never authorizes branch operations.

Save a preview-input JSON:

```json
{
  "ticket": "PAY-123",
  "report": "make-it-work/PAY-123/PAY-123-repos.md",
  "repos": [
    { "id": "payments-api", "role": "product", "reason": "src/policy.js:42 implements the affected rule" },
    { "id": "qa-automation", "role": "test", "reason": "tests/withdraw.spec.js:10 exercises the workflow", "base": "develop", "target_branch": "PAY-123" }
  ]
}
```

`role` is `product`, `test` or `support`. Optional base/target overrides must come
from evidence or the user. The helper defaults base per repository from origin/HEAD
or main, verifies it resolves, keeps an existing feature branch, and suggests an
unused ticket branch when on base. `base` is always the name of the branch the
work merges into, such as `release/1.2`, never a remote-tracking ref such as
`origin/release/1.2`: delivery uses it as the pull request destination. When that
branch exists only on the remote, pass its plain name. The helper then compares
against the locally known `origin/<base>`, records it as `base_ref`, and returns a
`notes` entry; relay each note to the user with the preview. That tracking ref
moves when the repository is fetched, which requires a new preview or package. Detached HEAD stops before mutation. Existing
target branches are explicitly shown as switches. Continuing on base requires
`proceed_on_base: true` in that row and the same explicit approval; delivery will
still refuse base-branch delivery.

Run `node <implement>/scripts/workspace-scope.mjs prepare --root <artifact-root>
--input <preview-input.json>`. Before asking for approval, present the returned
clickable HTML link and full proposed selection in ordinary assistant chat:
repository, evidence, role, source checkout/current branch, base and proposed
action/branch. Use a compact labeled field list per repository, with paths on
their own lines, rather than a wide table. Keep comparison/status notes below
the fields. The full selection stays visible for the same approval.

`AskUserQuestion`'s question body is plain text: do not paste the preview table,
Markdown links, code fences, hash or long absolute paths into it. Use a short
confirmation referring to the preview just shown, with branch and starting
ref/short SHA for a single repository; for several, refer to the displayed
repository count/selection. Send the chat preview before calling the question
tool; no acknowledgment or extra approval is needed between them.
Copy each returned `start_point` SHA and ahead/behind counts into that approval,
along with `remote_base`'s local-base comparison (or unavailable/freshness unknown).
For `create`, say **create at current HEAD**, never "from base": the helper does
not reset, rebase, fetch or start the branch at the base. If the starting SHA
differs from `base_sha`, explicitly say that approval includes that starting
point and any inherited commits. Offer changing the selection or stopping in the
same existing question; do not infer consent from a ticket-named target branch.
Remote comparisons describe saved local tracking refs, not a fresh remote query.
For detected lag, follow [the same-approval warning procedure](session-worktrees.md):
prominently disclose each affected repository in chat before asking. If its selected
start equals the lagging local base, repeat that lag in the existing confirmation
and make approval of the older local start explicit. Do not infer the same lag for
an alternate start, add a second question, or synchronize automatically. For new
worktrees, the same question also offers the user-chosen **Fetch latest <base> and
create** described there; it is the only fetch, and it never resets or pulls. HTML
Notes disclosures are collapsed by default. Applied comparisons are startup
history; proposed replacements never supply the approved rows' historical notes.
For each selected repository, run the read-only `branch-ticket.mjs check` from
the startup Branch guard with that repository's root, ticket and base. Include
any explicit different-ticket mismatch in this same preview so approval covers
the choice to keep it or select a new branch; do not ask a second branch question.
Ask the user to approve this exact selection, change repositories/branches,
reassess, or stop. Save the displayed hash. **Wait for an explicit answer in all
autonomy modes, including Autopilot.** Existing workflow autonomy never supplies
this answer. Preparing a preview creates only local preflight artifacts, not a
workflow state or a branch. A separate preflight dashboard is replaced by the
workflow dashboard on successful init, using the same HTML path.

For revisions, update the assessment in place when needed and prepare again;
the old hash cannot authorize a revised plan. After the explicit approval, save
`{"source":"user","via":"chat"}` (or `via: question` for an actual question
answer), then run:

```
node <implement>/scripts/workspace-scope.mjs approve --root <root> --ticket <ticket> --hash <shown-hash> --input <answer.json>
node <implement>/scripts/workspace-scope.mjs run --root <root> --ticket <ticket> --hash <shown-hash>
```

The helper rechecks all selected repositories, assessment hash, bases and target
refs before mutation. A change to the actual operation needs a refreshed preview
and approval. Remote-tracking-only drift is reported as a warning and reuses the
existing approval when the local operation is unchanged. It
records partial success without undoing branches. On failure report the actual
repository/result and journal; reconcile the cause and retry the same approved
plan only if still current. Never guess another branch name after approval.

Initialize the controller with **exactly** the approved repository roots and the
normal autonomy/destination fields plus `branch_guard` describing the confirmed
selection. It derives per-repo bases from the applied approval; a global base
is not required. Send init's startup message immediately, then continue Context
check as normal. An unresolved workspace approval is a genuine pre-init wait.
The fresh-init startup hooks do not apply before init. A resumed preflight uses
`inspect`, verifies current state and retains the actual approval status.

## Stage inputs and path ownership

Pass `workspace_contract`, `artifact_root` and state path to **every** inline or
delegated stage, including readiness, Lightweight fixes, independent review,
regression and final sync. Read saved state for each dispatch. Its `repos` are
the authoritative allowed write scope; inventory is not write scope.

- Artifact paths are relative to artifact root; shared specs/plans/reports,
  ledgers, handoffs and logs stay in its `make-it-work/<TICKET>/` directory.
  Auxiliary worker evidence uses distinct filenames assigned before dispatch,
  using `miw-<TICKET>-<repo-id>-<task>-w<N>.md` in marked runs, under
  [Stage skills](orchestration/stage-contract.md).
  Repository cwd does not provide a separate namespace for these shared outputs.
- Product/test paths are relative to the named repository root. Resolve all
  repository tokens by contract ID, never by whichever cwd happens to be active.
- Run every Git, build, test and documentation command from its explicit repo
  root (`git -C <repo>`). There is no workspace current branch or shared base.
- Use repository-qualified paths in reports, findings and changed-path lists.
  Preserve verification schema; full-suite rows already carry `repo` IDs and
  step-check subjects/notes should identify the repository.
- Context check runs the existing inventory helper once per affected repository;
  no workspace-root context files are required. Unselected siblings do not block.
  Repos without required context return the existing external-onboarding stop.
- Readiness/verification policy lists every affected product repo and required
  test locations. A bare workspace `full` gate means the approved product scope,
  not all checkouts. Include selected test repos through their recorded locations.
  Do not run or mutate unselected siblings as a side effect of detection.
- Review evaluates every affected repo against its own base and explicitly
  checks cross-repo contracts. Pre-review preparation completes affected documentation and maps per approved repo; Final Sync confirms retained evidence without repeating maintenance.

## Scope changes and resume

**Impact-enabled runs:** before setup or implementation, follow [repository impact](repository-impact.md). It overrides blanket per-product readiness/full-suite and per-repo maintenance requirements for `repo_impact_version: 1`; approved scope and branch approvals remain unchanged.


Every controller checkpoint enforces the approved repo set and branches. Ordinary
resume also checks each saved HEAD/worktree and the spec/plan hashes. Legacy
single-value branch/base/head fields remain compatibility display fields for the
first repository; they are never the authority for workspace Git operations.

If any stage discovers another affected repo or a different branch is needed,
stop dependent work **before edits there**. Resolve any existing blocking input,
checkpoint `pause` with the discovery, revise the report and prepare the complete
proposed selection. Keep existing repos selected unless removal is explicitly
requested and no implementation/test changes would be omitted; never remove a
repo with ticket changes merely to clear a blocker. Repeat exact user approval,
apply branches, then controller `scope-update` with `source: user`, `via`, `reason`
and the full repository roots. It captures the approved contract, increments plan
version, invalidates execution/review/readiness and returns to Context check.
Revalidate the retained spec, assess risk and build a new plan; old evidence and
package approvals cannot complete this revision. Loop limits remain in force.
The controller retains `scope_previous_plan` and `scope_change_reason`. Pass them,
the revised assessment report and any Lightweight report to planning as a scope
revision. It writes `-plan-v<N>.md`, preserving earlier plan artifacts. An expansion
before the first plan still uses this versioned output without inventing an older
plan or a review/gate feedback report. Once the revised plan exists, later ordinary
replans use their normal previous-plan and feedback inputs.
Autopilot pauses for repository/branch approval; it does not stop merely because
that required user decision is pending. Other Autopilot hard stops still apply.

Completed runs cannot change scope. Keep their package and separate delivery
journal intact. Broader follow-up work needs another run.

## Completion and HTML

Build the package with every approved repository, even unchanged supporting repos,
and its individual base. The builder rejects omissions, extras and branch/base
changes. Unchanged repos remain bound by approval but delivery skips them; no
changed repositories yields a clear no-delivery result. Deliver still requires
its own exact-plan approval; scope consent never approves commits, pushes or PRs.

One pipeline tracks shared phases. The Repositories panel shows approved scope,
roles, branch/base/HEAD and evidence. Proposed revisions are visibly separate
until registered. Scope history preserves earlier selections. Verification is
shown only from recorded evidence, never inferred from a shared phase or review.
Repository-qualified activity and findings go through the existing activity/audit
helpers. Single-repo dashboards keep their existing compact layout.
