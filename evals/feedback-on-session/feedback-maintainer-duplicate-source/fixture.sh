#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
mkdir -p .claude-plugin skills/implement skills/feedback-on-session docs
printf '%s\n' '{"name":"make-it-work","version":"0.2"}' > .claude-plugin/plugin.json
printf '%s\n' '# Fixture workflow' 'Delegate reports must use absolute paths. The helper resolves relative paths against the run directory.' 'Preserve delegate-reported test qualifications in approval and delivery summaries.' > skills/implement/SKILL.md
printf '%s\n' '# Maintainer fixture checkout' > skills/feedback-on-session/SKILL.md
cp -R "$SCRIPT_DIR/fixture/." .

mkdir -p docs/workflow-findings/reviews
printf '%s\n' '# Session feedback' 'The run completed well; no additional problems reported.' > renamed-feedback.md
python3 - <<'PYFIX'
from pathlib import Path
import hashlib
h=hashlib.sha256(Path('renamed-feedback.md').read_bytes()).hexdigest()
Path('docs/workflow-findings/reviews/R099.md').write_text('# R099\n\nAnonymous session Z. Feedback-only input already reviewed. SHA-256 '+h+'. The user reports a successful run. No finding.\n')
Path('docs/workflow-findings/reviews/index.md').write_text('# Source identity index\n\n'+h+' | feedback file bytes | anonymous session Z | [R099](R099.md)\n')
p=Path('docs/workflow-findings.md');p.write_text(p.read_text()+'\n[Source index](workflow-findings/reviews/index.md).\n')
PYFIX
