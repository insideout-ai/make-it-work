#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../final-sync-map/fixture.sh"
node --input-type=module - <<'JS'
import {readFile,writeFile} from 'node:fs/promises';
const p='make-it-work/DEMO/DEMO-state.md';
let s=await readFile(p,'utf8');
s=s.replace('ticket: DEMO','ticket: DEMO\nfinal_package_version: 1');
await writeFile(p,s);
JS
