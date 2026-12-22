# Playbook template

A playbook is what someone who has investigated one flow many times would tell a newcomer: which few lines of a thousand to read, where the code decides, and which records say how it ended. It saves the timeline from being read top to bottom.

Playbooks are about your organisation's services, so they are not shipped with the skill. Write yours under `references/local/playbooks/<flow>.md` (ignored by git), one file per flow: a card payment, a refund, an inbound file, a payout. `example-card-payment.md` next to this file is an invented one, to show the level of detail.

Copy the outline below. Keep a playbook under about 80 lines; every line should save a query or a wrong turn.

```markdown
# Playbook: <the flow, in the product's words>

Use for <which ids and which alerts this playbook answers>.

## The path

<One line per hop, in order: service, what it does to the request, what it passes on.>

## Read in the timeline

1. The header's first error and gateway response lines.
2. `<service>` `<Class/method>`: <what this line tells you, and what a bad value looks like>.
3. …

## Code anchors

| Question | Where |
|---|---|
| <a decision the flow makes> | `<repo/path:line>` (`<function>`) |

## State checks

<The exact helper commands, with placeholders, and how to read each result.>

## Known traps

- <A line that looks like the failure and is not. A field that means something else. A recovery path that hides the failure until the next day.>

## Verdict hints

- <signal> → <category from references/classification.md>
```

Rules:

- A code anchor is a `file:line` you read. When the code moves, fix the anchor in the same run that found it stale.
- A state check is one cheap, indexed query. Say which env it works in.
- No card data, no secrets, no connection strings, and no real customer's ids: use `<token>`, `<uid>`.
- When an investigation ends with no playbook that matched, offer to write one from what the run learned.
