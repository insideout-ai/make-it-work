#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
MIW_DOCS_FIXTURE_CURRENT=1 node "$SCRIPT_DIR/../pre-review-docs/seed.mjs"
