#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../seed-fixture.sh" "$SCRIPT_DIR/../feedback-clean/fixture"
node "$SCRIPT_DIR/seed-map.mjs"
node "$SCRIPT_DIR/../final-sync-map/seed-readonly.mjs"
