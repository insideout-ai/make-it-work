# Rename a managed session branch before code review

Use this route for an explicit naming request after worktree creation. Fresh
managed-worktree runs advertise `branch_rename_version: 1` and
`code_review_started: false`. Never backfill this capability on older runs.
Choosing a name in the creation preview remains the simplest route.

The name locks permanently when the run first enters code Review, including
later replans and fix cycles. Review/package/delivery artifacts also block this
route. Do not suggest a manual rename before push as a workaround. Worktree and
session paths stay unchanged; renaming never commits, pushes or creates a PR.
Existing readiness and repository-impact evidence keeps its original bytes.
Its branch/scope binding can follow only the verified rename history; changed
specifications, roles, policies, dependencies and report hashes remain blocking.

## Procedure

1. Identify the saved run and repository ID from `workspace_contract`. Ask only
   for a missing name or an ambiguous repository choice.
2. Check the **actual runtime** worker inventory. Wait for workers to finish or
   confirm termination and reconcile their saved dispatches. A paused run or
   cancelled assignment alone does not prove a worker stopped. Do not dispatch
   new work during the rename. Resolve blocking inputs, then use the normal
   controller pause event with explicit repository roots.
3. Prepare using the saved artifact root and state:

   ```sh
   node <plugin>/skills/implement/scripts/branch-rename.mjs prepare \
     --root <artifact-root> --state <saved-state> --input <request.json>
   ```

   Request: `{ "repo_id": "api", "branch": "PAY-123-fix-validation", "workers": [] }`.
   `workers: []` is the coordinator's current runtime observation; the helper
   cannot inventory runtime agents. It also rejects recorded active refinement
   and execution dispatches. Never supply an empty list without checking.
4. Show the returned old → new name in chat. Explain that files, commits and
   worktree paths stay unchanged. An explicit request naming this exact branch
   supplies consent; do not ask for duplicate confirmation. Otherwise obtain
   approval of this exact preview.
5. Recheck runtime quiescence and execute the returned hash:

   ```sh
   node <plugin>/skills/implement/scripts/branch-rename.mjs run \
     --root <artifact-root> --state <saved-state> --hash <returned-hash> \
     --input <approval.json>
   ```

   Approval: `{ "source": "user", "via": "chat", "workers": [] }` (or `via: "question"`).
   Policy/Autopilot defaults cannot approve a rename. After success, inspect and
   resume through the normal controller; honor an existing user pause.

Invalid or occupied names leave Git unchanged. Configured/upstream-bound and
published branches are unsupported. Both names are checked read-only against
all configured remote push destinations with bounded timeouts. Unavailable
remote evidence blocks renaming. Without remotes, the operation is local-only.
Never fetch, force a rename, reset a branch or mutate a remote on this route.

## Interruption recovery

```sh
node <plugin>/skills/implement/scripts/branch-rename.mjs status \
  --root <artifact-root> --state <saved-state>
```

`prepared` means this helper has not touched Git. A changed checkpoint requires
a fresh preview. `running` means Git may already have been renamed; controller
progression is blocked. Check runtime quiescence, then retry `run` with the same
hash, root, state and approval source. Recovery accepts only the recorded
before/after states and does not duplicate its audit entry. `applied` means Git
and state were verified; retrying can repair dashboard rendering.

The operation locks both workflow state and workspace selection, in that order.
After a process dies, establish that the writer is dead and reconcile its exact
state and workspace-selection locks under the existing interrupted-writer rules.
Never delete locks speculatively. Changed files, index, commits, baseline,
repository identity or branch collisions stop recovery with evidence intact.
Do not force a rollback, adopt a manual rename or hand-edit records to continue.
