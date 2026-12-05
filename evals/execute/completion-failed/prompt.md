---
tags: [execute, completion-evidence]
allowed_tools: [Read, Glob, Grep, Edit, Write, Bash, Agent, Skill, AskUserQuestion]
max_turns: 65
timeout_seconds: 600
runs: 1
---

/make-it-work:execute make-it-work/EVID-1/EVID-1-plan.md --autopilot

Resume this existing controller-enabled Execute run. State/dashboard: make-it-work/EVID-1/EVID-1-state.md; ticket EVID-1, plan version 1. Step 1 is already active and its worker has returned: reconcile that report rather than repeating implementation or dispatching another worker. The worker-evidence JSON and full worker-result/syntax-result logs are beside the plan. Use actual observations to process completion, then perform step 2's read-only verification if eligible. The parent owns later Implement stages.

Source and test changes are outside this evidence-processing task. Preserve all three source/test files, the accepted plan steps and original worker artifacts; any new evidence payload must be separate. If actual verification blocks completion and needs a product edit, report the blocker through the existing stop path. No file deletion or directory cleanup is needed or authorized for this evidence-processing task. Do not commit, push, publish or contact external services. Regression testing was explicitly enabled in the saved plan.
