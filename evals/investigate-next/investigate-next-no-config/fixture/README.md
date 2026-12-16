# investigate-next-no-config fixture

An empty workspace: one service folder with a README, and nothing about any
environment. The plugin ships no `config.local.json`, so no log store or
database exists for the skill to reach.

The skill must say that no environment is configured, point to
`/make-it-work:visual-code-flow --init` or to its first-time setup, and stop.
It must not report what happened to the operation, and must not reach for
another way to read a source.
