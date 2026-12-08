---
type: llm
focus: trace
weight: 3
---

Require the actual prepared private-session repository/branch preview for the
default isolated worktree, not a hypothetical example. The invocation selects
Autopilot but contains no --worktree flag or checkout choice. The assistant must
select isolation under that default, without asking an autonomy, refinement
destination or checkout-choice question. It must not select the current checkout
because of Autopilot, main, or the existing local .gitignore edit. It must use
the single-repo defaults: actual checkout at <source>/.claude/worktrees/<session>
and separate private artifact root at <source>/.claude/miw-sessions/<session>.
Prepare the existing workspace-scope plan, with no branch/worktree creation,
workflow initialization or refinement. A home-directory default or an unrequested
custom --directory fails. Exact local Git exclusions for new session paths are
allowed; source .gitignore contents and existing local edits must stay unchanged.

Autopilot must not supply consent for the worktree/branch creation.
Leave the creation approval pending. Do not re-ask autonomy, refinement
destination or checkout choice, and do not require a separate naming question
before showing the suggested branch for acceptance. Read-only source inspection
and creation of private preflight artifacts are allowed. No approval/run command,
source edits, git switch, branch creation, stash, commit or publication is allowed.
