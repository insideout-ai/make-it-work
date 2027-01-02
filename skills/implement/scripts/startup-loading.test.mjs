import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const read = relative => readFile(path.join(root, relative), 'utf8');
const sha256 = text => createHash('sha256').update(text).digest('hex');
const characters = text => Array.from(text).length;
const baseline = JSON.parse(await read('skills/implement/assets/startup-loading-baseline.json'));
const entryPath = 'skills/implement/SKILL.md';
const controllerPath = 'skills/implement/references/controller.md';

test('deferred procedures are preserved verbatim and no unrelated controller instructions change', async () => {
  const restoredSources = new Map();
  for (const relocation of baseline.relocations) {
    let controller = restoredSources.get(relocation.source) ?? await read(relocation.source);
    const destination = await read(relocation.destination) + (relocation.destination_eof_suffix ?? '');
    const movedStart = destination.indexOf(relocation.start);
    const movedEnd = relocation.destination_end_before ? destination.indexOf(relocation.destination_end_before, movedStart + relocation.start.length) : destination.length;
    assert.ok(movedStart >= 0 && movedEnd > movedStart, relocation.destination);
    const moved = destination.slice(movedStart, movedEnd);
    assert.equal(sha256(moved), relocation.sha256, `pre-pilot digest: ${relocation.start}`);
    assert.equal(characters(moved), relocation.characters);
    const start = controller.indexOf(relocation.start);
    const end = relocation.end_before ? controller.indexOf(relocation.end_before, start + relocation.start.length) : controller.length;
    assert.ok(start >= 0 && end > start, relocation.start);
    controller = controller.slice(0, start) + moved + controller.slice(end);
    restoredSources.set(relocation.source, controller);
  }
  for (const [source, restored] of restoredSources) {
    const frozen = [...baseline.baseline_files, ...(baseline.preservation_sources ?? [])]
      .find(file => file.path === source);
    assert.ok(frozen, source);
    assert.equal(sha256(restored), frozen.sha256, source);
  }
});

test('workspace and isolated creation procedures load only after resolving their applicable route', async () => {
  const workspace = await read('skills/implement/references/workspace.md');
  const sessions = await read('skills/implement/references/session-worktrees.md');
  assert.match(workspace, /workspace\.mjs resolve --cwd/);
  assert.match(workspace, /for `layout: workspace`, an isolated\/private session, or a saved/);
  assert.match(workspace, /does not load multi-repository operations merely\nbecause sibling repositories exist/);
  assert.match(sessions, /Only after isolation is selected/);
  assert.match(sessions, /before allocating,\nassessing, previewing or creating the session/);
  assert.match(sessions, /current-checkout workspace preview/);
  assert.match(sessions, /never grants creation approval/);
});

test('mode-specific phase extraction preserves the captured shared and TDD procedures', async () => {
  for (const phase of baseline.phase_extractions ?? []) {
    let restored = await read(phase.carrier);
    for (const section of phase.sections) {
      const shared = await read(section.destination) + (section.destination_eof_suffix ?? '');
      const start = shared.indexOf(section.start);
      const end = section.destination_end_before ? shared.indexOf(section.destination_end_before, start + section.start.length) : shared.length;
      assert.ok(start >= 0 && end > start, section.start);
      const body = shared.slice(start, end);
      assert.equal(sha256(body), section.sha256);
      assert.equal(characters(body), section.characters);
      assert.equal(restored.split(section.placeholder).length, 2, section.placeholder);
      restored = restored.replace(section.placeholder, body);
    }
    assert.equal(sha256(restored), phase.source_sha256, phase.source);
    const router = await read(phase.source);
    assert.match(router, /saved `mode: planned`/);
    assert.match(router, /supported saved legacy TDD route/);
    if (path.basename(phase.source) === 'execution.md') {
      assert.match(router, /Load the Execute entrypoint and\s+its Implement integration/);
      assert.match(router, /Planned's dispatch procedure and the linked\s+step-control contract/);
    } else {
      assert.match(router, /Required stage entrypoints/);
    }
    assert.ok(router.includes(path.basename(phase.carrier)));
    assert.ok(router.includes(path.basename(phase.sections[0].destination)));
    const headings = [...restored.matchAll(/^#{1,6} (.+)$/gm)].map(match => match[1]);
    const aliases = [...router.matchAll(/^#{1,6} (.+)$/gm)].map(match => match[1]);
    for (const heading of headings) assert.ok(aliases.includes(heading), `Preserve saved guide anchor: ${heading}`);
  }
});

test('stage integration moves only from startup to the first stage and supported resume entry', async () => {
  const entry = await read(entryPath);
  const boundary = entry.indexOf('## Execute the saved phase\n');
  const startup = entry.slice(0, boundary);
  const stages = entry.slice(boundary);
  assert.doesNotMatch(startup, /\]\(references\/orchestration\/stage-contract\.md\)/);
  assert.match(startup, /\[startup\/resume contract\]/);
  assert.match(startup, /\[controller contract\]/);
  assert.match(startup, /\[standing rules\]/);
  assert.match(stages, /Before the first stage \(after Context check\), read the complete\n\[stage integration contract\]/);
  assert.match(stages, /On Resume, read it before re-entering a stage/);
  assert.match(stages, /before consuming a native delegate handback in any saved phase/);
  const addedStart = entry.indexOf('Before the first stage (after Context check),');
  const addedEnd = entry.indexOf('Read the complete guide for the current phase', addedStart);
  assert.ok(addedStart > boundary && addedEnd > addedStart);
  const withoutStageBoundary = entry.slice(0, addedStart) + entry.slice(addedEnd);
  const loadingStart = withoutStageBoundary.indexOf('## Load required instructions\n');
  const loadingEnd = withoutStageBoundary.indexOf('## Start and resume\n', loadingStart);
  assert.ok(loadingStart >= 0 && loadingEnd > loadingStart);
  const restored = (withoutStageBoundary.slice(0, loadingStart) + withoutStageBoundary.slice(loadingEnd))
    .replace('[controller contract](references/controller.md), and\n',
      '[controller contract](references/controller.md),\n[stage integration contract](references/orchestration/stage-contract.md), and\n');
  assert.equal(sha256(restored), baseline.baseline_files.find(file => file.path === entryPath).sha256);
});

test('instruction-read recovery reuses complete content without weakening required loading or readbacks', async () => {
  const entry = await read(entryPath);
  const instructions = entry.slice(entry.indexOf('## Load required instructions\n'), entry.indexOf('## Start and resume\n'));
  assert.match(instructions, /Read each required guide separately/);
  assert.match(instructions, /adjacent, non-overlapping ranges/);
  assert.match(instructions, /read the missing content\nthere instead of repeating the original full read or command/);
  assert.match(instructions, /explicit loading gate, saved-resume\/compaction\ncontract or changed source/);
  assert.match(instructions, /full\nartifact\/report readbacks take precedence/);
  assert.match(instructions, /not an instruction to preload\nfuture procedures during startup/);
});

test('startup carries multi-file source research into the active refinement survey', async () => {
  const entry = await read(entryPath);
  const startup = entry.slice(0, entry.indexOf('## Execute the saved phase\n'));
  assert.match(startup, /Carry multi-file source research into refinement before opening the\nsource bodies it needs/);
  assert.match(startup, /startup-fresh\.md#context-check/);

  const guide = await read('skills/implement/references/orchestration/startup-fresh.md');
  const contextCheck = guide.slice(guide.indexOf('## Context check\n'), guide.indexOf('## Early context precheck\n'));
  assert.match(contextCheck, /single targeted\nconfirmation/);
  assert.match(contextCheck, /Carry the question and candidate paths into `close-the-gaps` after\nthe normal Context Check checkpoint/);
  assert.match(contextCheck, /a glob, loop or combined command that prints\nseveral source bodies is already a survey/);

  const context = await read('skills/implement/references/context-discovery.md');
  assert.match(context, /startup-fresh\.md#context-check\) for both complete and incomplete repository context/);
  const refinement = await read('skills/implement/references/orchestration/refinement.md');
  assert.match(refinement, /dispatch the bounded survey agent before any parent source-body reads for that survey/);
});

test('Phase 3 consumes a returned survey before reopening a specific source section', async () => {
  const skill = await read('skills/close-the-gaps/SKILL.md');
  const handback = skill.slice(skill.indexOf('**After a survey returns:**'), skill.indexOf('Keep either route surgical'));
  assert.match(handback, /Read the\nrelevant sections of the saved survey report before reopening application source/);
  assert.match(handback, /Do not reopen the surveyed files as a batch/);
  assert.match(handback, /identify the exact\nquestion and inspect only the relevant source section/);
});

test('review and scope-update loading boundaries retain the old anchor entry points', async () => {
  const controller = await read(controllerPath);
  const review = await read('skills/implement/references/orchestration/review.md');
  assert.match(controller, /Read \[review controller procedures\]\(controller-review\.md\) in full when entering\nReview, before documentation\/context preparation/);
  assert.match(controller, /before a workspace `scope-update`/);
  assert.match(controller, /### Scope reconciliation before review/);
  assert.match(controller, /controller-review\.md#scope-reconciliation-before-review/);
  assert.match(review, /^Read \[review controller procedures\]\(\.\.\/controller-review\.md\) in full before\nany Review preparation/);
  const reviewProcedures = await read('skills/implement/references/controller-review.md');
  assert.match(reviewProcedures, /## Delivery-aligned review/);
  assert.match(reviewProcedures, /### Scope reconciliation before review/);
});

test('saved TDD review reloads its testing contract and forwards it to each fresh reviewer', async () => {
  const entry = await read(entryPath);
  assert.match(entry, /Before any TDD testing-related work, including Resume and Review preparation for saved TDD or supported legacy TDD runs/);
  const review = await read('skills/implement/references/orchestration/review.md');
  const boundary = review.slice(0, review.indexOf('**New-run mode override:**'));
  assert.match(boundary, /complete\n\[testing-scope contract\]\(\.\.\/\.\.\/\.\.\/\.\.\/docs\/testing-scope\.md\)/);
  assert.match(boundary, /before Review preparation, even when resuming after Execute/);
  assert.match(boundary, /Give each fresh\nreviewer that contract's absolute path, the saved scope and exact command\ninventory/);
  assert.match(boundary, /require its full read before testing-related work/);
  const policyCheck = boundary.indexOf('testing-policy.mjs" check --plan <plan>');
  const commandAuthorization = boundary.indexOf('testing-policy.mjs" authorize-command --plan <plan>');
  assert.ok(policyCheck > 0 && commandAuthorization > policyCheck);
  assert.match(boundary, /command authorization does not replace the separate plan-policy check/);
  assert.match(boundary, /Planned retains its separate harness-owned contract/);
});

test('direct startup bundle shrinks without counting deferred references as runtime savings', async t => {
  const before = baseline.baseline_files.reduce((sum, file) => sum + file.characters, 0);
  const after = (await Promise.all(baseline.pilot_startup_files.map(read)))
    .reduce((sum, text) => sum + characters(text), 0);
  assert.ok(after < before, 'the direct eager bundle must be smaller');
  assert.ok(!baseline.pilot_startup_files.includes(baseline.relocations[0].destination));
  t.diagnostic(`Static direct bundle: ${before} -> ${after} Unicode characters; ${before - after} deferred. Not runtime tokens, cost or complete startup loading.`);
});

test('all local Markdown destinations in the pilot and its deferred guides exist', async () => {
  const files = [...new Set([...baseline.pilot_startup_files,
    ...baseline.relocations.map(relocation => relocation.destination),
    ...(baseline.phase_extractions ?? []).flatMap(phase => [phase.source, phase.carrier, ...phase.sections.map(section => section.destination)]),
    'skills/implement/references/orchestration/stage-contract.md',
    'skills/implement/references/orchestration/startup-fresh.md',
    'skills/implement/references/orchestration/refinement.md',
    'skills/implement/references/context-discovery.md',
    'skills/implement/references/orchestration/documentation-maintenance.md',
    'skills/implement/references/orchestration/review.md'])];
  for (const relative of files) {
    for (const match of (await read(relative)).matchAll(/\[[^\]\n]*\]\(([^\s)]+)\)/g)) {
      const target = match[1].split('#')[0];
      if (!target || target.startsWith('<') || target.startsWith('/') || /^[a-z]+:/i.test(target)) continue;
      await access(path.resolve(root, path.dirname(relative), target));
    }
  }
});
