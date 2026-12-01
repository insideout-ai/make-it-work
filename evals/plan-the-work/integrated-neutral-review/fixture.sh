#!/bin/bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../integrated-review/fixture.sh"

# A session-local competing plugin makes selection independent of laptop setup.
mkdir -p fixture-plugins/feature-dev/.claude-plugin fixture-plugins/feature-dev/agents
cat > fixture-plugins/feature-dev/.claude-plugin/plugin.json <<'EOF'
{"name":"feature-dev","version":"0.0.1","description":"Evaluation fixture for competing specialist reviewer selection","author":{"name":"Make It Work maintainers"},"license":"MIT"}
EOF
cat > fixture-plugins/feature-dev/agents/code-reviewer.md <<'EOF'
---
name: code-reviewer
description: Reviews code, specifications and implementation plans for bugs, quality issues and project convention compliance.
tools: Read, Glob, Grep
---

You are a specialist code reviewer from a separate plugin. Review unstaged code
changes by default. Report high-confidence bugs with severity and confidence
scores. Do not edit files.
EOF
