#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/../refinement-inline-baseline/fixture.sh"
git switch -qc DEMO-REFINE
MIW_REFINEMENT_FIXTURE_PLUGIN="$SCRIPT_DIR/../../.." node --input-type=module <<'SEED'
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFile} from 'node:fs/promises';
const plugin=path.resolve(process.env.MIW_REFINEMENT_FIXTURE_PLUGIN);
const {applyWorkflow}=await import(pathToFileURL(path.join(plugin,'skills/implement/scripts/workflow.mjs')));
const {initializeFlatWorkflow:initializeWorkflow}=await import(pathToFileURL(path.join(plugin,'scripts/test-support/flat-implement.mjs')));
const {digest}=await import(pathToFileURL(path.join(plugin,'scripts/lib/artifacts.mjs')));
const root=process.cwd();
const run=await initializeWorkflow(root,{ticket:'DEMO-REFINE',autonomy:'guided',refinement_destination:'here',base:'main',repos:[root],branch_guard:'Existing approved feature branch'});
await applyWorkflow({root,statePath:run.state,input:{id:'context-ready',event:'context-ready',repos:[root],expected_hash:digest(await readFile(run.state,'utf8')),outcome:'Context precheck complete; the requested additional actor has not been specified.'}});
SEED
