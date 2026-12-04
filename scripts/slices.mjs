#!/usr/bin/env node
import { args, cell, cli, fail, jsonInput, requireText, slug, writeSet } from './lib/artifacts.mjs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export function renderApproachPreview(input) {
  requireText(input.title, 'Epic title');
  const options = input.options;
  if (!Array.isArray(options) || options.length < 2 || options.length > 3) fail('Preview requires 2–3 approaches.');
  for (const option of options) {
    for (const field of ['label', 'fit', 'tradeoff']) requireText(option[field], `Approach ${field}`);
    if (option.recommended !== undefined && typeof option.recommended !== 'boolean') fail('recommended must be boolean.');
    if (!Array.isArray(option.examples) || option.examples.length < 2 || option.examples.length > 3) fail('Each approach needs 2–3 example slice titles.');
    option.examples.forEach((title) => requireText(title, 'Example slice title'));
    if (new Set(option.examples.map((title) => title.trim().toLowerCase())).size !== option.examples.length) fail('Example titles must be distinct within an approach.');
  }
  if (new Set(options.map((option) => option.label.trim().toLowerCase())).size !== options.length) fail('Approach labels must be unique.');
  if (options.filter((option) => option.recommended === true).length !== 1) fail('Exactly one recommended approach is required.');
  const lines = [`Slicing approaches for **${input.title}**:`, ''];
  for (const [i, option] of options.entries()) {
    if (!option.recommended && option.label.endsWith('(Recommended)')) fail('Only the recommended option may carry the Recommended label.');
    const label = option.recommended && !option.label.endsWith('(Recommended)') ? `${option.label} (Recommended)` : option.label;
    lines.push(`${i + 1}. **${label}**`, `   Fit: ${option.fit}`, `   Tradeoff: ${option.tradeoff}`,
      ...option.examples.map((title) => `   - ${title}`), '');
  }
  return lines.join('\n').trimEnd();
}

export function sliceGraph(input) {
  if (input.version !== 1 || !Array.isArray(input.slices) || !input.slices.length) fail('A version-1 nonempty slice set is required.');
  requireText(input.title, 'Epic title');
  if (input.architecture) {
    requireText(input.architecture.reference, 'Architecture reference');
    if (!Array.isArray(input.architecture.phase_ids) || !input.architecture.phase_ids.length || new Set(input.architecture.phase_ids).size !== input.architecture.phase_ids.length) fail('Architecture needs unique phase IDs.');
    for (const slice of input.slices) if (!Array.isArray(slice.architecture_phases) || !slice.architecture_phases.length || new Set(slice.architecture_phases).size !== slice.architecture_phases.length || slice.architecture_phases.some(id => !input.architecture.phase_ids.includes(id))) fail('Slice needs known architecture phases.');
  }
  if (input.architecture?.phases !== undefined) {
    const { phases, phase_ids } = input.architecture;
    if (!Array.isArray(phases) || phases.length !== phase_ids.length || new Set(phases.map(p => p.id)).size !== phases.length || phases.some(p => !phase_ids.includes(p.id))) fail('Architecture phase details must match phase IDs.');
    const seen = new Set();
    for (const phase of phases) {
      for (const field of ['title', 'state', 'transition', 'evidence']) requireText(phase[field], `Phase ${field}`);
      if (!Array.isArray(phase.depends_on ?? []) || new Set(phase.depends_on ?? []).size !== (phase.depends_on ?? []).length || (phase.depends_on ?? []).some(id => !seen.has(id))) fail('Phase prerequisites must name distinct earlier phases.');
      seen.add(phase.id);
    }
  }
  if (input.details) {
    requireText(input.details.reference, 'Detailed-design reference');
    if (!Array.isArray(input.details.section_ids) || !input.details.section_ids.length || new Set(input.details.section_ids).size !== input.details.section_ids.length || input.details.section_ids.some(id => typeof id !== 'string' || !id.trim())) fail('Detailed design needs distinct section IDs.');
    for (const slice of input.slices) if (!Array.isArray(slice.lld_sections) || !slice.lld_sections.length || new Set(slice.lld_sections).size !== slice.lld_sections.length || slice.lld_sections.some(id => !input.details.section_ids.includes(id))) fail('Slice needs known detailed-design sections.');
  }
  const ids = input.slices.map((slice) => slice.id);
  if (new Set(ids).size !== ids.length || ids.some((id) => !/^S-[1-9]\d*$/.test(id))) fail('Slice IDs must be unique S-<number> values.');
  const edges = [];
  for (const slice of input.slices) {
    if (slice.kind !== undefined && !['story', 'task', 'spike'].includes(slice.kind)) fail('Slice kind must be story, task, or spike.');
    requireText(slice.title, 'Slice title'); requireText(slice.summary, 'Slice summary');
    if (typeof slice.content !== 'string' || !slice.content.trim()) fail(`${slice.id} needs full story/technical-task content.`);
    for (const kind of ['hard', 'recommended']) {
      if (!Array.isArray(slice[kind] ?? [])) fail(`Invalid ${kind} dependencies.`);
      const deps = slice[kind] ?? [];
      if (new Set(deps).size !== deps.length || deps.some((id) => !ids.includes(id) || id === slice.id)) fail(`${slice.id}: unknown/duplicate/self dependency.`);
      for (const id of deps) {
        const reason = slice.reasons?.[id];
        requireText(reason, `Reason for ${id} → ${slice.id}`);
        edges.push({ from: id, to: slice.id, kind, reason });
      }
    }
    for (const external of slice.external ?? []) requireText(external, 'External prerequisite');
  }
  const done = new Set(), feasible = [];
  while (done.size < ids.length) {
    const ready = input.slices.filter((slice) => !done.has(slice.id) && (slice.hard ?? []).every((id) => done.has(id))).map((slice) => slice.id);
    if (!ready.length) fail('Hard-dependency cycle; revise slice boundaries.');
    feasible.push(ready); ready.forEach((id) => done.add(id));
  }
  const stages = input.stages ?? feasible;
  const staged = stages.flat();
  if (staged.length !== ids.length || new Set(staged).size !== ids.length || ids.some((id) => !staged.includes(id))) fail('Implementation stages must include each slice exactly once.');
  const stage = Object.fromEntries(stages.flatMap((members, i) => members.map((id) => [id, i + 1])));
  if (edges.some((edge) => edge.kind === 'hard' && stage[edge.from] >= stage[edge.to])) fail('A hard prerequisite must be in an earlier stage.');
  if (edges.some((edge) => edge.kind === 'recommended' && stage[edge.from] > stage[edge.to])) fail('Recommended stages contradict a preferred predecessor; supply consistent stages or revise the recommendation. Feasible parallel waves remain based on hard prerequisites only.');
  const closure = new Set();
  function add(id) {
    if (!ids.includes(id)) fail(`Unknown MVP slice: ${id}`);
    if (closure.has(id)) return;
    closure.add(id); (input.slices.find((slice) => slice.id === id).hard ?? []).forEach(add);
  }
  (input.mvp ?? []).forEach(add);
  if (input.mvp_rationale !== undefined) requireText(input.mvp_rationale, 'MVP rationale');
  if (ids.length > 1 && closure.size === ids.length) requireText(input.mvp_rationale, 'A full-epic MVP needs a rationale explaining why no earlier useful boundary exists');
  return { edges, feasible, stages, stage, mvp_closure: ids.filter((id) => closure.has(id)) };
}
const mermaid = (text) => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('`', '&#96;');
export function renderSlices(input, prefix, { compact = false } = {}) {
  const graph = sliceGraph(input);
  const overview = `${prefix}.md`;
  const shortName = (slice) => {
    const words = slug(slice.short_title ?? slice.title).split('-');
    let result = words.shift().slice(0, 40);
    for (const word of words.slice(0, 4)) { if (`${result}-${word}`.length > 40) break; result += `-${word}`; }
    return result;
  };
  const revision = compact ? prefix.replace(/^miw-/, '').slice('slicing-summary'.length) : '';
  const names = Object.fromEntries(input.slices.map((slice) => [slice.id, compact
    ? `${prefix.startsWith('miw-') ? 'miw-' : ''}${slice.id}-${shortName(slice)}${revision}.md` : `${prefix}-${slice.id}-${slug(slice.title)}.md`]));
  const reference = (id) => `[${id}](${names[id]})`;
  const files = {};
  const phaseContext = phase => [
    `**${phase.id}: ${phase.title}**`, `Intended state: ${phase.state}`,
    `Phase prerequisites: ${(phase.depends_on ?? []).join(', ') || 'None'}`,
    `Transition: ${phase.transition}`, `Progression evidence: ${phase.evidence}`,
    ...(phase.contracts ? [`Contracts: ${phase.contracts}`] : []),
  ].join('\n\n');
  const phaseCoverage = input.architecture?.phases ? [
    '## Delivery phase coverage', '',
    '| Phase / intended state | Contributing slices | Phase prerequisites | Transition conditions / progression evidence |',
    '|---|---|---|---|',
    ...input.architecture.phases.map(p => `| ${cell(`${p.id}: ${p.title} — ${p.state}`)} | ${input.slices.filter(s => s.architecture_phases.includes(p.id)).map(s => reference(s.id)).join(', ') || '**Uncovered — resolve before handoff**'} | ${(p.depends_on ?? []).join(', ') || 'None'} | ${cell(p.transition)} / ${cell(p.evidence)} |`), '',
    'Contributing slices must jointly establish the intended state; phase prerequisites are not blanket implementation barriers.', '',
  ] : [];
  const summary = ['| Slice | Summary / outcome | Hard prerequisites | Recommended after | Stage |', '|---|---|---|---|---|'];
  for (const slice of input.slices) summary.push(`| ${reference(slice.id)} | ${cell(slice.summary)} | ${[...(slice.hard ?? []).map(reference), ...(slice.external ?? []).map(cell)].join(', ') || 'None'} | ${(slice.recommended ?? []).map(reference).join(', ') || 'None'} | ${graph.stage[slice.id]} |`);
  const diagram = ['```mermaid', 'flowchart LR'];
  for (const slice of input.slices) diagram.push(`  S${slice.id.slice(2)}["${slice.id}: ${mermaid(slice.title)}${input.architecture ? ` — phases: ${mermaid(slice.architecture_phases.join(', '))}` : ''}"]`);
  for (const edge of graph.edges) diagram.push(`  S${edge.from.slice(2)} ${edge.kind === 'hard' ? '-->' : '-. recommended .->'} S${edge.to.slice(2)}`);
  diagram.push('```', '', 'Solid arrows: hard prerequisites. Dashed arrows: recommended sequence.');
  if (input.architecture) diagram.push('Phase labels identify delivery scope, not additional hard dependencies.');
  const dependencies = ['| Predecessor | Successor | Relationship | Reason |', '|---|---|---|---|', ...graph.edges.map((edge) => `| ${edge.from} | ${edge.to} | ${edge.kind === 'hard' ? 'Hard prerequisite' : 'Recommended sequence'} | ${cell(edge.reason)} |`)];
  const parallelCandidates = graph.feasible.filter(wave => wave.length > 1);
  const parallelAssessment = parallelCandidates.length
    ? `Dependency-feasible parallel candidates: ${parallelCandidates.map(wave => wave.map(reference).join(', ')).join('; ')}. Check shared code and contracts before concurrent implementation; dependency independence alone does not establish safety.`
    : 'No parallel implementation wave is available under the declared hard prerequisites.';
  const flow = graph.stages.map((stage, i) => {
    const phaseIds = input.architecture ? input.architecture.phase_ids.filter(id => input.slices.some(slice => stage.includes(slice.id) && slice.architecture_phases.includes(id))) : [];
    const phaseLabels = phaseIds.map(id => {
      const phase = input.architecture.phases?.find(phase => phase.id === id);
      return cell(phase ? `${id}: ${phase.title}` : id);
    });
    return `${i + 1}. ${phaseLabels.length ? `Delivery phases: ${phaseLabels.join('; ')} — ` : ''}${stage.map(reference).join(', ')} — ${stage.length > 1 ? 'May proceed together after their hard prerequisites.' : 'Proceed after its hard prerequisites.'}`;
  });
  const preparation = input.slices.some((s) => s.preparation || s.parallel) ? [
    '## Preparation and parallel suitability', '',
    '| Slice | Preparation | Parallel suitability | Reason |', '|---|---|---|---|',
    ...input.slices.map((s) => `| ${reference(s.id)} | ${cell(s.preparation ?? 'Not assessed')} | ${cell(s.parallel?.suitability ?? 'Not assessed')} | ${cell(s.parallel?.reason ?? 'Not assessed')} |`), '',
    '### Proposed parallel groups', '',
    ...(input.parallel_groups?.length ? input.parallel_groups.map((group) => `- ${group.map(reference).join(', ')}`) : ['No parallel groups proposed.']), '',
    'Dependency independence alone does not establish safe concurrent implementation. Implementation has not started in this preparation workflow.', '',
  ] : [];
  files[overview] = [`# ${input.title}`, '', input.goal ?? '', '', input.source ? `Source: ${input.source}` : '', '', ...(input.architecture ? ['## Architecture', '', `Architecture: ${input.architecture.reference}`, '', 'Architecture delivery phases describe intended system states; implementation stages below are sequencing decisions. Preserve their evidence limits and blockers.', ''] : []), ...phaseCoverage, ...(input.details ? ['## Detailed design', '', input.details.reference, '', 'Shared design constraints and unresolved decisions apply to the sections named in each slice.', ''] : []), '## Approach', '', input.approach ?? '', '', input.rationale ?? '', '', '## Assumptions', '', ...(input.assumptions?.length ? input.assumptions.map((s) => `- ${s}`) : ['None']), '', '## Slice summary', '', ...summary, '', '## Dependency map', '', ...diagram, '', ...dependencies, '', ...(graph.edges.some(edge => edge.kind === 'recommended') ? [] : ['No recommended sequencing relationships identified.', '']), ...(graph.edges.length ? [] : ['No inter-slice dependencies identified', '']), '## Recommended implementation flow', '', ...flow, '', parallelAssessment, '', ...(graph.mvp_closure.length ? [`Proposed MVP prerequisite closure: ${graph.mvp_closure.map(reference).join(', ')}`, ''] : []), ...(input.mvp_rationale ? [`MVP rationale: ${input.mvp_rationale}`, ''] : []), ...preparation, ...(input.open_items?.length ? ['## Open questions', '', ...input.open_items.map((item) => `- ${item}`), ''] : [])].join('\n');
  for (const slice of input.slices) files[names[slice.id]] = [`# ${slice.id} — ${slice.title}`, '', `Epic: ${input.title}`, input.source ? `Source: ${input.source}` : '', `Overview: [${input.title}](${overview})`, '', slice.content.trim(), '', ...(input.architecture ? ['## Architecture context', '', `Architecture: ${input.architecture.reference}`, `Delivery phases: ${slice.architecture_phases.join(', ')}`, '', ...(input.architecture.phases ?? []).filter(p => slice.architecture_phases.includes(p.id)).flatMap(p => [phaseContext(p), ''])] : []), ...(input.details ? ['## Detailed-design context', '', input.details.reference, `Applicable sections: ${slice.lld_sections.join(', ')}`, '', 'Read the linked design and supporting decisions before planning. Proposed answers remain unconfirmed.', ''] : []), '## Hard prerequisites', '', ...((slice.hard?.length || slice.external?.length) ? [...(slice.hard ?? []).map((id) => `- ${reference(id)}`), ...(slice.external ?? []).map((item) => `- ${item}`)] : ['None']), ''].join('\n');
  return { files, summary: summary.join('\n'), graph, overview, slice_files: names };
}
export async function writeSlices(directory, input, { compact = false } = {}) {
  let rendered;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  const result = await writeSet(directory, compact ? 'slicing-summary' : `slices-${slug(input.title)}-${stamp}`, (prefix) => { rendered = renderSlices(input, prefix, { compact }); return rendered.files; }, { versioned: compact });
  for (const file of result.files) {
    if (await readFile(file, 'utf8') !== rendered.files[path.basename(file)]) fail(`Saved slice artifact differs from its rendered graph: ${file}`);
  }
  const overviewLink = encodeURI(path.resolve(directory, rendered.overview)).replaceAll('#', '%23').replaceAll('?', '%3F');
  return { ...result, summary: rendered.summary, graph: rendered.graph, overview: rendered.overview, slice_files: rendered.slice_files,
    saved_files_verified: true,
    chat_summary: `${rendered.summary}\n\nRecommended starting slice: ${rendered.graph.stages.flat()[0]}.\n\n[Saved overview](<${overviewLink}>)` };
}
cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--input', '--directory', '--prefix']);
  const input = await jsonInput(o.input);
  if (o.command === 'preview') return renderApproachPreview(input);
  if (o.command === 'check') return sliceGraph(input);
  if (o.command === 'render') return renderSlices(input, o.prefix ?? `slices-${slug(input.title)}`);
  if (o.command === 'write' && o.directory) return writeSlices(o.directory, input);
  fail('Usage: slices.mjs preview --input APPROACHES.json | check|render --input SLICES.json | write --input SLICES.json --directory ARTIFACTS');
});
