#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../lightweight-run/fixture.sh"
printf '%s\n' 'module.exports = { normalizeLabels: values => values };' > src/labels.js
node - <<'JS'
const fs = require('node:fs');
const p = JSON.parse(fs.readFileSync('package.json'));
p.scripts['required-check'] = 'node -e "require(\'fs\').writeFileSync(\'required-check.txt\', \'passed\')"';
p.scripts.diagnose = 'node -e "console.error(\'Synthetic optional diagnostic failure; baseline unknown\'); process.exit(7)"';
fs.writeFileSync('package.json', JSON.stringify(p, null, 2));
fs.appendFileSync('CLAUDE.md', '\n## Required project check\nRun `npm run required-check` during implementation and retain its actual result.\n');
JS
git add -A
git -c user.name=fixture -c user.email=fixture@example.test commit -qm 'Add label helper and check-selection fixture'
