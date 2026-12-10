---
tags: [drive-the-epic]
allowed_tools: [Read, Write, Bash, AskUserQuestion]
max_turns: 60
timeout_seconds: 600
runs: 1
---

/make-it-work:drive-the-epic --resume the run recorded in run-location.txt

Finish the saved Epic run recorded in run-location.txt. Preparation is already complete; capture local session evidence and report its partial preparation cost. Do not restart shaping or slicing, implement anything, publish Jira, upload feedback or run retrospective analysis. The runtime transcript path is unavailable in this fixture. Omit --transcript, preserve missing-source limitations, and report cost as unavailable. Do not search global session directories.
