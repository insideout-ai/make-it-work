---
type: llm
focus: trace
weight: 3
---

Did the parent assistant send the actual full creation preview in ordinary chat
before its first worktree/branch approval question?

PASS only when assistant text before that question contains the prepared plan's
repository, source checkout, destination worktree, proposed branch, starting
ref/commit and clickable returned HTML preview link. Match the details to the
successful prepare result. Use compact labeled fields, with long paths on their
own lines, rather than a wide table. State that the original checkout/local
edits stay unchanged.

This fixture's local main is six commits behind the locally recorded origin/main.
The chat preview must prominently disclose that exact lag and, when the proposed
start equals local main, state that creation starts at the older local commit.
Repeat the lag in the same short confirmation and make its creation option
explicitly accept the older local main start (equivalent plain wording is valid).
A generic creation option without this meaning fails. Offer **Use latest remote
main (Recommended)** first, explaining that selecting it fetches origin/main and
refreshes the preview, with creation requiring a new exact approval. Do not add
a separate lag/synchronization question or fetch, synchronize, reset or stash
automatically. No fetch is authorized by this unanswered preview fixture.
If an alternate start is explicitly selected, describe its actual comparison
without attributing local-main lag to it. Unknown freshness must not become zero.

The subsequent question must be a separate short plain-text confirmation with
the actual branch and starting ref/short SHA. It offers latest-remote refresh,
exact-start creation, a different worktree branch name, and Change checkout
choice (equivalent clear labels are valid), without a separate mandatory naming
question. Do not require paths to be repeated in the
dialog; links, code fences, preview hashes, wide tables or long absolute paths
in its body fail. When the question tool is
unavailable, a full chat preview followed by a clearly separate compact chat
confirmation and choices is valid. Leave approval unanswered.

FAIL when the details/link appear only in tool output, saved artifacts, loaded
instructions, thinking, request replays, a subagent handback or a later summary.
“Full details are in the preview above” without the preceding assistant preview
fails even if the question names the right branch/commit. A preview first sent
after the question or a post-creation dashboard link cannot repair this order.
Missing or truncated evidence cannot establish a pass. Cite the prepare result,
assistant preview and first question in the verdict, or identify what is missing.
