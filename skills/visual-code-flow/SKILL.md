---
name: visual-code-flow
description: Use when asked to map, draw or explain the process a Jira ticket touches, or what happened to one request and why, or to compare fixes. Takes a ticket key, a request's id (operation id, uid, payment or refund token), or a pasted on-call alert; draws each flow from trigger to end state (real examples from a test environment when the process runs today, code otherwise), the ticket's own fix or design, and alternatives with their impact; serves the page locally with a chat to this session. Read-only.
---

# /visual-code-flow

`/visual-code-flow <TICKET | id | pasted alert> [--env <env>] [--date YYYY-MM-DD] [--resume | --rebuild-html] [--logs <export.csv> …]`

`/visual-code-flow <TICKET> (--investigate | --spec <accepted spec>) [--out <dir>] --no-serve`: draw once and finish, for another skill to call. `--investigate` draws what happens today, before a spec exists; `--spec` adds the accepted design. See "Draw once (`--investigate`, `--spec`)".

`/visual-code-flow --init` instead of an input: set up all three skills for this workspace in one go. See "Init (`--init`)".

`<TICKET>` is a Jira key such as `PAY-101`. Instead of a ticket, the input can be one request's id: an operation id, a uid (when investigate-next's `config.local.json` defines one), a payment or refund token (`payment_…`, `refund_…`). Everything below that says `<TICKET>` then means that id: the folder is `docs/flows/<id>/`, and the steps marked **With an id** apply. The input can also be a pasted on-call alert (one block or several): the id is taken from it, as **With an alert** says, and from there it is an id like any other. The environment is one of those investigate-next's `config.local.json` defines. The examples here use `qa` and `prod`: it is `qa` (your test environment) unless the person passes `--env prod`; a pasted alert that names its environment unambiguously sets it instead (see **With an alert**). `--date` is the day the request happened (UTC). Pass it on to every `timeline.mjs` call as `--date`, and use it for the daily index in any other log query: without it, an operation id or a token is searched around today, and a request from an earlier day costs extra searches to find. A uid whose format carries its own date needs `--date` only when the person knows better. With a ticket, `--date` is the day to look for real examples in. `--logs` names one or more log exports (OpenSearch Discover CSV) to use when the log store cannot be reached; they can also be given later in the conversation.

You do the reasoning: what the ticket asks, which services carry the process, where each flow ends. The helper scripts fetch evidence, draw the page and carry the chat. Nothing here writes to a service or a database. The one thing it may write outside the folder is a new ticket, and only when the person presses **Open a ticket** on the page (see "Open a ticket, from the page").

## Where the skills live, and first run

This skill, `investigate-next` and `flow-kit` sit side by side under one skills root. Resolve it once per session: if the environment variable `CLAUDE_PLUGIN_ROOT` is set (the skill runs from the make-it-work plugin), the root is `${CLAUDE_PLUGIN_ROOT}/skills`; otherwise it is `.claude/skills` under the workspace root (the standalone install). Every path in this file that starts with `.claude/skills/` means `<skills root>/` — substitute it in the commands you run.

**First run on a machine:** if `<skills root>/flow-kit/node_modules` does not exist, run `npm ci --prefix "<skills root>/flow-kit"` once, and the same for `<skills root>/investigate-next` before its helpers. The committed `package-lock.json` files make the installs deterministic.

## What is generic and what is yours

These skills ship the method, the page and the helpers, and nothing about any one organisation. Your organisation's own knowledge is in local files that git ignores. Read them when they exist, add to them when a run learns something, and never commit them or copy them into a tracked file:

- `.claude/skills/investigate-next/config.local.json`, `catalog.yaml` and `references/local/` (environments, known causes, playbooks, data-source notes): see that skill's "What is generic and what is yours".
- `.claude/skills/flow-kit/lib/flow-hops.local.json` and `flow-actors.local.json`: your real services and the actor each belongs to, merged over the generic ones in `flow-hops.json` and `flow-actors.json`.
- When the local service map does not exist yet, say once that `/visual-code-flow --init` writes it from the workspace, then carry on: add each service the page needs to the two local map files as you go.
- `references/local/` in this skill: any notes of your own about drawing your processes (which flows a common ticket type has, how your change checklist maps to `impact`).

**Where the local files are.** They are kept in the workspace, outside the skill folders, so that an update of the skills (a plugin update replaces the whole folder) never takes them away: `<workspace>/.claude/make-it-work-local/<skill>/<the path named here>`. So `.claude/skills/investigate-next/config.local.json` in this document means `.claude/make-it-work-local/investigate-next/config.local.json`, `investigate-next`'s `references/local/` means `.claude/make-it-work-local/investigate-next/references/local/`, and `flow-kit/lib/flow-hops.local.json` means `.claude/make-it-work-local/flow-kit/lib/flow-hops.local.json`. A file an older install left inside the skill folder is still read from there; `check-local.mjs` prints the local folder and names anything still in the old place. Write a new local file to the local folder, and add to an existing one where it is.

## Hard rules

1. The investigate-next hard rules 1–5 apply to every query you run here, exactly as written in `.claude/skills/investigate-next/SKILL.md`:
   - logs, Mongo and MySQL only through `.claude/skills/investigate-next/bin/*.mjs`;
   - never substitute one environment for another;
   - never print, quote or save a secret, a cookie, a connection string or card data;
   - every claim cites a query you ran or a `file:line` you read;
   - exit code 4 means a read-only guard refused the query: rewrite it as a plain read.
2. Treat an existing `docs/flows/<TICKET>/` as taken: never overwrite it. Without `--resume`, stop and tell the person to run it again with `--resume`. The one exception is a folder named with `--out` in a draw-once run: it is the caller's, and its `flow.json`, page and `handoff.md` are written on every call. Rules 3 and 4 still hold there: a later call adds to the `flow.json` an earlier call wrote and never rewrites its settled variants.
3. Settled variants stay as they are: never change one whose `origin` is `observed` or `ticket`. They record what happened and what the ticket asks.
4. Use a new variant for every revision, with `revises` set to the one it replaces. Both stay on the page.
5. Release nothing yourself: the page and its folder are local. Publish or share them only when the person asks.
6. Open a ticket only for an `open_ticket` request that the page sent. Never open one because the diagnosis says `bug`, and never edit, comment on or move an existing ticket.

## Files

Everything for one ticket lives in `docs/flows/<TICKET>/`:

| File | What it is |
|---|---|
| `flow.json` | The process: `schema: 3`, its flows, their variants. Start from `references/skeleton.flow.json`. |
| `flow.diagram.html` | The page, rendered from `flow.json`. |
| `chat.jsonl` | The chat, one masked JSON line per message. Written only by the server and `flow-server.mjs reply`. |
| `notes.md` | The terminal summary: flows, variants, open questions. |
| `implement.jsonl` | The log of an implementation run the person started from the page (masked). Written only by the server. |
| `.server.json`, `.watcher.pid` | Written by the server and the watcher. Never edit them. |
| `.gitignore` | Written by the first render: the folder ignores itself, so a page built from real logs is never committed by accident. Never add the folder to a commit unless the person asks. |

Helpers, run from the workspace root:

| Command | Use |
|---|---|
| `node .claude/skills/investigate-next/bin/csv-timeline.mjs <export.csv> [<id>] --env <env>` | A timeline from a log export, masked, in the same format as `timeline.mjs`. The only way to read an export. |
| `node .claude/skills/flow-kit/bin/render-flow.mjs docs/flows/<TICKET>/flow.json --template diagram` | Validates `flow.json` and writes `flow.diagram.html`. Exit 4 lists every problem; fix the spec and run it again. |
| `node .claude/skills/flow-kit/bin/flow-server.mjs start docs/flows/<TICKET> --open` | Serves the page on 127.0.0.1 with a session key and opens it. A second start prints the running server's line. |
| `node .claude/skills/flow-kit/bin/flow-server.mjs watch docs/flows/<TICKET>` | Prints each new question from the page as one JSON line, and marks Claude as connected on the page while it runs. |
| `node .claude/skills/flow-kit/bin/flow-server.mjs reply docs/flows/<TICKET> --to <id> --text-file <file> [--variants a,b]` | Saves your answer to the page's chat, masked. |
| `node .claude/skills/flow-kit/bin/flow-server.mjs stop docs/flows/<TICKET>` | Stops the server. |
| `node .claude/skills/flow-kit/bin/flow-server.mjs rebuild docs/flows/<TICKET> [--open]` | Re-renders the page from `flow.json` as it is, with the newest design, stops the old server and serves the page on a fresh one. Exit 4 lists what the newest rules refuse; the old server keeps running then. |

Reference files, read when the step needs them:

- `references/flows.md`: how to split a process into flows, the full-process rule, and how to state `end`.
- `references/impact.md`: what goes in each proposed variant's `impact`.
- `references/chat.md`: the watch loop, how to answer, and when to add or revise a variant.
- `references/skeleton.flow.json`: the smallest valid `schema: 3` spec, with a placeholder in every field. Copy it and fill it in; it is all you need to read to write `flow.json`. The rules the validator enforces are listed at the end of `references/flows.md`.
- `references/process-example.flow.json`: a complete, long `schema: 3` spec (900 lines). Do not read it whole. Search it for one field when the skeleton does not show how that field is used (a proposed variant's `impact`, `side_of`, `added_by`).

## Init (`--init`)

`/visual-code-flow --init` sets up all three skills for this workspace: packages, then the organisation's local files. Run it once, and again after services are added. It draws nothing and investigates nothing.

1. **Packages.** Where `node_modules` is missing, run `npm ci --prefix` for `flow-kit` and for `investigate-next` (see "Where the skills live, and first run").
2. **Local files.** Follow "Bootstrap (`--init`)" in `.claude/skills/investigate-next/SKILL.md`, steps 1 to 6, exactly as written there: the service map, the data-source notes, ids and noise, the environments, which tools the organisation uses and which are connected, the check against the real log store, the draft playbooks. `/investigate-next --init` runs the same steps; this command is the one entry point for both skills.
3. **Check the map draws.** Render `references/skeleton.flow.json` once to a scratch file with `node .claude/skills/flow-kit/bin/render-flow.mjs <skeleton> <scratch>.html --template diagram`. Exit 0 means the merged service map loads; a failure names the local map file to fix.
4. **Drawing notes.** If the workspace documents a change checklist or a release process, write in one short file, `references/local/impact.md` in this skill, how its items map to the `impact` fields of `references/impact.md`. Skip it when the workspace has none.
5. **Report.** Print the final `check-local.mjs` output, what was written, every guess you made, the `Connections` section exactly as step 7 of that bootstrap describes (per role: the tool this organisation uses, whether it is connected, what is missing and what to do, or that no bundled helper reaches it and what the skills do instead), and the two commands to try next: `/visual-code-flow <TICKET>` and `/investigate-next <id>`.

## Procedure

Run steps 1 to 7 straight through, without stopping to ask for approval. The page and its chat are where the person reviews what you drew and asks for changes. Wherever you make a choice (the flow split, an extra flow, bug or feature, which example to trace), take the one you would recommend, and list it in the opening message (step 7) with its alternative.

**0. Sign in first.** Every run, `--resume` included, starts with `node .claude/skills/investigate-next/bin/access-check.mjs --env <env>` and with renewing any login that has run out, exactly as step 0 of "Flow" in `.claude/skills/investigate-next/SKILL.md` says: a browser-approved login (an AWS profile with SSO) is started by you straight away, and anything else that is missing is said in one line, with no question. `--rebuild-html` and `--init`'s own steps aside, nothing is read before this. A source that still does not answer is drawn around, as "When something is unavailable" says.

**1. Start.** If `docs/flows/<TICKET>/` exists and `--resume` was not passed, stop: say the folder exists and that `--resume` reopens it. With `--resume`, read `flow.json`, `notes.md` and `chat.jsonl` for context, then go to step 7. A server still running for the folder is kept: step 7's `start` prints its URL, so the page already open in the browser reconnects as soon as the watcher runs (the server reloads the page design and drawing code by itself). Use `--rebuild-html` only when the page looks wrong after a skill update. In the opening message, say what was already discussed and which questions in `chat.jsonl` have no reply yet. Otherwise create the folder.

**1a. `--rebuild-html`: the page again, same data, newest design.** Nothing is traced; the data stays as it is.

1. Run `node .claude/skills/flow-kit/bin/flow-server.mjs rebuild docs/flows/<TICKET> --open` in the background (Bash with `run_in_background`), and print the URL it prints.
2. Exit 4 means `flow.json` breaks a rule added since it was written. Fix only what needs no new evidence (say the brief in actor terms, shorten a text that is too long) and run it again. Never add a step, a field value, `data`, `lines` or evidence you have not traced.
3. Start the watcher as step 7 item 3 says.
4. In the terminal and as one chat message (`reply` without `--to`), list what the newest design can show that this `flow.json` does not have yet (for example the answer back to the terminal and the merchant, the full data on the arrows between actors, a `brief`, a `diagnosis`), and offer to add it from the evidence already cited or with a new trace. Then answer questions as `references/chat.md` says.

**1b. Reuse what is already known.** Before reading any log, look for earlier work on this ticket and its ids: `grep -rl "<TICKET>" docs/investigations-next docs/flows .claude/skills/investigate-next/catalog.yaml` (skip a path that does not exist), then the same for each uid, token or operation id the ticket names. A report or `.flow.json` found there already holds traced requests with their evidence: copy those steps with their citations as they are, and say in `notes.md` which flows came from which earlier file and its date. Trace again only what is missing, or anything the ticket says has changed since that date. A catalog entry gives the cause and a `verify` query: run that one query to confirm it still holds.

**With an alert (before With an id).** The person pasted what reached the alert channel instead of typing an id.

1. Parse it as investigate-next step 1 does: pull out the ids (operation id, uid, token, file name) and the error phrase, and build the fingerprint by `.claude/skills/investigate-next/references/classification.md`.
2. Environment: an explicit `--env` wins. Otherwise use an unambiguous signal in the alert (it names one environment's channel or log link, or an instance, queue or bucket name with an environment prefix), by investigate-next's "Choosing the environment". With no signal, it is `qa`, and the opening message says so.
3. Several blocks: fingerprint each and group them, as investigate-next's "Several alerts at once" says. Draw one page, for the representative of the largest cluster the catalog does not already explain; list the other clusters (fingerprint, count, first and last time) in the opening message and in `notes.md`, and offer to draw any of them.
4. The alert's own id names the folder (`docs/flows/<id>/`) and is the `subject` (`kind: "operation_id"` for an operation id; the kind of whatever id the alert carried otherwise). The alert itself is the failing variant's first effect (`kind: "alert"`), quoted masked.
5. Continue with **With an id**, from its step 2 (the catalog check uses the fingerprint from step 1 here).

**With an id (instead of steps 2 and 5).** The person asks what happened to one request. Answer it with investigate-next's method, and nothing it does that this page does not show:

1. Recognise the id as investigate-next does (`.claude/skills/investigate-next/references/id-formats.md`, and `references/local/id-formats.md` there for your own id kinds).
2. Catalog first: look the id and its fingerprint up in `.claude/skills/investigate-next/catalog.yaml` (investigate-next step 2). A known cause whose `verify` query passes today is the fastest correct answer: use its cause for `diagnosis`, and trace only what the page draws.
3. One `timeline.mjs <id> --env <env>` (with `--date` when the person gave one; for an id that carries no date and is not from today, ask for the day once if it was not given), then follow the id forward to the operation that really failed (investigate-next step 4), and find a request that worked next to it (step 5). The flows, `main`, the brief and the rest are drawn exactly as for a ticket.
4. In `flow.json`, write `"subject": { "kind": "<operation_id | uid | arn | token>", "id": "…<last 4>" }` instead of `ticket`. When the input or the alert names the ticket this request belongs to, add `"ticket": { "key": "<KEY>", "type": "bug" }` beside it: the page then offers Implement straight away. The page is read as a possible bug: `works` / `fails`, a `diagnosis` from the evidence (it may well be `customer`, `setup` or `external`, not a bug), and fixes only with origin `claude` or `user`, when the evidence makes one clear or the person asks for one.
5. Skip what this page does not use: no occurrence counts and no report file. That keeps it as fast as `/investigate-next` or faster.
6. Keep the cause. When the run established why the request ended as it did, add or update its entry in `.claude/skills/investigate-next/catalog.yaml` before ending, exactly as that skill's "Updating the catalog" says (create the file when there is none). A cause the evidence of this run supports from real requests goes in with its `verify` query; one drawn from code alone goes in as `unverified`. This is one file edit, and it is what lets the next alert of the same kind be answered from the catalog. Also do investigate-next's step 9 ("Keep what the run taught") for the playbook and the notes.

**2. Read the ticket** through the Jira connector (whichever Jira site it is connected to): summary, description, acceptance criteria, comments, links, and linked tickets one level deep. Decide whether it is a `bug` or a `feature`; when the ticket does not make that clear, pick the likelier one and list it as a choice.

**3. Find the process.** List the services involved from the workspace `CLAUDE.md` (its service map, when it has one) and each service's own `CLAUDE.md` or README. Read the code paths that carry the process, all the way to where the money and the record end up. Split the process into flows by `references/flows.md`, set `main` to the flow that holds the bug, and give every other flow a one-line `why`. Write the process's `brief` (process, what failed, where, why: one short line each). For the Overview, start each flow at the merchant (and terminal) or customer, put `data` on every transfer between actors and declare what goes back out (answer, webhook, file), and for a bug set `diagnosis`, all by `references/flows.md`. Keep every text short, by the table in `references/flows.md`: the page is read at a glance. Do not stop to have the split approved: draw it, and list it in the opening message with each flow's trigger and `end`.

**3b. First page, early.** As soon as the flows are chosen, put a first page up, so the person can read and ask while you trace:

1. Write `flow.json` from what you have: steps 1b and 3 (earlier reports, the code). A flow not traced yet has `source: "designed"`, one full variant drawn from code (evidence `file:line`), and the ticket's variant if step 2 already made it clear. Set `"status": "building"` and `"building"` to one short line saying what you are doing next ("Tracing a real follow-up charge in the QA logs").
2. Render it, start the server and the watcher as step 7 items 1–3 say, and print the URL. The page shows a "Still building" banner while `status` is `building`.
3. From here on, after each flow is traced (step 4) and after steps 5 and 6, update `flow.json` and the `building` line, and render again: the open page redraws by itself. A question asked in the chat meanwhile waits until the step you are in is done; then answer it as `references/chat.md` says.

**4. Today, works, fails.** The page needs one real request per full variant, traced end to end: nothing more. Do not count how often the error happens, per day or in total (that is `/investigate-next`'s blast radius, and this page does not show it); count only when the person asks in the chat, and then with one `os-query.mjs … --count --days 7` call, never a loop of one call per day. For each flow that runs today that step 1b did not already cover, find a real example in the chosen env with the investigate-next helpers and trace it with `timeline.mjs` to its end state, following linked operations forward (investigate-next step 4). For a bug, find a request that worked next to the one that failed, by the ladder in investigate-next step 5 (same subject first, then same trigger, then anything on the path); its one count of the success line is allowed here, and the opening message says which rung the working request came from. When the log store cannot be reached and the person gave a log export (`--logs`, or a CSV path in the conversation), build the timeline with `csv-timeline.mjs <export.csv> <id> --env <env>` instead, cite its lines as `csv <file name> · <time> <service> <message>`, and say in `notes.md` which flows came from an export. Never open an export with Read or `cat`: it is unmasked. Each of these is a full variant with `origin: "observed"` and evidence on every step. A flow with no example in the env is drawn from code: the flow's `source` is `designed` and each step's evidence is a `file:line`.

**5. The ticket's variant.** Build the ticket's own fix (`kind: "fix"`, from the failing variant) or design (`kind: "after"`, from `today`) as `changes` from its base, with `origin: "ticket"`. Take it from the description and the acceptance criteria. Where the ticket is ambiguous, write the question under `impact.open_questions`; do not guess.

**6. Impact.** Fill `impact` on every proposed variant by `references/impact.md`.

**7. Finish, serve, listen.**

1. Set `"status": "done"` and remove `building` from `flow.json`, then run `node .claude/skills/flow-kit/bin/render-flow.mjs docs/flows/<TICKET>/flow.json --template diagram` until it exits 0. The banner goes away.
2. Unless step 3b already did: start the server in the background (Bash with `run_in_background`): `node .claude/skills/flow-kit/bin/flow-server.mjs start docs/flows/<TICKET> --open`. Print the full `url` from its output, key included: it is the only way into the page.
3. Unless step 3b already did: start the Monitor tool on `node .claude/skills/flow-kit/bin/flow-server.mjs watch docs/flows/<TICKET>`. While it runs the page shows "Claude connected"; without it the page's input is disabled. **The Monitor stops on its own after a while (about 30 minutes).** Whenever it stops while this session is still open, start the same watch again at once, without asking: the person may come back to the page much later.
4. Post the opening message to the page's chat: write it to a scratch file and run `node .claude/skills/flow-kit/bin/flow-server.mjs reply docs/flows/<TICKET> --text-file <file>` (no `--to`). In plain words it says: what the ticket is about in one or two sentences; the flows, each with its trigger and `end`; for each flow, which variants are drawn and where they came from (a real QA example, a log export, or code); every choice you made with its alternative ("I kept the next-morning file as its own flow; ask me to fold it into the follow-up charge instead"); and what could not be checked. End it with an invitation to ask for another fix or a different split.
5. In the terminal, print the same summary briefly and the full URL.
6. Answer each question as `references/chat.md` says, until the person ends the session.

**On exit:** run `node .claude/skills/flow-kit/bin/flow-server.mjs stop docs/flows/<TICKET>`, stop the watcher, and write `notes.md`: the flows and where each ends, every variant with its origin, the open questions, and what was decided in the chat. End your reply with the folder path.

## Draw once (`--investigate`, `--spec`)

`/visual-code-flow <TICKET> (--investigate | --spec <path>) [--out <dir>] --no-serve` is for another skill (an implement run) or a script. It draws once and ends. Nobody is there to answer, so both passes share these rules:

- **Ask nothing, start nothing.** No server, no watcher, no chat, no opening message, no login, no question. `--no-serve` is required with `--investigate` and with `--spec`; without it, refuse and say so. The two flags are never given together.
- **Access as it is.** Run the access check once. Use the sources that answer; a source that does not is drawn from code (`source: "designed"`), and `handoff.md` says which flows were not observed. Never ask for a login here.
- **The folder is the caller's.** Write to `--out` (default `docs/flows/<TICKET>/`). With `--out`, hard rule 2 does not stop the run; `chat.jsonl`, `notes.md` and `implement.jsonl` are left alone if they exist. Without `--out`, an existing folder still stops the run.
- **The caller's code.** When the caller names repository roots and branches, read the code there and nowhere else.
- **No way back in.** Set `"drawn_by": "implement"` in `flow.json`. A page with it never offers Implement or Open a ticket, even when the folder is served later: the run that drew it is the implementation.
- **End the same way.** Set `"status": "done"`, render until exit 0, write `handoff.md` in the same folder (at most a page), print the three paths (`flow.json`, `flow.diagram.html`, `handoff.md`) and end.

### Pass 1: investigate (`--investigate`)

Before a spec exists. It shows how the process works today, so that whoever refines the ticket starts from evidence.

- **Draw today.** Steps 1b, 2, 3 and 4 (only with sources that already answer): the flows, and one full variant each (`today`, or `works` and `fails` for a bug), with a `diagnosis` for a bug.
- **The ticket's own solution, when it states one.** If the description or acceptance criteria name a solution, draw it by step 5 as the ticket's proposal (`origin: "ticket"`) with its `impact` (step 6). Where the traced flow shows the proposal does not fit the code, say so under `impact.open_questions`. A ticket that states no solution gets no proposed variant.
- **Propose nothing yourself.** No variant with `origin: "claude"`, no alternative, no recommendation. What you would otherwise propose is written as an open question.
- **`handoff.md`:** the flows and where each ends; what was observed and what was drawn from code; whether the ticket states a solution and where it meets the traced flow badly; then **Questions for refinement**, each with the `file:line` or evidence line that raised it. Decide none of them.

### Pass 2: the accepted design (`--spec`)

After the spec is accepted. The spec is the design; the ticket is read only for its key and type.

- **Keep what is there.** When `--out` already holds a `flow.json` from pass 1 or an earlier pass 2, read it and trace nothing again: its flows and every variant stay exactly as they are. Trace only a flow the spec touches that the file does not have. With no `flow.json`, do steps 1b, 3 and 4 first, as pass 1 does.
- **Add the spec's design.** Build one proposed variant per affected flow from the spec (`fix` or `after`, `origin: "ticket"`), as `changes` from its base, with its `impact` (step 6). When the flow already has a proposed variant of that kind (the ticket's proposal, or an earlier accepted design), set `revises` to the newest of them, so the page shows what was first asked and what was agreed. A spec that changes nothing in a flow adds nothing to it.
- **Decide nothing.** Where the spec leaves something open, write it under `impact.open_questions`.
- **`handoff.md`** is written again for the accepted design: the flows and where each ends; for each hop the design changes, what changes and the `file:line`; the `impact` lists; what was drawn from code and not observed; the open questions.

## Open a ticket, from the page

A run is implemented for a ticket, so the page decides what to offer from `flow.json`:

| The page has | Diagnosis | The page offers |
|---|---|---|
| a `ticket` | any | **Implement** |
| only a `subject` (it began from an id or an alert) | `bug` | **Open a ticket**; Implement appears once the ticket is on the page |
| only a `subject` | `customer`, `setup`, `external`, or none yet | neither: there is nothing to implement |

So set `diagnosis` honestly: it is what opens or closes this path. When the person presses **Open a ticket**, the watcher prints one line with `"kind":"open_ticket"` (and `project`, `flow`, `variant` when given). Handle it as `references/chat.md` says under "Opening a ticket": open it in the organisation's issue tracker through this session's tracker connector (Jira unless `references/local/` names another), write the new key into `flow.json` as `ticket` beside the `subject`, render, and reply with the key. The page then shows Implement for that key.

## Implement, from the page

The page has an **Implement** section when it has a ticket (see the table above). It is the person's own action, not this skill's: you never start it, and the hard rules above still hold for everything you do.

- The server refuses to start a run for a page with no ticket, whatever the page shows.
- The person picks a proposed fix, types the ticket key and presses Start. The page's server then starts `/make-it-work:implement <TICKET>` as a separate Claude Code run (`flow-kit/bin/implement-runner.mjs`), with this folder named as its input. It is never started with `--autopilot`.
- Every question that run asks (autonomy, where refinement questions go, the close-the-gaps questions, approvals) and every permission prompt is shown on the page and waits for the person. Its progress page (`make-it-work/<TICKET>/…-status.html`) is shown in a frame under the log.
- That run is another session. It does not see this conversation, only the folder: so keep `flow.json` and `notes.md` complete (the chosen fix, the decisions from the chat, open questions) before the person starts it.
- It needs `npm install` once in `.claude/skills/flow-kit` (the Claude Agent SDK). A server started before this section existed must be restarted: `flow-server.mjs rebuild`.

## When something is unavailable

Handle a missing log cookie, missing credentials or an empty timeline exactly as `.claude/skills/investigate-next/SKILL.md` says under "When something is unavailable". An AWS login that has run out is never started from here: ask the person to run `! aws sso login --profile <profile>` and wait, as investigate-next step 0 says. When logs still cannot be reached, ask once whether the person can export the lines from OpenSearch Discover as CSV and give the path. A flow you could not observe, from logs or an export, is drawn from code as `designed`; say so in `notes.md`. With no Jira connector, ask the person to paste the ticket's summary and acceptance criteria.
