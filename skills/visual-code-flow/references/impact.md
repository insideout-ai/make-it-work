# Impact: what each proposed variant would touch

Every proposed variant (`fix`, `after`, `alternative`) carries an `impact` object with these seven lists. Each list is strings; write `[]` when there is nothing, never leave a key out. The page shows the non-empty lists as the variant's impact card, so people can weigh one fix against another without reading code.

Build it by answering each row from code you read. When the workspace `CLAUDE.md` has its own checklist for a change that spans services (where config goes, where migrations go, which shared packages exist), follow it:

| Key | What goes in it | How to find it |
|---|---|---|
| `services` | Every repo whose code changes. | The hops in the variant's `changes`, plus any repo whose shared code they call. |
| `files` | `repo/path` of each file that changes, with `:line` when one function is the change. | Read the function you would change; list its file. Add the test file next to it. |
| `config` | Config keys added or changed, and where each has to be delivered (the service's config file, a separate configuration repo, a parameter store). | Any config key the change reads. A key added to a local or dev config must also reach every other environment's. |
| `db` | Migrations and where they live, per environment. | Any new column, table, index or seed row, in any database the change touches. |
| `flows_affected` | Ids of other flows in this process, or other processes, that run through the changed code. | Callers of the changed function: every one that can reach it is a flow this variant affects. |
| `risks` | What could go wrong for someone using it: a behaviour other callers relied on, a new external call per request, a performance cost, a change to a shared internal package that every service must pick up. | Callers of the changed code, and the tests that pin today's behaviour. |
| `open_questions` | What the ticket or the code does not answer and only a person can. | Ambiguities in the acceptance criteria; anything you assumed. |

Rules:

- Two variants that change different hops have different impact cards. If two cards read the same, check that the variants really differ.
- A risk is stated for a person, not for code: "a merchant's refund could be refused twice" rather than "throws in RefundService".
- Never guess a config key, a table or a file. If you could not find it, it goes under `open_questions`.
