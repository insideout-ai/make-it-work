# Verification feasibility with prepared tests

When selecting a configured CI validation command, inspect the actual CI
executable/arguments, selection boundary and required runtime/toolchain. A named
task can default to the whole repository even when CI supplies changed-file
arguments. Preserve the supporting configuration evidence and unresolved facts;
do not assume a narrower command covers the required behavior or silently replace
a stronger required check. Reuse readiness inspection; this adds no baseline run
or repository-wide discovery requirement.

Apply during existing command discovery and step design, before returning a new
or revised plan. This is language-independent: inspect the project's actual
compiler, build graph or test loader rather than inferring isolation from a
test-name/file selector. It adds no command, setup, approval or execution gate.

## Establish the boundary

Use relevant manifests, runner/compiler configuration, maintained project guidance
and existing command evidence. Distinguish sources compiled/type-checked/loaded
from assertions selected for execution. For example, Maven's `-Dtest=OneTest`
can select one test to run while `testCompile` still compiles the module's other
tests. This example is not a rule for every Maven configuration or language.

Record the command, working directory, affected compilation/loading boundary,
supporting paths and uncertainties in existing readiness evidence or the plan's
Pre-flight section. Reuse supplied readiness evidence; standalone planning does
the same bounded inspection. Static inspection is not an observed successful
build or assertion run. Respect testing scope; do not run an existing suite in a
progression-only run merely to discover compilation scope.

Compare planned invocations with the runner, working directory and environment
setup observed during readiness. Record known permission conflicts in the plan's
Pre-flight section before test authoring. A difference alone requires review,
not a claim that permission was denied. A different wrapper or environment
prefix can change what the execution tool permits. Preserve required setup and selectors. Do not probe
permissions by executing commands during planning.

## Design feasible checkpoints

For each step, consider the checkout containing **all tests prepared for the
plan**, including carried tests on replan/amendment, and only production changes
available through that step. Follow references in the relevant boundary,
including unselected tests, shared fixtures and helpers. Check both symbol/API
availability and the behavior required by the selected assertions.

- Keep independently verifiable work separate when the configured toolchain
  supports the needed isolation. A runtime selector alone is not evidence of
  compilation/loading isolation. Use only supported, in-scope commands; do not
  introduce exclusions or change build configuration merely to hide blockers.
- Otherwise combine the minimum dependent work until the step's own assertions
  can run and pass. Reconcile Files, Tests, Verify, dependencies, scenario step
  references and AC traceability together. Do not merge unrelated work just
  because it is in the same repository; disclose an unavoidably large step in
  Risks rather than weakening its checkpoint.
- Keep required final checks. A production build, successful test compilation or
  qualified preparation `not-run` is not passing assertion evidence for a
  behavior step. Do not complete that step with a compile-only checkpoint.

When a consequential boundary or dependency remains unknown, disclose the exact
gap and return through the existing readiness/planning route before dependent
execution. Do not claim a checkpoint feasible based on an unsupported assumption.

## Preparation backstop

If preparation exposes a missed sequencing conflict, preserve partial files and
actual diagnostics. Name the affected command/run root, compilation/loading
boundary, missing symbols or behavior, and the step(s) supplying them. Under
Implement return `PREPARATION_PLAN_CONFLICT` through the existing parent-owned
recovery route; standalone returns the concrete correction to planning. Do not
rewrite the approved plan, remove later tests, use a scratch tree as evidence
for the recorded checkout, create unauthorized production stubs or begin Execute.
The existing missing-symbol policy still governs qualified `not-run` evidence;
it does not make an impossible step checkpoint acceptable.
