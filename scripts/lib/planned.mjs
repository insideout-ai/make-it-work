// Implement-owned Planned contracts. Absence never relaxes a TDD contract.
import { fail, section, table } from './artifacts.mjs';
import { parseSteps } from './plan.mjs';

export const assessedMode = (fields, risk) => risk === 'low' ? 'lightweight' : fields.planned_version === '1' ? 'planned' : 'tdd';
export const plannedRun = fields => fields?.mode === 'planned';
export function plannedPlan(plan, fields = null) {
  const markers = [...plan.matchAll(/^\*\*Planned execution contract:\*\*\s*(\S+)\s*$/gm)];
  if (!markers.length) {
    if (plan.includes('**Planned execution contract:')) fail('Malformed Planned execution contract.');
    if (plannedRun(fields)) fail('Planned runs require the Planned execution contract.');
    return false;
  }
  if (markers.length !== 1 || markers[0][1] !== '1') fail('Unsupported Planned execution contract.');
  if (/^\*\*(?:Test preparation|Test coverage|Testing scope) contract:/m.test(plan)) fail('Planned and TDD contracts cannot be combined.');
  if (fields && (!plannedRun(fields) || fields.planned_version !== '1')) fail('Planned plan disagrees with its owning workflow route.');
  return true;
}

export function plannedTraceability(plan) {
  const body = section(plan, 'Requirement Summary');
  const rows = table(body ?? '', ['Acceptance criterion', 'Requirement clause', 'Observation']);
  if (!rows.length || rows.some(row => Object.values(row).some(value => !value.trim()))) fail('Planned requirements need criterion, clause and observable outcome.');
  const result = rows.map(row => ({ criterion: row['Acceptance criterion'], clause: row['Requirement clause'], scenario: row.Observation }));
  if (new Set(result.map(row => JSON.stringify(row))).size !== result.length) fail('Duplicate Planned requirement clause.');
  return result;
}

export function validatePlannedPlan(plan) {
  if (!plannedPlan(plan)) fail('Missing Planned execution contract.');
  const names = ['What This Changes', 'Execution Status', 'Open Questions & Blockers', 'Decision Log', 'Goal', 'Requirement Summary', 'Approach', 'Affected Code', 'Risks', 'Steps', 'Definition of Done'];
  for (const name of names) if (!section(plan, name)) fail(`Required Planned section is missing: ${name}`);
  if (/\b(?:TBD|TODO)\b|\[INVESTIGATE:/i.test(plan.replace(/^```[^\n]*\n[\s\S]*?^```[^\n]*$/gm, '').replace(/`[^`\n]+`/g, ''))) fail('Planned plan contains unresolved placeholders.');
  const declared = new Set([...section(plan, 'Affected Code').matchAll(/^\|\s*`([^`]+)`\s*\|\s*(?:New|Modify|Delete)\s*\|/gm)].map(match => match[1]));
  if (!declared.size) fail('Planned Affected Code needs file declarations.');
  const steps = parseSteps(plan);
  const progress = section(plan, 'Execution Status').match(/\*\*Progress:\*\* Step (\d+) of (\d+) complete\./);
  if (!progress || Number(progress[2]) !== steps.length || Number(progress[1]) > steps.length) fail('Planned progress must match numbered steps.');
  for (const step of steps) {
    if (!step.verify) fail(`Step ${step.number} needs an observable Verify outcome.`);
    for (const file of step.files) if (!declared.has(file)) fail(`Step ${step.number} file is absent from Affected Code: ${file}`);
  }
  plannedTraceability(plan);
}

// Shape intentionally resembles the shared ledger for rendering/packaging, but
// version 2 has no test scenarios, preparation, scope or suite requirements.
export function validatePlannedVerification(value, { ticket, planVersion, plan, outcome, requireComplete = false } = {}) {
  if (!plan || !plannedPlan(plan)) fail('Planned evidence requires a Planned plan.');
  if (value.version !== 2 || value.ticket !== ticket || value.plan_version !== planVersion) fail('Planned verification binding mismatch.');
  const keys = (value, allowed) => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some(key => !allowed.includes(key))) fail('Unknown Planned evidence field.');
  };
  keys(value, ['version', 'ticket', 'plan_version', 'steps', 'gate', 'acceptance']);
  const expected = plannedTraceability(plan), steps = parseSteps(plan);
  if (!Array.isArray(value.steps) || !Array.isArray(value.acceptance)) fail('Planned evidence needs steps and acceptance.');
  const seen = new Set();
  for (const step of value.steps) {
    keys(step, ['number', 'checks']);
    if (!Number.isSafeInteger(step.number) || !steps[step.number - 1] || seen.has(step.number) || !Array.isArray(step.checks) || !step.checks.length) fail('Invalid Planned step evidence.');
    seen.add(step.number);
    for (const check of step.checks) {
      keys(check, ['type', 'subject', 'command', 'result', 'note', 'assertions']);
      if (!['automated', 'manual'].includes(check.type) || check.result !== 'pass' || !check.subject?.trim() || !check.note?.trim()) fail('Planned completion requires actual passing observations.');
      if (check.type === 'automated' ? !check.command?.trim() : check.command !== null) fail('Only automated checks carry commands.');
      if (check.assertions !== undefined && (!Array.isArray(check.assertions) || check.assertions.some(a => ['clause', 'expected', 'observed', 'source'].some(key => typeof a[key] !== 'string' || !a[key].trim())))) fail('Invalid Planned assertion evidence.');
    }
  }
  const key = row => JSON.stringify([row.criterion, row.clause, row.scenario]);
  const actual = value.acceptance.map(key), inventory = expected.map(key);
  if (new Set(actual).size !== actual.length || actual.some(item => !inventory.includes(item))) fail('Planned acceptance must preserve every requirement clause.');
  for (const row of value.acceptance) {
    keys(row, ['criterion', 'clause', 'scenario', 'status', 'step', 'note']);
    if (!row.note?.trim() || !['automated', 'manual', 'unverified'].includes(row.status)) fail('Invalid Planned acceptance status.');
    if (row.status === 'unverified') { if (row.step !== null) fail('Unverified acceptance cannot cite a completed step.'); continue; }
    if (!value.steps.some(step => step.number === row.step && step.checks.some(check => check.type === row.status && check.subject === row.scenario && check.assertions?.some(a => a.clause === row.clause)))) fail('Planned acceptance claim lacks observed clause evidence.');
  }
  if (value.gate !== null) {
    keys(value.gate, ['mode', 'result', 'note', 'checks', 'full_suites']);
    if (value.gate.mode !== 'harness' || !['pass', 'fail', 'no-result'].includes(value.gate.result) || !value.gate.note?.trim()) fail('Invalid Planned verification summary.');
    if (value.gate.full_suites !== undefined && (!Array.isArray(value.gate.full_suites) || value.gate.full_suites.some(s => !s.repo?.trim() || !s.note?.trim() || !['pass', 'fail', 'not-run'].includes(s.result) || (s.result === 'not-run' ? s.command !== null : !s.command?.trim()) || s.result === 'fail' && value.gate.result !== 'fail'))) fail('Invalid Planned full-suite observation.');
  }
  if (requireComplete || ['PASSED', 'GATE_FAILED', 'GATE_NO_RESULT'].includes(outcome)) {
    if (JSON.stringify(actual.sort()) !== JSON.stringify(inventory.sort())) fail('Planned acceptance must preserve every requirement clause.');
    if (seen.size !== steps.length || !value.gate) fail('Terminal Planned evidence needs every step and a verification summary.');
    const result = { PASSED: 'pass', GATE_FAILED: 'fail', GATE_NO_RESULT: 'no-result' }[outcome];
    if (result && value.gate.result !== result) fail('Planned verification result disagrees with execution.');
  }
  if (outcome === 'VERIFIED_MANUALLY') fail('Planned does not use the TDD manual-policy outcome.');
  return value;
}
