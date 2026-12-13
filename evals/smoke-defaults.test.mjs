import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const runner = fileURLToPath(new URL('./run-suite.mjs', import.meta.url));
const dry = (...args) => execFileSync(process.execPath, [runner, 'smoke', '--dry-run', ...args], { encoding: 'utf8' });
test('smoke dry-run reserves $2 per inventory case and accepts explicit full concurrency', () => {
  const output = dry();
  const count = output.split('\n').filter(line => line.includes('\t')).length;
  assert.match(output, new RegExp(`${count} cases; ${count} concurrent; budget \\$${(count * 2).toFixed(2).replace('.', '\\.')}.*per-case cap \\$2.00`));
  assert.match(output, /drive-the-epic-refinement-autopilot/);
  assert.match(dry(`--concurrency=${count}`), new RegExp(`${count} concurrent`));
  assert.match(dry('--case-budget-usd=3'), new RegExp(`budget \\$${(count * 3).toFixed(2).replace('.', '\\.')}.*per-case cap \\$3.00`));
  assert.match(dry('--max-cost-usd=12'), /budget \$12\.00; per-case cap \$2\.00/);
});
test('invalid per-case caps fail before login or model execution', () => {
  for (const value of ['0', '-1', 'NaN', 'Infinity', '']) {
    const result = spawnSync(process.execPath, [runner, 'smoke', '--dry-run', `--case-budget-usd=${value}`], { encoding: 'utf8' });
    assert.equal(result.status, 64);
    assert.match(result.stderr, /Usage:/);
  }
  assert.equal(spawnSync(process.execPath, [runner, 'full', '--dry-run', '--case-budget-usd=2']).status, 64);
});
