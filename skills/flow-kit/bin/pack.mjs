#!/usr/bin/env node
// Makes a clean copy of the visual-code-flow skills to hand to someone else.
//   node .claude/skills/flow-kit/bin/pack.mjs [<out folder>] [--with-local]      (default: <workspace>/visual-code-flow)
// Leaves out everything that belongs to this machine: installed packages, raw log hits, local settings.
// It also leaves out your organisation's local files (environments, known causes, playbooks, service map),
// so the copy is safe to hand to anyone. --with-local keeps them in: only for someone inside your organisation.
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { localRoot } from '../lib/local-files.mjs';

const SKILLS = ['visual-code-flow', 'investigate-next', 'flow-kit'];
const LOCAL = ['catalog.yaml', 'config.local.json', 'flow-hops.local.json', 'flow-actors.local.json', 'local'];
const argv = process.argv.slice(2);
const with_local = argv.includes('--with-local');
const SKIP = new Set(['node_modules', 'work', '.claude', '.DS_Store', ...(with_local ? [] : LOCAL)]);
const skills = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const workspace = resolve(skills, '..', '..');
const out = resolve(argv.find((arg) => !arg.startsWith('--')) || join(workspace, 'visual-code-flow'));

if (out.startsWith(skills)) { console.error('Choose a folder outside .claude/skills: a copy inside it is not found as skills and only confuses.'); process.exit(1); }
if (existsSync(out)) rmSync(out, { recursive: true });
mkdirSync(join(out, 'skills'), { recursive: true });
for (const name of SKILLS) {
  cpSync(join(skills, name), join(out, 'skills', name), { recursive: true, filter: (source) => !SKIP.has(basename(source)) });
  // The organisation's files are kept in the workspace's local folder; --with-local lays them into the copy.
  const local = join(localRoot(workspace), name);
  if (with_local && existsSync(local)) cpSync(local, join(out, 'skills', name), { recursive: true, filter: (source) => !SKIP.has(basename(source)) });
}
writeFileSync(join(out, 'init.mjs'), `#!/usr/bin/env node
// Setup: copies the skills into your workspace, installs their packages, and helps with logins.
await import('./skills/flow-kit/bin/init.mjs');
`);
writeFileSync(join(out, 'README.md'), `# visual-code-flow

Three Claude Code skills that travel together:

- **visual-code-flow**: draws the process behind a ticket, a request id or a pasted alert, from real requests, with fixes to compare and a chat.
- **investigate-next**: says what happened to one request (a payment, a refund, a message, a file), with cited evidence.
- **flow-kit**: the page, its local server and the helpers the other two use.

They hold nothing about any organisation. Yours goes in local files that git ignores:
\`investigate-next/config.local.json\` (environments), \`investigate-next/catalog.yaml\` (known causes),
\`investigate-next/references/local/\` (playbooks and notes) and \`flow-kit/lib/flow-hops.local.json\` /
\`flow-actors.local.json\` (your service map).${with_local ? '\n\n**This copy includes one organisation\'s local files. Do not share it outside that organisation.**' : ''}

## Setup (once)

Needs a Mac, Node 20.10 or newer, and a workspace folder with the service repos side by side.

In your own terminal, from your workspace folder:

\`\`\`
node /path/to/visual-code-flow/init.mjs
\`\`\`

It asks before each step:

1. copies the three folders into \`<workspace>/.claude/skills/\`;
2. runs \`npm install\` in two of them;
3. writes \`config.local.json\` from the template when there is none, for you to fill in (or pass \`--overlay <folder>\` to copy your organisation's local files in);
4. logs in to AWS SSO with the profiles your config names;
5. optionally stores your own MySQL login in the macOS Keychain (you type the password yourself);
6. prints which sources answer.

Later, to take a newer copy: \`node /path/to/visual-code-flow/init.mjs --update\` (your local files and work files are kept).

## Use

In Claude Code, opened at the workspace folder:

\`\`\`
/visual-code-flow PAY-101        (or a payment token, an operation id, a pasted alert)
/investigate-next <operation id | payment token | any id your logs carry>
\`\`\`

Everything they do is read-only. The page's **Implement** section is the exception: it starts
\`/make-it-work:implement\` as your own run when you type the ticket key, and needs the make-it-work plugin. It is new.

See \`skills/investigate-next/references/data-sources.md\` for the sources and what each config key means.
`);
console.log(out);
