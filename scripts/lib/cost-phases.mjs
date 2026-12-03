// Optional detail must never invalidate an otherwise usable saved total.
export function readPhaseBreakdown(cost) {
  const value = cost?.phaseBreakdown;
  if (cost?.status !== 'partial' || !Number.isFinite(cost.usd) || cost.usd < 0 ||
      !Number.isSafeInteger(cost.pricedRequests) || cost.pricedRequests < 1 ||
      value?.version !== 1 || !Array.isArray(value.rows) || !value.rows.length) return null;
  const seen = new Set();
  let usd = 0, requests = 0;
  for (const row of value.rows) {
    if (!row || typeof row.phase !== 'string' || !row.phase.trim() || seen.has(row.phase) ||
        typeof row.label !== 'string' || !row.label.trim() || !Number.isFinite(row.usd) || row.usd < 0 ||
        !Number.isSafeInteger(row.requests) || row.requests < 1) return null;
    seen.add(row.phase); usd += row.usd; requests += row.requests;
  }
  const close = n => Number.isFinite(n) && Math.abs(n - cost.usd) <= 1e-9 * Math.max(1, cost.usd);
  if (!close(usd) || requests !== cost.pricedRequests) return null;
  if (cost.models && (!close(Object.values(cost.models).reduce((sum, row) => sum + (row?.usd ?? NaN), 0)) ||
      Object.values(cost.models).reduce((sum, row) => sum + (row?.requests ?? NaN), 0) !== requests)) return null;
  return value;
}
