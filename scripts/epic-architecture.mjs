#!/usr/bin/env node
import { args, cell, cli, fail, jsonInput, requireText, writeSet } from './lib/artifacts.mjs';

export const HLD_SECTIONS = [
  ['information', 'Document Information and References'], ['summary', 'Executive Summary'],
  ['overview', 'Architecture Overview'], ['design', 'Detailed Design at Epic Level'],
  ['nfrs', 'Non-Functional Requirements'], ['quality', 'Testing and Quality Strategy'],
  ['operations', 'Deployment and Operations'], ['migration', 'Migration and Data Transition'],
  ['risks', 'Risks and Mitigations'], ['alternatives', 'Alternatives Considered'],
  ['questions', 'Open Questions and Pending Decisions'], ['appendices', 'Appendices'],
];
const text = (v, name) => { if (typeof v !== 'string' || !v.trim() || v.includes('\0')) fail(`${name} needs substantive text.`); return v; };
export function validateRepositories(repos) {
  if (!Array.isArray(repos)) fail('Repositories must be an array.');
  const names = new Set();
  for (const repo of repos) {
    requireText(repo.name, 'Repository name'); requireText(repo.path, 'Repository path or reference');
    if (names.has(repo.name)) fail('Duplicate repository name.'); names.add(repo.name);
    if (typeof repo.available !== 'boolean') fail('Repository availability must be explicit.');
    text(repo.evidence, 'Repository evidence or limitation');
  }
  return repos;
}
function hasManagedOverviewHeading(markdown) {
  let fence = null;
  for (const line of markdown.split('\n')) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
    if (fence) { if (marker && marker[1][0] === fence[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = null; continue; }
    if (marker) { fence = marker[1]; continue; }
    if (/^ {0,3}#{1,6}\s+(?:Delivery Phases|Involved repositories)\s*#*\s*$/i.test(line)) return true;
  }
  return false;
}
export function validateArchitecture(input) {
  if (input?.version !== 1) fail('Architecture requires version 1.');
  requireText(input.title, 'Architecture title'); text(input.epic_reference, 'Epic reference');
  validateRepositories(input.repositories);
  for (const [id] of HLD_SECTIONS) {
    const s = input.sections?.[id];
    if (!s || typeof s.applicable !== 'boolean') fail(`HLD section ${id} needs explicit applicability.`);
    text(s.applicable ? s.content : s.reason, `HLD section ${id}`);
  }
  if (input.sections.overview.applicable && hasManagedOverviewHeading(input.sections.overview.content)) fail('The renderer supplies Involved repositories and Delivery Phases; omit these managed headings from overview prose.');
  if (!Array.isArray(input.phases) || !input.phases.length) fail('Architecture needs at least one viable delivery phase.');
  const ids = new Set();
  for (const p of input.phases) {
    if (!/^AP-[1-9]\d*$/.test(p.id) || ids.has(p.id)) fail('Architecture phase IDs must be unique AP-<number> values.');
    requireText(p.title, `Phase ${p.id} title`);
    for (const field of ['state', 'changes', 'contracts', 'transition', 'evidence']) text(p[field], `Phase ${p.id} ${field}`);
    if (!Array.isArray(p.depends_on ?? []) || new Set(p.depends_on ?? []).size !== (p.depends_on ?? []).length || (p.depends_on ?? []).some(id => !ids.has(id))) fail('Phase prerequisites must be distinct earlier phases.');
    ids.add(p.id);
  }
  const questionIds = new Set();
  if (!Array.isArray(input.open_items ?? [])) fail('Architecture open items must be an array.');
  for (const item of input.open_items ?? []) {
    requireText(item.id, 'Open item ID'); text(item.question, 'Open architecture question');
    if (questionIds.has(item.id)) fail('Duplicate architecture open item ID.'); questionIds.add(item.id);
    if (typeof item.blocking !== 'boolean' || !Array.isArray(item.phases) || item.phases.some(id => !ids.has(id))) fail('Open items need blocking status and known affected phases.');
    if (item.blocking && !item.phases.length) fail('Blocking architecture items must name affected phases.');
  }
  if (!Array.isArray(input.decisions ?? [])) fail('Architecture decisions must be an array.');
  for (const d of input.decisions ?? []) {
    text(d.topic, 'Decision topic'); text(d.decision, 'Decision'); text(d.rationale, 'Decision rationale');
    if (!['Confirmed', 'Proposed', 'Deferred'].includes(d.status)) fail('Invalid architecture decision status.');
    if (d.status === 'Confirmed' && (!['user', 'project-policy'].includes(d.source) || !d.reference)) fail('Confirmed architecture decisions need user or project-policy evidence.');
  }
  return input;
}
export function architectureBlockers(input, phaseIds) {
  return (input.open_items ?? []).filter(item => item.blocking && item.phases.some(id => phaseIds.includes(id)))
    .map(item => `${item.id}: ${item.question}`);
}
export function renderArchitecture(input, { questions = [] } = {}) {
  validateArchitecture(input);
  const lines = [`# ${input.title} — Epic Architecture`, '', `Epic: ${input.epic_reference}`, '',
    '**Review:** See the saved workflow state for acceptance; automatic continuation is not human approval.', ''];
  for (const [index, [id, heading]] of HLD_SECTIONS.entries()) {
    const section = input.sections[id];
    lines.push(`## ${index + 1}. ${heading}`, '', section.applicable ? section.content.trim() : `Not applicable: ${section.reason.trim()}`, '');
    if (id === 'overview') {
      lines.push('### Involved repositories', '', '| Repository | Path / reference | Available | Evidence / limitations |', '|---|---|---|---|',
        ...input.repositories.map(r => `| ${cell(r.name)} | ${cell(r.path)} | ${r.available ? 'Yes' : 'No'} | ${cell(r.evidence)} |`), '',
        '### Delivery Phases', '', 'Delivery phases define intended system states, distinct from processing steps and implementation waves. Check progression evidence and unresolved constraints before relying on feasibility.', '');
      for (const p of input.phases) lines.push(`#### ${p.id}: ${p.title}`, '', `**System state:** ${p.state}`, '',
        `**Changes and responsibilities:** ${p.changes}`, '', `**Affected contracts and repositories:** ${p.contracts}`, '',
        `**Compatibility and transition:** ${p.transition}`, '', `**Hard prerequisites:** ${(p.depends_on ?? []).join(', ') || 'None'}`, '',
        `**Progression evidence:** ${p.evidence}`, '');
    }
    if (id === 'questions') {
      for (const item of input.open_items ?? []) {
        lines.push(`- **${item.id}** (${item.blocking ? 'Blocking' : 'Deferrable'}; phases: ${item.phases.join(', ') || 'None'}): ${item.question}`);
        const q = questions.find(q => q.text === item.question || (q.covers ?? []).includes(item.question));
        if (q) lines.push(`  - **${q.category === 'product' ? 'Product' : 'Architecture'} question — ${q.status}.**${q.resolution ? ` ${q.resolution.text} Source: ${q.resolution.source}; ${q.resolution.reference}` : ''}`);
      }
      lines.push('');
    }
    if (id === 'alternatives') lines.push('### Decision log', '', '| Topic | Decision | Rationale | Status | Source |', '|---|---|---|---|---|',
      ...(input.decisions ?? []).map(d => `| ${cell(d.topic)} | ${cell(d.decision)} | ${cell(d.rationale)} | ${d.status} | ${cell(d.reference ?? d.source ?? 'Not recorded')} |`), '');
  }
  return lines.join('\n');
}
export async function writeArchitecture(directory, input, options) {
  const markdown = renderArchitecture(input, options);
  return writeSet(directory, 'epic-architecture', prefix => ({ [`${prefix}.md`]: markdown }), { versioned: true });
}
export function architectureUrl(value) {
  requireText(value, 'Architecture page URL');
  let url; try { url = new URL(value); } catch { fail('Invalid architecture page URL.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || /[<>\s]/.test(value)) fail('Unsafe architecture page URL.');
  return value;
}
export function linkArchitecture(markdown, value) {
  const url = architectureUrl(value);
  // Only replace our own bounded block; leave every other byte of the description intact.
  const start = '<!-- miw:architecture -->', end = '<!-- /miw:architecture -->';
  const block = `${start}\n## Architecture\n\n[Architecture](<${url}>)\n${end}`;
  const first = markdown.indexOf(start), last = markdown.indexOf(end);
  if (first >= 0 || last >= 0) {
    if (first < 0 || last < first || markdown.indexOf(start, first + start.length) >= 0 || markdown.indexOf(end, last + end.length) >= 0) fail('Ambiguous managed architecture link; reconcile the description.');
    return markdown.slice(0, first) + block + markdown.slice(last + end.length);
  }
  if (markdown.includes(url)) return markdown;
  return markdown.trimEnd() + '\n\n' + block + '\n';
}
cli(import.meta.url, async argv => {
  const o = args(argv, ['--input', '--directory']); const input = await jsonInput(o.input);
  if (o.command === 'check') { validateArchitecture(input); return { valid: true }; }
  if (o.command === 'render') return renderArchitecture(input);
  if (o.command === 'write' && o.directory) return writeArchitecture(o.directory, input);
  fail('Usage: epic-architecture.mjs check|render|write --input INPUT.json [--directory ARTIFACTS]');
});
