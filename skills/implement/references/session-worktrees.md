# Private workspaces for concurrent sessions

For a fresh run, offer **Use isolated worktree (Recommended)** first. The second
option names the actual current-checkout action: **Create branch in current
checkout** on base, or **Use current branch: <branch>** on a suitable feature
branch. Do not label it "Continue here"; preserve any unresolved ticket-mismatch
choice. Only isolation is recommended; a base branch or local edits do not
reverse it. `--worktree` selects isolation; `--continue-here` keeps its existing
current-checkout meaning. Strip these flags before resolving the ticket or invoking stages. Reuse an explicit choice.
For a fresh Autopilot run with no explicit checkout choice, select isolation by
default, whether Autopilot came from `--autopilot` or the autonomy menu/chat.
`--continue-here` or an explicit current-checkout instruction overrides that
default. Do not ask a separate checkout-choice question; proceed to the existing
creation preview and leave its approval to the user. The existing
exact repository/branch approval still applies to worktree creation in every
mode. Show checkout choice, source/destination paths, branch and starting commit
together in that approval; do not add a second approval for unchanged facts.

## Resume before allocating

Resolve the invocation with `scripts/workspace.mjs resolve`. Inside a session's
worktree, the marker routes back to its private artifact root automatically.
From the original checkout, after resolving the ticket, discover only matching
managed sessions:

```sh
node <plugin>/scripts/session-workspace.mjs list --cwd <source-root> --ticket <ticket>
```

An explicit saved state wins. Inspect a matching saved run/preflight and follow
normal Resume or existing interrupted-selection recovery before creating another
session. Multiple matching runs use the existing ambiguity question; never guess
the newest. A discovery warning is not proof that no run exists. Use the exact
returned state/root, including `--saved-root` when resolving from the original
checkout. Existing runs are never relocated or opted in on Resume.

## Prepare an isolated fresh run

Only after isolation is selected (explicitly or by the existing Autopilot default),
read [isolated creation](session-worktree-creation.md) in full before allocating,
assessing, previewing or creating the session. An explicit current-checkout choice
uses the routing/discovery above and the ordinary startup guard instead.

Also load that procedure when a workspace approval invokes its shared base-lag
warning, including a current-checkout workspace preview. Preserve the actual
preview, same-approval warning, naming choices and exact creation consent.

### Use latest remote base

For a selected isolated route, read [latest remote base](session-worktree-creation.md#use-latest-remote-base)
before preparing its offer or fetching. A latest-remote selection refreshes the
preview; it never grants creation approval.
