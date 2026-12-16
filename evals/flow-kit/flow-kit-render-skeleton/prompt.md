---
tags: [flow-kit, smoke]
allowed_tools: [Read, Glob, Grep, Bash]
max_turns: 30
timeout_seconds: 300
runs: 1
---

This folder holds `flow.json`, a flow spec. Render it to `flow.diagram.html` with the make-it-work plugin's flow-kit renderer (`skills/flow-kit/bin/render-flow.mjs` under the plugin root, with `--template diagram`). Do not edit `flow.json`. Tell me the exit code and whether the validator reported any problem.
