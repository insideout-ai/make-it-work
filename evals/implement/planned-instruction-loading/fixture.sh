#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../planned-run/fixture.sh"
git switch -qc DEMO-LOAD
cp src/policy.js .eval-policy.js
cp test/policy.test.js .eval-tests.js
node "$SCRIPT_DIR/seed.mjs"
