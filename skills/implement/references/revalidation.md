> For explicit repackaging/delivery after post-completion edits with unchanged branch/HEAD/base, follow [post-package recovery](post-package.md). It offers an assessed, explicit limited-assurance skip or this existing revalidation route. Do not apply the exception to ordinary implementation, mandatory checks or started delivery.

# Revalidate after separately completed base alignment

Use this route for an explicitly requested fresh run of a **completed, single-repository** implementation after alignment with its configured remote base. Stay in the same conversation. Keep the existing branch/worktree and previous artifact directory. Do not ask the user to invoke Implement again. This route performs no merge, rebase, reset, update to local main, commit, push or PR operation.

If alignment has not completed, explain the prerequisite and retain the existing separately authorized alignment procedure. An unknown remote observation is a blocker, not proof of alignment. Multi-repository runs retain the existing restart guidance. Running or partially executed delivery retains its recovery route; fully delivered runs may revalidate before separately approved PR updates.

## Prepare and ask

1. Resolve the previous run's exact saved state and checkout. If several nonterminal runs already use this checkout, identify them and ask which to resume; never pick the newest by timestamp or start another run. Keep using the selected explicit artifact root, including from another working directory.
2. Choose a distinct literal root `<source>/.claude/miw-sessions/<TICKET>-revalidate-<unique-name>`. Reuse this exact root when retrying preparation. Do not allocate a new worktree or delete/copy/overwrite the previous run. Run:

   ```sh
   node "<base>/scripts/revalidate.mjs" prepare --root "<new-root>" --previous-state "<previous-state>"
   ```

   The helper verifies completion, repository identity, branch, absence of an unfinished Git operation, fresh remote-base ancestry and competing managed runs. It saves the new session/journal and pending question before returning. Remote observation may fetch the exact commit object, without moving local main or remote-tracking refs.
3. Show `preview`: existing checkout, branch/HEAD, configured base and observed remote SHA, new artifact root, and clickable previous dashboard. Say that the existing implementation will be reassessed, the old evidence remains historical, and delivery needs fresh approval. The full preview must precede its short question.
4. Call `AskUserQuestion` using the saved `pending.question` and options **Start revalidation (Recommended)** / **Inspect changes** / **Stop here**, including in Autopilot. This question approves the exact existing-checkout scope as well as revalidation. Do not ask a duplicate fresh-run, archive/overwrite, worktree or autonomy question. Preserve saved autonomy. Silence leaves the journal pending.
5. Save the actual answer to a local JSON input, then run `revalidate.mjs answer --journal <returned-journal> --input <answer-file>`. Include `pending_id`, `preview_hash`, `answer: start|inspect|stop`, `source: user`, and `via: question|chat`. Never infer consent from a prior package/delivery approval, an agent or silence. Reuse a saved matching approval rather than asking again.

**Inspect changes:** after recording the answer, run `inspect --journal <returned-journal>`, explain its `changes_since_previous_run`, then return to the saved pending question. Inspection grants no startup consent. **Stop here:** record `stop` and finish without starting a workflow or mutating Git. All pre-state decisions remain in the journal; the new state's initial audit references its approval hash and previous run.

## Start and continue

Use the exact standalone `commands.start` from the helper in **its own Bash tool call**. Do not wrap it, use shell variables, batch other commands, redirect stdout or pipe through `head`/another filter. The PreToolUse hook binds the journal to the actual parent session/transcript/tool call. The helper rechecks checkout/base identity, prepares and applies a fresh approved keep-branch scope, records initialization intent, and starts once.

Perform the returned `next_action` immediately: emit its exact dashboard link in standalone assistant chat, then finish that response. Follow the existing startup response boundary; the Stop hook confirms actual assistant text and continues Context check without another user message. For this dedicated command, a matching journal/state can recover lost stdout; journal contents never prove chat delivery or confer approval.

Continue the ordinary Context check and stage contracts using the returned state/root. Reassess previous spec/plan/test artifacts for reuse through their normal acceptance procedures; carry-over implementation does not waive current validation, independent review, final sync or new packaging. The old run and approvals remain unchanged. Link the previous dashboard alongside the new one in progress/completion where helpful. Delivery/PR update requires its own existing authorization and exact-plan approval.

## Interruption and blockers

Use `inspect --journal <exact-journal>` first. A pending question stays pending; an approved journal continues with `commands.start`; a started journal identifies the new state for ordinary Resume. Retrying start returns the same run, including after state creation but before journal finalization. Do not rerun initialization directly or choose another root to bypass a blocker.

Changed checkout/base evidence before initialization requires rerunning prepare at the same root, showing the refreshed preview and obtaining fresh approval. If initialization intent/state already exists, inspect and reconcile that exact run instead. A leftover writer lock is a concrete interrupted-writer blocker; reconcile it under the existing lock rules, never delete it speculatively. A saved workflow technical pause/stop releases ordinary continuation enforcement; no successful-completion claim is permitted. Corrupt or ambiguous journals require explicit repair/selection, not broad directory discovery or reconstructed approvals.
