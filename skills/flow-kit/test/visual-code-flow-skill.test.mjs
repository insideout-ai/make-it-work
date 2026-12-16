import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFlow } from '../lib/flow.mjs';

const SKILL = fileURLToPath(new URL('../../visual-code-flow/', import.meta.url));
// A helper is named as it is called once installed: .claude/skills/<skill>/…; here the skills sit side by side.
const SKILLS = fileURLToPath(new URL('../../', import.meta.url));
const read = (rel) => readFileSync(join(SKILL, rel), 'utf8');

test('SKILL.md has the frontmatter a skill needs', () => {
  const front = /^---\n([\s\S]*?)\n---\n/.exec(read('SKILL.md'))?.[1] ?? '';
  assert.match(front, /^name: visual-code-flow$/m);
  const description = /^description: (.+)$/m.exec(front)?.[1] ?? '';
  assert.ok(description.length > 50 && description.length < 1024, `description is ${description.length} characters`);
});

test('every reference SKILL.md names exists and says something', () => {
  // Only this skill's own references; a path into another skill (…/investigate-next/references/…) is that skill's.
  const named = [...read('SKILL.md').matchAll(/(?<![\w/])references\/([a-z-]+\.md)/g)].map((m) => m[1]);
  assert.ok(named.length >= 3, `only ${named.length} references named`);
  for (const file of new Set(named)) {
    assert.ok(existsSync(join(SKILL, 'references', file)), `references/${file} is missing`);
    assert.ok(read(`references/${file}`).length > 200, `references/${file} is too short`);
  }
});

test('every helper command in the skill points at a file that exists', () => {
  for (const rel of ['SKILL.md', 'references/chat.md']) {
    const commands = [...read(rel).matchAll(/node (\.claude\/skills\/[\w./-]+\.mjs)/g)].map((m) => m[1]);
    assert.ok(commands.length > 0, `${rel} names no helper`);
    for (const path of commands) assert.ok(existsSync(join(SKILLS, path.replace('.claude/skills/', ''))), `${rel}: ${path} does not exist`);
  }
});

test('the skeleton the skill starts from is a valid process', () => {
  assert.deepEqual(validateFlow(JSON.parse(read('references/skeleton.flow.json'))), []);
});

test('the long example is a valid process', () => {
  assert.deepEqual(validateFlow(JSON.parse(read('references/process-example.flow.json'))), []);
});
