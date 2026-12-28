#!/usr/bin/env node
import { artifactOutputJoin } from './lib/artifact-path.mjs';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from './lib/artifact-io.mjs';
import { lstat, readdir } from 'node:fs/promises';
import path from 'node:path';
import { implementArtifactJoin } from './lib/implement-layout.mjs';
import { args, atomicWrite, cli, fail, jsonInput, requireText, withLock, within } from './lib/artifacts.mjs';
import { validateHandoff } from '../skills/implement/scripts/handoff.mjs';
import { reviewTargetForInput, validateReviewScopeInput } from '../skills/implement/scripts/review-scope.mjs';
import { captureReviewEvidence, uiVerification, validationNotes } from './lib/review-evidence.mjs';
import { reviewChecksText } from '../skills/implement/scripts/review-checks.mjs';
import { reportOpening } from './lib/report-opening.mjs';

export function reviewResult(input) {
  if (input.version !== 1 || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(input.ticket ?? '') || !Array.isArray(input.findings)) fail('Invalid review input.');
  requireText(input.branch, 'Branch'); requireText(input.commit, 'Reviewed commit'); requireText(input.coverage, 'Coverage');
  const counts = { Critical: 0, Major: 0, Minor: 0 };
  const findings = input.findings.map((finding, index) => {
    if (!Object.hasOwn(counts, finding.severity)) fail('Invalid finding severity.');
    counts[finding.severity] += 1;
    requireText(finding.claim, 'Finding claim');
    if (typeof finding.evidence !== 'string' || !finding.evidence.trim()) fail('Finding needs inspected evidence.');
    if (!Array.isArray(finding.locations) || !finding.locations.length) fail('Finding needs source locations.');
    for (const location of finding.locations) if (!Number.isSafeInteger(location.line) || location.line < 1 || typeof location.file !== 'string' || path.isAbsolute(location.file) || location.file.split('/').includes('..')) fail('Invalid finding source location.');
    const hasRoute = finding.route !== undefined;
    if (hasRoute && !['fix', 'replan', 'human', 'advisory'].includes(finding.route)) fail('Invalid finding route.');
    if (finding.route === 'advisory' && finding.severity !== 'Minor') fail('Only Minor findings may use the advisory route.');
    const actionable = finding.actionable ?? (hasRoute ? finding.route !== 'advisory' : finding.severity !== 'Minor');
    if (finding.requirement_violation !== undefined && typeof finding.requirement_violation !== 'boolean') fail('Finding requirement_violation must be a boolean.');
    if (finding.requirement_violation === true) {
      requireText(finding.requirement, 'Accepted requirement citation');
      if (!actionable) fail('An accepted requirement violation cannot be an advisory; route it to fix, replan or human, or resolve it through an explicitly approved spec amendment.');
    }
    if (typeof actionable !== 'boolean') fail('Finding actionable must be a boolean.');
    if (!actionable && finding.severity !== 'Minor') fail('Major/Critical findings cannot be hidden as non-actionable.');
    if (hasRoute && actionable !== (finding.route !== 'advisory')) fail('Finding route and actionable contradict each other.');
    if (input.implement) {
      if (!hasRoute) fail('Implement findings require exactly one route.');
      requireText(finding.region, 'Stable finding region');
    }
    return { ...finding, actionable, id: `#${index + 1}` };
  });
  const actionable = findings.filter((finding) => finding.actionable);
  const outcome = actionable.some((f) => f.route === 'replan') ? 'REPLAN_REQUIRED' : actionable.some((f) => f.route === 'human') ? 'HUMAN_DECISION' : actionable.length ? 'FIX_REQUIRED' : 'CLEAN';
  return { counts, findings, outcome, verdict: actionable.length ? 'Request changes' : findings.length ? 'Approve with nits' : 'Approve' };
}
export function renderReview(input) {
  const result = reviewResult(input);
  const countText = Object.entries(result.counts).filter(([, value]) => value).map(([name, count]) => `${count} ${name}`).join(', ') || 'no issues found';
  const lines = [`### Code review — ${input.ticket} (${input.branch}, ${input.commit})`, '', `**Verdict:** ${result.verdict} — ${countText}`];
  const ui = uiVerification(input.ui_verification);
  const notes = validationNotes(input.validation_notes);
  const actionable = result.findings.filter(finding => finding.actionable).length;
  const leadingFinding = ['Critical', 'Major', 'Minor'].map(severity => result.findings.find(finding => finding.severity === severity)).find(Boolean);
  const actions = {
    CLEAN: result.findings.length ? 'Consider the optional suggestions below; they do not block this review.' : 'None required by this review.',
    FIX_REQUIRED: 'Address the actionable findings below and have the changes reviewed again.',
    REPLAN_REQUIRED: 'Revise the implementation plan to address the findings marked for replanning.',
    HUMAN_DECISION: 'Resolve the findings requiring a human decision before dependent work continues.',
  };
  lines.push('', reportOpening({
    purpose: 'This report records the code review for the changes identified above. Read the findings and review limits to understand what needs attention and what was checked.',
    outcome: actionable ? 'This review requires changes or a decision.' : 'No blocking issues were found in the reviewed scope.',
    matters: [`Requiring changes or a decision: ${actionable}; optional suggestions: ${result.findings.length - actionable}. Full findings and evidence follow.`,
      ...(leadingFinding ? [`Highest-severity finding (${leadingFinding.severity}): ${leadingFinding.claim}`] : [])],
    action: actions[result.outcome],
    limitations: [input.coverage, `Browser verification: ${ui.status} — ${ui.note}`, ...notes,
      ...(input.review_limitations ?? []).map(item => `${item.repo}: ${item.depth} — ${item.paths.join(', ')}; ${item.reason}`),
      ...(input.known_regressions ?? []).map(item => `Known unrelated regression: ${item}`),
      'A review verdict does not by itself establish passing tests or complete acceptance verification.'],
  }));
  if (input.solid) lines.push(`**Solid:** ${requireText(input.solid, 'Solid observation')}`);
  lines.push('', `Found ${result.findings.length} ${result.findings.length === 1 ? 'issue' : 'issues'}:`, '');
  const summary = [`Verdict: ${result.verdict} (${countText})`];
  for (const finding of result.findings) {
    const locations = finding.locations.map((location) => `${location.repo ? `${location.repo}/` : ''}${location.file}:${location.line}`);
    lines.push(`${finding.id.slice(1)}. **[${finding.severity}]** ${finding.claim}. ${finding.evidence}`, `   ${locations.map((location, i) => finding.locations[i].url ? `[${location}](${finding.locations[i].url})` : `\`${location}\``).join('; ')}${finding.rule ? ` — ${finding.rule}` : ''}`);
    if (input.implement) {
      lines.push(`   Route: ${finding.route}`);
      if (input.implement.review_cycle > 1) lines.push(`   Introduced by fix of: ${finding.introduced_by_fix_of ?? 'none'}`);
    }
    if (finding.requirement_violation) lines.push(`   Accepted requirement: ${finding.requirement}`);
    if (!finding.actionable) lines.push('   Status: Unfixed advisory (not routed)');
    lines.push('');
    const disposition = !finding.actionable ? ' (unfixed advisory; not routed)' : input.implement ? ` (Route: ${finding.route})` : '';
    summary.push(`${finding.id.slice(1)}. [${finding.severity}] ${finding.claim} — ${locations.join('; ')}${disposition}`);
    if (finding.requirement_violation) summary.push(`Accepted requirement: ${finding.requirement}`);
  }
  for (const [name, items] of [['Pre-existing (not blocking)', input.preexisting], ['Context gaps (for final sync)', input.context_gaps], ['Known unrelated regressions (documented, out of scope)', input.known_regressions], ['Decided (not re-raised)', input.decided]]) {
    if (items?.length) lines.push(`**${name}:**`, ...items.map((item) => `- ${requireText(item, name)}`), '');
  }
  if (input.review_checks) {
    const checks = reviewChecksText(input.review_checks);
    lines.push('**Required review checks:**', checks, '');
    summary.push('Required review checks recorded in the report.');
  }
  if (notes.length) {
    lines.push('**Validation qualifications:**', ...notes.map(note => `- ${note}`), '');
    summary.push(...notes.map(note => `Validation qualification: ${note}`));
  }
  lines.push(`**Coverage:** ${input.coverage}`, '', `**Browser verification:** ${ui.status} — ${ui.note}`, '');
  summary.push(`Browser verification: ${ui.status} — ${ui.note}`);
  let handoff = null;
  if (input.implement) {
    if (input.implement.handoff_version === 1) handoff = validateHandoff({ version: 1, ticket: input.ticket, plan_version: input.implement.plan_version, review_cycle: input.implement.review_cycle,
      stage: 'review', status: 'done', outcome: result.outcome, artifacts: { report: `make-it-work/${input.ticket}/${input.ticket}-review.md` },
      data: { findings: result.findings.filter((f) => f.actionable).map((f) => ({ id: f.id, route: f.route, region: f.region, introduced_by_fix_of: f.introduced_by_fix_of ?? null })), context_gaps: input.context_gaps ?? [] } });
    lines.push(`Orchestrator outcome: ${result.outcome}`); summary.push(`Orchestrator outcome: ${result.outcome}`);
  }
  return { markdown: lines.join('\n') + '\n', summary: summary.join('\n'), handoff, ...result };
}
export async function validateLocations(input) {
  for (const finding of input.findings) for (const location of finding.locations) {
    if (location.url && !/^https:\/\/[^\s()]+$/.test(location.url)) fail('Invalid hosted source URL.');
    const roots = input.repo_roots;
    if (!roots || typeof roots !== 'object') fail('Explicit repo_roots are required to validate source locations.');
    const repo = location.repo ?? (Object.keys(roots).length === 1 ? Object.keys(roots)[0] : null);
    if (!repo || !roots[repo]) fail(`No source repo root for ${location.file}.`);
    let content;
    if (input.working_tree === true) content = await readFile(await within(roots[repo], location.file), 'utf8');
    else {
      if (!/^(HEAD|[0-9a-f]{7,40})$/.test(input.commit)) fail('Committed review requires an exact commit hash or HEAD.');
      content = execFileSync('git', ['-C', roots[repo], 'show', `${input.commit}:${location.file}`], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
    }
    const count = content.split('\n').length - (content.endsWith('\n') ? 1 : 0);
    if (location.line > count || content.includes('\0')) fail(`Source line is outside the reviewed text: ${location.file}:${location.line}`);
  }
}
export async function writeReview(root, input) {
  const target = await reviewTargetForInput(root, input);
  const commandFacts = target?.verification_context?.command_facts;
  if (commandFacts) input = { ...input, validation_notes: [...new Set([...validationNotes(input.validation_notes), ...commandFacts.notes])] };
  const rendered = renderReview(input);
  if (input.review_limitations?.length) {
    const qualifications = input.review_limitations.map(item => `- ${item.repo}: ${item.depth} — ${item.paths.join(', ')}; ${item.reason}`).join('\n');
    rendered.markdown += `\n**Review qualifications:**\n${qualifications}\n`;
    rendered.summary += `\nReview qualifications:\n${qualifications}`;
  }
  await validateLocations(input);
  const artifacts = artifactOutputJoin(root, 'make-it-work');
  await mkdir(artifacts, { recursive: true });
  if (!(await lstat(artifacts)).isDirectory()) fail('Artifact root must not be a symlink.');
  const directory = artifactOutputJoin(artifacts, input.ticket);
  await mkdir(directory, { recursive: true });
  if (!(await lstat(directory)).isDirectory()) fail('Run directory must not be a symlink.');
  const report = implementArtifactJoin(directory, `${input.ticket}-review.md`);
  return withLock(report, async () => {
    const evidence = await captureReviewEvidence(input, rendered.markdown, target?.repos);
    if (commandFacts) evidence.command_facts = commandFacts;
    await validateReviewScopeInput(root, input, evidence);
    await atomicWrite(report, rendered.markdown);
    await atomicWrite(implementArtifactJoin(directory, `${input.ticket}-review-evidence.json`), JSON.stringify(evidence, null, 2) + '\n');
    let handoff = null;
    let archivedReport = null;
    if (rendered.handoff) {
      rendered.handoff.artifacts.report = path.relative(root, report);
      const handoffs = artifactOutputJoin(directory, `${input.ticket}-handoffs`);
      await mkdir(handoffs, { recursive: true });
      if (!(await lstat(handoffs)).isDirectory()) fail('Handoff directory must not be a symlink.');
      const numbers = (await readdir(handoffs)).map((name) => Number(name.match(/^(?:miw-)?review-([1-9]\d*)(?:\.json|\.md|\.evidence\.json)$/)?.[1] ?? 0));
      const prefix = artifactOutputJoin(handoffs, `review-${Math.max(0, ...numbers) + 1}.json`).slice(0, -5);
      handoff = `${prefix}.json`;
      archivedReport = `${prefix}.md`;
      await writeFile(archivedReport, rendered.markdown, { flag: 'wx' });
      await writeFile(`${prefix}.evidence.json`, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
      await writeFile(handoff, JSON.stringify(rendered.handoff, null, 2) + '\n', { flag: 'wx' });
    }
    return { report, handoff, archivedReport, summary: rendered.summary + `\n→ full report: ${report}` + (handoff ? `\nHandoff: ${handoff}` : ''), outcome: rendered.outcome };
  });
}
cli(import.meta.url, async (argv) => {
  const o = args(argv, ['--root', '--input']);
  if (o.command !== 'write' || !o.root) fail('Usage: review-report.mjs write --root ARTIFACT_ROOT --input REVIEW.json');
  return writeReview(o.root, await jsonInput(o.input));
});
