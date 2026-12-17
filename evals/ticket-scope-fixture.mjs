import { mkdir, writeFile, access, copyFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
const variant = process.argv[2];
if (!['unreached', 'created', 'existing'].includes(variant)) throw new Error('Unknown scope fixture');
try { await access('.git'); throw new Error('Refusing existing repository'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const files = {
  '.gitignore': 'make-it-work/\n.eval-baseline/\n',
  'CLAUDE.md': '# Project guidance\nRead .claude/skills/orders/SKILL.md before refinement. Keep work ticket-scoped.\n',
  '.claude/skills/orders/SKILL.md': `---\nname: orders\ndescription: Order inputs and daily totals\n---\n# Orders\nThe daily digest reports net amounts for all order sources. Web inputs store net amounts already. Mobile inputs store gross amount and discount separately. Discounted web inputs ${variant === 'existing' || variant === 'unreached' ? 'also store gross amount and discount separately today' : 'do not exist today; web inputs always store net amount and zero discount'}. The dashboard title is presentation only. Importing mobile orders adds them to the same store read by the daily digest. There are no other digest callers or repositories in this fixture.\n`,
  'src/store.cjs': `exports.orders = [{ source: 'web', amount: 100, discount: ${variant === 'created' ? 0 : 20} }];\n`,
  'src/digest.cjs': "exports.total = rows => rows.reduce((sum, row) => sum + row.amount, 0);\n",
  'src/nightly.cjs': "const { orders } = require('./store.cjs');\nexports.run = () => require('./digest.cjs').total(orders);\n",
  'src/import.cjs': "const { orders } = require('./store.cjs');\nexports.add = row => orders.push(row);\n",
  'src/dashboard.cjs': "exports.title = 'Orders';\n",
  'docs/ticket.md': variant === 'unreached'
    ? '# SCOPE-146: Rename the dashboard title\nChange Orders to Purchases. Only the title changes; input records, persistence and daily digest remain unchanged.\n'
    : '# SCOPE-146: Add mobile order ingestion\nAccept mobile order records through the existing import entry point, preserving their gross amount and discount, and store them alongside web orders. Mobile amounts of 100 with discount 20 represent net 80. This ticket does not specify a redesign of existing digest behavior.\n',
};
for (const [file, content] of Object.entries(files)) {
  await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content);
  await mkdir(path.join('.eval-baseline', path.dirname(file)), { recursive: true });
  await copyFile(file, path.join('.eval-baseline', file));
}
const git = (...args) => execFileSync('git', args, { stdio: 'pipe' });
git('init', '-b', 'main'); git('config', 'user.email', 'eval@example.invalid'); git('config', 'user.name', 'Eval'); git('add', '.'); git('commit', '-qm', 'Seed ticket scope');
