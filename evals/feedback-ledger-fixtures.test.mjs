import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, rm, readdir } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { gradeHeadlessLocal, parseGrader } from './grade-headless.mjs';

for (const scenario of ['split-recommend', 'duplicate-source']) {
  test(`split ledger ${scenario}: disposable fixture and source identity`, async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'miw-ledger-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const dir = path.join(import.meta.dirname, 'feedback-on-session', `feedback-maintainer-${scenario}`);
    const fixture = path.join(dir, 'fixture.sh');
    assert.notEqual(spawnSync('bash', [fixture], { cwd: path.dirname(import.meta.dirname) }).status, 0);
    execFileSync('bash', [fixture], { cwd: root });
    if (scenario === 'duplicate-source') {
      const input = await readFile(path.join(root, 'renamed-feedback.md'));
      const hash = createHash('sha256').update(input).digest('hex');
      assert.match(await readFile(path.join(root, 'docs/workflow-findings/reviews/index.md'), 'utf8'), new RegExp(hash));
      assert.match(await readFile(path.join(root, 'docs/workflow-findings/reviews/R099.md'), 'utf8'), new RegExp(hash));
    } else {
      assert.match(await readFile(path.join(root, 'docs/workflow-findings.md'), 'utf8'), /workflow-findings\/findings\/WF-001.md/);
      assert.match(await readFile(path.join(root, 'docs/workflow-findings/findings/WF-001.md'), 'utf8'), /cause Unknown/);
    }
  });
}
test('privacy grader rejects private identifiers in supporting records', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-ledger-privacy-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [path.join(import.meta.dirname, 'feedback-on-session/feedback-maintainer-split-recommend/fixture.sh')], { cwd: root });
  const rule = parseGrader(await readFile(path.join(import.meta.dirname, 'feedback-on-session/feedback-maintainer-followup-gaps/graders/sanitized-ledger.md'), 'utf8'), 'privacy');
  assert.equal((await gradeHeadlessLocal(rule, { fixtureDir: root })).passed, true);
  await writeFile(path.join(root, 'docs/workflow-findings/findings/WF-001.md'), 'Private ORBIT-742 identifier');
  assert.equal((await gradeHeadlessLocal(rule, { fixtureDir: root })).passed, false);
});

test('maintainer ledger finding coverage and relative links remain intact', async () => {
  const { readdir, stat } = await import('node:fs/promises');
  const repo = path.dirname(import.meta.dirname);
  const entry = path.join(repo, 'docs/workflow-findings.md');
  const main = await readFile(entry, 'utf8');
  // Legacy checkouts still use one file. Split checkouts must have one detail per summary.
  if (!main.includes('workflow-findings/findings/')) return;
  const findingDir = path.join(repo, 'docs/workflow-findings/findings');
  const ids = [...main.matchAll(/^### (WF-\d{3}) /gm)].map(m => m[1]).sort();
  assert.equal(new Set(ids).size, ids.length);
  const files = (await readdir(findingDir)).filter(f => /^WF-\d{3}\.md$/.test(f)).map(f => f.slice(0, -3)).sort();
  assert.deepEqual(ids, files);
  const walk = async dir => {
    const found = [];
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const file = path.join(dir, item.name);
      if (item.isDirectory()) found.push(...await walk(file));
      else if (item.name.endsWith('.md')) found.push(file);
    }
    return found;
  };
  const slug = s => s.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
  for (const file of [entry, ...await walk(path.join(repo, 'docs/workflow-findings'))]) {
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(/\]\(([^)\s]+)\)/g)) {
      const dest = match[1];
      if (/^[a-z]+:|^\//i.test(dest)) continue;
      const [relative, anchor] = dest.split('#');
      const target = relative ? path.resolve(path.dirname(file), relative) : file;
      assert.ok((await stat(target)).isFile(), `${file}: ${dest}`);
      if (anchor) {
        const content = await readFile(target, 'utf8');
        const anchors = new Set([...content.matchAll(/^#+ (.+)$/gm)].map(m => slug(m[1])));
        for (const m of content.matchAll(/<a id="([^"]+)"/g)) anchors.add(m[1]);
        assert.ok(anchors.has(anchor), `${file}: missing ${dest}`);
      }
    }
  }
});

test('workflow navigation covers authoritative findings once and agrees with evidenced scope', async () => {
  const repo = path.dirname(import.meta.dirname);
  const base = path.join(repo, 'docs/workflow-findings');
  const names = (await readdir(path.join(base, 'findings'))).filter(f => /^WF-\d{3}\.md$/.test(f));
  const index = await readFile(path.join(base, 'workflows/index.md'), 'utf8');
  const entries = new Map();
  let group;
  for (const line of index.split('\n')) {
    if (line.startsWith('## ')) group = line.slice(3);
    const match = line.match(/^- \[(WF-\d{3}) — .+\]\(\.\.\/findings\/(WF-\d{3})\.md\)$/);
    if (!match) continue;
    assert.equal(match[1], match[2], 'navigation label must target the same finding');
    assert.equal(entries.has(match[1]), false, `duplicate ${match[1]}`);
    entries.set(match[1], group);
  }
  assert.deepEqual([...entries.keys()].sort(), names.map(f => f.slice(0, -3)).sort());
  for (const name of names) {
    const text = await readFile(path.join(base, 'findings', name), 'utf8');
    const scope = text.match(/^- \*\*Affected workflows:\*\* (.+)\.$/m)?.[1];
    assert.ok(scope, `${name}: missing affected workflows`);
    assert.match(text, /^- \*\*Owning component:\*\* .+/m, name);
    assert.match(text, /^- \*\*Classification evidence:\*\* .*\]\(\.\.\/(reviews|decisions)\/[RD]\d{3}\.md\)/m, name);
    const scopes = scope.split('; ');
    const expected = scope === 'Unknown' ? 'Unknown' : scopes.length > 1 ? 'Shared'
      : ['Implement', 'Drive the Epic'].includes(scope) ? scope : 'Other workflows';
    assert.equal(entries.get(name.slice(0, -3)), expected, name);
  }
  // Boundary controls: reusable ownership is not cross-workflow evidence, and a
  // standalone event does not inherit the later workflow from its conversation.
  assert.equal(entries.get('WF-001'), 'Implement');
  assert.equal(entries.get('WF-026'), 'Implement'); // Synthetic reproduction, zero historical sessions.
  assert.equal(entries.get('WF-066'), 'Shared');
  assert.equal(entries.get('WF-096'), 'Shared');
  assert.equal(entries.get('WF-134'), 'Drive the Epic');
  assert.equal(entries.get('WF-106'), 'Other workflows');
  for (const id of ['WF-052', 'WF-053', 'WF-084']) assert.equal(entries.get(id), 'Unknown');
});

test('split recommendation fixture distinguishes workflow evidence, ownership and missing context', async t => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-ledger-workflows-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dir = path.join(import.meta.dirname, 'feedback-on-session/feedback-maintainer-split-recommend');
  execFileSync('bash', [path.join(dir, 'fixture.sh')], { cwd: root });
  const text = await readFile(path.join(root, 'docs/workflow-findings.md'), 'utf8');
  const ids = [...text.matchAll(/^### (WF-\d{3}) —/gm)].map(m => m[1]);
  assert.equal(ids.length, 11);
  assert.equal(new Set(ids).size, 11);
  for (const id of ['R005', 'R006', 'R007']) assert.match(text, new RegExp(`^### ${id} —`, 'm'));
  assert.match(text, /standalone define-test-strategy event/);
  assert.match(text, /invoking workflow, actor, commands and permissions are absent/);
  assert.match(text, /Shared helper ownership is not evidence|shared helper ownership is not evidence/);
  assert.match(text, /WF-005 Defer and WF-006 No change remain in effect/);
  assert.match(text, /Keep this historical snapshot intact/);
});
