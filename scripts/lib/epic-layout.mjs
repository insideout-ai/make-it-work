import path from 'node:path';
import { artifactDirectory, fail } from './artifacts.mjs';

export function groupedEpic(state) {
  if (state.artifact_layout_version !== undefined && state.artifact_layout_version !== 1) fail('Unsupported Epic artifact layout.');
  return state.artifact_layout_version === 1 && state.workflow === 'epic';
}
export const epicRelative = (root, file) => path.relative(root, file).split(path.sep).join('/');
export async function epicOutputDirectory(root, state, category) {
  if (!['artifacts', 'slices', 'reports', 'previews'].includes(category)) fail('Unknown Epic artifact category.');
  return groupedEpic(state) ? artifactDirectory(root, category) : root;
}
export function epicOutputDirectories(state) {
  return groupedEpic(state) ? { output_directories: { artifacts: 'artifacts', slices: 'slices', reports: 'reports', previews: 'previews' } } : {};
}
// Only controller-generated Markdown references are rebased with this helper.
export function epicDocumentReference(reference, directory) {
  return reference.replace(/\]\((?:<([^>]+)>|([^\s)]+))\)/g, (all, angled, plain) => {
    const target = angled ?? plain;
    return /^[a-z][a-z0-9+.-]*:|^[#\/]/i.test(target) ? all : `](<${path.posix.relative(directory, target)}>)`;
  });
}
