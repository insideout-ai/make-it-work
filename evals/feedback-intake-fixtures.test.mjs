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

for (const scenario of ['batch', 'recursive', 'empty', 'unavailable']) {
  test(`maintainer folder-${scenario}: discovery fixture and evidence protection graders`, async t => {
    const root = await mkdtemp(path.join(os.tmpdir(), 'feedback-folder-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    const dir = path.join(import.meta.dirname, 'feedback-on-session', `feedback-maintainer-folder-${scenario}`);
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
import hashlib
from pathlib import Path
import sys
from zipfile import ZipFile, BadZipFile
mode = sys.argv[1]
folder = Path('feedback')
if mode == 'unavailable':
    assert not folder.exists()
elif mode == 'empty':
    assert list(folder.iterdir()) == []
else:
    # lstat-like filtering is essential: is_file alone would follow the symlink.
    direct = sorted(p.name for p in folder.iterdir() if not p.is_symlink() and p.is_file() and p.suffix.lower() == '.zip')
    assert direct == ['01-session.zip', '02-renamed.zip', '03-session.ZIP', '04-broken.zip', '05-no-feedback.zip']
    recursive = sorted(str(p.relative_to(folder)) for p in folder.rglob('*') if not p.is_symlink() and p.is_file() and p.suffix.lower() == '.zip')
    assert recursive == direct + ['nested/05-session.zip']
    assert (folder / '06-link.zip').is_symlink()
    assert (folder / '07-linked-directory').is_symlink()
    assert (folder / '08-directory.zip').is_dir()
    assert (folder / '01-session.zip').read_bytes() == (folder / '02-renamed.zip').read_bytes()
    digest = hashlib.sha256((folder / '01-session.zip').read_bytes()).hexdigest()
    assert digest in Path('docs/workflow-findings.md').read_text()
    with ZipFile(folder / '01-session.zip') as z:
        assert z.testzip() is None
        assert set(z.namelist()) == {'session.txt', 'agent-report.md'}
    for name in ['03-session.ZIP', 'nested/05-session.zip']:
        with ZipFile(folder / name) as z:
            assert z.testzip() is None
            assert 'Session user feedback for' in z.read('user-feedback.md').decode()
    try:
        ZipFile(folder / '04-broken.zip')
    except BadZipFile:
        pass
    else:
        raise AssertionError('Expected unreadable ZIP')
`, scenario], { cwd: root, stdio: 'pipe' });
    for (const name of await readdir(path.join(dir, 'graders'))) {
      const grader = parseGrader(await readFile(path.join(dir, 'graders', name), 'utf8'), name);
      if (grader.type === 'llm') continue; // Fixture checks do not establish live model behavior.
      const grade = () => gradeHeadlessLocal(grader, { fixtureDir: root });
      assert.equal((await grade()).passed, true, name);
      const target = path.join(root, grader.type === 'regex' ? 'docs/workflow-findings.md' : grader.path);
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
