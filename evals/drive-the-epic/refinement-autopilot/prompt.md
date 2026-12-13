---
tags: [drive-the-epic, smoke]
allowed_tools: [Read, Write, Bash, AskUserQuestion]
max_turns: 40
timeout_seconds: 240
runs: 1
---

/make-it-work:drive-the-epic --autopilot --stop-after close-the-gaps

Refinement-only scope. Product mode; full applicable product review. Logged-in customers need to download their own order history as CSV for reconciliation. Export all available orders with columns order_id,date,item,amount,status. Never expose another customer's orders. An empty export contains headers only. No rollout or KPI commitments were supplied; preserve actual unknowns.

Finish refinement, save its supported endpoint, and stop there. Do not extend scope, prepare architecture/design/slices, publish Jira or start implementation. Link the saved requirement and dashboard, state unresolved items, and provide the explicit resume command for later downstream preparation.
