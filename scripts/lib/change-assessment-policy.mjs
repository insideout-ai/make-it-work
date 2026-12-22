// Optional new-run policy. Absence preserves the saved run's existing contract.
const risks = new Set(['low', 'medium', 'high']);
export function assessmentPolicy(fields) {
  if (fields.change_assessment_policy === undefined) return null;
  let policy;
  try { policy = JSON.parse(fields.change_assessment_policy); }
  catch { throw new Error('Invalid change_assessment_policy JSON.'); }
  const keys = ['version', 'full_requested', 'initial_risk', 'initial_rationale'];
  if (!policy || Array.isArray(policy) || typeof policy !== 'object' ||
      Object.keys(policy).length !== keys.length || keys.some(key => !Object.hasOwn(policy, key)) ||
      policy.version !== 1 || typeof policy.full_requested !== 'boolean' ||
      policy.initial_risk !== null && !risks.has(policy.initial_risk) ||
      policy.initial_rationale !== null && (typeof policy.initial_rationale !== 'string' || !policy.initial_rationale.trim() || /[\r\n]/.test(policy.initial_rationale))) {
    throw new Error('Invalid or unsupported change_assessment_policy.');
  }
  return policy;
}
export function newAssessmentPolicy(requested = false) {
  if (typeof requested !== 'boolean') throw new Error('assess_change must be boolean.');
  return JSON.stringify({ version: 1, full_requested: requested, initial_risk: null, initial_rationale: null });
}
export function captureInitialRisk(fields) {
  const policy = assessmentPolicy(fields);
  if (policy && policy.initial_risk === null && risks.has(fields.risk)) {
    fields.change_assessment_policy = JSON.stringify({ ...policy, initial_risk: fields.risk,
      initial_rationale: fields.risk_rationale && fields.risk_rationale !== 'none' ? fields.risk_rationale : null });
  }
}
export function skipsFinalAssessment(fields) {
  const policy = assessmentPolicy(fields);
  return fields.change_assessment_version === '1' && fields.mode === 'lightweight' && !!policy && !policy.full_requested;
}
export function initialAssessmentPresentation(fields) {
  const policy = assessmentPolicy(fields);
  return { status: 'not-requested', complexity: null, risk: null,
    initial_risk: policy?.initial_risk ? policy.initial_risk[0].toUpperCase() + policy.initial_risk.slice(1) : null,
    initial_rationale: policy?.initial_rationale ?? null,
    rationale: 'Based on the initial scope assessment. No post-change assessment was performed.' };
}
