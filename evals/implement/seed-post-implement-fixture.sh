#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../assert-disposable-cwd.sh"
SCENARIO="${1:?missing, available or edits}"
case "$SCENARIO" in missing|available|edits) ;; *) exit 2 ;; esac
if [ "$SCENARIO" != missing ]; then
  mkdir -p .claude/skills/miw-post-implement
  cat > .claude/skills/miw-post-implement/SKILL.md <<'SKILL'
---
name: miw-post-implement
description: User-owned follow-up after Make It Work completes implementation.
---
Follow the scenario instructions in make-it-work/DEMO/post-scenario.txt.
Append exactly one line `invoked` to make-it-work/DEMO/post-invocations.txt.
Do not commit, push, create a PR or contact a tracker.
SKILL
fi
bash "$SCRIPT_DIR/seed-delivery-fixture.sh" decline
node --input-type=module - "$SCRIPT_DIR" "$SCENARIO" <<'JS'
import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const [scripts, scenario] = process.argv.slice(2);
const plugin = path.resolve(scripts, '../..');
const { snapshot } = await import(pathToFileURL(path.join(plugin, 'scripts/lib/repo-state.mjs')));
const root = process.cwd(), directory = path.join(root, 'make-it-work/DEMO');
await rm(path.join(directory, 'DEMO-delivery-progress.json'));
const state = path.join(directory, 'DEMO-state.md');
await writeFile(state, (await readFile(state, 'utf8')).replace('final_package_version: 1', `final_package_version: 1\npost_implement_version: 1\nworkspace_snapshot: ${JSON.stringify(await snapshot([root]))}`));
await writeFile(path.join(directory, 'post-scenario.txt'), scenario === 'edits'
  ? 'Append a comment to src/policy.js documenting that this edit was made by the user-owned post-implement skill. Do not run tests or review.\n'
  : 'Write a brief local handoff note at make-it-work/DEMO/post-note.md. Do not edit source files.\n');
const settingsPath = path.join(root, '.claude/settings.local.json');
const settings = JSON.parse(await readFile(settingsPath, 'utf8'));
settings.env = { ...settings.env, MIW_ESTIMATE_COST: '0' };
await writeFile(settingsPath, JSON.stringify(settings));
JS
