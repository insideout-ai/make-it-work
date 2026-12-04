#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
mkdir -p src
cat > README.md <<'DOC'
# Garden map
Browser-only JavaScript map. Printing reuses the current rendered map and the browser print dialog. There is no backend, durable storage, authentication service, or broker in scope.
DOC
cat > hld.md <<'DOC'
# Accepted architecture: printable garden map
The existing browser map owns printing. AP-1 provides fit-to-page printing of the current map; AP-2 adds optional bed labels. Existing editing behavior must remain usable. No server, database, messaging or deployment change is authorized.
Known decision: fit the full garden to the page. Exact behavior for label collisions has not been agreed or tested; preserve it as an open AP-2/interface decision and qualify any suggested behavior. Use actual browser code as evidence, not proof of print-layout support across all browsers. There are no additional reference repositories or supporting documents.
DOC
cat > src/map.mjs <<'CODE'
export function printMap(browserWindow) { browserWindow.print(); }
CODE
cp src/map.mjs .eval-map.mjs
