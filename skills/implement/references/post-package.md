# Post-package edits: assess, revalidate or explicitly accept limited assurance

Use this route only for an explicit request to repackage/deliver changed files after a package-enabled run is Complete. Keep the original run and package unchanged. Source editing requires the user's existing task authorization; inspection and assessment here never execute validation commands or modify product files. This route is single-repo, unchanged branch/HEAD/base and unstarted delivery only. Other cases retain their existing recovery. It does not authorize a branch update, rename, commit, push or PR.

## Prepare the exact comparison

Resolve the **original** completed state's exact path and current checkout. Choose one distinct ignored root `<source>/.claude/miw-sessions/<TICKET>-revalidate-<unique-name>`; reuse it on retry. Run:

```sh
node "<base>/scripts/revalidate.mjs" prepare --root "<new-root>" --previous-state "<original-state>" --intent post-package
```

Use all returned paths and hashes. The helper verifies original package/evidence integrity, reconstructs its reviewed result, and compares against the complete current candidate, including untracked files. It performs no tests. `unchanged: true` means use the old package only if its ordinary current-package check passes. A missing/corrupt baseline or unsupported scope requires ordinary revalidation; never suppress the diagnostic or hand-write an exception.

Show the previous package/dashboard, changed paths and **complete delta** from `delta_file` (read in bounded chunks), plus uncertainties. Binary/mode/symlink changes must be named even when no readable textual hunk exists. Old HEAD, file names and small line counts are not the delta or proof of harmlessness. Never omit a path to obtain a Low assessment.

## Assess without running checks

Inspect the exact delta, relevant surrounding behavior/callers/dependencies, test discovery, project instructions and already recorded command results. Reuse assess-change's evidence principles, but this is a dedicated delta assessment: the ordinary informational assessment does not acquire new policy authority. Do not launch tests, compilers, analyzers, builds or independent reviewers during this inspection. Numerical complexity metrics are optional; missing semantic evidence means Unknown, not Low.

Save a local JSON input with:

- `preview_hash`: returned exact hash;
- `risk`: `Low|Medium|High|Unknown`, `completeness`: `complete|partial|unavailable`, `behavior_unchanged`: boolean, and evidence-backed `rationale`;
- `paths`: one `{file, status: assessed|unsupported, evidence}` for **every** delta path;
- `dependencies`: inspected impact on callers, dependencies and test discovery;
- `verification`: what actually ran on these edits, or that nothing ran; old passes remain historical;
- `limitations`: string array, `known_failures`: string array of unresolved new failures;
- `project_requirements`: `{skip_permitted: boolean, evidence: string}`. Mandatory project checks or higher-priority instructions cannot be waived through this feature.

Use complete impact evidence for a known rating. An unresolved path, behavioral impact or unavailable assessment requires `risk: Unknown` with truthful limitations. Imports, formatting and test renames can affect behavior. Low with evidence supporting unchanged behavior recommends skipping; Medium/High/Unknown recommend revalidation. Known new failures are resolved through existing repair/unrelated-failure policy, never dismissed with a skip.

```sh
node "<base>/scripts/revalidate.mjs" assess --journal "<returned-journal>" --input "<assessment-json>"
```

## Ask and record the real decision

Show risk, rationale, qualifications, checks actually observed, the recommendation, and **Limited assurance — post-review edits not revalidated or independently reviewed**. Explain that earlier test/coverage/review/acceptance results cover only the old package. Present the returned `pending.question`/options through `AskUserQuestion`, preserving labels and recommendation. This is mandatory in **every** autonomy mode. Skip is offered at Low/Medium/High when impact is assessed and no project rule/new failure blocks it; Unknown cannot skip. Never infer consent from an agent, silence, previous approval or an Autopilot policy.

Save `{pending_id, preview_hash, assessment_hash, answer: start|skip|stop, source: user, via: question|chat}` with the actual returned identifiers, then run:

```sh
node "<base>/scripts/revalidate.mjs" answer --journal "<returned-journal>" --input "<actual-answer-json>"
```

- **Revalidate (`start`)**: inspect the saved journal and follow the existing revalidation reference's exact standalone start command/runtime/dashboard presentation, preserving ordinary Context check and subsequent validation/review contracts. Do not ask for another Implement invocation or duplicate scope approval. This is not a targeted/shortened stage route.
- **Stop**: preserve the original run and local files; no exception or delivery.
- **Skip**: do not run validation or independent review. Continue below. No implementation stage is being completed by this choice.

Any source/evidence change makes earlier assessment/consent stale. Prepare again at the same root, reassess and ask using fresh identifiers. Use `inspect --journal <exact-journal>` on interruption; a saved pending question remains pending. Do not delete locks, start duplicate runs or change an already executed delivery plan.

## Build and explicitly approve the exception package

Allocate a local draft JSON in the returned recovery artifact directory, using the normal artifact resolver/Write tools. Its three fields are `commit_message`, `pr_title`, `pr_description`; all text must describe the actual current candidate and retain historical qualifications. Do not say old tests verify these edits. Use literal-safe data writing, not shell-interpolated prose.

```sh
node "<base>/scripts/final-package.mjs" exception --journal "<returned-journal>" --draft "<local-draft-json>"
```

This creates a separate versioned package and a **delivery-only** record/dashboard, not a newly completed implementation. It carries the current full candidate, exact delta, risk, explicit waiver and original provenance. Tests and independent review are waived/unverified, never pass/clean. Read the entire returned package. Show its exact hash, changes, limitations and full commit/PR text. Ask **Approve this limited-assurance package** / **Stop**, including in Interactive and Autopilot. Approval of skipping was not package approval.

Only after explicit approval of this exact hash:

```sh
node "<base>/scripts/final-package.mjs" approve --root "<recovery-root>" --state "<returned-delivery-only-state>" --hash "<shown-hash>"
node "<base>/scripts/final-package.mjs" check --root "<recovery-root>" --state "<returned-delivery-only-state>" --require-approval
```

Then follow Deliver inline with this **new** root/state. Prepare/show the complete delivery plan and obtain separate exact-plan approval before commit/push/PR. Deliver the full approved candidate; selected-file scope changes require ordinary revalidation. Skipping does not waive artifact privacy, source/index/branch checks, mandatory permissions or delivery approval. Never invoke ordinary completion, final-sync, ticket publication or feedback collection as if this delivery-only record were a new successful implementation.

Original artifacts remain in place. If further edits invalidate this unstarted exception, reuse its journal with the original previous state and refresh assessment/consent/package approval. Started/partial delivery keeps its existing recovery; never rebuild it to migrate contracts. Older runtimes cannot deliver these new exception packages/plans; resume with a supporting runtime or use ordinary revalidation.
