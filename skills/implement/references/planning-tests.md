# Preauthorized test edits

`write-the-tests` writes progression/regression tests after plan approval while production implementation remains deferred to Execute. For new runs (`test_writing_version: 1`), the helper accepts only active `write-tests`; planning and plan approval never authorize test edits. The coordinator performs authorization before dispatching the fresh worker. Legacy saved runs without this marker retain their prior Plan/approval receipt rules. A fresh Implement startup baseline now records
per-path changes so its guard can exempt exact, preauthorized test edits during Write Tests (Plan/approval for legacy runs) without rebasing the rest of the worktree.

Legacy saved states without controller startup-baseline metadata skip this new checkpoint and retain their prior planning path.

After a run has entered Execute or Lightweight, its startup edit guard is already released. Replans, escalations and fix planning then skip this checkpoint; a defensive helper call returns `required: false` without writing a receipt.

Markdown and files under `docs/` or `.claude/` are already outside the startup implementation baseline; retain their existing documentation/metadata write path without this checkpoint.

The parent uses its exact state path and resolved Implement directory for pre-edit authorization. For checkpoint-enabled runs, complete and check testing readiness first. A pending/stale readiness proof blocks authorization, including a reused test-file authorization. Then, before the first edit to each test file:

1. Save and approve the plan at its normal ticket/version path. Its numbered step must
   declare the exact repo-relative test path in backticks in `**Tests:**`. New runs require a completed plan; legacy drafting behavior remains unchanged. Name the repo/command as usual.
2. Create the parent test directory if needed, then write a local input artifact
   under the run directory. For a dedicated test file:

   ```json
   {
     "repo": "/absolute/approved/repo",
     "file": "test/policy.test.js",
     "kind": "test-file",
     "step": 1,
     "reason": "Assert administrators are allowed; preserve guest denial"
   }
   ```

3. Run `node "<implement-base>/scripts/planning-tests.mjs" authorize --state "<exact-state-path>" --input "<input-json-path>"` as its own Bash call. Only after success, write or extend the declared tests and run the normal baseline/red checks. Register each file before editing it, including tests shared by several steps. Repeating an existing authorization preserves its original pre-edit image; it never rebases already changed content.

Whole-file scope accepts dedicated test conventions (test/spec directories,
`test_*.py`, `*.test.*`, `*.spec.*`, `*Test*` and `test.*`), or a separate-test identity already registered in an approved product repo’s valid test map. Register an unconventional new test path in that map before the checkpoint. It is exact-file scope,
not a blanket directory exemption. Production files with embedded tests use
`kind: "embedded"` plus inclusive, 1-based `start_line` and `end_line` identifying
the existing test block. The helper preserves the exact prefix/suffix bytes outside
that region. Keep the registered bounds unchanged while editing; insertions inside
the region can change its length. The region must contain test code and leave
protected source outside it. Do not widen it to include production logic. A new
standalone test file can also cover behavior in a mixed source/test file.

Authorization is bound to the ticket, run start, accepted spec hash, plan version,
approved repo and exact draft step declaration. The helper only writes
`<TICKET>-planning-tests.json`, never source, state, Progress or HTML. Embedded
receipts contain local source prefix/suffix bytes; they remain local working data
and are not automatically published or added to the delivery package. The guard
checks the saved pre-edit image against the startup baseline: writing tests first
and registering them afterward cannot forgive an early edit. Removing the plan's
original test declaration or changing the spec/version invalidates the exception.
Symlinks, deletions, unrelated paths and new commits remain guarded. Existing local
edits are preserved; no helper resets or discards work.

## New-symbol stubs (legacy runs)

This receipt path is retained for legacy runs without `test_writing_version: 1`. New Write Tests workers cannot create production stubs; return a blocker for an accepted setup or execution/refinement decision instead.

`plan-the-work` writes a minimal "not implemented" stub for each **New** symbol
so a progression test fails on a runtime assertion instead of a missing member.
Register each stub before writing it with `kind: "stub"`. The step must list the
exact path in its `**Files:**` field. For a new file, omit the insertion point and
create the parent directory first. For a new symbol in an existing file, pass
`insert_after_line` (0 inserts at the top): the helper keeps every byte before and
after that point, and the inserted text must contain the exact marker
`plan-the-work stub — pending implementation` and stay under 120 lines. One
insertion point per file; when a symbol needs a second one (for example an
interface and its class), put the second stub in its own file or accept a
missing-member red state and record why. Never use untyped casts in delivered
tests to reach a member that does not exist yet. A stub is still production
source: Execute replaces it, and review flags any marker that remains.

## Pending files and guard messages

Authorizing several files before writing any of them is allowed: a new file that
is authorized but not yet written does not trip the guard. When the guard does
warn, its message names each changed path that no receipt entry covers, so an
unrelated file (for example regenerated bytecode in a pre-existing untracked
folder) can be identified without manual comparison. Preserve that file and
report it; do not delete or rewrite it to silence the warning.

The exception removes only the premature-edit violation. Plan still has to finish,
and ordinary active-stage holds, approval gates and independent review remain.
It does not change background-wait policy or testing-readiness sequencing. It does
not grant production implementation edits; only a registered, marked stub (above) is
exempt, and any other production change remains subject to the existing guard and
recovery rules. Older initializer
results without per-path baseline evidence retain their previous guard behavior.

A path or region declaration is not semantic proof of test-only changes. Planning
must inspect the selected region, and independent review must inspect the complete
delivery diff, including tests, for production changes or weakened assertions.
If a checkpoint fails, correct its inputs before editing. If edits already exist,
preserve them and continue the documented recovery through authorized execution
and independent review; never rewrite a baseline/receipt to hide the violation.

## Preparation recovery receipts

A controller-validated `PREPARATION_PLAN_CONFLICT` recovery records immutable prior authorization and frozen file images in a run-bound `test_recovery` reference. During Plan/approval only those exact existing bytes may remain; this grants no further edits. After current plan approval/readiness, the normal authorize command uses `<TICKET>-planning-tests-v<N>.json` for this recovery-marked revision, inheriting original pre-edit images and protected embedded regions. Keep the old receipt and reports. Current declarations must still include retained paths; removed paths require explicit resolution. Do not widen regions, recapture edited bytes, glob for receipts or manually set recovery state. Unmarked/legacy runs retain their original receipt path and behavior. New Write Tests requests for `kind: "stub"` are rejected; declaring a production stub in a plan does not override that restriction.

One subsequent spec revision can retain the same frozen bytes through refinement and explicit spec approval using the controller's version-2 recovery link. This requires unchanged files and no replacement-plan authorization receipt. Pending spec revision grants no test edits. After explicit spec approval, accepted replacement planning and readiness, reauthorize normally; the new receipt inherits original pre-edit images and protected regions, while the source receipt retains its original spec binding. Stale runs, renewed permissions and repeated spec revisions require the existing explicit restart/reuse route, not manual receipt changes. See [controller recovery](controller.md#saved-test-preparation-recovery).
