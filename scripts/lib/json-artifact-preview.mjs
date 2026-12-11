import path from 'node:path';
import { readPhaseBreakdown } from './cost-phases.mjs';

const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const scalar = value => value === null || typeof value !== 'object';
// Encode punctuation before Markdown parsing: record values are always text,
// including pipes, backticks, HTML, links, and block/diagram delimiters.
const text = value => String(value === '' ? '""' : value)
  .replace(/[^\p{L}\p{N} ]/gu, char => `&#${char.codePointAt(0)};`);
const labels = new Map([['pr', 'Pull request'], ['url', 'URL'], ['usd', 'USD']]);
const label = key => labels.get(key) ??
  key.replace(/([a-z])([A-Z])/g, '$1 $2').replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
const table = (headers, rows) => [
  `| ${headers.map(text).join(' | ')} |`,
  `| ${headers.map(() => '---').join(' | ')} |`,
  ...rows.map(row => `| ${row.map(text).join(' | ')} |`), '', '',
].join('\n');
const fields = value => table(['Field', 'Value'], Object.entries(value).map(([key, item]) => [label(key), item]));
const heading = (title, depth) => `${'#'.repeat(Math.min(depth, 6))} ${text(title)}\n\n`;
const code = source => {
  const fence = '`'.repeat([...source.matchAll(/`+/g)].reduce((length, match) => Math.max(length, match[0].length + 1), 3));
  return `${fence}json\n${source}\n${fence}\n\n`;
};

function structured(value, depth = 2) {
  if (scalar(value)) return `${text(value)}\n\n`;
  if (depth > 8) return code(JSON.stringify(value, null, 2));
  if (Array.isArray(value)) {
    if (!value.length) return 'Empty array (0 items).\n\n';
    const keys = object(value[0]) ? Object.keys(value[0]) : [];
    if (keys.length && keys.length <= 7 && value.every(row => object(row) &&
        Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key) && scalar(row[key])))) {
      return table(keys.map(label), value.map(row => keys.map(key => row[key])));
    }
    if (value.every(scalar)) return value.map(item => `- ${text(item)}\n`).join('') + '\n';
    return value.map((item, index) => heading(`Item ${index + 1}`, depth) + structured(item, depth + 1)).join('');
  }
  const entries = Object.entries(value);
  if (!entries.length) return 'Empty object (0 fields).\n\n';
  const simple = Object.fromEntries(entries.filter(([, item]) => scalar(item)));
  return (Object.keys(simple).length ? fields(simple) : '') + entries.filter(([, item]) => !scalar(item))
    .map(([key, item]) => heading(label(key), depth) + structured(item, depth + 1)).join('');
}

const section = (title, value) => heading(title, 2) + structured(value, 3);
const remainder = (value, used) => {
  const rest = Object.fromEntries(Object.entries(value).filter(([key]) => !used.includes(key)));
  return Object.keys(rest).length ? section('Additional recorded details', rest) : '';
};
const duration = ms => Number.isFinite(ms) && ms >= 0 ? `${Math.floor(ms / 60000)}m ${Math.floor(ms / 1000) % 60}s` : ms;
function verification(value) {
  const recorded = value.acceptance.filter(row => ['automated', 'manual'].includes(row.status)).length;
  let markdown = '# Requirements verification\n\nThis report records checks against acceptance criteria, the requirements used to judge completion. Use the acceptance outcomes and detailed checks below to see the evidence for each requirement and any missing checks.\n\nAn automated or manual status describes the recorded verification method; read the check result to see whether it passed. Skipped, not-run, and unverified entries do not establish that a requirement works. Completion tests are the final checks required by the plan.\n\n' + fields({ ticket: value.ticket, plan_version: value.plan_version,
    acceptance_outcomes_recorded: `${recorded}/${value.acceptance.length}` }) +
    'Recorded outcomes do not by themselves establish that every requirement passed.\n\n' +
    section('Acceptance outcomes', value.acceptance) + section('Completion tests', value.gate);
  for (const step of value.steps) {
    markdown += heading(`Step ${step.number}`, 2);
    for (const check of step.checks) {
      markdown += heading(check.subject ?? 'Check', 3) + structured(check, 4);
    }
    markdown += remainder(step, ['number', 'checks']);
  }
  return markdown + remainder(value, ['ticket', 'plan_version', 'acceptance', 'gate', 'steps']);
}
function timing(value) {
  return '# Implementation timing\n\nThis report shows recorded elapsed time by activity. Use the category totals for an overview and the intervals for the underlying timing evidence. Missing intervals are not evidence of zero time spent.\n\nElapsed wall-clock estimates include waits and pauses; they do not measure active processing time.\n\n' +
    fields({ phase: value.phase, pass: value.pass, elapsed_estimate: duration(value.total_ms) }) +
    heading('Time by category', 2) + table(['Category', 'Elapsed estimate'], Object.entries(value.totals).map(([key, ms]) => [label(key), duration(ms)])) +
    section('Recorded intervals', value.intervals) + remainder(value, ['phase', 'pass', 'total_ms', 'totals', 'intervals']);
}
function cost(value, epic = false) {
  const summaryKeys = ['status', 'reason', 'startedAt', 'finishedAt', 'capturedAt'];
  const summary = Object.fromEntries(summaryKeys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));
  if (Object.hasOwn(value, 'usd')) summary.estimated_cost = value.usd === null ? 'Unavailable' : `USD ${value.usd}`;
  let markdown = (epic ? '# Epic preparation cost' : '# Implementation cost') + '\n\nThis report estimates what recorded model usage would cost at the listed API rates. Use the coverage and limitations to understand what the estimate includes; it is not an invoice or a statement of your subscription charges. Partial means some usage is excluded, and unavailable means an estimate could not be provided.\n\nEstimated API-equivalent cost; consult the recorded coverage and limitations.\n\n';
  const breakdown = readPhaseBreakdown(value);
  if (breakdown) {
    markdown += heading('Cost by phase', 2) + table(['Phase', 'Estimated cost', 'Requests', ...(epic ? ['% of total'] : [])],
      breakdown.rows.map(row => [row.label, `USD ${row.usd.toFixed(4)}`, row.requests, ...(epic ? [value.usd > 0 ? `${(100 * row.usd / value.usd).toFixed(1)}%` : '—'] : [])])) +
      'Requests use recorded phase timestamps; child agents use their launching phase. Repeated phases are combined. Ambiguous usage is Unattributed. Omitted phases have no priced requests in this snapshot, which does not imply free usage. Values are rounded; coverage remains partial.\n\n';
  }
  markdown += heading('Estimate and coverage', 2) + structured(summary);
  if (object(value.models) && Object.keys(value.models).length) {
    markdown += heading('Model usage and rates', 2);
    for (const [name, row] of Object.entries(value.models)) {
      markdown += heading(name, 3);
      if (!object(row)) { markdown += structured(row, 4); continue; }
      markdown += structured(Object.fromEntries(Object.entries(row).filter(([key]) => !['tokens', 'rates'].includes(key))), 4);
      if (Object.hasOwn(row, 'tokens')) markdown += heading('Token counts', 4) + structured(row.tokens, 5);
      if (Object.hasOwn(row, 'rates')) markdown += heading('Rates (USD per million tokens)', 4) + structured(row.rates, 5);
    }
  } else if (Object.hasOwn(value, 'models')) markdown += section('Model usage and rates', value.models);
  if (Object.hasOwn(value, 'limitations')) markdown += section('Limitations', value.limitations);
  if (Object.hasOwn(value, 'pricing')) markdown += section('Pricing', object(value.pricing)
    ? Object.fromEntries(Object.entries(value.pricing).filter(([key]) => key !== 'models')) : value.pricing);
  return markdown + remainder(value, [...summaryKeys, 'usd', 'limitations', 'models', 'pricing', 'phaseBreakdown']);
}
function delivery(value) {
  return '# Delivery progress\n\nThis report tracks publishing changes from local repositories, the folders containing the code, to their delivery destinations. Read each repository result for completed actions, errors, and links to pull requests, which propose code changes for review. Partial progress can leave repositories at different stages; use the workflow conversation for any requested decision.\n\nThis report displays recorded delivery evidence; it does not grant approval or infer successful delivery.\n\n' +
    structured(Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'repos'))) +
    (Object.keys(value.repos).length ? heading('Repositories', 2) + Object.entries(value.repos).map(([name, row]) => heading(name, 3) + structured(row, 4)).join('') : section('Repositories', value.repos));
}

/** Pure presentation of the selected source; never validates workflow eligibility. */
export function jsonArtifactMarkdown(source, filename) {
  let value;
  try { value = JSON.parse(source); }
  catch { return { markdown: '# JSON record could not be read\n\nThe saved file is not valid JSON. Its source is available below and through Open original JSON.\n', completeJson: source }; }
  const name = path.basename(filename);
  let markdown;
  if (object(value) && value.version === 1) {
    if (/-verification-v\d+\.json$/.test(name) && Array.isArray(value.acceptance) && value.acceptance.every(object) &&
        Array.isArray(value.steps) && value.steps.every(step => object(step) && Array.isArray(step.checks) && step.checks.every(object)) && object(value.gate)) markdown = verification(value);
    else if (/^(?:miw-)?time-breakdown-(?:execute|lightweight)-\d+\.json$/.test(name) && object(value.totals) && Array.isArray(value.intervals)) markdown = timing(value);
    else if (/^(?:miw-)?epic-time-r\d+-[a-f0-9]{16}\.json$/.test(name)) markdown = '# Epic preparation time\n\nElapsed time includes recorded waits and stops; it is not processing time.\n\n' + (Array.isArray(value.rows) ? table(['Stage','Elapsed seconds','User-wait seconds','Stopped seconds'],value.rows.map(r=>[r.label,r.elapsedMs/1000,r.waitMs/1000,r.stoppedMs/1000])) : '') + structured(value);
    else if (/^(?:miw-)?(?:implementation-cost|epic-cost-r\d+-[a-f0-9]{16})\.json$/.test(name) && typeof value.status === 'string') markdown = cost(value, value.workflow === 'drive-the-epic');
    else if (/-delivery-progress\.json$/.test(name) && object(value.repos)) markdown = delivery(value);
  }
  return { markdown: markdown ?? '# Saved JSON record\n\nThis preview displays data from a saved file, grouped into fields and tables. This format has no report-specific interpretation here, so the preview cannot determine its outcome. Use the source report or workflow conversation for context. Recorded values are preserved below; the complete JSON source is also available.\n\n' + structured(value), completeJson: source };
}
