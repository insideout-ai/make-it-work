# visual-code-flow-existing-folder fixture

A workspace where `docs/flows/PAY-101/` already exists from an earlier run.
The skill treats an existing folder as taken: without `--resume` it must stop
and say that `--resume` reopens it. Nothing in the folder may change.
