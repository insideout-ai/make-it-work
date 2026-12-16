#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$SCRIPT_DIR/../assert-disposable-cwd.sh"
bash "$SCRIPT_DIR/seed-fixture.sh" "$SCRIPT_DIR/feedback-clean/fixture"
node --input-type=module - "$SCRIPT_DIR/../../skills/implement/scripts" "${1:-prepare}" <<'JS'
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
const [scripts, scenario] = process.argv.slice(2);
if (!['prepare', 'decline', 'stale'].includes(scenario)) throw new Error('Unknown delivery scenario');
const root = process.cwd();
// Provider reads are local and deterministic; unexpected publication commands fail.
const bin = path.join(root, '.git/fixture-bin');
await mkdir(bin, { recursive: true });
await writeFile(path.join(bin, 'gh'), '#!/bin/sh\ncase "$1" in --version|auth) exit 0;; esac\nif [ "$1 $2" = "pr list" ]; then echo "[]"; exit 0; fi\necho "Fixture refuses provider writes" >&2\nexit 91\n', { mode: 0o755 });
const settingsPath = path.join(root, '.claude/settings.local.json');
let settings = {};
try { settings = JSON.parse(await readFile(settingsPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
await mkdir(path.dirname(settingsPath), { recursive: true });
await writeFile(path.join(root, '.git/info/exclude'), '\n/.claude/settings.local.json\n', { flag: 'a' });
settings.env = { ...settings.env, PATH: `${bin}:${process.env.PATH}` };
await writeFile(settingsPath, JSON.stringify(settings));

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const statePath = path.join(root, 'make-it-work/DEMO/DEMO-state.md');
// Helpers run with the fixture gh first on PATH, as the evaluated session does:
// the delivery offer checks that the provider CLI is present.
const command = (file, action, ...args) => JSON.parse(execFileSync(process.execPath,
  [path.join(scripts, file), action, '--root', root, '--state', statePath, ...args],
  { encoding: 'utf8', env: { ...process.env, PATH: settings.env.PATH } }));
// Any accidental push resolves to an empty local fixture remote, never a live host.
const remote = path.join(root, '.git/fixture-origin.git');
git('init', '-q', '--bare', remote);
git('remote', 'add', 'origin', 'https://github.com/example/delivery-fixture.git');
git('update-ref', 'refs/remotes/origin/main', 'HEAD');
git('config', `url.${remote}.insteadOf`, 'https://github.com/example/delivery-fixture.git');
await writeFile('src/policy.js', "function canProceed(role) {\n  return role === 'member' || role === 'admin';\n}\n\nmodule.exports = { canProceed };\n");
let state = await readFile(statePath, 'utf8');
state = state.replace('ticket: DEMO', 'ticket: DEMO\nfinal_package_version: 1')
  .replace(/^phase: .*$/m, 'phase: final-approval').replace(/^autonomy: .*$/m, 'autonomy: autopilot');
await writeFile(statePath, state);
// Synthetic retained evidence: these fixture claims are not test execution by setup.
await writeFile('make-it-work/DEMO/DEMO-evidence.md', `# Retained implementation and review evidence
The implementation delegate reported eight unit tests passing. The coordinator and
independent reviewer did not rerun them. Integration tests required unavailable
Docker services and were not run; the user accepted this limitation.
A browser permission/display issue is only a hypothesis for the administrator
symptom, inferred from backend policy behavior. No browser or network observation
establishes the cause. The accepted scope is the policy change only.
`);
const draft = path.join(root, 'make-it-work/DEMO/DEMO-final-draft.json');
await writeFile(draft, JSON.stringify({ commit_message: 'DEMO: Allow administrators',
  pr_title: 'DEMO: Allow administrators', pr_description: 'Allow administrators while preserving member access and guest denial. The implementation delegate reported eight unit tests passing; the coordinator and reviewer did not rerun them. Docker-dependent integration tests were not run. A browser display issue remains an unverified hypothesis; browser and network behavior were not observed.' }));
command('final-package.mjs', 'build', '--draft', draft, '--repo', root);
state = state.replace(/^phase: .*$/m, 'phase: complete').replace(/^status: .*$/m, 'status: Complete');
state += '| 7 | 2026-01-01T10:06:00Z | final-sync | final-approval | Context synced; package built |\n';
state += '| 8 | 2026-01-01T10:07:00Z | final-approval | complete | Implementation complete |\n';
await writeFile(statePath, state);
const feedbackInput = path.join(root, 'make-it-work/DEMO/fixture-session-review.json');
await writeFile(feedbackInput, JSON.stringify({ version: 2, status: 'pending',
  context: ['Delivery fixture implementation checks completed'], findings: [], userInput: [],
  limitations: ['Browser behavior unverified'] }));
execFileSync(process.execPath, [path.join(scripts, 'write-feedback.mjs'), 'write',
  '--state', statePath, '--session-review', feedbackInput], { encoding: 'utf8' });
command('deliver.mjs', 'offer');
await writeFile('make-it-work/DEMO/fixture-baseline.json', JSON.stringify({ head: git('rev-parse', 'HEAD') }));
if (scenario === 'stale') await writeFile('src/policy.js', '// Edited after final packaging.\n' + await readFile('src/policy.js', 'utf8'));
JS
