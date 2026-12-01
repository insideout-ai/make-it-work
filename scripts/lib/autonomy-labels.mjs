// Display names only. Keep the persisted mode IDs stable for existing runs.
const LABELS = { guided: 'Step-by-step', autonomous: 'Interactive', autopilot: 'Autopilot', pending: 'Pending', 'step-by-step': 'Step-by-step', interactive: 'Interactive' };

export function autonomyLabel(mode) {
  return LABELS[mode] ?? mode;
}
