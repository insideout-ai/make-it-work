// Implement's output roles are independent of the shared miw filename resolver.
import path from 'node:path';
import { lstatSync, readFileSync } from 'node:fs';
import { artifactJoin, artifactPath, artifactReference } from './artifact-path.mjs';

const fail = message => { throw new Error(message); };
export const IMPLEMENT_DIRECTORIES = Object.freeze({ artifacts: 'artifacts', reports: 'reports', previews: 'previews' });
export function implementLayoutVersion(fields = {}) {
  const version = fields.artifact_layout_version;
  if (version !== undefined && version !== 1 && version !== '1') fail('Unsupported Implement artifact layout.');
  return version === 1 || version === '1' ? 1 : 0;
}

// Explicit canonical roles only. Unknown names are control files at the root;
// auxiliary/manual outputs receive their category directory from the controller.
export function implementCategory(ticket, filename) {
  const name = filename.startsWith(ticket + '-') ? filename : filename.replace(/^miw-/, '');
  const role = name.startsWith(ticket + '-') ? name.slice(ticket.length + 1) : name;
  if (/^(?:spec(?:-v\d+)?\.md|questions\.md|plan(?:-v\d+)?\.md|final-(?:feedback\.md|draft\.json|package\.(?:md|json)))$/.test(role)) return 'artifacts';
  if (/^(?:testing-readiness(?:-v\d+)?\.md|readiness-v\d+\.json|lightweight\.md|execute\.md|review\.md|verification-v\d+\.json|acceptance-v\d+\.md|review-(?:target|evidence).*\.json|(?:change-assessment|complexity|assessment).*\.(?:json|md|diff)|review-.*\.diff|final-.*\.diff)$/.test(role)) return 'reports';
  if (/^(?:implementation-cost\.json|time-breakdown-.*\.json|workflow-feedback\.md|feedback-(?:session|analysis|unavailable)\.json)$/.test(name)) return 'reports';
  return null;
}

export function implementRunFor(file) {
  const absolute = path.resolve(file), parts = absolute.split(path.sep);
  const index = parts.lastIndexOf('make-it-work');
  if (index < 0 || index + 2 >= parts.length) return null;
  const directory = parts.slice(0, index + 2).join(path.sep) || path.sep;
  const markerPath = path.join(directory, 'miw-run.json');
  let markerInfo;
  try { markerInfo = lstatSync(markerPath); } catch (error) { if (error.code === 'ENOENT') return null; throw error; }
  if (!markerInfo.isFile() || markerInfo.isSymbolicLink()) fail('Run marker must not be a symlink.');
  const marker = JSON.parse(readFileSync(markerPath, 'utf8'));
  // Epic layout lives in its JSON state, not this Implement marker.
  const version = implementLayoutVersion(marker);
  if (!version) return null;
  if (marker.workflow !== 'implement') fail('Grouped Implement marker must identify its workflow.');
  if (lstatSync(directory).isSymbolicLink()) fail('Run directory must not be a symlink.');
  for (const category of Object.keys(IMPLEMENT_DIRECTORIES)) {
    const folder = path.join(directory, category);
    let info;
    try { info = lstatSync(folder); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
    if (!info.isDirectory() || info.isSymbolicLink()) fail('Artifact directories must not be symlinks.');
  }
  return { directory, ticket: path.basename(directory), marker, version };
}

// Construct canonical outputs in this workflow only. Saved references must be
// resolved verbatim with artifactResolve, never passed through this constructor.
export function implementArtifactJoin(...parts) {
  const file = artifactJoin(...parts);
  if (typeof parts.at(-1) !== 'string' || /[\\/]/.test(parts.at(-1))) return file;
  const run = implementRunFor(file);
  if (!run || path.dirname(path.resolve(file)) !== run.directory) return file;
  const category = implementCategory(run.ticket, path.basename(file));
  return category ? artifactReference(path.join(run.directory, category, path.basename(file)), run.marker.artifact_naming_version) : file;
}

export function implementReference(ticket, filename, fields = 0) {
  const naming = typeof fields === 'object' ? fields.artifact_naming_version : fields;
  const category = typeof fields === 'object' && implementLayoutVersion(fields) ? implementCategory(ticket, filename) : null;
  return artifactReference(path.posix.join('make-it-work', ticket, ...(category ? [category] : []), filename), naming);
}

export const implementOutputDirectories = fields => implementLayoutVersion(fields) ? { output_directories: { ...IMPLEMENT_DIRECTORIES } } : {};

export function implementReportDirectory(planPath) {
  const run = implementRunFor(planPath);
  return run ? path.join(run.directory, 'reports') : path.dirname(planPath);
}

export function implementOutputPath(directory, filename, category) {
  if (!Object.hasOwn(IMPLEMENT_DIRECTORIES, category) || path.basename(filename) !== filename) fail('Unsafe Implement output.');
  const run = implementRunFor(path.join(directory, filename));
  return artifactPath(path.join(directory, ...(run ? [category] : []), filename));
}
