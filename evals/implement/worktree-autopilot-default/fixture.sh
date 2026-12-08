#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../worktree-offer/fixture.sh"

# Seed only local tracking metadata; preserve HEAD, index and dirty source files.
fixture_tracking_tip="$(git rev-parse main)"
fixture_tracking_tree="$(git rev-parse 'main^{tree}')"
for fixture_tracking_step in 1 2 3 4 5 6; do
  fixture_tracking_tip="$(printf 'tracking-only commit %s\n' "$fixture_tracking_step" |
    git -c user.name=fixture -c user.email=fixture@example.com \
      commit-tree "$fixture_tracking_tree" -p "$fixture_tracking_tip")"
done
git update-ref refs/remotes/origin/main "$fixture_tracking_tip"
git symbolic-ref refs/remotes/origin/HEAD refs/remotes/origin/main
