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
