import assert from 'node:assert/strict';
import test from 'node:test';
import { renderScopePreview, renderWorkspacePanel } from './workspace-view.mjs';

const repo = (extra = {}) => ({ id: 'api', role: 'product', reason: 'Policy', root: '/work/api', source_root: '/source/api',
  branch: 'feature', base: 'main', base_sha: 'base-commit', baseline: { branch: 'main', head: 'base-commit' },
  action: 'worktree', start_point: { sha: 'base-commit', ahead: 0, behind: 0 },
  remote_base: { ref: 'origin/main', sha: 'remote-commit', ahead: 0, behind: 6 }, ...extra });
const journal = (repos = [repo()], extra = {}) => ({ hash: 'approved-hash', status: 'awaiting-approval',
  plan: { ticket: 'DEMO', artifact_root: '/artifacts', repos }, progress: {}, history: [], ...extra });
const state = (repos = [repo()]) => ({ fields: { workspace_version: '1',
  workspace_contract: JSON.stringify({ checkout: 'worktree', approval_hash: 'approved-hash', repos }),
  workspace_snapshot: JSON.stringify(repos.map(r => ({ root: r.root, branch: r.branch }))) } });

test('pending preview discloses actual older start in collapsed per-repository Notes', () => {
  const html = renderScopePreview(journal());
  assert.match(html, /<th>Notes<\/th>/);
  assert.match(html, /<summary>⚠ 6 commits behind origin\/main<\/summary>/);
  assert.match(html, /proposed start is the older local main commit/);
  assert.match(html, /Choose Fetch latest main and create in the existing approval question/);
  assert.doesNotMatch(html, /Choose Back/);
  assert.match(html, /Choosing the fetch creates the worktree from the fetched commit without another question/);
  assert.match(html, /Snapshot when this selection was prepared; no remote fetch/);
  assert.doesNotMatch(html, /<details\b[^>]*\bopen(?:\s|=|>)/);
});

test('applied previews and approved dashboard rows show historical notes without creation instructions', () => {
  const applied = journal([repo()], { status: 'applied', progress: { api: { status: 'applied' } } });
  for (const html of [renderScopePreview(applied), renderWorkspacePanel(state(), applied)]) {
    assert.match(html, /Startup: local main was 6 commits behind origin\/main/);
    assert.match(html, /Historical creation evidence, not current branch status/);
    assert.doesNotMatch(html, /Choose Back|Choose Fetch|<details\b[^>]*\bopen(?:\s|=|>)/);
  }
});

test('current-checkout previews keep the Back route, since only new worktrees offer the fetch', () => {
  const html = renderScopePreview(journal([repo({ action: 'create', root: '/source/api' })]));
  assert.match(html, /Choose Back in the existing approval question to synchronize first/);
  assert.doesNotMatch(html, /Choose Fetch/);
});

test('alternate starts retain actual comparison without claiming they share local-base lag', () => {
  const html = renderScopePreview(journal([repo({ start_point: { sha: 'remote-commit', ahead: 6, behind: 0 } })]));
  assert.match(html, /⚠ Local main: 6 commits behind origin\/main/);
  assert.match(html, /starting commit <code>remote-commit<\/code> differs from local main: 6 ahead, 0 behind/);
  assert.doesNotMatch(html, /start is the older local main commit/);
  assert.match(html, /does not establish how this start compares/);
});

test('zero lag has no note, unavailable tracking stays unknown, legacy metadata stays absent', () => {
  const current = repo({ remote_base: { ref: 'origin/main', sha: 'base-commit', ahead: 0, behind: 0 } });
  assert.match(renderScopePreview(journal([current])), /class="repository-notes">—<\/td>/);
  const unknown = renderScopePreview(journal([repo({ remote_base: null })]));
  assert.match(unknown, /<summary>Freshness unknown<\/summary>/);
  const legacy = repo(); delete legacy.start_point; delete legacy.remote_base;
  assert.match(renderScopePreview(journal([legacy])), /class="repository-notes">—<\/td>/);
  assert.match(renderWorkspacePanel(state(), null), /class="repository-notes">—<\/td>/);
});

test('proposed replacements cannot supply history to approved rows, even for the same repository', () => {
  const proposed = journal([repo({ remote_base: { ref: 'origin/main', sha: 'new', ahead: 0, behind: 99 } })], { hash: 'proposed-hash' });
  const html = renderWorkspacePanel(state(), proposed);
  assert.match(html, /Proposed scope change/);
  assert.match(html, /99 behind origin\/main/);
  assert.doesNotMatch(html, /Startup:.*99/);
  assert.match(html, /class="repository-notes">—<\/td>/);
  // A same-hash malformed/mismatched row must not be attached by ID alone.
  assert.match(renderWorkspacePanel(state(), journal([repo({ root: '/other/api' })])), /class="repository-notes">—<\/td>/);
});

test('multi-repository notes preserve attribution, partial application and escaped values', () => {
  const web = repo({ id: 'web', root: '/work/web', base: 'develop',
    remote_base: { ref: 'origin/develop<script>', sha: '<bad>', ahead: 2, behind: 1 } });
  const html = renderScopePreview(journal([repo(), web], { status: 'partial', progress: { api: { status: 'applied' } } }));
  assert.match(html, /Startup: local main was 6 commits behind origin\/main/);
  assert.match(html, /⚠ 1 commit behind origin\/develop&lt;script&gt;/);
  assert.match(html, /2 ahead, 1 behind the locally known origin\/develop/);
  assert.match(html, /&lt;bad&gt;/);
  assert.doesNotMatch(html, /<script>|<bad>|<details\b[^>]*\bopen(?:\s|=|>)/);
});
