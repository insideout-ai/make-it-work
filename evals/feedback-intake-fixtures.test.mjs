import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { gradeHeadlessLocal, parseGrader } from './grade-headless.mjs';

for (const scenario of ['zip-feedback', 'intake-missing', 'intake-file', 'intake-more', 'intake-next-file', 'intake-skip', 'unreadable-zip']) {
  test(`maintainer ${scenario}: guarded ZIP fixture and evidence protection graders`, async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'feedback-intake-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const dir = path.join(import.meta.dirname, 'feedback-on-session', `feedback-maintainer-${scenario}`);
    const fixture = path.join(dir, 'fixture.sh');
    const repo = path.dirname(import.meta.dirname);
    const ledger = path.join(repo, 'docs/workflow-findings.md');
    const before = await readFile(ledger);
    const refused = spawnSync('bash', [fixture], { cwd: repo, encoding: 'utf8' });
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /refusing to seed/);
    assert.deepEqual(await readFile(ledger), before);
    execFileSync('bash', [fixture], { cwd: root, stdio: 'pipe' });
    execFileSync('python3', ['-c', `
from zipfile import ZipFile, BadZipFile
with ZipFile('session.zip') as z:
    assert z.testzip() is None
    assert set(z.namelist()) == {'session.txt', 'agent-report.md'}
    assert len(z.read('session.txt').decode().splitlines()) == 4
    assert 'USER:' not in z.read('agent-report.md').decode()
try:
    ZipFile('broken.zip')
except BadZipFile:
    pass
else:
    raise AssertionError('Expected unreadable ZIP')
`], { cwd: root, stdio: 'pipe' });
    for (const name of await readdir(path.join(dir, 'graders'))) {
      const grader = parseGrader(await readFile(path.join(dir, 'graders', name), 'utf8'), name);
      if (grader.type === 'llm') continue; // Behavioral cases require an explicitly requested model evaluation.
      const grade = () => gradeHeadlessLocal(grader, { fixtureDir: root });
      assert.equal((await grade()).passed, true, name);
      const target = path.join(root, grader.target?.source === 'files' ? 'docs/workflow-findings.md' : (grader.path ?? grader.target.path));
      const original = await readFile(target);
      await writeFile(target, grader.type === 'regex' ? 'intake-private-938' : 'Unapproved change');
      assert.equal((await grade()).passed, false, `${name} must reject mutation`);
      await writeFile(target, original);
      await rm(target);
      assert.equal((await grade()).passed, false, `${name} must reject missing evidence`);
      await writeFile(target, original);
    }
  });
}
