# Visual flow (opt-in)

This contract applies only to a run whose state has `visual_flow_version: 1`,
captured from an explicit new-run `--visual-flow` flag or startup chat request.
A run without the marker never draws a page; never add the marker to a saved run
or infer it from the ticket. It adds two drawings around refinement and one
pause after the first, so the person can look at it. It changes no workflow
phase, approval, handoff or route: the dashboard shows the first drawing as its
own **Visual flow** step, while the saved phase is already `close-the-gaps`.

The drawing is done by the sibling `visual-code-flow` skill in its draw-once
mode. Read `<base>/../visual-code-flow/SKILL.md` with the Read tool and follow
its "Draw once" section inline; do not start it through the Skill tool. That
mode asks nothing and starts no server, watcher, chat or login, so it is the same
in Step-by-step, Interactive and Autopilot. It is read-only: it never edits
source, state, the spec or the tracker.

## Where it writes

One folder for the whole run: `visual-flow/` inside the run's returned
`artifacts` output directory. Pass its absolute path as `--out` on every call.
`flow.json`, `flow.diagram.html` and `handoff.md` keep those names: they belong
to the visual-code-flow contract, not to the `miw-` naming rule. On a workspace
run, pass the saved `workspace_contract` too: the code is read from the approved
repository roots and branches, never from another checkout.

## Where the person sees it

The run's dashboard embeds the page in its **Visual flow** section as soon as
`flow.diagram.html` exists there, and shows "Not drawn yet" before that. After
each pass, refresh the dashboard through the ordinary checkpoint so the section
shows the new drawing, and post the dashboard link in the chat. The dashboard is
the only page the run opens, once, after pass 1; do not open the drawing in a
second page, start a server or edit the dashboard HTML. The embedded page is the
static file: it has no chat. The dashboard keeps the person's place in it across
its own reloads, so the accepted design appears in the tab that is already open.

## Pass 1: investigation, before refinement

When Context check moves the run to `close-the-gaps`, and before reading the
refinement stage or dispatching its worker:

1. Save the activity checkpoint ("Drawing how the process works today").
2. Run `/visual-code-flow <TICKET> --investigate --out <folder> --no-serve` as
   that skill's "Pass 1" describes. It draws what happens today and, only when
   the ticket itself states a solution, that solution as the ticket's proposal.
   It proposes nothing of its own.
3. Pass the returned `handoff.md` path to refinement as its **investigation**
   input (inline stage or worker task). It is evidence of current behaviour and
   a list of candidate questions. It is not a requirement source, a decision or
   an answer: refinement still owns every question and the spec.

Then show it, before the first refinement question and before dispatching a
refinement worker.

**Step-by-step and Interactive:**

1. Apply an `await-input` event with this pending request. Its ID is fixed: the
   dashboard uses it to end the Visual flow step and to scroll to the drawing.

   ```json
   { "id": "visual-flow-review", "kind": "question",
     "question": "The drawing of how the process works today is ready in the dashboard. Start the refinement questions?",
     "choices": [
       { "id": "continue", "label": "Start the questions (Recommended)" },
       { "id": "correct", "label": "Something in the drawing is wrong" }
     ] }
   ```

2. Run `node "<base>/scripts/open-dashboard.mjs" --state "<state>"` once. It
   opens the dashboard in the browser; `opened: false` is not an error and needs
   no retry.
3. Post one chat message: the drawing is ready, the dashboard link, and the flows
   with where each ends, in a sentence or two. Then ask the saved question.
4. Resolve it with the actual answer. For `correct`, or a correction typed
   instead of a choice, resolve it as `correct`, get what is wrong if it was not
   said, and pass that to refinement beside `handoff.md` as the person's own
   statement. Do not redraw or ask this question again.

**Autopilot:** ask nothing and open nothing. Post the same message and record one
decision row (topic `Visual flow`, choice `Investigation drawn`, source and via
`policy`), which ends the step.

On Resume with this question still pending, ask it again without reopening the
browser.

Skip pass 1 when the run reuses an accepted spec (Context check routes to
`plan`), and when `handoff.md` already exists in the folder (a resumed draft, a
Slack or offline pause, a refinement redo): pass the existing path again.

## Pass 2: the accepted design, after refinement

After a validated `SPEC_SAVED` with zero in-scope TBDs has been through risk
assessment and any integrated spec review, and before routing that handoff:

1. Skip it for Lightweight. Planned and TDD continue.
2. Save the activity checkpoint ("Drawing the accepted design").
3. Run `/visual-code-flow <TICKET> --spec <spec path> --out <folder> --no-serve`
   as that skill's "Pass 2" describes. It keeps what pass 1 traced and adds the
   spec's design as a proposed variant; it does not trace the process again.
4. At Spec approval, say that the design is drawn in the dashboard's Visual flow
   section, and show the dashboard link and the page path beside the spec path.
   Do not open the browser again: the open dashboard updates itself.

A run that reused an accepted spec has no pass 1; run pass 2 once before
planning, and it traces what it needs itself.

Run pass 2 again whenever a revised spec is accepted (a requirements conflict,
a redo of refinement, a spec edit before approval). Each call adds the new
design as a revision of the previous one; earlier designs stay on the page.

## What planning receives

Before planning, including after the compaction pause, resolve the folder from
the saved state and output directories; do not rely on the conversation. When
`handoff.md` exists there, pass its path and the `flow.json` path to
plan-the-work as its **visual flow** input. Planning treats it as investigation
evidence for the accepted spec: the spec stays authoritative, and a conflict
between them follows the existing requirements-conflict route.

## Failure never blocks the run

A missing sibling skill, missing packages, an unreachable evidence source or a
page that does not render is a limitation, not a stop. Record one decision row
(topic `Visual flow`, the pass, the actual reason), add it to Context
discoveries, and continue the phase without the input; there is then no drawing to
look at, so skip the pause and the browser. Do not ask for a login
or retry in a loop. That skill's own first-run package install keeps ordinary
permissions; a refused install is the same limitation. A flow that could not be observed is drawn
from code by that skill and named in `handoff.md`; pass that limitation on.
