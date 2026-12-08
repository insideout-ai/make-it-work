#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
cp -R "$SCRIPT_DIR/../fresh-tests/fixture/." .
git init -q
git add -A
git -c user.name=fixture -c user.email=fixture@example.test commit -qm "Configured tests before focused mapping"
node "$SCRIPT_DIR/seed.mjs"
