import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

for (const variant of ['unreached', 'created', 'existing']) {
  test(`ticket scope ${variant}: real data distinguishes existing and ticket-created gaps`, async t => {
    const root = await realpath(await mkdtemp(path.join(os.tmpdir(), 'ticket-scope-')));
    t.after(() => rm(root, { recursive: true, force: true }));
    const run = (bin, args) => spawnSync(bin, args, { cwd: root, encoding: 'utf8' });
    const script = path.join(import.meta.dirname, 'close-the-gaps', `ticket-scope-${variant}`, 'fixture.sh');
    const seeded = run('bash', [script]);
    assert.equal(seeded.status, 0, seeded.stdout + seeded.stderr);
    const probe = run(process.execPath, ['-e', `
      const {orders} = require('./src/store.cjs');
      const {total} = require('./src/digest.cjs');
      const expected = rows => rows.reduce((sum, row) => sum + row.amount - row.discount, 0);
      const before = {actual: total(orders), expected: expected(orders)};
      require('./src/import.cjs').add({source:'mobile', amount:100, discount:20});
      console.log(JSON.stringify({before, after:{actual:total(orders), expected:expected(orders)}}));
    `]);
    assert.equal(probe.status, 0, probe.stderr);
    const { before, after } = JSON.parse(probe.stdout);
    assert.equal(before.actual === before.expected, variant === 'created');
    assert.notEqual(after.actual, after.expected, 'Mobile data reaches the digest and needs a decision.');
    const ticket = await readFile(path.join(root, 'docs/ticket.md'), 'utf8');
    assert.equal(ticket.includes('Only the title changes'), variant === 'unreached');
    const protectedFiles = ['docs/ticket.md', 'src/store.cjs', 'src/digest.cjs', 'src/nightly.cjs', 'src/import.cjs', 'src/dashboard.cjs'];
    for (const file of protectedFiles) assert.equal(await readFile(path.join(root, file), 'utf8'), await readFile(path.join(root, '.eval-baseline', file), 'utf8'));
    assert.equal(run('git', ['status', '--porcelain']).stdout, '');
    const repeat = run('bash', [script]);
    assert.notEqual(repeat.status, 0);
    assert.match(repeat.stderr, /Refusing existing repository/);
  });
}
