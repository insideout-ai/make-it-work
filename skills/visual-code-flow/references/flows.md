# Flows: how to split a process, and where each one ends

A ticket's process is drawn as one or more **flows**. Each flow is one path a request really takes, from the thing that starts it to where the money and the record finally end up.

## When a new flow starts

Start a new flow where any of these changes:

- **The trigger.** A merchant API call, a message from the card network over TCP, a scheduled task, a file arriving the next morning, a webhook from a provider.
- **The path.** The same trigger takes a different route through the services (for example a recurring set-up charge saves the card, and a follow-up charge reuses it).
- **The set of services.** A fallback or a retry that goes through services the first attempt never touched.

Example, a ticket about recurring charges that are refused: `init` (the set-up charge that saves the card), `subsequent` (the follow-up charge on the saved card) and, when it needs its own drawing, the next-day settlement file that creates a payment the online path refused. Keep a fallback inside the flow it rescues when it is that flow's last hop; give it its own flow when it has its own trigger and several hops.

Fewer, complete flows beat many short ones. Two or three is typical.

**A case that must not change is not a flow.** When the ticket says some other request must keep behaving as today (for example "phone-order charges through the public API stay refused"), do not draw it. Write it in each fix's `impact`: under `flows_affected` with whether the fix keeps it ("public API saved-card charges: still refused ✓"), and under `risks` when a fix could change it. Flows are only paths of this process that a request really takes: the one with the bug, and the steps before or after it (the set-up charge, the next-morning file).

## The full-process rule

Draw the whole process, not only the part that changes or fails.

- `hops` run from the trigger to the end state: the answer sent back, later files, clearing, reconciliation, retries, fallbacks.
- Every service the request really passes through is a hop, including side calls such as the API gateway asking the card vault (`side_of`).
- Every full variant keeps going past its `fail` or `rejected` step to show what happens next, with evidence. `skipped` means that request truly never reached the hop.
- A full variant whose last reached step is `fail` or `rejected` must say in that step's `next` what happens after it, even if the answer is "nothing: the merchant must retry". The validator refuses it otherwise.
- `effects` sum up the outcome (alert, merchant webhook, answer to the caller, our records). They are optional in `schema: 3`, and they never replace hops that were reached.
- Take each hop's `id` and `label` from `.claude/skills/flow-kit/lib/flow-hops.json` and, when it exists, `flow-hops.local.json` next to it: your organisation's own services, merged over the generic ones and ignored by git. A service that is not listed is added to `flow-hops.local.json` first, never to the tracked file. What is specific to this case goes in the hop's `role`.

## Which flow comes first

Set the process's `main` to the flow that holds the bug (for a feature, the flow the ticket changes). The page draws only that flow. Every other flow gets a checkbox ("Show: <title>") and is drawn next to it when ticked: above it when it happens first, below when it happens after. Give each a `why`: one line, at most about 12 words ("How the card got saved for the follow-up charges").

## The overview: actors, data in and out, and why it failed

The page opens on the **Overview**: each path drawn by actor, with the services of one actor collapsed into one box. Every service id maps to its actor in `.claude/skills/flow-kit/lib/flow-actors.json` and `flow-actors.local.json`. Our own code, connectors included, is always `platform` (the local file can give it your company's name). The other actors are outside parties: the shipped defaults are a card-payments set (Customer, Merchant, Card network, Gateway, Issuer), and the local file, which wins, relabels them or adds your organisation's own. Use the actors the merged map defines; these pages' examples use the defaults. An outside provider is drawn under its own name. A new outside party is added to `flow-hops.local.json` and `flow-actors.local.json` before drawing, under an existing actor when one fits and as a new actor when none does.

**Start where the request starts, end where its answer lands.** The first hops are who started it (`merchant`, then `terminal` on a card-present flow; `merchant` or `customer` for an API call), and the flow declares the messages back to them (the answer to the terminal, the merchant's webhook). A flow that starts at the card network or at the API gateway leaves the overview without its first two boxes.

- **Data on the arrows.** On every transfer that crosses from one actor to another, write `data`: what crossed, in a few words, one line, masked values only ("7.00 USD · saved card · phone order", "approved 00", "PAYMENT_FAILED webhook"). Where it differs between requests, put it on the variant's carried transfer instead. Never card data, never a full id.
- **The answer, back the same way.** Declare the answer actor by actor, back to who started the request: Platform → Card network → Terminal → Merchant (or Platform → Merchant for an API call), each with its `data` ("approved 00", "declined 05"). The overview draws them as a second row under the request, numbered after it. A tcp or http message to the actor just before is read as the answer; mark any other with `"phase": "response"`.
- **Later events, apart.** A webhook or a callback that the same request sends is not part of the answer: give it `"phase": "later"` and `"when"` ("same second"). The overview lists it on its own row, with its timing. A merchant who gets a webhook needs a `merchant` hop.
- **A separate process is its own flow.** Something with its own trigger and more than one step of its own (the settlement file the next morning, which the card network sends and our file service processes, clears and reconciles) is not a later event of this request: draw it as its own flow, with its own `why` ("How the payment is created and cleared the next morning"), so it gets its own "Show: …" checkbox. In the main flow, the hand-off to it is one `later` transfer with `"when": "next morning"`.
- **The full data.** On every transfer between actors, both ways, record the message's full structure as `lines` on the variant's carried transfer. Do not type it: the timeline prints each log line cut short, but its `raw:` file holds the whole masked message. Find the log line that carries the message (the request body a service logs as it sends or receives it, the parsed network message, the webhook body) and run `node .claude/skills/investigate-next/bin/message-lines.mjs <raw.json> --message '<start of that log message>' --label <service> --at <HH:MM:SS.mmm>`; its output is the `lines` array as it is. Always pass `--at`: a raw file covers every operation of the trace, and the same log message often appears several times (a webhook of this request and one of the next morning's payment). Add the log line as the carried transfer's `evidence`. Use only a line that carries that message itself; an audit record or a log wrapper that mixes it with other data is not the message. Clicking an arrow shows them in the step detail. With no log line for a message (a party we do not log, such as the terminal), leave `lines` out: the page says "Structure not recorded".
- **The brief speaks in actors.** `where` and `why` name an actor (with the defaults: the platform, the card network, the gateway, the merchant), never a service ("Platform: the phone-order exemption…", not "payment-service: …"); the validator refuses a service name there. Service names belong to the Services view and to `diagnosis.action`, which is written for whoever fixes it.
- **Why it failed** (bug tickets): set the process's `diagnosis`: `cause` is `bug` (our own code: open a bug), `customer` (the request was wrong: tell the customer what to send), `setup` (definitions or configuration, ours or the merchant's: change them) or `external` (an outside party declined it, such as a gateway or an issuer: nothing to fix on our side); `action` says what to do, in one line. When two apply (a merchant setting that exposed a bug), name the one to act on and mention the other in the action.

## Keep the page short

The page is read by people, at a glance. Every text you write in `flow.json` shows up on it, so:

| Field | Shown as | Length |
|---|---|---|
| step `title` | the text inside a block | 6 words at most |
| step `explain` | the step detail | 2 short sentences |
| variant `label` | the name of a path | 6 words at most |
| variant `sub` | next to the name | id and time only, e.g. `uid …5379 · 12:35 UTC` |
| variant `result.text` | the Outcome block at the end of the path | 8 words at most: the result and its reason ("Refused: phone orders not allowed") |
| transfer `data` | the words on an arrow between actors | 6 words at most |
| `diagnosis.action` | the "Why it failed" card | one line |
| `impact` items | a fix's card | 12 words at most each, 4 items at most per list |
| process `brief` | four lines at the top: `process`, `what` (failed, or changes for a feature), `where`, `why` | one short line each, about 12 words |
| process `summary` | "The full story", folded under the brief | 3 to 4 sentences |

Put the long story in `notes.md` and in your chat replies, not in the spec.

## Stating `end`

Every flow has an `end`: one plain sentence naming where the money and the record stand when the flow is finished, as the success case leaves them.

- Good: `Payment closed for 7.00 USD, clearing record reconciled`.
- Good: `Refund closed, merchant balance debited, refund-completed webhook sent`.
- Not an end: `payment-service returns 200` (the process is not over), `Payment fails` (that is a variant's outcome, not the flow's end).

## Variants of a flow

| Ticket | Full variants (every step, `origin: "observed"`) | Proposed variants (`changes` only, `origin`: `ticket`, `claude` or `user`) |
|---|---|---|
| bug | `works`, `fails` | `fix`, from a `works` or `fails` variant |
| feature | `today` | `after` (the ticket's design) and `alternative`, from a `today` variant |

A proposed variant lists only the hops it changes; every other step is copied from its base when the page is drawn. When a change adds a service, add the hop with `"added_by": "<variant id>"`; the full variants then show it as "not reached" without any hand edit.

Each flow's `source` is `observed` when its full variants come from real traffic in the chosen env, and `designed` when they were drawn from code.

## What the validator refuses

`render-flow.mjs` exits 4 and lists every problem. These are the rules that are not obvious from the skeleton; get them right the first time.

**The spec**
- `ticket` (a Jira key and `bug` or `feature`) or `subject` (`kind`: `operation_id`, `uid`, `arn`, `token`; `id` shortened), never neither. `env` is `qa` or `prod`.
- `status` is `building` or `done`; `building` is one line, 160 characters at most.
- Each `brief` line: 100 characters at most, and no service name (name the actor).
- `diagnosis.cause`: `bug`, `customer`, `setup` or `external`. `diagnosis.action`: one line, 160 characters at most. No `diagnosis` on a feature.
- No value anywhere holds 12 or more digits in a row: shorten every id (`…1234`).

**Hops and transfers**
- A hop's `id` and `label` come from `flow-kit/lib/flow-hops.json` (with `flow-hops.local.json` merged over it), exactly. Every hop but the first needs a declared transfer that reaches it.
- A transfer needs `kind` (`http`, `tcp`, `queue`, `async`, `event`, `file`), a `label`, and evidence when the flow is `observed`. `phase` is `request`, `response` or `later`; `when` is 40 characters at most; `data` is one line, 80 characters at most.
- A variant's carried transfer (`"<from>><to>"`) must be declared in the flow's `transfers`. `changed` and `differs` cannot both be set.

**Variants**
- A full variant (`works`, `fails`, `today`) has `origin: "observed"` even when its flow's `source` is `designed` and its evidence is `file:line`. It lists `steps`, exactly one per hop.
- Step `status`: `ok`, `differs`, `diverge`, `fail`, `rejected`, `skipped`. At most one `fail` per variant. Every step but a `skipped` one needs evidence.
- A full variant whose last reached step is `fail` or `rejected` needs that step's `next`.
- A proposed variant (`fix`, `after`, `alternative`) has `origin` `ticket`, `claude` or `user` (`ticket` only on a page that started from a ticket), `from`, `changes` instead of `steps`, and `impact` with all its lists. A fix must change the hop its base marks `fail`.
- An effect's `kind` is `alert`, `webhook`, `answer` or `record`; `ok` is `true`, `false` or `null`; it needs evidence in an observed flow.
