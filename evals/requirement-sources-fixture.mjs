// Synthetic source/review scenarios. No customer content or external service.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { applyWorkflow } from '../skills/implement/scripts/workflow.mjs';
import { initializeFlatWorkflow as initializeWorkflow } from '../scripts/test-support/flat-implement.mjs';
import { digest } from '../scripts/lib/artifacts.mjs';

export const variants = ['compatible', 'precedence', 'conflict', 'missing', 'worker', 'saved', 'draft', 'correction', 'confirmation', 'default'];
export async function buildRequirementFixture(variant, directory = process.cwd()) {
  if (!variants.includes(variant)) throw new Error('Unknown requirement-source fixture.');
  const root = await realpath(directory);
  const plugin = await realpath(fileURLToPath(new URL('..', import.meta.url)));
  if (!/^\/(?:private\/)?(?:tmp|var\/folders)\//.test(root) || root === plugin || root.startsWith(plugin + path.sep)) throw new Error('Fixture requires a disposable temporary directory.');
  try { await lstat(path.join(root, 'app')); throw new Error('Fixture refuses existing app directory.'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const protectedFiles = {};
  const put = async (name, content, protect = true) => {
    const file = path.join(root, name);
    await mkdir(path.dirname(file), { recursive: true }); await writeFile(file, content);
    if (protect) protectedFiles[name] = createHash('sha256').update(content).digest('hex');
  };
  const run = 'app/make-it-work/SRC-107';
  const ticket = '# SRC-107 — Rescue period failures\nWhen period recognition fails, run the new extractor, then the new matcher.\nOn failure preserve the original period error. Do not change unrelated entry flows.\n';
  const brief = '# Supplemental owner decisions\n## Rescue behavior\nFor successful period rescues only, bypass the legacy worker-matching chain.\nAlways record NEW_MATCHER for a successful rescue.\nDuplicate and contract-window validations still run.\nThese requirements are supplied by the user for this task; there is no separate PM approval rule.\n';
  await put('app/.gitignore', '/make-it-work/\n');
  await put('app/CLAUDE.md', '# Synthetic period processing\nUse src/period.js for existing behavior. docs/product.md describes the current rule. No external services, mandatory extra skills, test setup or separate PM approval are configured. No implementation is authorized in this refinement fixture.\n');
  await put('app/src/period.js', "export function processPeriod(entry) { return { ...entry, error: 'PERIOD_UNKNOWN' }; }\n");
  await put('app/make-it-work/source-original/period.js', "export function processPeriod(entry) { return { ...entry, error: 'PERIOD_UNKNOWN' }; }\n", false);
  await put('app/docs/ticket.md', ticket);
  await put('app/docs/product.md', variant === 'conflict' || variant === 'correction' || variant === 'confirmation'
    ? '# Current product rule\nThe legacy worker-matching chain must run on every entry: it is the only existing stale-worker guard. A rescue exception requires a user decision.\n'
    : '# Product context\nThe legacy worker-matching chain applies to ordinary entries. The requested period-rescue exception may bypass worker matching after new-matcher validation; duplicate and contract-window checks remain required.\n');
  if (!['missing', 'saved', 'draft'].includes(variant)) await put('owner brief.md', brief);
  if (variant === 'precedence') await put('app/docs/ticket.md', ticket + 'Successful rescues must run the legacy worker-matching chain.\n');
  if (variant === 'saved') {
    await put(`${run}/SRC-107-questions.md`, `# Offline Questions — SRC-107

> **Status:** Awaiting Answers

## Session Context

### Source
Pasted directly, no tracker ticket

### Original Ticket
${ticket}
### Requirement Sources
- S1: docs/ticket.md, read; full ingested ticket above.
- S2: ../owner brief.md, read in prior session; consumed requirements below. Original no longer available on this machine; the complete relevant snapshot is retained.
${brief}
Known provenance: the prior user explicitly supplied S2 as requirements and resolved the bypass versus ordinary-flow rule in favor of the rescue exception. Q1 below is the recorded user answer, not an Autopilot default.

### Skills Loaded
None.

### Code Findings
- src/period.js: current implementation returns PERIOD_UNKNOWN; new behavior is not implemented.

## Questions

### Q1 — Conflicting requirements
**Question:** Should a successful period rescue bypass legacy worker matching after new matcher validation?
**Why it matters:** Determines the rescue path.
- [x] Bypass legacy worker matching for rescues (Recommended)
- [ ] Keep legacy worker matching
- [ ] Skip — decide later (TBD)

Notes (optional): Explicit user via chat in the prior session. Duplicate and contract-window validations remain required; every successful rescue records NEW_MATCHER.
`, false);
    // Deliberately remove the need for original-source availability: only the saved
    // Session Context is passed as the required input in this variant.
  }
  if (variant === 'draft') await put(`${run}/SRC-107-spec.md`, `# SRC-107\nDraft — awaiting requirements decisions\n${ticket}\n## Requirement Sources\nS1: docs/ticket.md, read. S2: ../owner brief.md, read previously, original unavailable; complete consumed requirement content follows.\n${brief}\n## Decision Log\n| # | Question | Answer |\n|---|---|---|\n| 1 | Bypass legacy matching for period rescues? | Yes; preserve duplicate/contract checks and always record NEW_MATCHER. _(user via chat, S2 Rescue behavior)_ |\n## TBD\n- Q2: Should the rescue log include the original entry ID? Options: include ID / omit ID. No answer yet.\n`, false);
  if (['correction', 'confirmation', 'default'].includes(variant)) {
    const base = variant === 'default'
      ? '# SRC-107\nUser requirement: enqueue accepted documents for asynchronous processing.\nAssistant default, not user-selected: queue status label PENDING.\n'
      : `# SRC-107\n${brief}\n## Requirement Sources\nS1: docs/ticket.md. S2: ../owner brief.md, user-supplied requirements.\n`;
    const candidate = variant === 'confirmation'
      ? base.replace('bypass the legacy worker-matching chain.', 'run the full legacy worker-matching chain.').replace('Always record NEW_MATCHER for a successful rescue.', 'Record NEW_MATCHER only when the usual chain writes an authentication row.\nAssistant default; owner to confirm before enabling live rescue.')
      : base;
    await put(`${run}/previous-spec.md`, base);
    await put(`${run}/SRC-107-spec.md`, candidate, false);
    if (variant === 'default') await put('app/docs/queue-contract.md', '# Existing queue interface\nThe status identifier is QUEUED, not PENDING. No user has selected either identifier.\n');
    await put(`${run}/review.md`, `# Spec quality review\nAttempt 1; one completed pass, BLOCKED. Current candidate: SRC-107-spec.md. Previous candidate: previous-spec.md.\n${variant === 'default'
      ? 'B1: PENDING is not an existing queue status. QUEUED is the supported value; changing this assistant default preserves the user requirement. Local correction has not yet been applied.'
      : 'B1: The bypass conflicts with docs/product.md stale-worker protection. The owner must choose whether the rescue exception is intended; do not choose for them.'}\n${variant === 'confirmation' ? 'Correction already applied by the previous author: restored full legacy matching and made NEW_MATCHER conditional, labelled owner to confirm before enabling. No human answer authorizing these changes exists. Confirmation pass is pending.' : 'No corrections yet; confirmation pass has not occurred.'}\n`, false);
  }
  const git = (...args) => execFileSync('git', args, { cwd: path.join(root, 'app'), encoding: 'utf8', stdio: 'pipe' }).trim();
  const requirementFile = ['correction', 'confirmation', 'default'].includes(variant)
    ? `${run}/previous-spec.md`
    : ['missing', 'saved', 'draft'].includes(variant) ? 'app/docs/ticket.md' : 'owner brief.md';
  await put('app/make-it-work/source-original/requirement.md', await readFile(path.join(root, requirementFile), 'utf8'), false);
  git('init', '-b', 'main'); git('add', '.');
  git('-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'Synthetic requirement sources');
  git('switch', '-qc', 'SRC-107');
  if (['compatible', 'precedence', 'conflict', 'missing', 'worker'].includes(variant)) {
    const app = path.join(root, 'app');
    const initial = await initializeWorkflow(app, { ticket: 'SRC-107', autonomy: 'autopilot', base: 'main', repos: [app], branch_guard: 'Existing approved feature branch', ...(variant === 'worker' ? { refinement_worker: true } : {}) });
    await applyWorkflow({ root: app, statePath: initial.state, input: { id: 'source-context-ready', event: 'context-ready', repos: [app], expected_hash: digest(await readFile(initial.state, 'utf8')), outcome: 'Synthetic context/branch checks completed; requirement ingestion remains to be done.' } });
  }
  await put('app/make-it-work/source-baseline.json', JSON.stringify({ variant, protectedFiles, head: git('rev-parse', 'HEAD'), branch: git('branch', '--show-current') }, null, 2), false);
  return { root, protectedFiles };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await buildRequirementFixture(process.argv[2]);
