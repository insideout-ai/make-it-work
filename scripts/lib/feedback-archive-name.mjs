// Only local transcript ZIP basenames may be used in links or cost inputs.
// Keep legacy archive outcomes readable alongside timestamped snapshots.
export function feedbackArchiveName(outcome) {
  return typeof outcome === 'string'
    ? outcome.match(/^Result: Local transcript ZIP saved \(raw, potentially sensitive\); evidence: ((?:reports\/)?miw-(?:[A-Za-z0-9_-]+-)?session-debug(?:-\d{8}T\d{9}Z-[a-f0-9]{12})?\.zip)$/)?.[1] ?? null
    : null;
}
