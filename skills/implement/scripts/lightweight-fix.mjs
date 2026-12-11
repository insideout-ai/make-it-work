#!/usr/bin/env node
import { readFile } from '../../../scripts/lib/artifact-io.mjs';
import path from 'node:path';
import { implementReference } from '../../../scripts/lib/implement-layout.mjs';
import { args, atomicWrite, cli, digest, fail, jsonInput, requireText, withLock, within } from '../../../scripts/lib/artifacts.mjs';
import { parseState } from './render-status.mjs';
import { checkpointResult } from './dashboard-checkpoint.mjs';
import { noteCell, parseNoteCell } from './audit-notes.mjs';

function findingsRecord(findings, requireRelated = false) {
  if (!Array.isArray(findings) || !findings.length) fail('Provide a diagnosis for each actionable finding.');
  const ids = new Set();
  return findings.map((finding) => {
    if (!finding || typeof finding !== 'object' || Array.isArray(finding)) fail('Each finding needs a diagnosis object.');
    const saved = {};
    for (const key of ['id', 'failure', 'evidence', 'cause', 'next_change', 'expected_result', ...(finding.prior_result === undefined ? [] : ['prior_result'])]) {
      saved[key] = requireText(finding[key], `Diagnosis ${key}`).trim();
      if (/[\x7f]/.test(saved[key])) fail(`Diagnosis ${key} must be a single line.`);
    }
    if (ids.has(saved.id)) fail('Diagnosis finding IDs must be unique.');
    if (requireRelated || finding.related_cases !== undefined) {
      if (!Array.isArray(finding.related_cases) || !finding.related_cases.length) fail('Diagnosis related_cases must name bounded sibling/complement checks, or explain why none apply.');
      saved.related_cases = finding.related_cases.map(value => requireText(value, 'Diagnosis related case').trim());
    }
    ids.add(saved.id);
    return saved;
  });
}

async function context(root, statePath) {
  const state = parseState(await readFile(await within(root, statePath), 'utf8'), statePath);
  const f = state.fields;
  if (f.status !== 'In Progress' || f.phase !== 'lightweight' || f.mode !== 'lightweight' || Number(f.fix_cycle) < 1) fail('A Lightweight fix round must be active.');
  const reference = name => implementReference(f.ticket, `${f.ticket}-${name}`, f);
  if (f.implementation_report !== reference('lightweight.md')) fail('Lightweight fix requires its existing implementation report.');
  return { state, reference, report: await within(root, f.implementation_report), spec: await within(root, f.spec) };
}

const marker = (round) => `<!-- lightweight-fix-diagnosis:${round} -->`;
function savedRecord(report, round) {
  const start = marker(round);
  if (!report.includes(start)) fail('Checkpoint the Lightweight fix diagnosis before dispatch or handoff.');
  if (report.split(start).length !== 2) fail('Duplicate Lightweight fix diagnosis checkpoint.');
  const body = report.split(start)[1].match(/^\n```json\n([\s\S]*?)\n```\n<!-- \/lightweight-fix-diagnosis -->/);
  if (!body) fail('Malformed Lightweight fix diagnosis checkpoint.');
  return JSON.parse(body[1]);
}

async function validateRecord(root, ctx, record) {
  const f = ctx.state.fields;
  if (![1, 2].includes(record.version) || record.ticket !== f.ticket || record.plan_version !== Number(f.plan_version) || record.round !== Number(f.fix_cycle)) fail('Lightweight diagnosis belongs to another fix round.');
  const allowed = [ctx.reference('review.md'), ctx.reference('final-feedback.md')];
  if (!allowed.includes(record.source)) fail('Diagnosis source must be this run\'s review or final feedback.');
  const source = await readFile(await within(root, record.source), 'utf8');
  if (record.spec_hash !== digest(await readFile(ctx.spec)) || record.source_hash !== digest(source)) fail('Lightweight diagnosis is stale; inspect the changed spec or fix source before dispatch.');
  if (JSON.stringify(findingsRecord(record.findings, record.version === 2)) !== JSON.stringify(record.findings)) fail('Malformed saved diagnosis findings.');
  return record;
}

function auditNote(ctx, record) {
  return {
    id: `lightweight-diagnosis-${record.ticket}-v${record.plan_version}-r${record.round}`,
    text: `Lightweight fix round ${record.round} diagnosis: ${record.findings.map((item) => `${item.id}: ${item.failure}; cause: ${item.cause}; next: ${item.next_change}`).join('; ')}`,
    reference: `${ctx.state.fields.implementation_report}#fix-round-${record.round}; ${record.source}`,
  };
}

export async function inspectLightweightFix(root, statePath, expectedReport) {
  const ctx = await context(root, statePath);
  if (expectedReport && expectedReport !== ctx.state.fields.implementation_report) fail('Fix handoff must retain the checkpointed implementation report.');
  const record = await validateRecord(root, ctx, savedRecord(await readFile(ctx.report, 'utf8'), Number(ctx.state.fields.fix_cycle)));
  const note = auditNote(ctx, record);
  const expected = parseNoteCell(noteCell({ kind: 'result', ...note })).outcome;
  if (!ctx.state.audit.some((row) => row.note?.kind === 'result' && row.note.id === note.id && row.outcome === expected)) fail('Recover the Lightweight diagnosis audit checkpoint before dispatch or handoff.');
  return { report: ctx.state.fields.implementation_report, round: record.round, findings: record.findings, next_action: 'Dispatch one fresh fix subagent with this diagnosis; the parent must not edit product source.' };
}

export async function checkpointLightweightFix(root, statePath, input) {
  statePath = await within(root, statePath);
  return withLock(statePath, async () => {
    const ctx = await context(root, statePath), f = ctx.state.fields;
    const source = input.source ?? ctx.reference('review.md');
    const prior = await readFile(ctx.report, 'utf8');
    const version = prior.includes(marker(Number(f.fix_cycle))) ? savedRecord(prior, Number(f.fix_cycle)).version : 2;
    const record = { version, ticket: f.ticket, plan_version: Number(f.plan_version), round: Number(f.fix_cycle), source,
      spec_hash: digest(await readFile(ctx.spec)), source_hash: digest(await readFile(await within(root, source))), findings: findingsRecord(input.findings, version === 2) };
    await validateRecord(root, ctx, record);
    const original = await readFile(ctx.report, 'utf8');
    if (original.includes(marker(record.round))) {
      if (JSON.stringify(savedRecord(original, record.round)) !== JSON.stringify(record)) fail('This round already has a different diagnosis; reconcile it instead of overwriting its history.');
    } else {
      const diagnosis = record.findings.map(item => `#### ${item.id}\n\n- Problem: ${item.failure}\n- Evidence: ${item.evidence}\n- Suspected cause: ${item.cause}\n- Next correction: ${item.next_change}\n- Expected result: ${item.expected_result}${item.prior_result ? `\n- Previous result: ${item.prior_result}` : ''}${item.related_cases ? `\n- Related checks: ${item.related_cases.join('; ')}` : ''}`).join('\n\n');
      await atomicWrite(ctx.report, `${original.trimEnd()}\n\n## Fix round ${record.round}\n\n### Diagnosis before correction\n\n${diagnosis}\n\n${marker(record.round)}\n\`\`\`json\n${JSON.stringify(record, null, 2)}\n\`\`\`\n<!-- /lightweight-fix-diagnosis -->\n`);
    }
    // Persist the report first. An identical call repairs audit/render failure.
    await checkpointResult(statePath, auditNote(ctx, record));
    return inspectLightweightFix(root, statePath);
  });
}

cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--root', '--state', '--input']);
  if (!o.root || !o.state || !['checkpoint', 'inspect'].includes(o.command)) fail('Use lightweight-fix.mjs checkpoint|inspect --root ROOT --state STATE [--input diagnosis.json].');
  return o.command === 'inspect' ? inspectLightweightFix(o.root, o.state) : checkpointLightweightFix(o.root, o.state, await jsonInput(o.input));
});
