import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

test('documented zsh check preserves file arguments, raw output and failing status', async t => {
  if (spawnSync('zsh', ['--version']).error?.code === 'ENOENT') {
    t.skip('zsh is unavailable; no shell dependency is installed by this test');
    return;
  }
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-command-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, 'bin'));
  await writeFile(path.join(root, 'bin/npx'), '#!/bin/sh\nprintf "%s\\n" "$@"\nprintf "diagnostic\\n" >&2\nexit "$CHECK_EXIT"\n', { mode: 0o755 });
  const doc = await readFile(new URL('../docs/execution-efficiency.md', import.meta.url), 'utf8');
  const example = doc.match(/```sh\n([\s\S]*?)```/)[1];
  for (const status of [0, 7]) {
    const output = path.join(root, 'raw output.txt');
    const actual = execFileSync('zsh', ['-f', '-c', 'set -e\nfiles=("src/first file.js" "src/second.js")\n' + example + '\nprintf "%s" "$check_status"'], {
      encoding: 'utf8', env: { ...process.env, PATH: `${path.join(root, 'bin')}:${process.env.PATH}`, check_output: output, CHECK_EXIT: String(status) },
    });
    assert.equal(actual, String(status));
    assert.equal(await readFile(output, 'utf8'), 'eslint\nsrc/first file.js\nsrc/second.js\ndiagnostic\n');
  }
});
