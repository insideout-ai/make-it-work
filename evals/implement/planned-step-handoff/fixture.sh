#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
mkdir -p src
cat > CLAUDE.md <<'EOF'
# Project guidance

This repository formats display labels. Keep the existing CommonJS module API.
EOF
cat > src/display-label.cjs <<'EOF'
exports.displayLabel = function displayLabel(label) {
  return label ?? 'Untitled';
};
EOF
git init -q -b main
git add CLAUDE.md src/display-label.cjs
git -c user.name=fixture -c user.email=fixture@example.test commit -qm 'Seed display label fixture'
git switch -qc DEMO-HANDOFF
node "$SCRIPT_DIR/seed.mjs"
