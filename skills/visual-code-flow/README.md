# visual-code-flow

Draws the process behind a ticket, a request id or a pasted on-call alert as a local web page: each flow from its trigger to its end state, the fix the ticket asks for, alternative fixes with their impact, and a chat that reaches the Claude Code session that drew it. It only reads: nothing here writes to a service, a database or your issue tracker.

It comes as three folders that travel together:

| Folder | What it is |
| --- | --- |
| `visual-code-flow` | The skill that draws the page. |
| `investigate-next` | The skill that says what happened to one request, with cited evidence from logs and databases. `visual-code-flow` uses its helpers. |
| `flow-kit` | The page renderer, the local server and the chat. Not a skill of its own. |

This file is the quick start. [`SKILL.md`](SKILL.md) is the full procedure Claude follows.

## Where your organisation's files live

Environments, known causes, playbooks, notes and the service map are kept in `<workspace>/.claude/make-it-work-local/`, laid out like the skills themselves (`investigate-next/config.local.json`, `flow-kit/lib/flow-hops.local.json`, …). They are outside the skill folders, so a skills or plugin update never replaces them. Files an older install left inside the skill folders are still read; `check-local.mjs` names them so you can move them.

## What you need

- [Claude Code](https://code.claude.com/docs/en/overview), installed and signed in.
- Node.js 20.10 or newer.
- A workspace folder that holds your services' repositories. A `CLAUDE.md` with a service map makes the setup much more accurate.
- Optional, for real examples instead of flows drawn from code alone: access to your logs and your databases. The bundled helpers reach a log store that speaks the OpenSearch or Elasticsearch search API, MySQL and MongoDB. Database logins are kept in the macOS Keychain, so that part needs a Mac. With other tools the skills still work, from code (see "Your tools").
- Optional: a connector for your issue tracker and one for your monitoring tool, in Claude Code. Without a tracker connector you paste the ticket text when asked.

## Install

Pick one of the two.

### With the make-it-work plugin

```text
/plugin marketplace add insideout-ai/make-it-work
/plugin install make-it-work@insideout-ai
```

The command is then `/make-it-work:visual-code-flow`. The examples below write `/visual-code-flow` for short.

### Standalone, into one workspace

Clone this repository anywhere, then run the setup script:

```bash
node skills/flow-kit/bin/init.mjs --workspace /path/to/your/workspace
```

It asks nothing. It copies the three folders to `<workspace>/.claude/skills`, installs their packages, writes a template `config.local.json` when you have none, names the AWS SSO login to run for a profile whose session has run out (your browser opens to approve it), says which database logins are missing, and prints what works.

| Option | What it does |
| --- | --- |
| `--workspace <path>` | The workspace to install into. Default: the current folder. |
| `--update` | Replace skills that are already installed. Your local files are kept. |
| `--overlay <folder>` | Copy in your organisation's local files from a private folder (see "Sharing the setup with your team"). |
| `--skip-login` | Skip the AWS SSO login check. |
| `--mysql` | Ask for your MySQL user and password and store them in the Keychain. Run this one in your own terminal, not through Claude: the password goes from your keyboard straight into the Keychain. |

## Set it up once: `--init`

Open Claude Code at the workspace folder and run:

```text
/visual-code-flow --init
```

This one command sets up all three folders. It draws nothing and investigates nothing. It:

1. Installs the packages where they are missing.
2. Reads the workspace (`CLAUDE.md`, each repository's README and manifest) and writes your organisation's local files: the service map, data-source notes, id formats and log noise, the environments, and draft playbooks for the main flows.
3. Checks what it wrote against the real log store, when one is reachable.
4. Renders a test page to prove the service map loads.
5. Reports what it wrote, every guess it made, and a **Connections** list (see "Your tools").

Expect two things from it:

- **Questions.** It asks once for what code cannot tell it: the log store host and how it signs in, the AWS profile, the databases of each environment, and any service it could not place.
- **Things only you can do.** Secrets are never asked for in the conversation. You type database passwords into the Keychain yourself, in your own terminal; the report gives the exact commands.

### Your tools

Organisations use different tools, so `--init` works by role: logs, operational databases, monitoring, issue tracker. For each one it finds the tool your workspace really uses and reports one of:

| State | What it means |
| --- | --- |
| connected | It answers now. |
| not connected | The skills can reach this tool, and a login or a connector is missing. The report says what is missing and what to run. `--init` does not log in for you. |
| not supported | Your organisation uses a tool the bundled helpers do not reach (another log product, another database engine). The report names it and says what the skills do without it: flows are drawn from code and marked as such, and a record's current state is left out. |
| not found | The workspace does not show which tool fills the role, so it asks you once. |

Run it again after services are added. It never overwrites a local file that is already good; it only fills in what is missing.

Skip `--init` if a teammate gave you an overlay folder and you installed it with `--overlay`.

## Use it

```text
/visual-code-flow <TICKET | id | pasted alert> [--env <env>] [--date YYYY-MM-DD] [--resume | --rebuild-html] [--logs <export.csv> …]
```

The input is one of:

- **A ticket key**, such as `PAY-101`: the process the ticket touches, with the fix it asks for and alternatives.
- **One request's id** (an operation id, a payment or refund token, a uid): what happened to that request and why.
- **A pasted alert**: the id and the environment are taken from it.

| Option | When to use it |
| --- | --- |
| `--env <env>` | The environment to look for real examples in. One of those your `config.local.json` defines. Default: `qa`; a pasted alert that names its environment sets it instead. |
| `--date YYYY-MM-DD` | The day (UTC) the request happened. Saves searches for anything that is not from today. |
| `--resume` | Reopen a page that already exists. Reads what was drawn and discussed, restarts the page and its chat, and tells you which questions are still unanswered. Without it, an existing folder is never touched. |
| `--rebuild-html` | Draw the existing page again with the newest design, from the same data. Nothing is traced again. Use it when a page looks wrong or dated after an update. |
| `--logs <export.csv> …` | Log exports (OpenSearch Discover CSV) to use when the log store cannot be reached. |

Examples:

```text
/visual-code-flow PAY-101
/visual-code-flow PAY-101 --env prod --date 2026-03-14
/visual-code-flow PAY-101 --resume
/visual-code-flow PAY-101 --rebuild-html
/visual-code-flow payment_1a2b3c --logs ~/Downloads/export.csv
```

To ask only what happened to one request, without a page: `/investigate-next <id> [--env <env>]`.

## What you get

A folder per run, `docs/flows/<TICKET>/` in your workspace:

| File | What it holds |
| --- | --- |
| `flow.diagram.html` | The page. |
| `flow.json` | The data the page is drawn from. |
| `notes.md` | The flows, where each ends, what was decided in the chat, open questions. |
| `chat.jsonl` | The chat, with secrets masked. |

Every run starts by checking that your sources answer. If an AWS SSO login has run out, Claude asks you to run `aws sso login --profile <profile>` yourself and waits; it never starts a login on its own. Anything else that is missing is named in one line, and the run carries on without it.

The page is served on `127.0.0.1` only, and its URL carries a session key: use the full URL Claude prints. Ask in the page's chat for another fix, a different split of the flows, or more detail; Claude answers and redraws. The chat works while the Claude Code session that started the page is running; after you close it, `--resume` brings it back.

The page also has an **Implement** section that hands a chosen fix to `/make-it-work:implement`. It needs the make-it-work plugin.

## What is yours stays local

The repository ships the method, the page and the helpers, and nothing about any organisation. What `--init` writes is yours, and git ignores all of it:

| File | What it holds |
| --- | --- |
| `investigate-next/config.local.json` | Environments, id formats, log noise. Never a secret. |
| `investigate-next/catalog.yaml` | Causes you have already found, so a repeat is recognised. |
| `investigate-next/references/local/` | Data-source notes, id formats, playbooks. |
| `flow-kit/lib/flow-hops.local.json`, `flow-actors.local.json` | Your services, and the actor each belongs to. |
| `visual-code-flow/references/local/` | Your own notes about drawing your processes. |

To see the state of each one (with a plugin install, the skills are under the plugin's folder instead of `.claude/skills`; ask Claude to run it):

```bash
node .claude/skills/investigate-next/bin/check-local.mjs
```

The page groups services by actor: who owns each step. Your own code is always the platform. For the outside parties, the skills ship a default set for card payments (Customer, Merchant, Card network, Gateway, Issuer). When `--init` finds other parties in your workspace, it adds them to `flow-actors.local.json` or renames a default, and lists what it changed in its report.

Playbooks that `--init` drafts start with an `UNVERIFIED` line: they come from code alone, and Claude checks them against real requests before relying on them. The files get better with use, since each run adds what it learned.

Never commit these files, and never paste them into a tracked file.

## Sharing the setup with your team

Keep the local files in a private folder (a private repository works well) laid out like the skills themselves:

```text
<overlay>/investigate-next/config.local.json
<overlay>/investigate-next/catalog.yaml
<overlay>/investigate-next/references/local/…
<overlay>/flow-kit/lib/flow-hops.local.json
<overlay>/flow-kit/lib/flow-actors.local.json
<overlay>/visual-code-flow/references/local/…
```

A teammate then installs with it and skips `--init`:

```bash
node skills/flow-kit/bin/init.mjs --workspace /path/to/workspace --overlay /path/to/overlay
```

Remove personal values, such as your own database user name, from `config.local.json` before sharing it. To hand someone a copy of an installed setup, `node .claude/skills/flow-kit/bin/pack.mjs <out folder>` makes one without your local files; add `--with-local` only for someone inside your organisation.

If you installed through the plugin, your local files sit inside the installed plugin's folder, and a plugin update may install into a fresh folder. Keep an overlay copy so you can put them back.

## When something does not work

| What you see | What to do |
| --- | --- |
| "No environment is configured" | Run `/visual-code-flow --init`, or copy `investigate-next/config.local.example.json` to `config.local.json` and fill it in. |
| Logs or a database show as not connected | Run `node .claude/skills/investigate-next/bin/access-check.mjs`: it shows what works per environment and which login is missing. |
| The log store is unreachable from your machine | Export the lines from OpenSearch Discover as CSV and pass the file with `--logs`. |
| "The folder exists" | Add `--resume` to reopen it. |
| The page looks wrong after an update | Run it with `--rebuild-html`. |
| The page's chat input is disabled | The Claude Code session behind it has ended. Run it with `--resume`. |
| A flow is marked as drawn from code | No real example was found in that environment. Try `--env` or `--date`, or give a log export. |
