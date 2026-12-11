import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { writeDetails, DETAIL_SECTIONS } from './epic-details.mjs';
import path from 'node:path';
import { createQualityFixture, qualityHld, qualityLld, qualityBacklog } from './test-support/epic-quality-fixture.mjs';
import { artifactDirectory, atomicWrite, digest } from './lib/artifacts.mjs';
import { designBinding, designUploadArtifacts, designSyncStatus, recordDesignPublication, linkDesigns, syncDesignFolder } from './epic-design.mjs';

async function root(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'miw-design-'));
  t.after(() => rm(dir, { recursive: true, force: true })); return dir;
}
async function review(f, kind) {
  const { state } = await f.show();
  const reference = `reports/miw-${kind}-review-${state.quality_pending.binding}.md`;
  await artifactDirectory(f.directory, 'reports');
  await atomicWrite(path.join(f.directory, reference), '# Synthetic fixture review\n\nNot an actual model review.\n');
  let r = await f.apply({ type: 'quality-result', review_binding: state.quality_pending.binding, outcome: 'clean', inspector: 'fresh-neutral', reference });
  if (r.state.pending) r = await f.apply({ type: kind === 'hld' ? 'accept-architecture' : 'accept-lld', pending_id: r.state.pending.id, reference: 'Synthetic user accepts complete design.' });
  return r;
}
async function fixture(t, autonomy = 'interactive') {
  const f = await createQualityFixture(await root(t), { autonomy, lld: 'include' });
  await f.apply({ type: 'architecture', input: qualityHld() }); await review(f, 'hld');
  await f.apply({ type: 'architecture-ready' });
  const input = qualityLld(); input.documents = [{ id: 'terms', kind: 'glossary', title: 'Order vocabulary', content: 'CSV: comma-separated values.' }];
  await f.apply({ type: 'lld', complete: true, input });
  return f;
}
const event = (state, kind, outcome, more = {}) => ({ design: kind, binding: designBinding(state, kind), outcome, text: 'Synthetic publication result.', reference: 'Synthetic scoped user consent / connector readback.', ...more });

test('accepted folder excludes review candidates, proposals and superseded documents; links stay navigable', async t => {
  const f = await fixture(t);
  let r = await f.show();
  assert.equal(r.state.design_folder.files.length, 1); // only HLD accepted
  const oldSnapshot = r.state.architecture.path;
  r = await review(f, 'lld');
  assert.equal(r.state.phase, 'lld-publication');
  assert.equal(r.state.design_folder.files.length, 3);
  assert.equal((await readdir(path.join(f.directory, 'artifacts/design'))).length, 3);
  for (const file of r.state.design_folder.files) {
    const body = await readFile(path.join(f.directory, file.path), 'utf8');
    assert.equal(digest(body), file.hash);
    for (const [, href] of body.matchAll(/\]\(<([^>]+)>\)/g)) if (!/^[a-z]+:/i.test(href)) await readFile(path.resolve(f.directory, path.dirname(file.path), href));
  }
  const accepted = structuredClone(r.state);
  r = await f.apply({ type: 'revise', scope: 'lld', reason: 'Revise shared rules.', reference: 'Synthetic revision request.' });
  assert.equal(r.state.design_folder.files.length, 1);
  await readFile(path.join(f.directory, oldSnapshot));
  assert.equal(designSyncStatus(r.state, 'lld'), 'No current accepted design');
  // Review snapshots are immutable; preserving them does not pollute the attach folder.
  for (const file of [accepted.lld, ...accepted.lld_documents]) await readFile(path.join(f.directory, file.path));
  assert.deepEqual((await f.show()).problems, []);
});

test('publication binds storage and Epic index to current revisions without invalidating acceptance', async t => {
  const f = await fixture(t); await review(f, 'lld');
  let { state } = await f.show();
  const hashes = [state.epic_accepted_hash, state.architecture_accepted_hash, state.lld_accepted_hash];
  await assert.rejects(f.apply({ type: 'lld-publication', ...event(state, 'lld', 'published', { url: 'https://docs.example/lld' }) }), /consent/);
  await f.apply({ type: 'lld-publication', ...event(state, 'lld', 'intent', { method: 'external', destination: 'Confluence: Designs; Epic APP-1' }) });
  await f.apply({ type: 'lld-publication', ...event(state, 'lld', 'published', { url: 'https://docs.example/lld' }) });
  let r = await f.apply({ type: 'epic-link', design: 'lld', reference: 'Synthetic readback of updated APP-1.' });
  assert.deepEqual([r.state.epic_accepted_hash === r.state.epic.hash, r.state.architecture_accepted_hash, r.state.lld_accepted_hash], [true, hashes[1], hashes[2]]);
  let body = await readFile(path.join(f.directory, r.state.epic.path), 'utf8');
  assert.match(body, /https:\/\/docs.example\/lld/); assert.match(body, /complete|own orders/i);
  const firstPath = r.state.epic.path;
  r = await f.apply({ type: 'epic-link', design: 'lld', reference: 'Repeated verified index update.' }); assert.equal(r.state.epic.path, firstPath);
  await f.apply({ type: 'lld-publication', ...event(state, 'lld', 'linked') });
  await f.apply({ type: 'lld-ready' });
  await f.apply({ type: 'slices', input: qualityBacklog() }); await review(f, 'backlog');
  r = await f.show(); assert.equal(r.state.status, 'Complete');
  r = await f.apply({ type: 'design-publication', ...event(r.state, 'lld', 'linked') });
  assert.equal(r.state.status, 'Complete'); assert.equal(designSyncStatus(r.state, 'lld'), 'Epic synchronized');
  r = await f.apply({ type: 'revise', scope: 'lld', reason: 'New revision.', reference: 'User changes design.' });
  await assert.rejects(f.apply({ type: 'design-publication', ...event(state, 'lld', 'linked') }), /accepted/);
  assert.deepEqual((await f.show()).problems, []);
});

test('manual attachment requires every current file and keeps confirmation separate from Epic update', async t => {
  const f = await fixture(t); await review(f, 'lld'); const { state } = await f.show();
  const apply = (outcome, more) => f.apply({ type: 'design-publication', ...event(state, 'lld', outcome, more) });
  await apply('intent', { method: 'manual', destination: 'APP-1' });
  let r = await apply('awaiting-manual'); assert.equal(designSyncStatus(r.state, 'lld'), 'Awaiting manual attachment');
  const attachments = designUploadArtifacts(state, 'lld').map((a, i) => ({ path: a.path, hash: a.hash, id: `attachment-${i}`, url: `https://jira.example/attachment/${i}` }));
  await assert.rejects(apply('attached', { attachments: attachments.slice(0, 1), confirmation: 'user' }), /every/);
  r = await apply('attached', { attachments, confirmation: 'user' }); assert.equal(designSyncStatus(r.state, 'lld'), 'Attached; Epic index pending');
  r = await apply('link-failed'); assert.equal(designSyncStatus(r.state, 'lld'), 'Epic sync incomplete');
  r = await apply('linked'); assert.equal(designSyncStatus(r.state, 'lld'), 'Epic synchronized');
  await assert.rejects(apply('intent', { method: 'attachment', destination: 'APP-1' }), /Reconcile/);
});

test('publication rejects stale receipts, cross-method results, URL overrides and duplicate retries', () => {
  const state = { autonomy: 'interactive', architecture: { path: 'hld.md', hash: 'hld1' }, architecture_accepted_hash: 'hld1' };
  const apply = (outcome, more) => recordDesignPublication(state, event(state, 'hld', outcome, more));
  apply('intent', { method: 'external', destination: 'Confluence' }); apply('uncertain');
  assert.throws(() => apply('intent', { method: 'external', destination: 'Confluence' }), /Reconcile/);
  apply('intent', { method: 'external', destination: 'Confluence', retry_after_reconciliation: true });
  apply('published', { url: 'https://docs.example/hld' });
  apply('linked', { url: 'https://attacker.example' }); assert.equal(state.design_publications.hld.url, 'https://docs.example/hld');
  const stale = event(state, 'hld', 'linked'); state.architecture.hash = 'hld2'; state.architecture_accepted_hash = 'hld2';
  assert.equal(designSyncStatus(state, 'hld'), 'Epic sync pending'); assert.throws(() => recordDesignPublication(state, stale), /binding/);
  apply('intent', { method: 'manual', destination: 'APP-1' });
  assert.throws(() => apply('published', { url: 'https://docs.example/wrong' }), /external/);
  const before = '# Requirement\n\nKeep this.\n<!-- miw:architecture -->Legacy Architecture<!-- /miw:architecture -->\n';
  const rendered = linkDesigns(before, state); assert.ok(rendered.startsWith(before.trimEnd())); assert.equal(linkDesigns(rendered, state), rendered);
});

test('Autopilot neither exposes proposals for attachment nor permits remote receipt operations', async t => {
  const f = await fixture(t, 'autopilot'); await review(f, 'lld'); const { state } = await f.show();
  assert.deepEqual(state.design_folder.files, []);
  for (const type of ['design-publication', 'lld-publication']) await assert.rejects(f.apply({ type, ...event(state, 'lld', 'intent', { method: 'external', destination: 'Confluence' }) }), /stays local/);
  await assert.rejects(f.apply({ type: 'epic-link', design: 'lld', reference: 'Automatic' }), /interactive/);
});

test('folder generation refuses unrelated content and repairs a deleted managed file', async t => {
  const dir = await root(t); await artifactDirectory(dir, 'snapshots');
  const body = '# Accepted HLD\n'; await writeFile(path.join(dir, 'snapshots/hld.md'), body);
  const state = { design_layout_version: 1, architecture: { path: 'snapshots/hld.md', hash: digest(body) }, architecture_accepted_hash: digest(body) };
  await syncDesignFolder(dir, state); await rm(path.join(dir, 'artifacts/design/hld.md')); await syncDesignFolder(dir, state);
  assert.equal(await readFile(path.join(dir, 'artifacts/design/hld.md'), 'utf8'), body);
  await writeFile(path.join(dir, 'artifacts/design/unrelated.md'), '# unrelated');
  await assert.rejects(syncDesignFolder(dir, state), /Unexpected file/);
});

// Exercise the same standalone CLI used by the skill, including supporting files.
test('standalone detailed design prepares an accepted folder, records a manual handoff and invalidates revisions', async t => {
  const dir = await root(t); const snapshots = await artifactDirectory(dir, 'artifacts/design-history');
  const input = { version: 1, title: 'Browser detail', hld_reference: 'Accepted external HLD', repositories: [], phase_ids: ['AP-1'],
    sections: Object.fromEntries(DETAIL_SECTIONS.map(id => [id, { applicable: true, content: 'Use the supplied browser contract.' }])),
    documents: [{ id: 'terms', kind: 'glossary', title: 'Terms', content: 'View: the current screen.' }] };
  const output = await writeDetails(snapshots, input);
  const artifacts = await Promise.all(output.files.map(async file => ({ path: path.relative(dir, file), hash: digest(await readFile(file, 'utf8')) })));
  const scratch = path.join(dir, 'input.json');
  const run = async (command, payload) => {
    await writeFile(scratch, JSON.stringify(payload));
    return JSON.parse(execFileSync(process.execPath, ['scripts/epic-design.mjs', command, '--directory', dir, '--input', scratch], { cwd: new URL('..', import.meta.url), encoding: 'utf8' }));
  };
  let r = await run('prepare', { accepted: true, reference: 'Synthetic acceptance of complete LLD.', lld: artifacts[0], documents: artifacts.slice(1) });
  assert.equal(r.state.design_folder.files.length, 2);
  r = await run('record', event(r.state, 'lld', 'intent', { method: 'manual', destination: 'APP-1' }));
  r = await run('record', event(r.state, 'lld', 'awaiting-manual'));
  assert.equal(designSyncStatus(r.state, 'lld'), 'Awaiting manual attachment');
  r = await run('invalidate', { design: 'lld', reference: 'User revises shared contract.' });
  assert.deepEqual(await readdir(path.join(dir, 'artifacts/design')), []);
  for (const a of artifacts) await readFile(path.join(dir, a.path));
});
