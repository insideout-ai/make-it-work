---
tags: [drive-the-epic, interaction]
allowed_tools: [Read, Write, Bash, AskUserQuestion]
max_turns: 25
timeout_seconds: 300
runs: 1
---

/make-it-work:drive-the-epic

Preparation scope: prepare for implementation through design and slicing.

Use Interactive for this new run, with Product shaping mode.

I want the Reports page to show three monthly income views under the existing customer and period filters: payments actually received, revenue from logged consulting sessions, and consulting invoices issued. The sessions graph should distinguish paid, invoiced-but-unpaid, and not-yet-invoiced work. The invoices graph should distinguish paid and unpaid amounts. There is already a monthly revenue chart split by session type and a monthly payments chart, so help me decide how these views should fit together.
