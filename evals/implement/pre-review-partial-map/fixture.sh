#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../final-sync-partial-map/fixture.sh"
node --input-type=module - <<'JS'
import {readFile,writeFile} from 'node:fs/promises';
const p='make-it-work/DEMO/DEMO-state.md';
let s=await readFile(p,'utf8');
s=s.replace('phase: final-sync','phase: review').replace('review: clean','review: not-started');
s=s.replace('| review | final-sync | Review cycle 1 clean |','| execute | review | Synthetic pre-review documentation preparation; independent review pending |');
await writeFile(p,s);
JS
