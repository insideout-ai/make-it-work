---
name: investigate-next
description: Use when asked what happened to a payment, refund, message or file in a test or production environment, or to triage an on-call alert. Takes a pasted alert, an operation id, a payment or refund token, a device or network uid, a file name or any text, and returns a verdict with cited evidence from logs, Mongo, MySQL and Datadog. Read-only.
---

# /investigate-next

`/investigate-next <input> [--env <env>]`

`/investigate-next --init` instead of an input: write the first version of your organisation's local files from the workspace. See "Bootstrap (`--init`)". `/visual-code-flow --init` runs the same steps and also sets up the page; prefer it when both skills are installed.

`<input>` is whatever the person has: one or more pasted alert blocks, an operation id, a payment or refund token, a uid (when `config.local.json` defines one), a file name, or any other text that the logs carry.

`<env>` is one of the environments `config.local.json` defines; the examples here use `qa` and `prod`.

You do the reasoning. The helper scripts do the fetching. Everything is read-only.

## Where the skills live, and first run

This skill, `visual-code-flow` and `flow-kit` sit side by side under one skills root. Resolve it once per session: if the environment variable `CLAUDE_PLUGIN_ROOT` is set (the skill runs from the make-it-work plugin), the root is `${CLAUDE_PLUGIN_ROOT}/skills`; otherwise it is `.claude/skills` under the workspace root (the standalone install). Every path in this file that starts with `.claude/skills/` means `<skills root>/` — substitute it in the commands you run.

**First run on a machine:** if `<skills root>/investigate-next/node_modules` does not exist, run `npm ci --prefix "<skills root>/investigate-next"` once before any helper. The committed `package-lock.json` makes the install deterministic.

## What is generic and what is yours

This skill ships the method and the read-only helpers. It ships nothing about any one organisation. Everything specific to yours lives in local files that git ignores, and you read them whenever they exist:

| Local file | What it holds |
|---|---|
| `config.local.json` | The environments: log store host, how to sign in, index prefix, MySQL and Mongo, Keychain item names. Optional: `ids.uid` (a fixed-width digit id your systems use), `timeline.noise` (log lines to hide), `timeline.gatewayResponseMarker`, `sql.blockedTables`. Copy `config.local.example.json` to start. |
| `catalog.yaml` | The known causes, one entry per investigation. `catalog.example.yaml` shows the shape. A missing file is an empty catalog. |
| `references/local/` | Your own notes: `playbooks/*.md` (one per flow), `data-sources.md` (indices, labels and their repos, collections, tables, metrics), `id-formats.md`. |

Rules for these files:

- At the start of a run, list `references/local/` and read what the step needs. Where a local note and a generic reference disagree, the local note wins.
- Never commit them, copy them into a tracked file, or quote them in anything that leaves the machine. Hosts, table names, service names, incidents and ticket keys belong only there.
- When a run teaches something worth keeping (a new label, a table's indexed column, a log quirk), write it to `references/local/`, never to a tracked reference.
- With no `config.local.json`, no source can be reached: say so, offer `/visual-code-flow --init` (or point the person to "First-time setup on a machine"), and stop.
- **Where they are.** They are kept in the workspace, outside the skill folders, so that an update of the skills (a plugin update replaces the whole folder) never takes them away: `<workspace>/.claude/make-it-work-local/<skill>/<the path named here>`. So `.claude/skills/investigate-next/config.local.json` in this document means `.claude/make-it-work-local/investigate-next/config.local.json`, `investigate-next`'s `references/local/` means `.claude/make-it-work-local/investigate-next/references/local/`, and `flow-kit/lib/flow-hops.local.json` means `.claude/make-it-work-local/flow-kit/lib/flow-hops.local.json`. A file an older install left inside the skill folder is still read from there; `check-local.mjs` prints the local folder and names anything still in the old place. Write a new local file to the local folder, and add to an existing one where it is.
- When `references/local/` is empty or missing, say once at the start that the run has no local knowledge and will be slower and less sure, and that `/visual-code-flow --init` fills it in. Then carry on.

## Hard rules

1. Logs, Mongo and MySQL are reached only through the scripts in `bin/`. Never through an MCP server, `curl`, `mongosh` or an ad-hoc script. If the permission check blocks a helper, print the allow rule `Bash(node .claude/skills/investigate-next/bin/*.mjs *)` and stop; do not try another path.
2. Never substitute one environment for another. A source that is missing for the chosen env is reported as missing.
3. Never print, quote or save a secret, a cookie, a connection string or card data. The helpers mask their output; do not undo that by reading raw sources another way. A log export (CSV) is a raw source: read it only through `csv-timeline.mjs`, never with Read, `cat`, `head` or a script of your own.
4. Every evidence line in the report cites a real query you ran or a `file:line` you read. No evidence, no claim.
5. Exit code 4 from a helper means a read-only guard refused the query. Rewrite the query as a plain read; never look for a way around the guard.

## Helpers

Run them from the workspace root. Every one that reads a source takes `--env`.

| Script | Use |
|---|---|
| `node .claude/skills/investigate-next/bin/access-check.mjs` | Which sources answer right now, per env. Add `--env qa` for one env. |
| `node .claude/skills/investigate-next/bin/timeline.mjs <id> --env <env>` | One cross-service timeline for an id. Optional `--date YYYY-MM-DD`, `--span 1`, `--param-chars 300`. Lines that match `timeline.noise` in `config.local.json` are left out of the printout (the header's `hidden:` line counts them; an error or a warning is never hidden); `--all-lines` prints them too. |
| `node .claude/skills/investigate-next/bin/message-lines.mjs <raw.json> --message '<start of the log message>'` | The full, masked structure of one logged message (a request body, a parsed network message, a webhook), one line per field, as flow-page `lines`. `<raw.json>` is the file a timeline's `raw:` line names. Optional `--label <service>`, `--at HH:MM:SS.mmm`, `--max 400`. Reads only that file. |
| `node .claude/skills/investigate-next/bin/check-local.mjs` | The state of your local files: each one `ok`, `todo` or `problem`, and why. Reads no source. |
| `node .claude/skills/investigate-next/bin/csv-timeline.mjs <export.csv> [<id>] --env <env>` | The same timeline, built from a log export (an OpenSearch Discover CSV) when the log store cannot be reached. Masks every row; refuses an export whose `_index` is from another env. Optional `--param-chars 300`, `--all-lines`. Reads only that file. |
| `node .claude/skills/investigate-next/bin/os-query.mjs <index> '<dsl>' --env <env>` | One OpenSearch query. Optional `--count` (add `--days 7` to count each of the 7 days ending on the index's date in one call, all days at once), or `--all` (every hit by `timestamp`, cap 5000; only for indices that have a numeric `timestamp` field). `<date>` in the index becomes today (UTC). |
| `node .claude/skills/investigate-next/bin/mongo-query.mjs <collection> '<filter>' --env <env>` | Mongo find. Optional `--sort`, `--limit`, `--project`, `--count`, or `--agg '<pipeline>'`. |
| `node .claude/skills/investigate-next/bin/sql-query.mjs "<SELECT …>" --env <env>` | MySQL read. `LIMIT 200` is added when absent. |
| `node .claude/skills/investigate-next/bin/render-flow.mjs <flow.json> [out.html] [--template diagram\|lane\|blocks]` | Turns a flow spec into one HTML page. Takes no `--env`: it reads no source. See "Visual flow". |

Exit codes: `0` ok, `1` unexpected error, `2` no credentials for that env, `3` credentials rejected or expired, `4` refused by a read-only guard.

Read these markers in helper output before trusting a result:

- `TRUNCATED` (timeline) or `"truncated": true`: more exists than was returned. Narrow the query; say in the report that the view was cut.
- `PARTIAL` or `"partial": true`: a search timed out or a shard failed. Run it again before concluding anything from an absence.
- `"missing": true`: the index does not exist (wrong date, or older than retention). It is not a count of zero.
- `NOTICE:` on stderr from `mongo-query.mjs` or `sql-query.mjs`: the answer was cut at the limit.

What the guards refuse, so you do not waste a call: SQL comments and backslashes, anything but `SELECT` / `EXPLAIN SELECT` / `DESCRIBE <table>` / structural `SHOW`, a `LIMIT` over 1000, system schemas, any table listed under `sql.blockedTables`; Mongo collections whose name suggests card data or secrets, any pipeline stage outside the common read stages, server-side JavaScript; an index argument that is not a plain index name.

Masking is deliberately broad: card fields, track data, `raw_data`, passwords, API and secret keys, `Authorization` headers and cookies all print as `***`. Any field named `expiration` is masked too, a payment's own included; read it from the database under its column name when you need it. Flags and results about a card field (`cvv_check`, `must_cvv`) are kept. Masking cannot find a card number buried inside a longer run of digits, such as a raw network message or a fixed-width record: do not query raw message bodies, and never paste one into a report.

Reference files, read when the step needs them:

- `references/data-sources.md`: what each source is for, how the helpers reach it, the log fields they expect, the config keys, Datadog signals.
- `references/id-formats.md`: how each id kind is recognised and decoded.
- `references/classification.md`: fingerprint rules and the verdict categories.
- `references/playbooks/_template.md`: what a playbook holds and how to write one. `references/playbooks/example-card-payment.md` is an invented one that shows the level of detail.
- `references/local/playbooks/*.md`: your organisation's playbooks: which lines to read and which state to check for each flow. Pick the one whose "Use for" line matches the input. With none that matches, work from the timeline and the code, and offer at the end to write one from what this run learned.

## Choosing the environment

1. An explicit `--env` wins.
2. Otherwise an unambiguous signal in the input: alert text that names an environment's channel or log link, an instance, queue or bucket name that carries an environment prefix (`qa-…`, `prod-…`). `references/local/data-sources.md` lists the signals your alerts carry.
3. Otherwise ask once, before touching any source.

The chosen env is the first line of the report and is stamped on every catalog entry.

## Flow

**0. Access first.** Run `access-check.mjs --env <env>` and show its row. Every run starts here, before anything is read: a login that has run out is asked for now, not discovered halfway.

- A source that signs in through a browser approval (an AWS profile with SSO) and shows `expired` or `missing`: never start the login yourself. Ask the person once, before reading anything, to connect it: print `! aws sso login --profile <profile>` for each such profile the env's config names (the log store's, and the Mongo fallback's when it differs) for them to run in this session, and wait for their answer. When they have run it, run the access check again and show the new row. If they decline, or the run has nobody to ask (Autopilot, a step inside another skill), carry on without that source: say in one line what is missing, and treat it as "When something is unavailable" says.
- Anything else that does not answer (a session cookie that has run out, a database login missing from the Keychain, a connector that is not connected): do not ask and do not wait. Say in one line each what is missing and what the person can do about it later, and carry on. You never run a cookie's save command.

Ask nothing in this step. If a login fails, is declined or times out, say so in one line and carry on: the source is reported as missing and lowers the confidence you may claim. Then make one cheap Datadog metric call (see `references/data-sources.md`) and note `datadog: ok` or `datadog: not connected`. Then read any one Jira ticket through the Jira connector and note `jira: ok` or `jira: not connected`. A missing or expired source does not stop the run; it lowers the confidence you may claim.

**1. Parse and fingerprint.** Pull out the ids and the error phrase. Build the fingerprint `<service> | <Class/method> | <normalized error> | <stable discriminators>` by the rules in `references/classification.md`.

**2. Catalog check.** Look for the fingerprint in `catalog.yaml` with the same `env`.

- Hit, and its `verify` check passes today, status `open` or `accepted-noise`: confirmed recurrence. Report with the stored cause and history, and go to step 8.
- Hit with status `resolved`: REGRESSION. Continue with the full flow and say so in `HISTORY`.
- Hit but `verify` fails: same symptom, different cause. Continue, and record the result as a new variant.
- Hit with `last_verified` older than 14 days: run steps 3 and 7 in short form to refresh the conclusion before citing it.
- Status `unverified`: always continue with the full flow.
- No hit: continue.

**3. Timeline.** Run `timeline.mjs <id> --env <env>`. Read the header first: the first error and the gateway response lines usually carry the answer. Then read only the lines the matching playbook names. The full masked hits are in the `raw:` file the header names; read from that file before fetching again. If the header says `TRUNCATED`, narrow with `--date` and `--span 0` and say in the report that the timeline was cut.

**4. Follow the id forward.** The id you were given is where the investigation starts; the failure may sit on an operation linked to it. Read every operation the timeline lists, including later ones that only reference the id: a follow-up charge, a capture, a refund, a reversal, a retry. An id that succeeded with a linked operation that failed is a finding about the linked operation: investigate that one, and open the report's `ANSWER` by saying which id succeeded and which failed.

**5. Compare with one that worked.** Pick the request that worked by this ladder, and stop at the first rung that gives one. Each rung is one query; trace only the winner.

1. **Same subject, same path.** The most recent success for the same org, merchant, card or terminal on the same path: in the same timeline first, then one `os-query.mjs … --count --days 31` on the path's success line for that subject. The per-day counts also say when it last worked, or that it never did: put that in the report either way.
2. **Same trigger, same reason, another subject.** A request started by the same upstream operation (the same job run, file or batch: match its operation id) or of the same type with the same failure reason, that reached the success line the failing one did not.
3. **Same path, anything that succeeded** near the failing request's time. A last resort: say in the report that the two differ in subject and trigger.

Then check the pick: the two requests should match at every hop before the one that failed. Name each earlier hop where they do not, and why. Put the two side by side at every service hop and find the first hop where the input differs. The service that produced the difference is the trigger; the service that threw is only the mechanism. Record the differing fields for the report's `WORKS vs FAILS` table, and say which rung the working request came from. No sibling found: say so under `NOT VERIFIED`.

**6. Code anchor.** Map the `label` of the first failing line to its repo (the label table in `references/local/data-sources.md`; a label is usually the service's own name). Search the repo for the `Class/method` and the literal error phrase, and read the function. Answer each of these from code, with a `file:line` for each:

- **Mechanism**: which condition emits the error.
- **Trigger**: which service and line produced the input that made the condition fire. Follow the value upstream through each caller until you reach the line that sets it.
- **Intent**: what the condition was written to do. Find the commit that added it (`git log -S '<identifier>'`), read its message and its tests, and read the ticket it names. State whether today's behaviour breaks the ticket's acceptance criteria.
- **Scope**: every caller and condition that can produce the failing input. This is a list from code; the log count in step 7 only tells you how often it happened.
- **What happens next**: any recovery path for the failed item, such as a retry, a fallback, or a later file that re-creates it.

A label with no local repo gets "no local code" and this step is skipped for it.

**7. State check.** Run the checks the playbook lists: Mongo, then MySQL, whichever the env has. Then environment health from Datadog for the 15 minutes either side of the first failing line (queue backlog and age, pod restarts, database), for the services the timeline touched. Then blast radius: one call, `os-query.mjs <prefix>-<today> '<dsl>' --count --days 7` on the normalized phrase; never a loop of one call per day. A day listed under `missing` has no index (older than retention): it is not a zero. With five hits or fewer across the seven days, fetch each hit and confirm it is the same case.

**8. Verdict.** Print the report, add or update the catalog entry, and save the report file. Then produce the visual flow page (see "Visual flow") and end your reply with its path.

**9. Keep what the run taught.** Before ending, write to the local files what this run established and the next one would otherwise have to find again. Every run does this; it is how the skill gets more accurate.

- A playbook was used and held: if it carries the `UNVERIFIED` line, remove the line. Where it was wrong or incomplete, correct it.
- No playbook matched the flow: write one in `references/local/playbooks/`, from what this run read, following `references/playbooks/_template.md`.
- A label, a table's indexed column, a collection's useful fields, a log quirk, an id format: add it to `references/local/data-sources.md` or `id-formats.md`.
- A service the flow page needed that was not in the map: it is already in `flow-hops.local.json` and `flow-actors.local.json`, from drawing the page; check it has the right actor.

Write only what a query or a `file:line` of this run supports. Say in one line of the reply what was added.

### Several alerts at once

Fingerprint every block, group them, and print the cluster table (fingerprint, count, first and last time). Investigate one representative of each cluster that the catalog does not already explain. Write one report covering all clusters.

## Report

Print this block, and save it with the compact timeline appended to `docs/investigations-next/<env>/YYYY-MM-DD-<fingerprint-slug>.md`. The saved file holds no card data, no secrets and no cookie values.

```
ENV           prod
ANSWER        <one or two plain sentences: what happened to the thing asked about, and why>
STATE NOW     <where the money and the record stand, and what will happen next without anyone acting>

WHY
  1. <one fact>                                   [<file:line> | <query> | <log time>]
  2. <the next fact, which follows from 1>        [...]
  …  <three to six steps, ending at the failure>  [...]

WORKS vs FAILS
                  <the one that worked>    <the one that failed>
  <field>         <value>                  <value>
  result          <outcome>                <outcome>

SCOPE         <which cases can hit this, from code> · <count per day, 7 days>
FIX           <the change that removes the cause, and where>
WORKAROUND    <what unblocks today> — <its side effect>   (or none)
NOT VERIFIED  <each thing assumed and the check that would settle it>   (or nothing)
VERDICT       <category> · confidence: trigger <high|medium|low>, mechanism <high|medium|low>

— details —
ACCESS        logs: ok · mongo: ok · mysql: no credentials · datadog: ok · jira: ok
ALERT         <service> · <Class/method> · <time UTC> · <n hits>
IDS           op=… uid=… merchant=… terminal=… token=… file=…
EVIDENCE
  1. timeline  <index> · <query> · <first failing line, gateway raw response>
  2. code      <repo/path:line> — <what the code does here>
  3. intent    <commit> · <ticket> — <what it was meant to do; acceptance criterion broken or not>   (or SKIPPED — <reason>)
  4. radius    <count per day, 7 days> · <one uid | one terminal | one org | everything>
  5. catalog   <entry matched / variant added>
  6. state     <mongo/sql query> — <result>   (or SKIPPED — <reason>)
  7. env       <queue depth/age, pod restarts, db in ±15 min> — <clean | finding>   (or SKIPPED — datadog not connected)
HISTORY       new | recurring since <date>, seen <n>× [gap note] | REGRESSION of entry resolved <date>
CATALOG       added | updated | confirmed (<fingerprint>)
```

How to fill the top half:

- `ANSWER` is written for someone who has not read the code. It uses the product's words (merchant, charge, saved card, refund), a shortened id when one is needed, and no class names, method names or ticket numbers. When the id asked about is not the one that failed, the first sentence says which succeeded and which failed.
- `WHY` is a chain: each step is one fact with one citation, and each follows from the step before, from the starting condition to the failing line. The trigger from step 5 and the mechanism from step 6 are both in it.
- `WORKS vs FAILS` lists only the fields that differ between the two, then the result. When step 5 found no sibling, the block is one line: `WORKS vs FAILS  no comparable success found`.
- `SCOPE` leads with the cases from code and ends with the log count.
- `VERDICT` carries two confidence values because the trigger and the mechanism are evidenced separately.

### Visual flow

Every investigation that traced a request through two or more services ends with a page that draws the path, the request that worked above the one that failed. This is part of step 8, not an extra: the page is what an on-call engineer or a product manager opens. Skip it only when the person passes `--no-visual`, or when the run ended at step 2 as a confirmed recurrence whose earlier page already exists in `docs/investigations-next/<env>/` (then give that page's path). No comparable success found: draw the failing request alone.

1. Write `docs/investigations-next/<env>/YYYY-MM-DD-<fingerprint-slug>.flow.json` from the evidence already in the report. Start from `references/flow-example.flow.json`, which shows every field below, and keep its `"schema": 2`. Do not copy an older page from the folder: a spec without `"schema": 2` is treated as an older page and skips the checks that keep pages consistent.
2. Run `node .claude/skills/investigate-next/bin/render-flow.mjs <that file> --template diagram`. It writes `.diagram.html` next to the spec and prints the path. Exit code 4 lists what the spec got wrong; fix the spec and run it again. One spec feeds three templates. `diagram` is the one to render: each request is a drawn path of blocks and arrows, the message can be played along it, and clicking a block or an arrow shows what happened there or the structure that travelled; adding `#step=<n>` to the page address opens it on that step. `lane` (the script's default, written to `.html`) puts one column per service for comparing a field across services. `blocks` (`.blocks.html`) is a long page with the structure printed on every arrow. Render those two only when the person asks for them.
3. Give the person the path. The page is a local file with data from real systems: publish or share it only when they ask.

What goes in the spec:

- `hops` are the services in the order the request reached them. Every variant has exactly one step per hop. Take each hop's `id` and `label` from `.claude/skills/flow-kit/lib/flow-hops.json` and, when it exists, `flow-hops.local.json` next to it (your organisation's services, merged over the generic ones), so one service is drawn under one name on every page; a service that is not listed is added to `flow-hops.local.json` (and its actor to `flow-actors.local.json`) first, never to the tracked files. What is specific to this case goes in the hop's `role`.
- Draw the whole process, not only the part that failed. The `hops` run from the request's trigger to where the money and the record finally end up: the answer sent back, later files, clearing, retries, fallbacks. Every service the request really passed through is a hop, side calls such as the API gateway asking the card vault included. Each variant keeps going past its `fail` or `rejected` step to show what happened next, with evidence, and `skipped` only means that request truly never reached that hop. `effects` sum up the outcome; they never replace hops that were reached. Do not trim the path to the length of `references/flow-example.flow.json`: it shows the fields, not how long a path should be.
- The first variant is the request that worked, the second the one that failed. Whenever the report's `FIX` names a change, add a third with `"proposed": true` and a `changes` list: one entry (`hop`, `title`, `explain`, `fields`) for each hop that behaves differently with the fix, including a hop the failing request never reached and now does. Write no `steps` for it. The renderer copies every other step from the failing request, evidence included, and refuses a fix that leaves the `fail` hop as it is. The page hides the row behind the "Show what the fix changes" checkbox; adding `#fix` to the page address opens with it shown. Tell the person the checkbox is there when you give them the path. Leave it out only when no fix is known.
- When the fix rests on something listed under `NOT VERIFIED`, repeat that one line as the proposed variant's `unverified`. The page prints it beside the row's name, so the row cannot read as a promise.
- `fix_status` says where the fix stands: `{"state": "proposed"}`, or `in_progress`, `merged` or `deployed` with its `ticket`. The row's label, the legend and the Fix note all read it, so the `fix` text describes the change and never its state. Once the fix is deployed and a request has been seen passing, draw that request as an ordinary third variant with evidence in place of the proposed one.
- Step `status` says what the hop did and what part it plays:
  - `ok`: did its job.
  - `differs`: this request was different here from the start (another card, another response code). Nothing changed it.
  - `diverge`: this hop changed the request (replaced a field, dropped one).
  - `fail`: the cause, the one hop whose behaviour has to change. At most one per variant.
  - `rejected`: the hop refused or failed the request, correctly, given what reached it. It is a result of the cause, not a second failure.
  - `skipped`: never reached.
  - To tell `fail` from `rejected`, ask whether the hop would behave the same once the fix is in. If it would, it is `rejected`.
- Each step lists the three or four `fields` that matter at that hop, under the same `name` in every variant so the page can mark the ones that differ.
- Every step that states what happened carries `evidence`: a log time and line, a query, or a `file:line`. The renderer refuses a step without it.
- Every variant ends with `effects`: what the request left outside the path. Write one entry for each thing someone outside the services saw or will find: `alert` (what reached the alert channel), `webhook` (what the merchant was told), `answer` (what the caller, such as a payment terminal, was answered) and `record` (how our records and the money were left). Each entry has a `text` in plain words, `ok`, and evidence. `ok` is `true` when this is what should have happened, `false` when it should not have, and `null` when nobody checked. Write `None` as the text when nothing was raised or sent and that matters, as with the request that worked. The alert that started the investigation is the failing variant's first effect. The proposed variant lists the effects expected with the fix, without evidence.
- `state_now`, `scope`, `fix`, `workaround`, `not_verified` and `verdict` are the report's lines of the same name. Each is required; write `none` rather than leaving one out.
- `spotlight` is the part an on-call engineer or a product manager reads, and it sits above the step-by-step lane. It holds:
  - `plain`: the cause in three or four sentences with no code names, each one following from the one before.
  - `check`: the rule that failed, in plain words, the exact path it reads (`reads`), and its `file:line` (`ref`).
  - `stages` and `rows`: the object the rule reads, drawn as its structure at each stage, once for the request that worked and once for the one that failed. Show keys and placeholders, never values: `number, expiration, cvv: •••`. Mark the line the rule reads with `"mark": "read"`, a line that appeared with `"new"`, and a line that is no longer there with `"gone"`, each with a short `tag`.
  - `result` per row: whether the rule found what it reads (`found`), what it found (`value`), and what followed (`then`).
- `transfers` feed the arrows of the `diagram` and `blocks` templates, so always write them. Each one names `from`, `to`, a `kind` (`http`, `tcp`, `queue`, `async`, `event`, `file`), a `label` such as `POST /v1/payments`, and evidence. Name a kind only when a log line or the code shows it. Only a declared transfer is drawn. A hop that is not reached from the hop before it (a file that arrives the next day, a callback from outside) names its real sender as `from`, and the page draws the arrow as coming from there. A message sent back to an earlier hop, such as a failure notice or an event, is declared the same way and is drawn under the path. Each variant then gives, under `transfers["<from>><to>"]`, the structure it carried as `lines` (same marks as the spotlight), `"changed": true` on the arrow where a hop altered the object, `"differs": true` where the object was different from the start, or `"sent": false` when nothing was sent. A hop with `"side_of": "<hop>"` is drawn inside that hop as a call out and back. A transfer from a hop to itself is drawn inside the block as a later, asynchronous stage.
- Ids are shortened (`…2678`). The renderer refuses any value with 12 or more digits in a row.

### Confidence

Rate the trigger and the mechanism each on its own:

- `high`: a raw response, a state check, or a log line plus the code line that produced it, directly confirms it.
- `medium`: code and timeline agree, but the confirming source was unavailable.
- `low`: only the alert text supports it.
- Anything you inferred and did not check goes under `NOT VERIFIED`, with the check that would settle it.
- Two plausible causes: report the top two with their evidence, confidence `low`, catalog status `unverified`.
- Datadog evidence supports a verdict and never establishes one alone: its metrics are 1 to 5 minute aggregates.
- Time gaps are reported, never smoothed over: "seen on the 24th and 25th, not the 26th, seen again today" is part of `HISTORY`.

## Bootstrap (`--init`)

`/investigate-next --init` writes the first version of your organisation's local files, so that the first real investigation does not start from nothing. Run it once per workspace, and again after services are added. It reads code and local files; the only sources it touches are the two checks in step 5. It never writes to a tracked file.

Run `node .claude/skills/investigate-next/bin/check-local.mjs` first and after every step: it lists each local file as `ok`, `todo` or `problem`. Do only what is `todo` or `problem`; never overwrite a file that is `ok` (add to it, and say what you added).

**1. Service map.** Read the workspace `CLAUDE.md` (its service map, when it has one), then each repo's own `CLAUDE.md`, README and package manifest. Write:

- `.claude/skills/flow-kit/lib/flow-hops.local.json`: `{ "<id>": "<label>" }`, one entry per service and per outside party. The id is lower_snake_case; the label is the name the service logs under, when you can find it (see step 2), else the repo name.
- `.claude/skills/flow-kit/lib/flow-actors.local.json`: `{ "actors": { "platform": "<the organisation's name>" }, "of": { "<id>": "<actor>" } }`. `platform` is the one fixed actor: your own code, connectors and adapters included (a connector to a provider is yours, the provider it calls is not). Decide by who deploys the code, not by its name. The other actors are the outside parties a request passes through. The shipped file has a default set for card payments (`customer`, `merchant`, `network`, `gateway`, `issuer`): use a default where it truly fits a party you found, and do not force a party into one that does not. When the workspace shows other parties (a carrier, a bank, a partner API, a regulator, a back-office user), add each under `actors` as `"<lower_snake_case key>": "<the name people call it>"` and map its ids to that key; a default's label can be changed the same way (`"network": "Rail operator"`). Keep the set small: an actor is a kind of party, not one company, so five providers of one kind are one actor with five ids. Defaults nothing maps to are never drawn, so leave them. Name the actors you added or relabelled in the report (step 7).

List the services you were unsure about and ask the person once, in one question.

**2. Data-source notes.** Write `references/local/data-sources.md` from the code, with a `file:line` beside every fact:

- Label → repo: the name each service passes to its logger. This is what `label` holds in the log store. When the name is not in the code (it is injected from runtime configuration the workspace does not hold, or the only value you can see is a placeholder), use the repo name, mark the row `unchecked`, and let step 5 settle it; say so in the report.
- Per service: the tables and collections it reads and writes, with the columns or fields an investigation would select, and which column holds the id that the logs also carry.
- The queues, scheduled jobs and files that start a process.
- Never copy a host, a password, a key or a connection string out of a config file, into this note or anywhere else.

**3. Ids and noise.** Look in the code for ids of a fixed shape (a fixed-width digit id built from a clock, a file-name pattern) and for log lines written in bulk with no decision in them (a codec packing a message field by field). Propose `ids.uid`, `ids.file`, `timeline.noise` and `timeline.gatewayResponseMarker` for `config.local.json`, and write what you found to `references/local/id-formats.md`. The values in a config copied from the example are examples, not yours: replace each with what you found, or remove it (`check-local.mjs` lists them as `todo` until then). Connectors often log an outside party's answer each in their own words: look at every connector, and give `gatewayResponseMarker` as a list when one text does not cover them all. A marker that fits only some connectors is a partial one: say which it covers. Propose `sql.blockedTables` for any table that stores keys or credentials.

**4. Environments.** If there is no `config.local.json`, copy `config.local.example.json` to it. Fill in what the workspace states (environment names, index prefix, database names) together with step 3's proposals, and ask the person for the rest in one question: the log store host and how it signs in, the AWS profile, the MySQL and Mongo of each env. Secrets are never asked for and never written: point to "First-time setup on a machine" for the Keychain commands, which the person runs in their own terminal.

**4a. Which tools, and which are connected.** Once the config names its environments, sign in first, exactly as step 0 of "Flow" says: a browser-approved login that has run out is renewed now, so that step 5 can run. Organisations differ in their tools, so work by role, not by product. For each of the four roles, find the tool this workspace really uses (from its code, configs, manifests and docs), then its state:

| Role | What the skills use it for | What the bundled helpers can reach |
|---|---|---|
| Logs | The timeline of a request | A log store that speaks the OpenSearch or Elasticsearch search API |
| Operational databases | The record's state now | MySQL and MongoDB |
| Monitoring | Whether the environment was healthy | Whatever monitoring connector this Claude Code session has |
| Issue tracker | The ticket's text | Whatever tracker connector this session has |

A role's state is one of:

- `connected`: `access-check.mjs` shows it `ok` for the env, or the connector's tools are in this session.
- `not connected`: a helper or a connector can reach this tool, and a login or a connector is missing. Say exactly what is missing, in the tool's own name, and what the person does about it in their own terminal or in Claude Code's settings. Never ask for a secret.
- `not supported`: the organisation uses a tool no bundled helper reaches (another log product, another database engine). Say so plainly, name the tool, and say what the skills do instead: a flow is drawn from code, a record's state is `SKIPPED`, and a log export is used only if the tool can produce one in the format `csv-timeline.mjs` reads. Do not reach the tool another way: hard rule 1 holds.
- `not found`: the workspace does not show which tool fills the role. Ask the person once, in the same single question as the rest of step 4.

Write the result to `references/local/data-sources.md` under a heading `Tools`: one line per role and env, with the tool's name and its state. Leave out of `config.local.json` any source that is `not supported`: an env without `mysql` or `mongo` is valid.

**5. Check against the real thing.** Code says what should be logged; the log store says what is. For each env whose `access-check.mjs` row shows `logs: ok`:

1. One `os-query.mjs` with a `terms` aggregation on `label.keyword` over today's index: the labels that really exist. Correct the label table and `flow-hops.local.json` where the code misled you, and note services that log nothing.
2. One `timeline.mjs` for a recent operation id from that result. Confirm the fields the helpers expect are there (`references/data-sources.md`), and note any quirk in `references/local/data-sources.md`. Then correct the two guesses from step 3 against these real lines, in `config.local.json`: for the noise, look at what the timeline still prints in bulk with no decision in it and add a pattern for it, and check with `--all-lines` that the patterns hide nothing else; for the gateway marker, find the line that really carries an outside party's answer and make the marker match it (the header's `gateway response:` lines show what matches now). A request that never reached an outside party cannot confirm the marker: say it is still unchecked.

With no reachable log store, skip this step and say plainly at the end that the map is unchecked.

**6. Draft playbooks.** For each main flow (each trigger that moves money or changes a record's state: at most five in one run, the ones the workspace docs treat as central), write `references/local/playbooks/<flow>.md` from `references/playbooks/_template.md`, from code alone. Its second line is exactly:

`> UNVERIFIED: drafted from code on <date>. No real request has confirmed it.`

A draft is a starting point, not evidence: while that line is there, an investigation that uses the playbook checks each of its claims before relying on it.

**7. Report.** Print the final `check-local.mjs` output, what was written, and every guess you made. Then print a section `Connections`: one line per role from step 4a (logs, operational databases, monitoring, issue tracker), per env where it differs, in the form `<role>: <the tool this organisation uses> — <state>`, followed for anything not `connected` by what is missing and the one thing the person does next, and by what the skills cannot do until then. Use the organisation's own tool names; name a product only when the workspace or the person named it. Then stop: `--init` investigates nothing.

## Updating the catalog

Edit `catalog.yaml` directly; create it when it does not exist yet (`catalog.example.yaml` shows the shape). It is ignored by git and stays on this machine. New cause: add an entry with `env`, the fingerprint, classification, root cause, remediation, a `verify` check that is one cheap query, `status`, and today's date in `first_seen`, `last_seen`, `last_verified`. Recurrence: update `last_seen`, `last_verified` and `seen`. A low-confidence result goes in as `unverified`. Store only identifiers that already appear in the alert; never card data, keys or credentials. Run `npm test` in the skill folder after editing: it validates the file.

## When something is unavailable

| Situation | What to do |
|---|---|
| A log store that signs in with a session cookie: cookie missing or expired (exit 2 or 3, or `logs: missing` / `expired` in the access row) | Do not stop to ask. Say that the cookie has run out and point to "Refreshing a log session cookie" in `references/data-sources.md` for that env's host and Keychain item, which the person runs in their own terminal when they choose; if they do it during the run, run the access check again. Never ask them to paste a cookie value into the conversation, and never run the save command yourself. Continue with code, Mongo and the catalog, confidence at most `medium`, and `NOT VERIFIED` names the log check and the Keychain item to refresh. |
| A log store that signs in with an AWS profile: credentials rejected (exit 3) | Step 0 asks for it at the start of the run. If the login runs out during the run, stop at that query, print the `! aws sso login --profile <profile>` command the helper's error message names, and ask the person to run it; then repeat the query once. Never start the login yourself. If they decline: continue with code, the databases and the catalog, confidence at most `medium`, and `NOT VERIFIED` names the log check. |
| The log store cannot be reached, and the person has a log export (CSV) | Run `csv-timeline.mjs <export.csv> <id> --env <env>` in place of `timeline.mjs` and read it the same way. Cite its lines as `csv <file name> · <time> <service> <message>`. Say in the report that the lines came from an export: what was not exported is not evidence of absence, so a missing line lowers confidence to at most `medium`. Without an export, ask the person once whether they can export the lines for the id from OpenSearch Discover (CSV). |
| No hits for an operation id | The timeline already searched a day either side. Check the `missing indices` line (older than retention?), try `--date` with the day the alert names, then search by another id the alert carries (a uid, a token). If still nothing, the absence is the finding: say so. |
| No Mongo or MySQL credentials for the env (exit 2) | State step is `SKIPPED — no <entry> in Keychain`. Never use another env. |
| Datadog not connected | Env line is `SKIPPED — datadog not connected`. An `infra` verdict stays at most `medium` unless the logs show the infrastructure error directly. |
| Jira not connected | Take the intent from the commit message and its tests. Intent line ends `ticket not read`, and `NOT VERIFIED` names the ticket to read. |
| Catalog `verify` fails | New variant; run the full flow. |
| `catalog.yaml` will not load | Deliver the verdict, skip the catalog update, report the parse error. |
| Unknown service label | Skip the code step for it with "no local repo"; the timeline is still shown. |

## First-time setup on a machine

1. `npm install` in this folder.
2. Copy `config.local.example.json` to `config.local.json` and fill in your environments: the log store's host, how it signs in (an AWS profile or a session cookie), the index prefix, and the MySQL and Mongo each env has. `references/data-sources.md` explains every key. If a colleague already has a filled-in file and a `references/local/` folder, take theirs.
3. Sign in to each source the way your config says: `aws sso login --profile <profile>` for a log store signed with AWS credentials, or the cookie steps in `references/data-sources.md` for one behind a browser login.
4. Database logins go in the macOS Keychain, typed in your own terminal and never in a conversation: `security add-generic-password -s investigate-mysql-<env> -a "$USER" -U -w` (the password, or JSON `{"user","password"}`), and `investigate-mongo-<env>` with the connection string. The names can be changed in `config.local.json`.
5. Install and authenticate the Datadog plugin for the environment-health step, if your organisation uses Datadog.
6. Run `access-check.mjs`: it shows what works and where each database login came from.

The `work/` folder holds the masked raw hits of past timelines. They are log lines from real systems: delete the folder's contents when an investigation is finished.
