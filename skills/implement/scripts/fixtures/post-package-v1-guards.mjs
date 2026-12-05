// Frozen rejection guards from 5.20.0 (8987f59), before post-package exceptions.
// These excerpts exercise the old contract boundaries only, not full old runtimes.
// Keep them independent of HEAD so committed and shallow-clone tests agree.
const fail = message => { throw new Error(message); };

export function packageGuard(saved, state) {
  // final-package.mjs checkFinalPackage: first saved-package check.
  if (saved.version !== 1 || saved.ticket !== state.fields.ticket) fail('Final package version or ticket does not match state.');
}

export function revalidationGuard(j) {
  // revalidate.mjs readRevalidation: first term in the journal validation.
  if (j.version !== 1) fail('Invalid revalidation journal.');
}

export function deliveryGuard(plan) {
  // deliver.mjs verifyEvidence: observation check precedes publication/retry.
  if (plan.observation_version !== undefined && (plan.observation_version !== 1 || plan.repos.some(repo => !repo.base_observation || !['current', 'behind', 'unknown'].includes(repo.base_observation.status)))) fail('Invalid delivery observation contract.');
}
