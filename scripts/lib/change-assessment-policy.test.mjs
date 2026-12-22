import assert from 'node:assert/strict';
import test from 'node:test';
import { assessmentPolicy, newAssessmentPolicy, captureInitialRisk, skipsFinalAssessment, initialAssessmentPresentation } from './change-assessment-policy.mjs';

test('assessment omission is limited to new unrequested Lightweight policy', () => {
  for (const mode of ['lightweight', 'planned', 'tdd']) for (const requested of [false, true]) {
    const fields = { mode, change_assessment_version: '1', change_assessment_policy: newAssessmentPolicy(requested) };
    assert.equal(skipsFinalAssessment(fields), mode === 'lightweight' && !requested);
    delete fields.change_assessment_policy;
    assert.equal(skipsFinalAssessment(fields), false);
  }
  assert.equal(skipsFinalAssessment({ mode: 'lightweight', change_assessment_policy: newAssessmentPolicy() }), false);
});

test('initial assessment snapshot never upgrades unknown risk or follows later reassessment', () => {
  const fields = { change_assessment_policy: newAssessmentPolicy(), risk: 'none' };
  assert.equal(initialAssessmentPresentation(fields).initial_risk, null);
  captureInitialRisk(fields);
  assert.equal(assessmentPolicy(fields).initial_risk, null);
  fields.risk = 'medium'; fields.risk_rationale = 'Forced Lightweight touches a shared component.';
  captureInitialRisk(fields);
  fields.risk = 'low'; fields.risk_rationale = 'Later judgment'; captureInitialRisk(fields);
  assert.equal(initialAssessmentPresentation(fields).initial_risk, 'Medium');
  assert.equal(assessmentPolicy(fields).initial_rationale, 'Forced Lightweight touches a shared component.');
  assert.equal(initialAssessmentPresentation(fields).complexity, null);
  assert.equal(initialAssessmentPresentation(fields).risk, null);
});

test('corrupt and unsupported assessment policies cannot silently enable omission', () => {
  for (const value of ['null', '{}', '[]', 'bad json', newAssessmentPolicy().replace('"version":1', '"version":2'),
    newAssessmentPolicy().replace('"full_requested":false', '"full_requested":"false"'),
    newAssessmentPolicy().replace('"initial_risk":null', '"initial_risk":"unknown"')]) {
    assert.throws(() => skipsFinalAssessment({ mode: 'lightweight', change_assessment_version: '1', change_assessment_policy: value }), /change_assessment_policy/);
  }
  assert.throws(() => newAssessmentPolicy('false'), /boolean/);
});
