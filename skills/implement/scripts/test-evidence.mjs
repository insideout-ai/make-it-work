import path from 'node:path';
import { fail } from '../../../scripts/lib/artifacts.mjs';

export const dedicatedTestPath = (file) => /(?:^|\/)(?:__tests__|tests?|specs?)\/|(?:^|\/)(?:test(?:_[^/]+)?|[^/]+[._](?:test|spec)|[^/]*Test[^/]*)\.[^/]+$/.test(file);

// Dependency evidence is hashed across Write Tests. A consumer can cite a
// different repo's file, so compare the referenced repo, not the row owner.
const key = item => item.repo + ':' + path.posix.normalize(item.path);

export function assertStableTestEvidence(impact, writes) {
  const evidence = new Set(impact.repos.flatMap(row => row.evidence.map(key)));
  const conflicts = new Set(writes.map(key).filter(file => evidence.has(file)));
  if (conflicts.size) {
    fail('Choose stable dependency evidence in Plan before Write Tests. Planned edits would invalidate: '
      + [...conflicts].join(', ') + '. Keep the test edits and required checks. Cite unchanged files supporting each classification.');
  }
}
