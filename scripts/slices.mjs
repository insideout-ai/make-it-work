#!/usr/bin/env node
import { epicDocumentReference } from './lib/epic-layout.mjs';
import { questionLines } from './epic-refinement.mjs';
import { args, cell, cli, fail, jsonInput, requireText, slug, writeSet } from './lib/artifacts.mjs';
import { readFile } from 'node:fs/promises';
import { Marked } from './vendor/marked/marked.mjs';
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
// Wrap labels without losing words; Mermaid strict mode uses SVG text, not HTML.
const diagramLabel = (text) => mermaid(text).replace(/\r?\n/g, ' ').split(/\s+/).reduce((lines, word) => {
  if (!lines.length || lines.at(-1).length + word.length > 48) lines.push(word);
  else lines[lines.length - 1] += ` ${word}`;
  return lines;
}, []).join('<br/>');

function embedSliceBody(body) {
  // Rebase document headings below the slice heading without rewriting fenced
  // examples (including Markdown examples containing their own headings).
  body = body.replace(/\r\n?/g, '\n');
  const tokens = new Marked().lexer(body);
  const depths = tokens.filter(t => t.type === 'heading').map(t => t.depth);
  const base = Math.min(...depths);
  let cursor = 0, result = '';
  for (const token of tokens) {
    const start = body.indexOf(token.raw, cursor);
    if (start < 0) return body; // Preserve content if a lexer normalizes a token.
    result += body.slice(cursor, start);
    result += token.type === 'heading'
      ? `${'#'.repeat(Math.min(6, 4 + token.depth - base))} ${token.text}\n\n` : token.raw;
    cursor = start + token.raw.length;
  }
  // Link-reference definitions are stored separately by the lexer; retain the
  // untouched gaps and tail rather than reconstructing only its visible tokens.
  return (result + body.slice(cursor)).trim();
}

export function renderSlices(input, prefix, { compact = false, grouped = false } = {}) {
  const graph = sliceGraph(input);
  const overview = `${grouped ? 'artifacts/' : ''}${prefix}.md`;
  const shortName = (slice) => {
    const words = slug(slice.short_title ?? slice.title).split('-');
    let result = words.shift().slice(0, 40);
    for (const word of words.slice(0, 4)) { if (`${result}-${word}`.length > 40) break; result += `-${word}`; }
    return result;
  };
  const revision = compact ? prefix.replace(/^miw-/, '').slice('slicing-summary'.length) : '';
  const names = Object.fromEntries(input.slices.map((slice) => [slice.id, (grouped ? 'slices/' : '') + (compact
    ? `${prefix.startsWith('miw-') ? 'miw-' : ''}${slice.id}-${shortName(slice)}${revision}.md` : `${prefix}-${slice.id}-${slug(slice.title)}.md`)]));
  const reference = (id) => `[${id}](${path.posix.relative(path.posix.dirname(overview), names[id])})`;
  const sliceReference = id => `[${id}](${path.posix.basename(names[id])})`;
  const contextReference = (value, inSlice = false) => grouped ? epicDocumentReference(value, inSlice ? 'slices' : 'artifacts') : value;
  const reviewLink = (id) => `[${id}](#${id.toLowerCase()})`;
  const files = {};
  const groupedQuestions = questionLines(input.questions);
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
    ...input.architecture.phases.map(p => `| ${cell(`${p.id}: ${p.title} — ${p.state}`)} | ${input.slices.filter(s => s.architecture_phases.includes(p.id)).map(s => reviewLink(s.id)).join(', ') || '**Uncovered — resolve before handoff**'} | ${(p.depends_on ?? []).join(', ') || 'None'} | ${cell(p.transition)} / ${cell(p.evidence)} |`), '',
    'Contributing slices must jointly establish the intended state; phase prerequisites are not blanket implementation barriers.', '',
  ] : [];
  const assessed = input.slices.some(s => s.preparation);
  const summaryTable = (link) => [
    `| Slice | Summary / outcome | Hard prerequisites | Recommended after | Step |${assessed ? ' Readiness |' : ''}`,
    `|---|---|---|---|---|${assessed ? '---|' : ''}`,
    ...input.slices.map(slice => `| ${link(slice.id)} | ${cell(slice.summary)} | ${[...(slice.hard ?? []).map(link), ...(slice.external ?? []).map(cell)].join(', ') || 'None'} | ${(slice.recommended ?? []).map(link).join(', ') || 'None'} | ${graph.stage[slice.id]} |${assessed ? ` ${cell(slice.preparation ?? 'Not assessed')} |` : ''}`),
  ];
  const summary = summaryTable(reference);
  const diagram = ['```mermaid', 'flowchart LR'];
  for (const slice of input.slices) diagram.push(`  S${slice.id.slice(2)}["${slice.id}: ${mermaid(slice.title)}${input.architecture ? ` — phases: ${mermaid(slice.architecture_phases.join(', '))}` : ''}"]`);
  for (const edge of graph.edges) diagram.push(`  S${edge.from.slice(2)} ${edge.kind === 'hard' ? '-->' : '-.->'}|"${diagramLabel(edge.reason)}"| S${edge.to.slice(2)}`);
  diagram.push('```', '', 'Solid arrows: hard prerequisites. Dashed arrows: recommended sequence.');
  if (input.architecture) diagram.push('Phase labels identify delivery scope, not additional hard dependencies.');
  const parallelCandidates = graph.feasible.filter(wave => wave.length > 1);
  const parallelAssessment = parallelCandidates.length
    ? `Considering hard dependencies only, these slices have no prerequisite blocking one another: ${parallelCandidates.map(wave => wave.map(reviewLink).join(', ')).join('; ')}. This is not a recommendation to run them in parallel; follow the recorded parallel assessment above.`
    : 'No parallel implementation wave is available under the declared hard prerequisites.';
  const mvpStep = graph.mvp_closure.length
    ? Math.max(...graph.mvp_closure.map(id => graph.stage[id])) : null;
  const mvpLabel = graph.mvp_closure.every(id => ['task', 'spike'].includes(input.slices.find(s => s.id === id).kind))
    ? 'Proposed first useful technical outcome' : 'Proposed first useful release (MVP)';
  const flow = [
    '| Step / slices | Outcome | Before starting | Why this order | Parallel work |',
    '|---|---|---|---|---|',
    ...graph.stages.map((stage, i) => {
      const members = stage.map(id => input.slices.find(s => s.id === id));
      const prerequisites = [...new Set(members.flatMap(s => s.hard ?? []))];
      const external = [...new Set(members.flatMap(s => s.external ?? []))];
      const edges = graph.edges.filter(e => stage.includes(e.to));
      const groups = (input.parallel_groups ?? []).filter(g => g.length > 1 && g.some(id => stage.includes(id)));
      const unresolved = members.filter(s => s.open_items?.length || (s.preparation && s.preparation !== 'Prepared'));
      const phaseIds = input.architecture ? input.architecture.phase_ids.filter(id => members.some(s => s.architecture_phases.includes(id))) : [];
      const phaseLabels = phaseIds.map(id => {
        const phase = input.architecture.phases?.find(p => p.id === id);
        return phase ? `${id}: ${phase.title}` : id;
      });
      const columns = [
        [`**Step ${i + 1}**`, ...members.map(s => `${reviewLink(s.id)} — ${s.title}`), ...(mvpStep === i + 1 ? ['**First useful boundary**'] : [])].join('; '),
        members.map(s => `${members.length > 1 ? `${reviewLink(s.id)}: ` : ''}${s.summary}`).join('; '),
        [prerequisites.length ? `Complete ${prerequisites.map(reviewLink).join(', ')}.` : 'No hard slice prerequisites.',
          ...external.map(item => `External: ${item}.`),
          ...unresolved.map(s => `Review ${reviewLink(s.id)}: ${s.preparation && s.preparation !== 'Prepared' ? s.preparation : 'open questions'}${s.open_items?.length ? ` (${s.open_items.length} open question${s.open_items.length === 1 ? '' : 's'})` : ''}.`),
        ].join(' '),
        [...(edges.length ? edges.map(e => `${reviewLink(e.from)} → ${reviewLink(e.to)} (${e.kind === 'hard' ? 'required' : 'recommended only'}): ${e.reason}`) : ['No additional ordering rationale recorded.']),
          ...(phaseLabels.length ? [`Delivery phases: ${phaseLabels.join('; ')}.`] : []),
        ].join(' '),
        [...groups.map(g => `Proposed group: ${g.map(reviewLink).join(', ')}${g.every(id => stage.includes(id)) ? '.' : '; spans steps, after each member’s prerequisites.'}`),
          ...members.map(s => `${members.length > 1 ? `${reviewLink(s.id)}: ` : ''}${s.parallel ? `${s.parallel.suitability} — ${s.parallel.reason}` : 'Concurrent implementation has not been assessed.'}`),
        ].join(' '),
      ];
      return `| ${columns.map(cell).join(' | ')} |`;
    }), '',
    ...(mvpStep ? [`**${mvpLabel}:** ${graph.mvp_closure.map(reviewLink).join(', ')} — after step ${mvpStep}, including all hard prerequisites; subject to resolving applicable open questions.`, '', ...(input.mvp_rationale ? [input.mvp_rationale, ''] : [])] : []),
  ];
  const byId = new Map(input.slices.map(slice => [slice.id, slice]));
  const relationshipLabel = (id, link) => `${link(id)} — ${byId.get(id).title}`;
  const successors = (id, kind, link) => {
    const edges = graph.edges.filter(edge => edge.from === id && edge.kind === kind);
    return edges.length ? [
      ...(kind === 'recommended' ? ['Sequencing advice only; not a blocker.', ''] : []),
      ...edges.map(edge => `- ${relationshipLabel(edge.to, link)}: ${edge.reason}`),
    ] : ['None'];
  };
  const sliceBody = (slice, link, inSlice = false) => [
    '## Epic context', '', `**Epic:** ${input.title}`, '',
    ...(input.goal?.trim() ? [`**Goal:** ${input.goal.trim()}`, ''] : []),
    `**Contribution:** ${slice.summary}`, '',
    slice.content.trim(), '',
    ...(slice.preparation ? [`**Readiness:** ${slice.preparation}`, ''] : []),
    ...(slice.open_items?.length ? ['## Open items', '', ...slice.open_items.map(q => `- ${q}`), ''] : []),
    ...questionLines(input.questions, slice.id),
    ...(slice.parallel ? ['## Parallel suitability', '', `${slice.parallel.suitability}: ${slice.parallel.reason}`, ''] : []),
    ...(input.architecture ? ['## Architecture context', '', `Architecture: ${contextReference(input.architecture.reference, inSlice)}`, `Delivery phases: ${slice.architecture_phases.join(', ')}`, '', ...(input.architecture.phases ?? []).filter(p => slice.architecture_phases.includes(p.id)).flatMap(p => [phaseContext(p), ''])] : []),
    ...(input.details ? ['## Detailed-design context', '', contextReference(input.details.reference, inSlice), `Applicable sections: ${slice.lld_sections.join(', ')}`, '', 'Design references provide provenance and further detail; applicable requirements and contracts belong in this brief. Proposed answers remain unconfirmed.', ''] : []),
    '## Hard prerequisites', '', ...((slice.hard?.length || slice.external?.length) ? [...(slice.hard ?? []).map(id => `- ${relationshipLabel(id, link)}: ${slice.reasons[id]}`), ...(slice.external ?? []).map(item => `- ${item}`)] : ['None']), '',
    '## Required by', '', ...successors(slice.id, 'hard', link), '',
    '## Recommended after', '', ...(slice.recommended?.length ? ['Sequencing advice only; not a blocker.', '', ...slice.recommended.map(id => `- ${relationshipLabel(id, link)}: ${slice.reasons[id]}`)] : ['None']), '',
    '## Recommended before', '', ...successors(slice.id, 'recommended', link), '',
  ].join('\n');
  const backlog = input.slices.flatMap(slice => [
    `### ${slice.id}`, '', `**${slice.title}**`, '',
    embedSliceBody(sliceBody(slice, reviewLink)), '',
    `[Back to slice index](#slice-summary) · [Open individual Markdown](${path.posix.relative(path.posix.dirname(overview), names[slice.id])})`, '',
  ]);
  files[overview] = [
    `# ${input.title}`, '', input.goal ?? '', '', input.source ? `Source: ${input.source}` : '', '',
    ...(input.architecture ? ['## Architecture', '', `Architecture: ${contextReference(input.architecture.reference)}`, '', 'Architecture delivery phases describe intended system states; implementation steps below are sequencing decisions. Preserve their evidence limits and blockers.', ''] : []),
    ...phaseCoverage,
    ...(input.details ? ['## Detailed design', '', contextReference(input.details.reference), '', 'Shared design constraints and unresolved decisions apply to the sections named in each slice.', ''] : []),
    '## Approach', '', input.approach ?? '', '', input.rationale ?? '', '',
    '## Assumptions', '', ...(input.assumptions?.length ? input.assumptions.map(s => `- ${s}`) : ['None']), '',
    '## Slice summary', '', ...summaryTable(reviewLink), '',
    '## Dependency map', '', ...diagram, '',
    ...(graph.edges.some(edge => edge.kind === 'recommended') ? [] : ['No recommended sequencing relationships identified.', '']),
    ...(graph.edges.length ? [] : ['No inter-slice dependencies identified', '']),
    '## Recommended implementation flow', '',
    'Follow the recommended steps below. Only hard prerequisites are mandatory blockers. Follow slice links for full criteria and open questions. Implementation has not started.', '',
    ...(input.open_items?.length ? ['Review the [open questions](#open-questions) before starting; the proposed outcomes remain subject to those decisions.', ''] : []),
    ...flow,
    '### Dependency-only concurrency check', '', parallelAssessment, '',
    ...(groupedQuestions.length ? [...groupedQuestions, ...(input.open_items?.length ? ['### Other open items', '', ...input.open_items.map(item => `- ${item}`), ''] : [])] : (input.open_items?.length ? ['## Open questions', '', ...input.open_items.map(item => `- ${item}`), ''] : [])),
    '## Full slice backlog', '', ...backlog,
  ].join('\n');
  for (const slice of input.slices) files[names[slice.id]] = [
    `# ${slice.id} — ${slice.title}`, '', `Epic: ${input.title}`, input.source ? `Source: ${input.source}` : '',
    `Overview: [${input.title}](${path.posix.relative(path.posix.dirname(names[slice.id]), overview)}#${slice.id.toLowerCase()})`, '', sliceBody(slice, grouped ? sliceReference : reference, true),
  ].join('\n');
  return { files, summary: summary.join('\n'), graph, overview, slice_files: names };
}
export async function writeSlices(directory, input, { compact = false, grouped = false } = {}) {
  let rendered;
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 13);
  const result = await writeSet(directory, compact ? 'slicing-summary' : `slices-${slug(input.title)}-${stamp}`, (prefix) => { rendered = renderSlices(input, prefix, { compact, grouped }); return rendered.files; }, { versioned: compact, nested: grouped });
  for (const file of result.files) {
    if (await readFile(file, 'utf8') !== rendered.files[path.relative(directory, file).split(path.sep).join('/')]) fail(`Saved slice artifact differs from its rendered graph: ${file}`);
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
