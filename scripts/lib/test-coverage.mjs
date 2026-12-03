/** Scenario metadata is presentation/validation only; never runner input. */
import { section, table, cell } from './artifacts.mjs';
import { declaresTestFile } from './plan.mjs';
import { planTestingScope, validateScopeScenarios } from './testing-scope.mjs';

// Opt-in drafting check only. Never infer paths from selectors or execute commands.
export function testDeclarationErrors(rows, steps) {
  const errors = [];
  for (const row of rows) {
    if (/^Manual$/i.test(row.Type)) continue;
    const label = `${row.Purpose ?? 'Automated'} scenario "${row.Scenario}"${row.Repo ? ` (${row.Repo})` : ''}`;
    const prefix = row['File / command'].trim().match(/^(`[^`\r\n]+`(?:\s*,\s*`[^`\r\n]+`)*)\s*;/);
    if (!prefix) {
      errors.push(`${label}: start File / command with exact backticked test paths separated by commas, then a semicolon and the command/description.`);
      continue;
    }
    const files = [...prefix[1].matchAll(/`([^`]+)`/g)].map(match => match[1]);
    const invalid = files.filter(file => file !== file.trim() || /[\\\r\n*?\[\]{}:#]/.test(file) || file.startsWith('/') || file.split('/').includes('..') || !/[/\.]/.test(file) || /(?:^|\/)\.?$/.test(file));
    if (invalid.length) {
      errors.push(`${label}: use exact repo-relative test file paths, not class names, absolute paths, traversal or selectors: ${invalid.join(', ')}.`);
      continue;
    }
    if (!steps.some(step => files.every(file => declaresTestFile(step, file)))) {
      const missing = files.filter(file => !steps.some(step => declaresTestFile(step, file)));
      errors.push(missing.length
        ? `${label}: no step declares these test files under Tests: ${missing.join(', ')}. Declare reused files too; no test edit is required.`
        : `${label}: no single step declares all test files under Tests: ${files.join(', ')}. Assign the scenario to a step that declares all its files.`);
    }
  }
  return errors;
}
export const coverageContract = plan => /^\*\*Test coverage contract:\*\* 1\s*$/m.test(plan);
export function scenarios(plan) {
  const body = (section(plan, 'Test Plan') ?? '').split('**AC traceability:**')[0];
  const header = body.split('\n').find(line => line.trim().startsWith('|'));
  if (!header) throw new Error('Missing Test Plan scenarios.');
  const headers = header.trim().split('|').slice(1, -1).map(s => s.trim());
  const expected = ['Scenario', ...(headers.includes('Repo') ? ['Repo'] : []), ...(headers.includes('Purpose') ? ['Purpose'] : []), 'Type', 'File / command'];
  if (headers.join('|') !== expected.join('|')) throw new Error('Invalid Test Plan columns.');
  return table(body, expected);
}
export function validateCoverage(plan, { required = false } = {}) {
  const scope = planTestingScope(plan);
  if (scope && (coverageContract(plan) || scope.mode === 'progression-only')) validateScopeScenarios(scope, scenarios(plan));
  if (!coverageContract(plan)) {
    if (required) throw new Error('Coverage metadata needs repair in planning: missing Test coverage contract: 1.');
    return;
  }
  const rows = scenarios(plan), names = new Set(rows.map(r => r.Scenario));
  if (!rows.length || names.size !== rows.length || rows.some(r => !r.Scenario.trim() || !['Progression', 'Regression'].includes(r.Purpose))) throw new Error('Coverage metadata needs unique scenarios with Progression or Regression purpose.');
  if (scope?.mode === 'progression-only') {
    if (!/^Not assessed — regression testing not requested\.?$/.test((section(plan, 'Regression Impact') ?? '').trim())) throw new Error('Progression-only Regression Impact must disclose that regression was not assessed.');
    return;
  }
  const impact = table(section(plan, 'Regression Impact') ?? '', ['Changed code', 'Domain', 'UC / behavior', 'Decision', 'Reason / evidence', 'Test scenarios']);
  if (!impact.length) throw new Error('Regression Impact needs a reasoned assessment, including when none is required.');
  for (const row of impact) {
    if (Object.values(row).some(v => !v.trim()) || !['Required', 'Excluded', 'Unresolved'].includes(row.Decision)) throw new Error('Incomplete regression impact assessment.');
    if (row['Test scenarios'] !== 'None') for (const name of row['Test scenarios'].split(';').map(s => s.trim())) {
      if (!rows.some(r => r.Scenario === name && r.Purpose === 'Regression')) throw new Error('Regression impact references an unknown regression scenario: ' + name);
    }
    if (row.Decision === 'Required' && row['Test scenarios'] === 'None') throw new Error('Required regression impact needs a regression scenario.');
  }
  for (const row of rows.filter(r => r.Purpose === 'Regression')) if (!impact.some(i => i.Decision === 'Required' && i['Test scenarios'].split(';').map(s => s.trim()).includes(row.Scenario))) throw new Error('Regression scenario has no required impact link: ' + row.Scenario);
}
export function coverageSummary(plan, preparation = null) {
  try {
    const rows = scenarios(plan);
    if (!rows.some(r => r.Purpose)) return null;
    const impactBody = section(plan, 'Regression Impact');
    const impacts = impactBody && !impactBody.trim().startsWith('Not assessed —') ? table(impactBody, ['Changed code', 'Domain', 'UC / behavior', 'Decision', 'Reason / evidence', 'Test scenarios']) : [];
    return { progression: rows.filter(r => r.Purpose === 'Progression').length, regression: rows.filter(r => r.Purpose === 'Regression').length,
      scenarios: rows.map(row => {
        const entry = preparation?.entries?.find(e => e.scenario === row.Scenario && (!row.Repo || row.Repo === e.repo));
        return { scenario: row.Scenario, purpose: row.Purpose, repo: row.Repo ?? '', type: row.Type,
          protected: impacts.filter(i => i.Decision === 'Required' && i['Test scenarios'].split(';').map(s => s.trim()).includes(row.Scenario)).map(i => i['UC / behavior']).join('; '),
          command: row['File / command'], evidence: entry?.evidence ?? '',
          baseline: !entry ? 'Pending — no matching pre-change baseline recorded' : entry.kind === 'manual' ? 'Manual preparation exempt; not verified' : row.Purpose === 'Progression' ? 'Not applicable — progression preparation: ' + entry.result : entry.result + ' — ' + entry.reason };
      }) };
  } catch { return { unavailable: true }; }
}
export function coverageMarkdown(summary) {
  if (!summary) return '';
  if (summary.unavailable) return 'Test coverage metadata unavailable.\n';
  return `Progression: ${summary.progression} scenarios; Regression: ${summary.regression} scenarios.\n\n| Scenario | Purpose | Protected UC / behavior | Pre-change baseline / preparation |\n| --- | --- | --- | --- |\n` + summary.scenarios.map(r => `| ${cell(r.scenario)} | ${cell(r.purpose)} | ${cell(r.protected)} | ${cell(r.baseline)} |`).join('\n') + '\n\nAdditional gate coverage: no matching pre-change baseline recorded at scenario granularity unless explicitly linked in retained evidence. Counts describe planned scenarios, not executed tests.\n';
}
