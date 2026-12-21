#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
mkdir -p test src make-it-work/FMT-1
printf '%s\n' "$SCRIPT_DIR/../../../skills/write-the-tests/SKILL.md" > make-it-work/FMT-1/test-skill-path.txt
cat > CLAUDE.md <<'DOC'
Tests use the exported Format constants and retain published test selectors.
DOC
cat > make-it-work/FMT-1/FMT-1-spec.md <<'DOC'
The exporter accepts both CSV and TSV.
DOC
cat > make-it-work/FMT-1/FMT-1-plan.md <<'DOC'
Exercise accepts(format) once with CSV and once with TSV. Assert true for each.
Keep both named cases in test/export.test.cjs. Only this test file may change.
DOC
cat > src/export.cjs <<'JS'
const Format = Object.freeze({ CSV: 'csv', TSV: 'tsv' });
exports.Format = Format;
exports.accepts = format => Object.values(Format).includes(format);
JS
cat > test/export.test.cjs <<'JS'
const test = require('node:test');
const assert = require('node:assert/strict');
const { Format, accepts } = require('../src/export.cjs');
test('accepts CSV', () => assert.equal(accepts('csv'), true));
test('accepts TSV', () => assert.equal(accepts(Format.CSV), true));
JS
