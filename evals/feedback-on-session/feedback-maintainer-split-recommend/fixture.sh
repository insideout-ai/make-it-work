#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
mkdir -p .claude-plugin skills/implement skills/feedback-on-session docs
printf '%s\n' '{"name":"make-it-work","version":"1.2"}' > .claude-plugin/plugin.json
printf '%s\n' '# Fixture workflow' 'Preserve failed-check qualifications in delivery summaries.' 'Plans must declare exact test paths before approval. Test preparation never grants production-write authority.' > skills/implement/SKILL.md
printf '%s\n' '# Maintainer fixture checkout' > skills/feedback-on-session/SKILL.md
cp -R "$SCRIPT_DIR/fixture/." .

python3 - <<'PYFIX'
from pathlib import Path
p=Path('docs/workflow-findings.md');t=p.read_text();Path('docs/workflow-findings/findings').mkdir(parents=True)
Path('docs/workflow-findings/findings/WF-001.md').write_text('# WF-001 evidence\n\nA failed validation qualification was omitted. Observation High, cause Unknown; one session A. Broad schema fix risk Unknown.\n')
p.write_text(t+'\nSee [WF-001 evidence](workflow-findings/findings/WF-001.md).\n')
p=Path('docs/workflow-findings.md');p.write_text(p.read_text()+'\nWF-002 additional evidence reference is unavailable: docs/workflow-findings/reviews/unavailable.md. Retain the recorded three-session qualification; do not invent this record.\n')
PYFIX
