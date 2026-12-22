# Implementation checks and preparation

Apply during Implement-owned Lightweight and Execute work, including fixes.
Forward this contract to implementation workers. Review, Final Sync, assessment,
packaging and delivery keep their existing contracts, including optional
Lightweight assessment and exact worktree preview approval.

## Select checks by route

- **Lightweight:** the worker chooses supplemental checks. Retain focused tests
  for new transformation/decision logic. The coordinator must not turn dispatch
  into a blanket full-suite, lint, typecheck or pristine-baseline requirement.
- **Planned:** the harness selects and may revise checks under repository and
  user constraints. Preserve passing step observations and acceptance evidence;
  do not import TDD readiness, command inventories or regression gates.
- **TDD:** the accepted plan and [testing scope](testing-scope.md) govern exact
  commands, red/green observations, baselines and completion gates. Required
  repeated test runs are not redundant. Progression-only never implicitly enables
  regression; progression-plus-regression retains its required suites.

Explicit user/project requirements remain binding within the applicable route's
policy. Surface conflicts through existing stops/scope decisions. A worker may
select broader supplemental checks where its route permits and risk warrants;
this guidance is not a ban on checks or permission to waive required failures.

## Reuse evidence without overstating it

The coordinator inspects the returned report, actual changed paths, discoveries,
risk signal and handoff; helper validation remains required. Do not automatically
rerun a successful worker check simply because another session performed it.
Repeat when the route requires it, relevant source changed, evidence is missing
or contradictory, or a concrete failure needs investigation. A reserved output
file or a worker's unsupported success claim is not passing evidence.

Resolve introduced defects. For supplemental failures, use available retained
diagnostics/history and bounded inspection to distinguish introduced failures
from suspected inherited failures. If attribution remains uncertain, disclose
it and the actual failed result; use the ordinary review/stop rules. Do not
automatically build a pristine checkout or temporarily replace working files
just to prove every unrelated baseline. Never label an unproven baseline as
confirmed. Required TDD baselines and failure routing remain binding.

Workers still update affected existing documentation and report remaining
obligations. The existing reconciliation before review is unchanged.

## Prepare reliable commands and paths

Batch independent reads and output-path resolution. Keep dependent operations,
required activity checkpoints, command authorization, preview approval and
handoff routing in order. Forward established facts and evidence references,
marking uncertainty; do not replace required repository skill loading.

Resolve artifact paths with the existing helper before dispatch; forward returned
absolute paths unchanged and retain artifact-relative references for handoffs.
Reserve separate worker outputs when required. Preserve saved legacy naming.

Use argument arrays (or explicit quoted arguments) for file lists, not a
space-separated scalar that zsh treats as one filename. The following pattern
illustrates an **already selected and authorized** check; it does not select lint.
Here `files` is an array of actual paths and `check_output` is an absolute reserved
raw-output path supplied by the coordinator:

```sh
check_status=0
npx eslint "${files[@]}" > "$check_output" 2>&1 || check_status=$?
```

Inspect the retained output and report `check_status` as the check's actual exit
status, not the status of a later filter or formatter. Use the selected command's
literal arguments in place of this example. Do not use Bash's `PIPESTATUS` in
zsh or hide command startup failures behind a pipeline. This adds no runner,
capture requirement, dependency installation or new workflow gate.
