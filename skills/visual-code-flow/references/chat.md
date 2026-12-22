# The chat: listening, answering, adding variants

The page sends questions to this session through the local server. Each question is saved to `chat.jsonl` (masked), and the watcher prints it to you.

## The watch loop

1. The server runs in the background: `node .claude/skills/flow-kit/bin/flow-server.mjs start docs/flows/<TICKET> --open`.
2. Watch with the Monitor tool on `node .claude/skills/flow-kit/bin/flow-server.mjs watch docs/flows/<TICKET>`. Each stdout line is one question:
   `{"role":"user","text":"…","flow":"subsequent","variant":"fix-ticket","id":"u-…","at":"…"}`
   `flow` and `variant` are what the person had on screen when they asked.
3. While the watcher runs, the page says "Claude connected". When it stops, the page says "Claude not connected" within 5 seconds, disables its input, and shows the command to reconnect (`/visual-code-flow <TICKET> --resume`, which any Claude Code session can run; the same page reconnects).
4. The Monitor tool expires on its own (about 30 minutes). When it does and this session is still open, start the watch again straight away.

## Answering one question

1. Answer in the terminal first.
2. Write the same answer, in plain words for someone who may not read code, to a scratch file, and save it to the page:
   `node .claude/skills/flow-kit/bin/flow-server.mjs reply docs/flows/<TICKET> --to <id> --text-file <file> [--variants <ids>]`
   Pass `--variants` with the ids of any variants you added for this question.
3. The reply is masked before it is saved. Even so, never put a card number, a full uid, a secret or a cookie in it.

A question that needs new evidence ("does this happen on other terminals?") may run the investigate-next helpers, under the hard rules in `SKILL.md`. Cite what you ran in the answer.

## Adding a variant

When a question proposes a fix or asks for one ("what if the API gateway kept the card type?"):

1. Add a proposed variant to the flow the question names, in `flow.json`:
   - `kind`: `fix` for a bug, `alternative` for a feature;
   - `origin`: `user` when the person proposed it, `claude` when you did;
   - `from`: the base it changes (the `fails` variant for a bug fix, `today` for a feature);
   - `changes`: only the hops it changes, each with `title`, `explain` and evidence (`file:line`);
   - `impact`: all seven lists, by `references/impact.md`;
   - `asked`: the question's `id`;
   - `id`: short and new, such as `fix-u1`, `fix-c2`.
2. Run `node .claude/skills/flow-kit/bin/render-flow.mjs docs/flows/<TICKET>/flow.json --template diagram` until it exits 0. The server notices the changed `flow.json` and the page redraws with the new variant; the person picks it in the variant list or a compare picker.
3. While `flow.json` is invalid, the page keeps the last valid drawing and shows the problems in a banner. Fix the file; do not leave it invalid.

## Opening a ticket

The page shows **Open a ticket** when it began from an id or an alert, has no ticket, and `diagnosis.cause` is `bug`. Pressing it sends one line with `"kind":"open_ticket"`, and `project`, `flow` and `variant` when the person gave them. The press is the person's request: do not ask again whether to open it.

1. **Check.** `flow.json` still has no `ticket` and its diagnosis is still `bug`. Otherwise reply saying why no ticket was opened, and stop.
2. **Tracker.** Use the issue-tracker connector this session has. It is Jira unless the `Tools` table in `.claude/skills/investigate-next/references/local/data-sources.md` names another tool; use that one's connector then. Never reach a tracker with `curl` or a script.
3. **Project.** The `project` in the request; else the one `references/local/` names for bugs; else ask which project (see "Asking about the ticket" below), and wait for the answer.
4. **Write it** from the page, for someone who has not seen it:
   - type: bug; summary: the page's `title`;
   - description: the `brief` (process, what failed, where, why), the `summary`, the environment and date, the failing request's steps with their evidence, the working request it was compared with, `diagnosis.action`, the proposed fix named in the request (or the main flow's newest) with its `impact`, and the open questions;
   - masked exactly as the page is: shortened ids, no card data, no secrets, no hosts. Say that the full analysis is in the flow folder, and give its path.
5. **Open it** with one create call. Do not assign it, link it, set a sprint or move it. When the tracker refuses the call because it requires a field the page cannot answer (a bug type, a severity, a component), do not pick a value: ask, listing the allowed values the tracker returned. A field the page does answer (the environment) is filled in from the page.
6. **Record it.** Add `"ticket": { "key": "<KEY>", "type": "bug" }` to `flow.json` beside `subject` (never remove `subject`), render until it exits 0, and add the key and link to `notes.md`.
7. **Reply** with `reply --to <id>`: the key, the link, and that Implement is now available on the page. Once the ticket is on the page, the page removes the whole exchange about opening it (the requests, your questions, the answers) and shows one line naming the ticket, so say nothing in those replies that has to stay visible: anything worth keeping goes in `notes.md` and in the ticket.

**Asking about the ticket.** The person is at the page, not at the terminal. Ask every question about the ticket with `reply --to <the request's id>`, one question per reply, short, with the choices in it ("Which Jira project? CLCT is what this workspace mostly uses."). The page shows your reply beside the button with an answer box; the answer comes back as another `"kind":"open_ticket"` line with `answer` set and `reply_to` naming your question. Carry on from where you stopped; never treat an answer as a new request, and never open a second ticket. Say the same in the terminal only as a mirror: a question asked only there is not seen. While your reply is the last word, the page waits for the person; while theirs is, it shows that you are working, so always reply when you finish or cannot go on.

With no tracker connector, or when the create call fails for another reason: reply with the drafted summary and description for the person to open by hand, and ask them to send the key back in the chat; when they do, do steps 6 and 7. The page sends no second request while one is being handled; if one arrives anyway, give it a short reply and open no second ticket.

## Changing the flows

The opening message lists the flow split and the other choices you made. The person changes them here, in the chat:

- "Fold the next-morning file into the follow-up charge", "drop the phone-order flow", "split the fallback out": change `flows` in `flow.json` to match. Keep every observed variant's steps and evidence; a step only moves to another flow, it is never rewritten. Then render and reply, saying what moved where.
- "This is a feature, not a bug": the variant kinds change (`works`/`fails`/`fix` to `today`/`after`/`alternative`); say so in the reply before you redraw, since every variant is affected.
- "Use another example": trace it as in SKILL.md step 4 and add it as a new full variant; keep the old one unless the person asks to remove it.
- A flow that is removed is listed in `notes.md` with the reason, so the decision is not lost.

## Revising a variant

- Revise only when the question names the variant to change.
- A revision is a **new** variant with `"revises": "<old id>"` and the same `kind`. The page lists it under the one it revises as v2, v3…; the old one stays.
- Never change a variant whose `origin` is `observed` or `ticket`.
- Variants from an earlier session (origin `claude` or `user`) can be revised by name after `--resume`, the same way.

## Ending

When the person ends the session: stop the watcher, run `node .claude/skills/flow-kit/bin/flow-server.mjs stop docs/flows/<TICKET>`, and record in `notes.md` what the chat decided.
