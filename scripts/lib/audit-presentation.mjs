import { autonomyLabel } from './autonomy-labels.mjs';
import path from 'node:path';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { escapeHtml as escape } from './workflow-dashboard.mjs';
import { artifactPath } from './artifact-path.mjs';

// Presentation only: never feed these translations back into workflow evidence.
export function auditMessage(outcome) {
  const clean = outcome.replace(/\s*\[workflow-event: [A-Za-z0-9][A-Za-z0-9._:-]*; sha256: [a-f0-9]{64}\]/g, '')
    .replace(/\s*\[pending-input: [A-Za-z0-9][A-Za-z0-9._:-]*\]/g, '').trim();
  const decision = clean.match(/^Decision: ([\s\S]*?) — ([\s\S]*?); source: (user|autopilot|policy); via: (question|chat|flag|policy); scope: ([\s\S]*)$/);
  if (decision) {
    const [, topic, choice, source, , tail] = decision;
    const fields = tail.match(/^([\s\S]*?)(?:; reference: [\s\S]*?)?(?:; reason: ([\s\S]*))?$/);
    let title = `${topic} — ${choice}`;
    if (source === 'user' && topic === 'Delivery exact-plan approval' && choice === 'Deliver this exact plan') title = 'Delivery approved';
    if (source === 'user' && topic === 'Delivery preparation' && choice === 'Prepare delivery') title = 'Delivery preparation requested';
    if (source === 'policy' && topic === 'Ticket publication' && choice === 'Registered the run publication journal') title = 'Ticket update tracking enabled';
    const attribution = source === 'autopilot' ? ' (Autopilot default)' : source === 'policy' ? ' (Policy default)' : '';
    return [title + attribution, fields[1], fields[2]].filter(Boolean).join(' — ')
      .replace(/\bSHA-?256\s*[:=]?\s*[a-f0-9]{7,64}\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  }
  const answer = clean.match(/^Input \S+ resolved: ([\s\S]*?); source: (user|autopilot|policy|pm); via: (?:question|chat|flag|policy|slack)([\s\S]*)$/);
  if (answer) {
    const actor = { user: 'You chose', pm: 'Product Manager answered', autopilot: 'Autopilot selected', policy: 'Policy selected' }[answer[2]];
    return `${actor}: ${answer[1]}${answer[3]}`;
  }
  const wait = clean.match(/^(?:Input \S+ superseded\. )?Awaiting (user|Product Manager) input: ([\s\S]*)$/);
  if (wait) return `${wait[1] === 'user' ? 'Waiting for your answer' : 'Waiting for the Product Manager'}: ${wait[2]}`;
  const executionMode = clean.match(/^Decision: Execution mode (inline|subagent-driven); pause mode: (none|stop-after-each-step|run-straight-through); source: (user|policy); via: (?:question|chat|policy)$/);
  if (executionMode) {
    const [, mode, pause, source] = executionMode;
    return `${source === 'user' ? 'You selected' : 'Policy selected'} ${mode === 'inline' ? 'Inline' : 'Subagent-Driven'} execution${pause === 'none' ? '' : pause === 'stop-after-each-step' ? ', pausing after each step' : ', running without step pauses'}.`;
  }
  const waiver = clean.match(/^Decision: Manual verification waived for (.+); acceptance remains unverified; source: user; via: (?:question|chat); reason: (.+)$/);
  if (waiver) return `You waived manual checks for ${waiver[1]}. Acceptance remains unverified. Reason: ${waiver[2]}`;
  const mode = clean.match(/^Implementation mode: (lightweight|planned|tdd) \((low|medium|high) risk, (user|assessed)\) — (.+)$/);
  if (mode) return `${mode[3] === 'user' ? 'You selected' : 'Risk assessment selected'} ${({ tdd: 'TDD', planned: 'Planned', lightweight: 'Lightweight' })[mode[1]]} (${mode[2]} risk). ${mode[4]}`;
  const startup = clean.match(/^New (guided|autonomous|autopilot|Step-by-step|Interactive) run; (.+)$/i);
  if (startup) return `Started in ${autonomyLabel(startup[1].toLowerCase())} mode. ${startup[2].replace('; Decision: Refinement worker enabled; source: user; via: flag; scope: local Autopilot refinement', '. You enabled the refinement worker for local Autopilot refinement.')}`;
  if (/^(?:Decision: Autonomy |Autonomy applied at phase boundary:|Queued autonomy )/.test(clean)) {
    return clean.replace(/^Decision: /, '').replace(/\b(guided|autonomous|autopilot)\b/g, autonomyLabel);
  }
  const translated = (/^(Decision: |Input )/.test(clean) ? clean.replace(/; source: (user|autopilot|policy|pm); via: (question|chat|flag|policy|slack)(?=$| Autonomy applied at phase boundary:)/g,
    (_match, source) => source === 'autopilot' ? ' (Autopilot default)' : source === 'policy' ? ' (Policy default)' : source === 'pm' ? ' (Product Manager reply)' : '') : clean)
    .replace(/^Activity: /, '').replace(/^Decision: /, '');
  const execution = translated.match(/^Execution stopped at (GUARDRAIL|RETRY_LIMIT|GATE_FAILED|GATE_NO_RESULT)\.$/);
  if (execution) return { GUARDRAIL: 'Execution stopped because a safety check needs attention.', RETRY_LIMIT: 'Execution stopped after the retry limit.', GATE_FAILED: 'Execution stopped because completion tests failed.', GATE_NO_RESULT: 'Execution stopped because completion tests have no result.' }[execution[1]];
  const known = {
    'context-ready': 'Project context ready.',
    'sync-complete': 'Final documentation check complete.',
    complete: 'Implementation complete.',
    resume: 'Workflow resumed.',
    approve: 'Approval recorded.',
    redo: 'Revision requested.',
    'skip-approval': 'Continued under workflow policy without user approval.',
    'lightweight-fix': 'Changes requested; starting Lightweight fixes.',
    'compaction-checkpoint': 'Context checkpoint reached before test preparation.',
    'Spec is ready.': 'Requirements ready for the next stage.',
    'Execution passed.': 'Implementation checks passed.',
    'Review is clean.': 'Review passed.',
    'Review findings need a fix plan.': 'Review found issues that need fixes.',
    'Review findings need a Lightweight fix.': 'Review found issues that need a Lightweight fix.',
    'Review found a repeat offender.': 'Review found a recurring issue; the approach needs to be reconsidered.',
    'Review requires a human decision.': 'Review needs your decision before work can continue.',
    'Stage questions require an answer.': 'An answer is needed before work can continue.',
    'Stage needs an answer with no documented safe default.': 'Stopped: an answer is needed and no safe default is available.',
  };
  return known[translated] ?? translated;
}

// Only local paths within this run can become audit evidence links. Callers
// provide the event's recorded reference, never a reconstructed latest report.
export function auditReference(reference, ticket) {
  if (typeof reference !== 'string' || /[\\\x00-\x1f\x7f]/.test(reference)) return null;
  const [file, fragment, extra] = reference.split('#');
  if (extra !== undefined || !file || /[%?:]/.test(file) || file.startsWith('/')) return null;
  const prefix = `make-it-work/${ticket}/`;
  const relative = file.startsWith(prefix) ? file.slice(prefix.length) : file;
  if (relative.startsWith('make-it-work/') || relative.split('/').some(part => !part || part === '.' || part === '..')) return null;
  if (!/\.(?:md|json|zip)$/.test(relative)) return null;
  return relative.split('/').map(encodeURIComponent).join('/') + (fragment ? `#${encodeURIComponent(fragment)}` : '');
}

export function auditLink(reference, label, ticket, { hash, hashFile } = {}) {
  const href = auditReference(reference, ticket);
  if (!href) return '';
  const integrity = hash && /^[a-f0-9]{64}$/.test(hash)
    ? ` data-audit-hash="${hash}"${hashFile ? ` data-audit-hash-file="${escape(auditReference(hashFile, ticket) ?? '')}"` : ''}` : '';
  return `<a href="${escape(href)}" data-audit-link${integrity}>${escape(label)}</a>`;
}

// Run before preview generation. Missing or overwritten reports should not look
// like the original evidence. A render must still succeed without those files.
export async function qualifyAuditLinks(html, dashboardPath) {
  const base = await realpath(path.dirname(dashboardPath));
  const anchors = [...html.matchAll(/<a href="([^"]+)" data-audit-link([^>]*)>([^<]*)<\/a>/g)];
  const checked = new Map();
  const localFile = async href => {
    const relative = decodeURIComponent(href.split('#')[0].replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"'));
    const file = artifactPath(path.resolve(base, relative));
    const resolved = await realpath(file);
    if (!resolved.startsWith(base + path.sep) || !(await stat(resolved)).isFile()) throw new Error('Unavailable audit evidence');
    return resolved;
  };
  for (const [tag, href, attributes, label] of anchors) {
    if (checked.has(tag)) continue;
    let replacement;
    try {
      const file = await localFile(href);
      const fragment = href.split('#')[1];
      if (fragment && file.endsWith('.md')) {
        // Use the preview's actual heading IDs rather than guessing whether an
        // overwritten report still contains the section named by this event.
        const { renderArtifactPreview } = await import('./artifact-preview.mjs');
        const preview = renderArtifactPreview(await readFile(file, 'utf8'), { filename: path.basename(file), dashboardHref: '', originalHref: '' });
        if (!preview.includes(` id="${escape(decodeURIComponent(fragment))}"`)) throw new Error('Original report section is missing');
      }
      const hash = attributes.match(/data-audit-hash="([a-f0-9]{64})"/)?.[1];
      if (hash) {
        const hashHref = attributes.match(/data-audit-hash-file="([^"]*)"/)?.[1];
        const raw = await readFile(hashHref === undefined ? file : await localFile(hashHref));
        const digest = value => createHash('sha256').update(value).digest('hex');
        let matches = digest(raw) === hash;
        if (!matches) try { matches = digest(JSON.stringify(JSON.parse(raw))) === hash; } catch { /* Not JSON. */ }
        if (!matches) throw new Error('Original evidence was overwritten');
      }
      replacement = `<a href="${href}">${label}</a>`;
    } catch { replacement = '<span class="none">Original report unavailable</span>'; }
    checked.set(tag, replacement);
  }
  return html.replace(/<a href="[^"]+" data-audit-link[^>]*>[^<]*<\/a>/g, tag => checked.get(tag) ?? tag);
}

export function epicAuditMessage(event, hasDecision) {
  const labels = {
    intake: ['shape', 'architecture-repos'].includes(event.phase) ? 'Requirements received.' : 'Requirements need attention.',
    question: 'Waiting for your answer.', answer: 'Answer recorded.', decision: 'Decision recorded.',
    epic: event.status === 'Paused' ? 'Epic saved; waiting for your review.' : 'Epic saved.',
    accept: event.phase === 'epic-review' ? 'Refined epic accepted.' : 'Epic accepted for slicing.', slices: event.phase === 'spike-review' ? 'Slices saved; waiting for spike-resolution choice.' : 'Slice preparation complete. Implementation has not started.',
    retire: 'Slice retired.', revise: 'Revision requested.', stop: 'Workflow stopped.', resume: 'Workflow resumed.',
    publication: 'Ticket publication recorded.',
    'architecture-choice': 'Architecture stage selected.', repositories: 'Repository set saved for review.',
    'confirm-repositories': 'Repository set confirmed.', 'supporting-documents': 'Supporting evidence recorded.',
    architecture: 'Architecture saved.', 'accept-architecture': 'Complete architecture accepted.',
    'architecture-publication': 'Architecture publication outcome recorded.', 'epic-link': 'Design linked from the Epic.',
    'architecture-ready': 'Architecture handoff ready.',
    'design-layout-upgrade': 'Accepted-design folder enabled.',
    'design-publication': 'Design publication or attachment outcome recorded.',
    'lld-publication': 'Detailed-design publication or attachment outcome recorded.',
    'lld-choice': 'Detailed-design stage selected.',
    lld: event.phase === 'lld-review' ? 'Detailed design saved; waiting for review.' : 'Detailed design saved.',
    'accept-lld': 'Complete detailed design accepted.', 'lld-ready': 'Detailed-design handoff ready.',
    'spike-resolution-choice': 'Spike-resolution choice recorded.',
    'spike-resolution-complete': 'Spike answers recorded; re-slicing required.',
  };
  // The decision below the heading already contains the recorded explanation.
  return [labels[event.event] ?? `${event.event}: ${event.status}`, !hasDecision && event.detail].filter(Boolean).join(' ');
}

export function epicDecisionMessage(decision) {
  const source = { user: 'Your decision', automatic: 'Automatic decision', policy: 'Policy default' }[decision.source] ?? `Decision (${decision.source})`;
  const scope = Array.isArray(decision.scope) ? decision.scope.join(', ') : decision.scope ?? 'epic';
  const text = decision.text.replace(/^Revisit (\[[^\]]+\]): /, (_match, json) => {
    try { const ids = JSON.parse(json); return Array.isArray(ids) && ids.every(id => typeof id === 'string') ? `Revise ${ids.join(', ')}: ` : _match; } catch { return _match; }
  });
  return `${source}: ${text} — ${scope}`;
}
