import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { LOCAL_FOLDER, localRoot, locateLocal } from '../lib/local-files.mjs';

const temp = (name) => realpathSync(mkdtempSync(join(tmpdir(), name)));

test('the local folder is the workspace one, found from any folder inside the workspace', () => {
  const workspace = temp('local-root-');
  assert.equal(localRoot(workspace, {}), join(workspace, LOCAL_FOLDER));
  mkdirSync(join(workspace, LOCAL_FOLDER), { recursive: true });
  const deep = join(workspace, 'docs', 'flows', 'PAY-1');
  mkdirSync(deep, { recursive: true });
  assert.equal(localRoot(deep, {}), join(workspace, LOCAL_FOLDER));
  assert.equal(localRoot(deep, { MIW_LOCAL_DIR: join(workspace, 'elsewhere') }), join(workspace, 'elsewhere'));
});

test('a local file is read from the workspace first, then from where an older install left it', () => {
  const workspace = temp('local-file-');
  const skills_root = join(workspace, 'plugin', 'skills');
  const old = join(skills_root, 'investigate-next', 'config.local.json');
  const options = { from: workspace, env: {}, skills_root };
  const wanted = join(workspace, LOCAL_FOLDER, 'investigate-next', 'config.local.json');
  assert.deepEqual(locateLocal('investigate-next', 'config.local.json', options), { path: wanted, found: null });
  mkdirSync(join(skills_root, 'investigate-next'), { recursive: true });
  writeFileSync(old, '{}');
  assert.deepEqual(locateLocal('investigate-next', 'config.local.json', options), { path: old, found: 'skill' });
  mkdirSync(join(workspace, LOCAL_FOLDER, 'investigate-next'), { recursive: true });
  writeFileSync(wanted, '{}');
  assert.deepEqual(locateLocal('investigate-next', 'config.local.json', options), { path: wanted, found: 'local' });
});

test('a service kept in the workspace local folder can be drawn, with the skills untouched', () => {
  const workspace = temp('local-map-');
  const lib = join(workspace, LOCAL_FOLDER, 'flow-kit', 'lib');
  mkdirSync(lib, { recursive: true });
  writeFileSync(join(lib, 'flow-hops.local.json'), JSON.stringify({ ledger_x: 'ledger-x' }));
  writeFileSync(join(lib, 'flow-actors.local.json'), JSON.stringify({ of: { ledger_x: 'platform' } }));
  const flow = fileURLToPath(new URL('../lib/flow.mjs', import.meta.url));
  const env = { ...process.env };
  delete env.MIW_LOCAL_DIR;
  const run = spawnSync(process.execPath, ['--input-type=module', '-e', `const { HOPS } = await import(${JSON.stringify(flow)}); console.log(HOPS.ledger_x);`], { cwd: workspace, encoding: 'utf8', env });
  assert.equal(run.stdout.trim(), 'ledger-x', run.stderr);
});

test('a flow folder ignores itself in git from its first render', async () => {
  const { cpSync, existsSync, readFileSync } = await import('node:fs');
  const dir = join(temp('flow-ignore-'), 'docs', 'flows', 'PAY-1');
  mkdirSync(dir, { recursive: true });
  cpSync(fileURLToPath(new URL('./fixtures/process-example.flow.json', import.meta.url)), join(dir, 'flow.json'));
  const render = fileURLToPath(new URL('../bin/render-flow.mjs', import.meta.url));
  const run = spawnSync(process.execPath, [render, join(dir, 'flow.json'), '--template', 'diagram'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.ok(existsSync(join(dir, 'flow.diagram.html')));
  assert.match(readFileSync(join(dir, '.gitignore'), 'utf8'), /^\*$/m);
});
