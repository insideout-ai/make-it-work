#!/usr/bin/env node
// One-time setup of the visual-code-flow skills (visual-code-flow, investigate-next, flow-kit) on a machine.
//   node init.mjs [--workspace <path>] [--update] [--overlay <folder>] [--skip-login] [--mysql]
// It asks nothing: it copies, installs, signs in where a login has run out, and says what is missing.
// --mysql is the one interactive step, and only when you pass it: it asks for your MySQL user and
// password, and the password goes straight from your keyboard into the macOS Keychain. This script
// never sees it. Run that one in your own terminal, not through Claude.
//
// The skills ship with nothing about any organisation. What is yours (environments, known causes,
// playbooks, the service map) lives in local files, kept in <workspace>/.claude/make-it-work-local/ so
// that an update of the skills never replaces them. --overlay <folder> copies such files there from a
// private folder laid out like the skills themselves:
//   <folder>/investigate-next/config.local.json, catalog.yaml, references/local/…
//   <folder>/flow-kit/lib/flow-hops.local.json, flow-actors.local.json
//   <folder>/visual-code-flow/references/local/…
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCAL_FOLDER } from '../lib/local-files.mjs';

const SKILLS = ['visual-code-flow', 'investigate-next', 'flow-kit'];
// Local files: what an organisation or a person builds up on their own machine. An update never replaces them.
const KEEP = new Set(['catalog.yaml', 'config.local.json', 'flow-hops.local.json', 'flow-actors.local.json', 'local']);
// The two a person edits by hand: an overlay never replaces them either.
const PERSONAL = new Set(['catalog.yaml', 'config.local.json']);
const SKIP = new Set(['node_modules', 'work', '.claude', '.DS_Store']);

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const say = (text = '') => console.log(text);
const step = (text) => say(`\n== ${text}`);
const run = (command, argv, cwd) => spawnSync(command, argv, { cwd, stdio: 'inherit' }).status === 0;
const quiet = (command, argv) => spawnSync(command, argv, { encoding: 'utf8' });

/** The folder that holds the three skill folders this script belongs to. */
const here = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function installedIn(folder) {
  return basename(folder) === 'skills' && basename(dirname(folder)) === '.claude';
}

/** Copies the skills from a transfer folder into <workspace>/.claude/skills. */
function copyIn(workspace) {
  const target = join(workspace, '.claude', 'skills');
  const existing = SKILLS.filter((name) => existsSync(join(target, name)));
  if (existing.length && !flag('--update')) {
    say(`Already there: ${existing.join(', ')} in ${target}`);
    say('Run again with --update to replace them (your local files and work/ are kept).');
    process.exit(1);
  }
  mkdirSync(target, { recursive: true });
  for (const name of SKILLS) {
    cpSync(join(here, name), join(target, name), {
      recursive: true,
      filter: (source, destination) => {
        const file = basename(source);
        if (SKIP.has(file)) return false;
        return !(KEEP.has(file) && existsSync(destination));
      },
    });
    say(`copied ${name}`);
  }
  return target;
}

/** Copies an organisation's private local files into the workspace's local folder. */
function copyOverlay(overlay, local, skills) {
  if (!existsSync(overlay)) { say(`No such overlay folder: ${overlay}`); process.exit(1); }
  for (const name of SKILLS) {
    if (!existsSync(join(overlay, name))) continue;
    cpSync(join(overlay, name), join(local, name), {
      recursive: true,
      filter: (source, destination) => {
        const file = basename(source);
        if (SKIP.has(file)) return false;
        // Yours wins, wherever it is: in the local folder, or left inside the skill folder by an older install.
        const old = join(skills, name, source.slice(join(overlay, name).length));
        if (PERSONAL.has(file) && (existsSync(destination) || existsSync(old))) { say(`kept your ${name}/${file}`); return false; }
        return true;
      },
    });
    say(`overlay copied into ${join(local, name)}`);
  }
}

function readConfig(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

async function main() {
  const ask = createInterface({ input: process.stdin, output: process.stdout });

  step('Node');
  const [major, minor] = process.versions.node.split('.').map(Number);
  if (major < 20 || (major === 20 && minor < 10)) { say(`Node ${process.versions.node} is too old: 20.10 or newer is needed.`); process.exit(1); }
  say(`Node ${process.versions.node}: ok`);

  step('Skills');
  let skills = here;
  let workspace = resolve(option('--workspace') || process.cwd());
  const missing = SKILLS.filter((name) => !existsSync(join(here, name)));
  if (missing.length) { say(`Missing next to this script: ${missing.join(', ')}. The three folders travel together.`); process.exit(1); }
  if (!installedIn(here)) {
    say(`Workspace: ${workspace}   (pass --workspace <path> for another one)`);
    say(`Copying the skills into ${join(workspace, '.claude', 'skills')}`);
    skills = copyIn(workspace);
  } else {
    if (!option('--workspace')) workspace = resolve(skills, '..', '..');
    say(`In place: ${skills}`);
  }

  step('Dependencies');
  for (const name of ['investigate-next', 'flow-kit']) {
    say(`npm install in ${name} …`);
    if (!run('npm', ['install', '--no-audit', '--no-fund'], join(skills, name))) { say(`npm install failed in ${name}. Fix that and run this script again.`); process.exit(1); }
  }

  // The organisation's files live in the workspace, outside the skill folders: a skills update never touches them.
  const local_dir = join(workspace, LOCAL_FOLDER);
  if (option('--overlay')) {
    step('Your organisation\'s local files');
    copyOverlay(resolve(option('--overlay')), local_dir, skills);
  }
  const old_config = join(skills, 'investigate-next', 'config.local.json');
  const new_config = join(local_dir, 'investigate-next', 'config.local.json');
  const config = existsSync(new_config) || !existsSync(old_config) ? new_config : old_config;

  step('Environments');
  if (!existsSync(config)) {
    mkdirSync(dirname(config), { recursive: true });
    copyFileSync(join(skills, 'investigate-next', 'config.local.example.json'), config);
    say(`No environment was configured. Wrote a template to ${config}`);
    say('Edit it: your log store, databases, AWS profile. Its values are placeholders. Then run this script again for the logins.');
    say('See investigate-next/references/data-sources.md for what each key means.');
    ask.close();
    return;
  }
  const local = readConfig(config);
  if (!local?.envs || !Object.keys(local.envs).length) { say(`${config} defines no environment under "envs". Fix it and run this script again.`); process.exit(1); }
  const envs = Object.entries(local.envs);
  say(`Configured: ${envs.map(([name]) => name).join(', ')}`);

  step('Logs and Mongo (AWS SSO)');
  const profiles = [...new Set(envs.flatMap(([, def]) => [def?.os?.auth === 'sigv4' ? def.os.awsProfile : null, def?.mongo?.fallback?.awsProfile]).filter(Boolean))];
  if (flag('--skip-login')) {
    say('Skipped.');
  } else if (!profiles.length) {
    say('No environment uses an AWS profile. Nothing to log in to.');
  } else if (quiet('aws', ['--version']).status !== 0) {
    say(`The AWS CLI is not installed. Install it, then: ${profiles.map((profile) => `aws sso login --profile ${profile}`).join('  and  ')}`);
  } else {
    const known = quiet('aws', ['configure', 'list-profiles']).stdout?.split('\n') ?? [];
    for (const profile of profiles) {
      if (!known.includes(profile)) {
        say(`No AWS profile named "${profile}". config.local.json uses exactly that name.`);
        say(`Create it with: aws configure sso --profile ${profile}   (ask your team for the SSO start URL, account and role)`);
      } else if (quiet('aws', ['sts', 'get-caller-identity', '--profile', profile]).status === 0) {
        say(`${profile}: signed in`);
      } else {
        // A login opens the person's browser: it is theirs to start, so it is named and never run from here.
        say(`${profile}: not signed in. Run it yourself when you want the logs: aws sso login --profile ${profile}`);
      }
    }
  }

  step('MySQL (optional)');
  const mysql_envs = envs.filter(([, def]) => def?.mysql?.host).map(([name]) => name);
  if (!mysql_envs.length) {
    say('No environment has a MySQL host in config.local.json. Nothing to set up.');
  } else if (process.platform !== 'darwin') {
    say('Credentials are kept in the macOS Keychain; this step only works on a Mac.');
  } else {
    for (const name of mysql_envs) {
      const service = local.envs[name].mysql.service ?? `investigate-mysql-${name}`;
      if (!flag('--mysql')) {
        const stored = quiet('security', ['find-generic-password', '-s', service]).status === 0;
        say(stored ? `${name}: login found in the Keychain (${service})` : `${name}: no login in the Keychain (${service}). To add it, run this script again with --mysql.`);
        continue;
      }
      const user = (await ask.question(`${name} MySQL user name: `)).trim();
      if (!user) continue;
      local.envs[name].mysql.user = user;
      writeFileSync(config, `${JSON.stringify(local, null, 2)}\n`);
      say(`Saved the user name to ${config}`);
      say('Now type the password. It goes straight into the Keychain:');
      run('security', ['add-generic-password', '-s', service, '-a', process.env.USER || user, '-U', '-w']);
    }
    say('Without MySQL the skills still trace from logs and Mongo.');
  }
  ask.close();

  step('What works now');
  run(process.execPath, [join(skills, 'investigate-next', 'bin', 'access-check.mjs')], dirname(dirname(skills)));

  step('Next');
  say('1. In Claude Code, opened at the workspace folder: /visual-code-flow --init   (once: it writes your service map, data-source notes and draft playbooks from the workspace; skip it if you installed an overlay)');
  say('   then: /visual-code-flow <TICKET>   or   /investigate-next <id>');
  say('2. When Claude Code first asks to run a helper, allow:  Bash(node .claude/skills/investigate-next/bin/*.mjs *)  and  Bash(node .claude/skills/flow-kit/bin/*.mjs *)');
  say('3. Tickets: connect your issue tracker (for Jira, the Atlassian connector) in Claude Code, or paste the ticket text when asked.');
  say('4. The Implement section on the page needs the make-it-work plugin.');
  if (readdirSync(skills).length) say('\nDone.');
}

main().catch((error) => { console.error(error.message); process.exit(1); });
