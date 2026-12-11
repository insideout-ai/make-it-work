// Leave time to persist the result before the finalization adapter kills its CLI.
export const COST_FINALIZATION_TIMEOUT_MS = 15000;
export const COST_COMPUTE_BUDGET_MS = COST_FINALIZATION_TIMEOUT_MS - 1500;
