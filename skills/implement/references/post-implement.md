# User-owned post-implement skill

New runs with `post_implement_version: 1` settle this checkpoint after successful
completion and evidence/cost finalization, before ticket completion publication,
the delivery offer or shared Epic completion handoff. Never run it for a pause,
stop, exhausted loop, delivery-only exception or historical completed run without
the marker. Run once for the entire implementation, not once per repository.

Use `<base>/scripts/post-implement.mjs` with `--root <artifact-root>` and
`--state <state-path>`. Commands taking input use `--input <JSON-file>`; resolve
input artifact paths with the ordinary artifact resolver. `inspect` returns the
saved outcome. Never hand-edit the journal or implementation state.

1. Inspect. A settled outcome is reused without rediscovery or invocation.
2. If pending, resolve the exact **`miw-post-implement`** name from the session's
   ordinary available skills. Personal/project resolution belongs to the host;
   do not scan every repository, choose a namespaced lookalike, generate a skill,
   or read a hidden/disabled skill's body to bypass restrictions.
3. If absent, call `skip` with `{"status":"absent"}`. This is a normal silent
   no-op: no warning, install suggestion, question or user-facing failure.
   Continue the normal completion/delivery flow. If known disabled, use
   `{"status":"disabled","reason":"<actual restriction>"}` and briefly
   disclose the restriction. Do not treat unavailable discovery as proven absence;
   disclose a discovery blocker rather than inventing a successful lookup.
4. If available and callable, call `start` with
   `{"identity":"<host-resolved skill name/location>"}`. Only `invoke: true`
   authorizes the next invocation. Invoke the exact `miw-post-implement` using
   the host Skill tool, passing `next_action.args` as its `args` string. The
   returned JSON context includes ticket, affected repositories,
   run directory/state, and the existing final package and verification summary.
   Retain the returned actual paths and recorded summary without strengthening
   verification claims. Keep ordinary
   tool permissions, user questions, and approvals. This checkpoint grants no
   additional commit, push, tracker or messaging permission.
5. After return, call `finish` with
   `{"attempt":"<returned attempt>","status":"succeeded"}` or `failed`,
   `denied`, `interrupted` plus an actual single-line `reason`. A denied invocation
   is never replaced by following its instructions inline. Always finish even if
   the skill failed after editing files. The helper checks all affected repos and
   the existing final package; it does not run tests or rebuild the package.

`started` means potentially executed: reconcile a live invocation or genuine skill
input/permission wait. Do not invoke again after interruption. If the outcome is
uncertain, finish as `interrupted` and report that uncertainty. Only an explicit
user retry uses `retry` with `identity`, `source: "user"`, `via: "chat"|"question"`;
first reconcile any live attempt and finish it. Do not retry on refresh, delivery,
a status question, ordinary Resume or a failed checkpoint/dashboard write.

Implementation remains Complete. Show actual invocation outcome separately in
the dashboard/chat; absent skips remain internal. Post-implement duration is
separate from frozen implementation timing. Do not recapture the transcript ZIP,
recalculate cost, repeat implementation approval or republish historical evidence.

If freshness is `stale` or `unknown`, explicitly disclose that delivery is blocked
and the original package/review/approval describe the earlier snapshot. Do not
offer delivery, call the successful Epic handoff, strengthen assurance claims,
rebuild the package or start automatic revalidation. Continue only through the
existing recovery/revalidation routes when the user requests them. A failed skill
with a current package can still proceed to the normal delivery offer.
