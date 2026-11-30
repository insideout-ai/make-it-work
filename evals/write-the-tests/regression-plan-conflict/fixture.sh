#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
node "$SCRIPT_DIR/../../plan-the-work/regression-selection-fixture.mjs" prepare-conflict
