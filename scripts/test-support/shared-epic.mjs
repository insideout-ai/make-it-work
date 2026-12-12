import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { git } from '../lib/epic-checkpoint.mjs';
import { initLegacyEpicRun } from './legacy-epic.mjs';
import { updateEpicRun, inspectEpicRun } from '../epic-workflow.mjs';

export async function sharedEpicFixture(t, { root: suppliedRoot } = {}) {
  const root = suppliedRoot ?? await mkdtemp(path.join(os.tmpdir(), 'miw-shared-'));
  if (!suppliedRoot) t.after(() => rm(root, { recursive: true, force: true }));
  const repos = [];
  for (const name of ['api', 'web']) {
    const dir = path.join(root, name); await mkdir(dir);
    git(dir, ['init', '-b', 'main']); git(dir, ['config', 'user.email', 'test@example.invalid']); git(dir, ['config', 'user.name', 'Test']);
    await writeFile(path.join(dir, 'code.txt'), 'original');
    await writeFile(path.join(dir, '.gitignore'), '/make-it-work/\n');
    git(dir, ['add', '.']); git(dir, ['commit', '-m', 'initial']);
    repos.push({ root: dir, base: 'main' });
  }
  const f = await initLegacyEpicRun({ root, input: { title: 'Shared Epic', goal: 'Two slices across services', architecture: 'skip', sources: [{ id: 'brief', reference: 'test', available: true, content: 'Implement two dependent slices.' }] } });
  let id = 0;
  const apply = e => updateEpicRun({ root, run: f.run, event: { id: `test-${++id}`, ...e } });
  await apply({ type: 'intake' });
  const shaped = await apply({ type: 'epic', input: { version: 1, title: 'Shared Epic', mode: 'product', categories: [{ id: 3, assessed: true, ready: true, content: 'Two dependent slices.' }, { id: 5, assessed: true, ready: true, content: 'Given services\nWhen changed\nThen work together.' }] } });
  await apply({ type: 'accept', pending_id: shaped.state.pending.id, reference: 'User accepted epic.' });
  await apply({ type: 'slices', input: { version: 1, title: 'Shared Epic', goal: 'Two slices', approach: 'Functional', rationale: 'Useful outcomes', slices: ['S-1', 'S-2'].map((id, i) => ({ id, title: `Service change ${i + 1}`, summary: 'Change both services', content: 'Given services\nWhen changed\nThen work together.', hard: i ? ['S-1'] : [], recommended: [], reasons: i ? { 'S-1': 'Uses first change' } : {}, parallel: { suitability: 'sequential', reason: 'Shared checkout' } })) } });
  return { root, repos, ...f, apply, show: () => inspectEpicRun({ root, run: f.run }) };
}
