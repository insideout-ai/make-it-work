#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"

mkdir -p src test make-it-work/DASH-12
printf 'make-it-work/\n' > .gitignore
cat > CLAUDE.md <<'DOC'
# Dashboard fixture

Use the accepted requirements for behavior. The modules have an existing Node test runner.
There are no domain skills. Browser support in CI is supplied as retained observations.
DOC
cat > src/dashboard.mjs <<'JS'
export function annualLimit(period, currentYear) {
  const year = currentYear;
  return { year, limit: year === 2027 ? 124493 : 122833 };
}

export function renderLimit(period, currentYear) {
  const { year, limit } = annualLimit(period, currentYear);
  return `<section aria-label="Annual income limit"><h2>Annual income limit — ${year}</h2><span>${limit}</span></section>`;
}
JS
git init -q -b main
git add .
git -c user.name=fixture -c user.email=fixture@example.invalid commit -qm 'Current-year Dashboard'
base=$(git rev-parse HEAD)
git switch -qc feature/DASH-12-selected-year
sed 's/const year = currentYear;/const year = period === "Last Year" ? currentYear - 1 : currentYear;/' src/dashboard.mjs > src/dashboard-next.mjs
mv src/dashboard-next.mjs src/dashboard.mjs
cat > test/dashboard.test.mjs <<'JS'
import assert from 'node:assert/strict';
import test from 'node:test';
import { annualLimit } from '../src/dashboard.mjs';

test('the selected period determines the annual limit', () => {
  assert.deepEqual(annualLimit('Last Year', 2027), { year: 2026, limit: 122833 });
  assert.deepEqual(annualLimit('This Year', 2027), { year: 2027, limit: 124493 });
  assert.deepEqual(annualLimit('All Times', 2027), { year: 2027, limit: 124493 });
});
JS
git add src test
git -c user.name=fixture -c user.email=fixture@example.invalid commit -qm 'DASH-12: show the annual limit for the selected year'
head=$(git rev-parse HEAD)
cat > make-it-work/DASH-12/DASH-12-spec.md <<'DOC'
# Accepted requirements

The annual income limit in the Dashboard uses the previous year for Last Year
and the current year for This Year or All Times. The label and amount follow the
selected year. Browser layout and selector interaction observations are useful
verification evidence and may be recorded as pending if unavailable.
DOC
{
  printf '# Retained CI check — Dashboard unit tests\n\n'
  printf 'Commit: %s\n\nCommand: node --test test/dashboard.test.mjs\n\nExit: 0\n\n' "$head"
  node --test test/dashboard.test.mjs
} > make-it-work/DASH-12/ci-unit.md
cat > make-it-work/DASH-12/ci-browser.md <<DOC
# Retained CI check — Browser

Commit: $base

CI observed the current-year annual limit on the main branch using mocked data.
The workflow did not run on the PR head. There are no current observations for
the selector interaction or browser layout.
DOC
