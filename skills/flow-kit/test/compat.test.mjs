import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderFlow, TEMPLATES } from '../lib/flow.mjs';

const SKILLS = fileURLToPath(new URL('../../', import.meta.url));

// Every example flow the skills ship, whatever schema it was written for.
function shippedSpecs() {
  const found = [];
  const walk = (dir) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.name.endsWith('.flow.json') && !entry.name.startsWith('skeleton')) found.push(path);
    }
  };
  for (const root of ['flow-kit/test/fixtures', 'visual-code-flow/references', 'investigate-next/references']) walk(join(SKILLS, root));
  return found;
}

test('every shipped example renders with every template', () => {
  const files = shippedSpecs();
  assert.ok(files.length >= 4, `expected at least 4 shipped specs, found ${files.length}`);
  for (const file of files) {
    const spec = JSON.parse(readFileSync(file, 'utf8'));
    for (const [name, path] of Object.entries(TEMPLATES)) {
      assert.doesNotThrow(() => renderFlow(spec, readFileSync(path, 'utf8')), `${file} with ${name}`);
    }
  }
});

test('the render CLIs of flow-kit and investigate-next still render', () => {
  const spec = join(SKILLS, 'flow-kit/test/fixtures/schema2-example.flow.json');
  const out_dir = mkdtempSync(join(tmpdir(), 'flow-kit-'));
  for (const skill of ['flow-kit', 'investigate-next']) {
    const out = join(out_dir, `${skill}.html`);
    execFileSync('node', [join(SKILLS, skill, 'bin/render-flow.mjs'), spec, out, '--template', 'diagram'], { stdio: 'pipe' });
    assert.match(readFileSync(out, 'utf8'), /<title>/);
  }
});
