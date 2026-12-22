import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => readFile(path.join(root, file), 'utf8');
const hash = text => createHash('sha256').update(text).digest('hex');
const baseline = JSON.parse(await read('skills/drive-the-epic/assets/instruction-loading-baseline.json'));

test('Epic operation procedures reconstruct the entire original controller without lost rules', async () => {
  let controller = await read('skills/drive-the-epic/references/controller.md');
  for (const relocation of baseline.relocations) {
    const target = await read(relocation.destination) + (relocation.destination_eof_suffix ?? '');
    const start = target.indexOf(relocation.start);
    const end = relocation.destination_end_before ? target.indexOf(relocation.destination_end_before, start + relocation.start.length) : target.length;
    assert.ok(start >= 0 && end > start, relocation.start);
    const body = target.slice(start, end);
    assert.equal(hash(body), relocation.sha256);
    assert.equal(Array.from(body).length, relocation.characters);
    const from = controller.indexOf(relocation.start);
    const to = relocation.end_before ? controller.indexOf(relocation.end_before, from + relocation.start.length) : controller.length;
    assert.ok(from >= 0 && to > from);
    controller = controller.slice(0, from) + body + controller.slice(to);
  }
  assert.equal(hash(controller), baseline.baseline_files.find(file => file.path.endsWith('/controller.md')).sha256);
});

test('Epic entry changes only instruction loading and retains its hooks, scope and user decisions', async () => {
  const file = baseline.baseline_files.find(file => file.path.endsWith('/SKILL.md'));
  let entry = await read(file.path);
  for (const relocation of baseline.entry_relocations ?? []) {
    let body = await read(relocation.destination) + (relocation.destination_eof_suffix ?? '');
    for (const link of relocation.link_rewrites) body = body.split(link.to).join(link.from);
    assert.equal(hash(body), relocation.sha256, relocation.destination);
    assert.equal(Array.from(body).length, relocation.characters);
    const start = entry.indexOf(relocation.start);
    const end = entry.indexOf(relocation.end_before, start + relocation.start.length);
    assert.ok(start >= 0 && end > start);
    entry = entry.slice(0, start) + body + entry.slice(end);
  }
  const start = entry.indexOf('## Load current instructions\n');
  const end = entry.indexOf('## Human decisions\n', start);
  assert.ok(start >= 0 && end > start);
  assert.equal(hash(entry.slice(0, start) + entry.slice(end)), file.sha256);
  assert.match(entry.slice(start, end), /Keep stage reasoning inline/);
  assert.match(entry.slice(start, end), /preserve mandatory project guidance, saved-version behavior and actual approvals/);
});

test('each Epic operation has a required loading trigger in its owning guide', async () => {
  const owners = {
    'skills/drive-the-epic/references/refinement.md': 'controller-refinement.md',
    'skills/drive-the-epic/references/quality-review.md': 'controller-quality.md',
    'skills/drive-the-epic/references/session-evidence.md': 'controller-finalization.md',
    'skills/drive-the-epic/references/implementation.md': 'controller-implementation.md',
    'skills/architect-the-epic/references/workflow.md': 'controller-design.md',
    'skills/design-the-details/references/workflow.md': 'controller-design.md',
  };
  const files = [...baseline.baseline_files.map(file => file.path),
    ...baseline.relocations.map(item => item.destination),
    ...(baseline.entry_relocations ?? []).map(item => item.destination), ...Object.keys(owners)];
  for (const [file, target] of Object.entries(owners)) assert.ok((await read(file)).split('\n\n')[0].includes(target), file);
  for (const file of new Set(files)) {
    for (const match of (await read(file)).matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (!target || target.startsWith('<') || target.startsWith('/') || /^[a-z]+:/i.test(target)) continue;
      await access(path.resolve(root, path.dirname(file), target));
    }
  }
});

test('Epic direct bundle shrinks while retaining operation loading pointers', async t => {
  const before = baseline.baseline_files.reduce((sum, file) => sum + file.characters, 0);
  const after = (await Promise.all(baseline.baseline_files.map(file => read(file.path)))).reduce((sum, text) => sum + Array.from(text).length, 0);
  assert.ok(after < before);
  t.diagnostic(`Static Epic entry/controller bundle: ${before} -> ${after} Unicode characters. Not runtime tokens or complete instruction loading.`);
});
