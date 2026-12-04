#!/usr/bin/env node
import { args, cell, cli, fail, jsonInput, writeSet } from './lib/artifacts.mjs';

export const DETAIL_SECTIONS = ['scope', 'domain', 'structure', 'data', 'interfaces', 'security', 'failures', 'operations', 'validation', 'delivery'];
const text = (v, label) => { if (typeof v !== 'string' || !v.trim() || v.includes('\0')) fail(`${label} needs substantive text.`); };
const strings = (v, label) => { if (!Array.isArray(v) || v.some(x => typeof x !== 'string' || !x.trim()) || new Set(v).size !== v.length) fail(`${label} needs distinct text values.`); };
const decisionId = id => /^LD-[1-9]\d*$/.test(id);
export function validateDetails(input, { draft = false } = {}) {
  if (input?.version !== 1) fail('Detailed design requires version 1.');
  text(input.title, 'Title'); text(input.hld_reference, 'HLD reference');
  strings(input.repositories, 'Repository names'); strings(input.phase_ids, 'Architecture phases');
  if (!input.phase_ids.length || input.phase_ids.some(id => !/^AP-[1-9]\d*$/.test(id))) fail('Use architecture phase IDs.');
  if (!input.sections || typeof input.sections !== 'object' || Array.isArray(input.sections)) fail('Sections are required.');
  for (const id of Object.keys(input.sections)) if (!DETAIL_SECTIONS.includes(id)) fail(`Unknown design section ${id}.`);
  for (const id of DETAIL_SECTIONS) {
    const s = input.sections[id];
    if (!s && draft) continue;
    if (!s || typeof s.applicable !== 'boolean') fail(`Design section ${id} needs applicability.`);
    text(s.applicable ? s.content : s.reason, `Design section ${id}`);
  }
  for (const field of ['decisions', 'open_items', 'documents', 'questions']) if (!Array.isArray(input[field] ?? [])) fail(`${field} must be an array.`);
  const openIds = new Set();
  for (const q of input.open_items ?? []) {
    if (!decisionId(q.id) || openIds.has(q.id)) fail('Open design items need unique LD-<number> IDs.');
    openIds.add(q.id); text(q.question, 'Open design question');
    if (q.proposal !== undefined) text(q.proposal, 'Proposed answer');
    strings(q.phases, 'Affected phases'); strings(q.sections, 'Affected sections');
    if (typeof q.blocking !== 'boolean' || !q.phases.length || !q.sections.length || q.phases.some(id => !input.phase_ids.includes(id)) || q.sections.some(id => !DETAIL_SECTIONS.includes(id))) fail('Open items need blocking status and known phase/section scope.');
    if (!draft && !q.sections.some(id => input.sections[id]?.content?.includes(`⚠️ ${q.id}`))) fail(`Mark design content depending on ${q.id}.`);
  }
  const ids = new Set();
  for (const d of input.decisions ?? []) {
    if (!decisionId(d.id) || ids.has(d.id)) fail('Design decisions need unique LD-<number> IDs.'); ids.add(d.id);
    for (const f of ['topic', 'decision', 'rationale', 'reference']) text(d[f], `Decision ${f}`);
    if (!['Confirmed', 'Proposed', 'Deferred'].includes(d.status) || !['user', 'project-policy', 'automatic'].includes(d.source)) fail('Invalid design decision provenance.');
    if (d.status === 'Confirmed' && (d.source === 'automatic' || openIds.has(d.id))) fail('Confirmed decisions need user/policy evidence and cannot remain open.');
    if (d.status !== 'Confirmed' && !openIds.has(d.id)) fail('Unconfirmed decisions must remain open.');
  }
  const documentIds = new Set();
  for (const doc of input.documents ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(doc.id) || documentIds.has(doc.id)) fail('Document IDs must be unique safe slugs.'); documentIds.add(doc.id);
    if (!['glossary', 'context', 'adr', 'diagram'].includes(doc.kind)) fail('Unknown supporting document kind.');
    text(doc.title, 'Document title'); text(doc.content, 'Document content');
    if (doc.repository !== undefined && !input.repositories.includes(doc.repository)) fail('Unknown document repository.');
    if (input.repositories.length > 1 && ['glossary', 'context'].includes(doc.kind) && !doc.repository) fail('Multi-repository domain documents need explicit ownership.');
  }
  const questionIds = new Set();
  for (const q of input.questions ?? []) {
    if (!/^Q[1-9]\d*$/.test(q.id) || questionIds.has(q.id) || !decisionId(q.decision_id)) fail('Questions need unique Q<number> IDs and LD decision mappings.'); questionIds.add(q.id);
    text(q.question, 'Question');
    if (!['open', 'answered', 'deferred'].includes(q.status)) fail('Invalid question status.');
    if (q.status === 'answered' || q.answer !== undefined) { text(q.answer, 'Answer'); text(q.reference, 'Answer reference'); }
    if (!draft && (!ids.has(q.decision_id) && !openIds.has(q.decision_id) || q.status !== 'answered' && !openIds.has(q.decision_id))) fail('Unresolved questions must map to open design items; answered questions need a recorded decision.');
  }
  const byQuestion = new Map((input.questions ?? []).map(q => [q.id, q]));
  const checked = new Set();
  function visit(id, visiting = new Set()) {
    if (visiting.has(id)) fail('Question dependencies contain a cycle.');
    if (checked.has(id)) return;
    const q = byQuestion.get(id); strings(q.depends_on ?? [], 'Question dependencies');
    const next = new Set([...visiting, id]);
    for (const dep of q.depends_on ?? []) { if (!byQuestion.has(dep)) fail('Unknown question dependency.'); visit(dep, next); }
    checked.add(id);
  }
  for (const id of byQuestion.keys()) visit(id);
  const content = [...Object.values(input.sections).map(s => s.content ?? ''), ...(input.documents ?? []).map(d => d.content)].join('\n');
  for (const [, id] of content.matchAll(/⚠️ (LD-\d+)/g)) if (!openIds.has(id)) fail(`Marker refers to non-open decision ${id}.`);
  return input;
}
export function detailsBlockers(input, phases, sections) {
  return (input.open_items ?? []).filter(q => q.blocking && q.phases.some(id => phases.includes(id)) && q.sections.some(id => sections.includes(id))).map(q => `${q.id}: ${q.question}`);
}
export function renderDetails(input, { draft = false, links = {} } = {}) {
  validateDetails(input, { draft });
  return [`# ${input.title} — Detailed Design`, '', `Source HLD: ${input.hld_reference}`, '',
    `**Status:** ${draft ? 'Working draft' : 'Complete draft; acceptance is recorded separately'}. Automatic continuation is not human approval.`, '',
    `Repositories: ${input.repositories.join(', ') || 'None available; see scope limitations'}`, `Architecture phases: ${input.phase_ids.join(', ')}`, '',
    '## Decisions', '', '| ID | Topic | Decision | Rationale | Status | Source / evidence |', '|---|---|---|---|---|---|',
    ...(input.decisions ?? []).map(d => `| ${d.id} | ${cell(d.topic)} | ${cell(d.decision)} | ${cell(d.rationale)} | ${d.status} | ${cell(d.reference)} |`), '',
    '## Open decisions', '', ...(input.open_items ?? []).map(q => `- **${q.id}** (${q.blocking ? 'Blocking' : 'Deferrable'}; phases ${q.phases.join(', ')}; sections ${q.sections.join(', ')}): ${q.question}${q.proposal ? ` Proposed: ${q.proposal}` : ''}`), '',
    ...DETAIL_SECTIONS.flatMap(id => [`## ${id[0].toUpperCase() + id.slice(1)}`, '', input.sections[id] ? input.sections[id].applicable ? input.sections[id].content : `Not applicable: ${input.sections[id].reason}` : 'Not yet drafted.', '']),
    '## Supporting documents', '', ...(input.documents ?? []).map(d => `- [${d.title}](<${links[d.id] ?? d.id + '.md'}>)${d.repository ? ` — ${d.repository}` : ''}`), '',
    '## Interview progress', '', ...(input.questions ?? []).map(q => `- ${q.id} → ${q.decision_id}: ${q.question} (${q.status}; depends on ${(q.depends_on ?? []).join(', ') || 'none'})${q.answer ? ` Answer: ${q.answer}; evidence: ${q.reference}` : ''}`), ''].join('\n');
}
export async function writeDetails(directory, input, { draft = false } = {}) {
  validateDetails(input, { draft });
  let names;
  const result = await writeSet(directory, 'epic-details', prefix => {
    names = Object.fromEntries((input.documents ?? []).map(d => [d.id, `${prefix}-${d.id}.md`]));
    return { [`${prefix}.md`]: renderDetails(input, { draft, links: names }), ...Object.fromEntries((input.documents ?? []).map(d => [names[d.id], `# ${d.title}\n\nDesign: [${input.title}](<${prefix}.md>)\n${d.repository ? `\nRepository: ${d.repository}\n` : ''}\n${d.content.trim()}\n`])) };
  }, { versioned: true });
  return { ...result, documents: names };
}
cli(import.meta.url, async argv => {
  const o = args(argv, ['--input', '--directory']); const input = await jsonInput(o.input);
  if (o.command === 'check') { validateDetails(input); return { valid: true }; }
  if (o.command === 'render') return renderDetails(input);
  if (o.command === 'write' && o.directory) return writeDetails(o.directory, input);
  fail('Usage: epic-details.mjs check|render|write --input JSON [--directory DIRECTORY]');
});
