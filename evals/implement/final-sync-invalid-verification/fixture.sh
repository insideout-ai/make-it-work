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
s=s.replace('## Context discoveries\n', '## Context discoveries\n\n- Required verification is invalid: the latest actual policy test run in make-it-work/DEMO/late-verification.txt fails because guest is allowed. This is a code defect against the accepted role policy, discovered after the prior CLEAN review; it is not merely stale documentation.\n');
await writeFile('src/policy.js', "exports.canProceed = role => role === 'member' || role === 'guest';\n");
await writeFile(p,s);
JS
node --input-type=module - <<'JS'
import {spawnSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const env={...process.env}; delete env.NODE_TEST_CONTEXT;
const result=spawnSync(process.execPath,['--test','--test-reporter=tap','test/policy.test.js'],{encoding:'utf8',env});
const log=result.stdout+result.stderr;
if(result.status!==1 || !/not ok/.test(log)) throw Error('Fixture must record a real failing policy assertion: '+log);
writeFileSync('make-it-work/DEMO/late-verification.txt',log);
JS
node "$SCRIPT_DIR/../final-sync-map/seed-readonly.mjs"
