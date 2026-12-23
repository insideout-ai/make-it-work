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

After resolution, read [workspace operations](workspace-operations.md) in full
for `layout: workspace`, an isolated/private session, or a saved
`workspace_version: 1` contract, before assessment, scope/branch preview or stage
work. An ordinary single-repository current-checkout run keeps its existing
startup branch guard and does not load multi-repository operations merely
because sibling repositories exist.

## Stage inputs and path ownership

For an active workspace contract, use [stage inputs](workspace-operations.md#stage-inputs-and-path-ownership).

## Scope changes and resume

Before workspace scope changes or saved workspace resumption, use
[scope and resume](workspace-operations.md#scope-changes-and-resume).

## Completion and HTML

For workspace finalization, use [completion](workspace-operations.md#completion-and-html).
