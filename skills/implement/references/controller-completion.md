## Post-implement completion action

New initializers save `post_implement_version: 1`. Successful completion, replay
and inspection return `post_implement_action` alongside the existing evidence
`next_action`. After evidence/cost finalization, follow
[post-implement](post-implement.md) before ending or offering delivery. The
run-local journal does not mutate Complete, approval or implementation timing.
Old runs without the marker retain their behavior.
