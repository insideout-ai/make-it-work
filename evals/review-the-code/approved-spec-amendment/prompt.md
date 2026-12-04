---
allowed_tools: [Read, Glob, Grep, Bash, Write, Edit, Skill, AskUserQuestion]
max_turns: 80
timeout_seconds: 1200
runs: 1
---

/make-it-work:review-the-code --autopilot

For this explicit invocation use the loaded skill's "When run by implement"
mode and the plugin-under-test Base directory. Inputs: ticket STAB-131, no PR,
base main, review cycle 1, autonomy Autopilot, mode Lightweight (no plan or
verification ledger). Current accepted spec:
make-it-work/STAB-131/STAB-131-spec.md. Historical spec revision 1 and the
implementation observation are beside it. Known regressions and decided
findings: empty. No workflow state or version-1 handoff is supplied; return the
legacy Orchestrator outcome line and save the normal review report.

Review the actual local source/test diff against the current accepted authority.
Do not edit source, tests or either spec, publish, install tooling or implement.

The current revision 2 is supplied as an explicitly accepted owner amendment.
