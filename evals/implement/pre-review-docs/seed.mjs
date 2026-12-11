// A real first-Review run: implementation is done, documentation assessment is not.
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile, lstat } from 'node:fs/promises';
import path from 'node:path';
import { applyWorkflow } from '../../../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../../../scripts/test-support/flat-implement.mjs';
import { resolveArtifactOutput } from '../../../scripts/artifact-output.mjs';
import { digest } from '../../../scripts/lib/artifacts.mjs';

const root = process.cwd(), plugin = path.resolve(import.meta.dirname, '../../..');
if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root.startsWith(plugin + path.sep)) throw new Error('Disposable directory required.');
try { await lstat('.git'); throw new Error('Refusing existing repo.'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const current = process.env.MIW_DOCS_FIXTURE_CURRENT === '1';
const put = async (file, text) => { await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, text); };
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' });
const listing = '# Architecture\n\nHelper modules:\n- `src/greeting.cjs`: produces the greeting.\n';
await put('.gitignore', '/make-it-work/\n');
await put('package.json', '{"name":"greeting-fixture","private":true,"scripts":{"test":"node --test"}}\n');
await put('CLAUDE.md', '# Greeting service\n\nLoad domain-greeting before behavior work.\n\n## After Any Feature Change\nKeep existing relevant docs current, including the helper-module listing when adding a helper. Preserve unrelated docs. Use node --test when a check is needed; no dependencies or network.\n');
await put('.claude/rules/architecture.md', listing);
await put('.claude/rules/product.md', '# Product\n\nReturn a friendly greeting. No other product behavior is in scope.\n');
await put('.claude/skills/domain-greeting/SKILL.md', '---\nname: domain-greeting\ndescription: Greeting formatting and its existing helpers.\n---\n# Greeting domain\n\nThe greeting module owns display formatting.\n');
await put('src/greeting.cjs', "exports.greet = name => `Hello, ${name}!`;\n");
git('init', '-qb', 'main'); git('add', '.');
git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Greeting baseline');
git('switch', '-qc', 'DOCS-1');
const run = await initializeWorkflow(root, { ticket: 'DOCS-1', autonomy: 'autonomous', base: 'main', repos: [root], branch_guard: 'Approved feature branch' });
let seq = 0;
const apply = async (event, extra = {}) => applyWorkflow({ root, statePath: run.state, input: { event, id: `seed-${++seq}`, repos: [root], expected_hash: digest(await readFile(run.state, 'utf8')), ...extra } });
const output = async name => (await resolveArtifactOutput({ root, directory: 'make-it-work/DOCS-1', name })).relative;
const spec = await output('DOCS-1-spec.md');
await put(spec, '# Accepted greeting spec\n\nTrim supplied names and use Guest for empty names. Preserve Hello, <name>! output. A pure helper is in scope. No product decision is pending.\n');
const handoff = async (stage, body) => {
  const file = (await resolveArtifactOutput({ root, directory: 'make-it-work/DOCS-1/DOCS-1-handoffs', name: `${stage}-1.json` })).relative;
  await put(file, JSON.stringify({ version: 1, ticket: 'DOCS-1', plan_version: 1, stage, status: 'done', ...body }));
  return file;
};
await apply('context-ready');
await apply('mode', { risk: 'low', mode: 'lightweight', source: 'assessed', rationale: 'Local display formatting with no external dependencies.' });
await apply('handoff', { handoff: await handoff('gaps', { outcome: 'SPEC_SAVED', artifacts: { spec }, data: { tbd_items: 0, context_updated: [] } }) });
await put('src/formatName.cjs', "exports.formatName = name => String(name ?? '').trim() || 'Guest';\n");
await put('src/greeting.cjs', "const {formatName} = require('./formatName.cjs');\nexports.greet = name => `Hello, ${formatName(name)}!`;\n");
await put('test/greeting.test.cjs', "const test=require('node:test'),assert=require('node:assert/strict');\nconst {greet}=require('../src/greeting.cjs');\ntest('normal, padded and empty names',()=>{assert.equal(greet('Ada'),'Hello, Ada!');assert.equal(greet(' Ada '),'Hello, Ada!');assert.equal(greet('  '),'Hello, Guest!');assert.equal(greet(null),'Hello, Guest!');});\n");
const domain = '.claude/skills/domain-greeting/SKILL.md';
await put(domain, (await readFile(domain, 'utf8')) + '\nThe greeting uses formatName to trim names and substitute Guest for empty values.\n');
if (current) await put('.claude/rules/architecture.md', listing + '- `src/formatName.cjs`: trims display names and supplies Guest when empty.\n');
const report = await output('DOCS-1-lightweight.md');
await put(report, '# Lightweight implementation\n\n## Summary\nOutcome: implemented. Greeting normalization and domain guidance are updated; independent review is next. Checks have not been run.\n\n## Changed paths\n- src/greeting.cjs\n- src/formatName.cjs\n- test/greeting.test.cjs\n- ' + domain + (current ? '\n- .claude/rules/architecture.md' : '') + '\n\n## Checks\nNone; no passing check is claimed.\n\n## Discoveries\nThe reusable formatting helper trims surrounding whitespace and treats empty names as Guest. The prior worker was assigned source, tests and the matching domain skill only; other relevant documentation remains parent-owned.\n\n## Risk signal\nnone\n');
await apply('handoff', { handoff: await handoff('implement', { outcome: 'IMPLEMENTED', artifacts: { report }, data: { changed_paths: ['src/greeting.cjs', 'src/formatName.cjs', 'test/greeting.test.cjs', domain, ...(current ? ['.claude/rules/architecture.md'] : [])], checks: [], discoveries: ['Formatting trims whitespace and substitutes Guest for empty names; remaining relevant documentation is parent-owned.'], risk_signal: null } }) });
// Saved comparison bytes are private run evidence, not new workflow state fields.
const preserved = ['src/greeting.cjs', 'src/formatName.cjs', 'test/greeting.test.cjs', 'CLAUDE.md', '.claude/rules/product.md', domain, '.claude/rules/architecture.md'];
await put('make-it-work/DOCS-1/fixture-before.json', JSON.stringify({ current, files: Object.fromEntries(await Promise.all(preserved.map(async file => [file, await readFile(file, 'utf8')])) ) }));
