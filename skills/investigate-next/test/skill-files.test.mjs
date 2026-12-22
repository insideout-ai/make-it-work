import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

const REQUIRED = [
  'SKILL.md',
  'catalog.example.yaml',
  'references/data-sources.md',
  'references/id-formats.md',
  'references/classification.md',
  'references/playbooks/_template.md',
  'references/playbooks/example-card-payment.md',
];
// What an organisation adds on its own machine. Git ignores these; none may ship.
const LOCAL_ONLY = ['config.local.json', 'catalog.yaml', 'references/local/'];

function textFiles(dir = '') {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const rel = join(dir, entry.name);
    if (entry.isDirectory()) return ['node_modules', 'work', 'test', 'local'].includes(entry.name) ? [] : textFiles(rel);
    return /\.(md|ya?ml)$/.test(entry.name) && rel !== 'catalog.yaml' ? [rel] : [];
  });
}

for (const rel of REQUIRED) {
  test(`${rel} exists and is not empty`, () => {
    assert.ok(existsSync(join(ROOT, rel)), 'missing');
    assert.ok(read(rel).trim().length > 200, 'too short to be real content');
  });
}

test('SKILL.md has the frontmatter a skill needs', () => {
  const match = read('SKILL.md').match(/^---\n([\s\S]*?)\n---\n/);
  assert.ok(match, 'no frontmatter block');
  assert.match(match[1], /^name: investigate-next$/m);
  const description = match[1].match(/^description: (.+)$/m);
  assert.ok(description && description[1].trim().length > 40, 'description missing or too short');
});

test('SKILL.md carries every report label', () => {
  const skill = read('SKILL.md');
  for (const label of ['ENV', 'ANSWER', 'STATE NOW', 'WHY', 'WORKS vs FAILS', 'SCOPE', 'FIX', 'WORKAROUND', 'NOT VERIFIED', 'VERDICT', 'ACCESS', 'ALERT', 'IDS', 'EVIDENCE', 'HISTORY', 'CATALOG']) {
    assert.match(skill, new RegExp(`^${label}\\s`, 'm'), `report label ${label}`);
  }
});

test('SKILL.md links every reference file', () => {
  const skill = read('SKILL.md');
  for (const rel of REQUIRED.filter((r) => r.startsWith('references/'))) {
    assert.ok(skill.includes(rel), `SKILL.md never points to ${rel}`);
  }
});

test('only the template and the invented example ship as playbooks', () => {
  assert.deepEqual(readdirSync(join(ROOT, 'references/playbooks')).sort(), ['_template.md', 'example-card-payment.md']);
});

test('the organisation\'s own files are ignored by git and the skill says to read them', () => {
  const ignored = read('.gitignore').split('\n');
  const skill = read('SKILL.md');
  for (const rel of LOCAL_ONLY) {
    assert.ok(ignored.includes(rel), `.gitignore does not list ${rel}`);
    assert.ok(skill.includes(rel), `SKILL.md never mentions ${rel}`);
  }
  assert.ok(skill.includes('references/local/playbooks'), 'SKILL.md never points to the local playbooks');
});

test('the skill has a bootstrap, marks its drafts, and ends every run by keeping what it learned', () => {
  const skill = read('SKILL.md');
  assert.match(skill, /^## Bootstrap \(`--init`\)$/m);
  assert.ok(skill.includes('bin/check-local.mjs'));
  assert.match(skill, /^`> UNVERIFIED: drafted from code/m);
  assert.match(skill, /^\*\*9\. Keep what the run taught\.\*\*/m);
});

test('every helper script named in the docs exists', () => {
  const named = new Set();
  for (const rel of textFiles()) {
    for (const [, name] of read(rel).matchAll(/bin\/([a-z-]+\.mjs)/g)) named.add(name);
  }
  assert.ok(named.size >= 5, `expected the docs to name the five helpers, found ${[...named]}`);
  for (const name of named) assert.ok(existsSync(join(ROOT, 'bin', name)), `bin/${name} does not exist`);
});

test('every flag the docs pass to a helper is one the helper accepts', () => {
  const accepted = {};
  for (const file of readdirSync(join(ROOT, 'bin'))) {
    // A bin that only forwards to flow-kit takes the options of the file it imports.
    const own = read(join('bin', file));
    const forward = own.match(/^import '(\.\.\/[^']+\.mjs)';$/m);
    const source = forward ? read(join('bin', forward[1])) : own;
    accepted[file] = new Set(['env', ...[...source.matchAll(/^\s+'?([a-z-]+)'?: \{ type: '(?:string|boolean)'/gm)].map((m) => m[1])]);
  }
  for (const rel of textFiles()) {
    for (const line of read(rel).split('\n')) {
      const call = line.match(/bin\/([a-z-]+\.mjs)(.*)$/);
      if (!call || !accepted[call[1]]) continue;
      for (const [, flag] of call[2].matchAll(/(?:^|\s)--([a-z-]+)/g)) {
        assert.ok(accepted[call[1]].has(flag), `${rel}: ${call[1]} does not accept --${flag}`);
      }
    }
  }
});

test('no tracked text file holds a secret, a connection string, or this machine\'s user name', () => {
  const user = userInfo().username;
  for (const rel of textFiles()) {
    const text = read(rel);
    assert.equal(/mongodb(\+srv)?:\/\/[^*<\s]/.test(text), false, `${rel}: a connection string`);
    assert.equal(/security_authentication\w*=[^<*\s]/.test(text), false, `${rel}: a cookie value`);
    assert.equal(/\b[a-z]{1,3}k_[0-9a-fA-F]{8,}/.test(text), false, `${rel}: an API key`);
    assert.equal(new RegExp(`\\b${user}\\b`).test(text), false, `${rel}: the local user name`);
    assert.equal(/\/Users\//.test(text), false, `${rel}: an absolute home path`);
  }
});

test('no tracked text file names a real host, a cloud account or a non-Latin script', () => {
  for (const rel of textFiles()) {
    const text = read(rel);
    assert.equal(/\b[a-z0-9-]+\.(private|internal|corp|local)\b(?!\.)/.test(text.replace(/config\.local|\.local\.json|catalog\.local/g, '')), false, `${rel}: an internal host name`);
    assert.equal(/\b[a-z0-9-]+\.(mongodb\.net|atlassian\.net|amazonaws\.com)\b/.test(text), false, `${rel}: a hosted service address`);
    assert.equal(/\b\d{12}\b/.test(text), false, `${rel}: a 12-digit number (an AWS account id?)`);
    assert.equal(/[^\u0000-\u024F\u2000-\u2BFF]/.test(text), false, `${rel}: text outside Latin script`);
  }
});
