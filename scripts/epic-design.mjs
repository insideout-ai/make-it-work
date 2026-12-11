#!/usr/bin/env node
// Shared accepted-design folder and revision-bound publication receipts.
import path from 'node:path';
import { lstat, readdir, unlink } from 'node:fs/promises';
import { readFile } from './lib/artifact-io.mjs';
import { args, artifactDirectory, atomicWrite, cli, digest, fail, jsonInput, within } from './lib/artifacts.mjs';
import { architectureUrl } from './epic-architecture.mjs';

export function designArtifacts(state, kind) {
  const item = kind === 'hld' ? state.architecture : state.lld;
  const valid = kind === 'hld' ? !state.architecture_stale && state.architecture_accepted_hash === item?.hash
    : !state.lld_stale && state.lld_accepted_hash === item?.hash && !state.architecture_stale;
  return item && valid ? [item, ...(kind === 'lld' ? state.lld_documents ?? [] : [])] : [];
}
export function designUploadArtifacts(state, kind) {
  return designArtifacts(state, kind).map(a => state.design_folder?.files?.find(f => f.source === a.path && f.source_hash === a.hash) ?? a);
}
export function designBinding(state, kind) {
  return digest(JSON.stringify(designArtifacts(state, kind).map(a => { const upload = state.design_folder?.files?.find(f => f.source === a.path && f.source_hash === a.hash); return [a.path, a.hash, upload?.path ?? a.path, upload?.hash ?? a.hash]; })));
}
export function designSyncStatus(state, kind) {
  if (!designArtifacts(state, kind).length) return 'No current accepted design';
  const r = state.design_publications?.[kind];
  if (!r || r.binding !== designBinding(state, kind)) return 'Epic sync pending';
  if (r.outcome === 'linked') return 'Epic synchronized';
  if (r.outcome === 'awaiting-manual') return 'Awaiting manual attachment';
  if (r.outcome === 'attached') return 'Attached; Epic index pending';
  if (r.outcome === 'published') return 'Published; Epic index pending';
  if (r.outcome === 'declined') return 'Kept local; Epic sync pending';
  return 'Epic sync incomplete';
}
export function recordDesignPublication(state, event) {
  if (state.autonomy === 'autopilot') fail('Autopilot stays local.');
  const kind = event.design;
  if (!['hld', 'lld'].includes(kind) || !designArtifacts(state, kind).length) fail('Publication requires a current accepted hld or lld.');
  const binding = designBinding(state, kind);
  if (event.binding !== binding) fail('Stale or missing design publication binding.');
  if (!['intent', 'published', 'attached', 'awaiting-manual', 'failed', 'uncertain', 'linked', 'link-failed', 'declined'].includes(event.outcome)) fail('Unknown design publication outcome.');
  for (const key of ['text', 'reference']) if (typeof event[key] !== 'string' || !event[key].trim()) fail(`Publication ${key} is required.`);
  state.design_publications ??= {};
  const old = state.design_publications[kind]?.binding === binding ? state.design_publications[kind] : null;
  if (event.outcome === 'intent') {
    if (!['external', 'attachment', 'manual'].includes(event.method)) fail('Choose external, attachment or manual publication.');
    if (!event.destination?.trim()) fail('Publication destination is required.');
    if (old && !['declined', 'awaiting-manual', 'intent'].includes(old.outcome) && (!['failed', 'uncertain'].includes(old.outcome) || !event.retry_after_reconciliation || old.url || old.attachments?.length)) fail('Reconcile the existing publication; do not duplicate stored designs.');
    state.design_publications[kind] = { binding, outcome: 'intent', method: event.method, destination: event.destination, consent: event.reference, text: event.text };
  } else {
    if (event.outcome !== 'declined' && !old?.consent) fail('Record scoped publication consent before outcomes.');
    if (event.outcome === 'published') {
      if (old.method !== 'external') fail('Only external publication can record a page.');
      architectureUrl(event.url);
      if (old.url && old.url !== event.url) fail('Reconcile the previously verified page.');
    }
    if (event.outcome === 'attached') {
      if (!['attachment', 'manual'].includes(old.method)) fail('Choose attachment publication first.');
      if (!['connector', 'user'].includes(event.confirmation)) fail('Attachment confirmation needs connector or user provenance.');
      const expected = designUploadArtifacts(state, kind);
      if (!Array.isArray(event.attachments) || event.attachments.length !== expected.length || expected.some(a => !event.attachments.some(r => r.path === a.path && r.hash === a.hash && typeof r.id === 'string' && r.id.trim()))) fail('Confirm every current design file with its path, hash and attachment identifier.');
      for (const a of event.attachments) if (a.url) architectureUrl(a.url);
    }
    if (event.outcome === 'awaiting-manual' && old.method !== 'manual') fail('Manual handoff requires the manual method.');
    if (['linked', 'link-failed'].includes(event.outcome) && !old?.url && !old?.attachments?.length) fail('Verify stored documents before updating the Epic index.');
    state.design_publications[kind] = { ...old, binding, outcome: event.outcome, text: event.text,
      ...(event.outcome === 'published' ? { url: event.url } : {}), ...(event.outcome === 'attached' ? { attachments: event.attachments, confirmation: event.confirmation } : {}) };
  }
  state.publication ??= [];
  state.publication.push({ ...state.design_publications[kind], scope: kind, reference: event.reference, at: new Date().toISOString() });
}
export function linkDesigns(markdown, state) {
  const start = '<!-- miw:design-artifacts -->', end = '<!-- /miw:design-artifacts -->';
  const rows = ['## Design artifacts', '', '| Design | Revision | Review | Location / status |', '|---|---|---|---|'];
  const escape = x => String(x).replaceAll('|', '\\|').replaceAll('\n', ' ');
  for (const kind of ['hld', 'lld']) {
    const files = designArtifacts(state, kind);
    if (!files.length) continue;
    const r = state.design_publications?.[kind];
    let location = designSyncStatus(state, kind);
    if (r?.binding === designBinding(state, kind)) {
      if (r.url) location = `[${kind.toUpperCase()}](<${architectureUrl(r.url)}>)`;
      else if (r.attachments?.length) location = r.attachments.map(a => a.url ? `[${escape(path.basename(a.path))}](<${architectureUrl(a.url)}>)` : `${escape(path.basename(a.path))} (attachment ${escape(a.id)})`).join(', ');
    }
    rows.push(`| ${kind.toUpperCase()} | ${escape(path.basename(files[0].path))} · ${files[0].hash.slice(0, 12)} | ${(kind === 'hld' ? state.architecture_input : state.lld_input)?.open_items?.length ? 'Accepted with open items' : 'Accepted'} | ${location} |`);
  }
  const block = `${start}\n${rows.join('\n')}\n${end}`;
  const first = markdown.indexOf(start), last = markdown.indexOf(end);
  if (first >= 0 || last >= 0) {
    if (first < 0 || last < first || markdown.indexOf(start, first + 1) >= 0 || markdown.indexOf(end, last + 1) >= 0) fail('Ambiguous managed design index; reconcile the description.');
    return markdown.slice(0, first) + block + markdown.slice(last + end.length);
  }
  return markdown.trimEnd() + '\n\n' + block + '\n';
}
// Immutable writer snapshots remain outside this folder for review/recovery.
// Only the latest human-accepted set is presented for attaching to Jira.
export async function syncDesignFolder(directory, state) {
  if (state.design_layout_version !== 1) return;
  const previous = state.design_folder?.files ?? [];
  const accepted = state.autonomy === 'autopilot' ? [] : ['hld', 'lld'].flatMap(k => designArtifacts(state, k));
  if (!accepted.length && !previous.length) { state.design_folder = { path: 'artifacts/design', files: [] }; return; }
  const target = await artifactDirectory(directory, 'artifacts/design');
  const names = new Map(accepted.map(a => [a.path, path.basename(a.path)]));
  if (new Set(names.values()).size !== names.size) fail('Design filenames collide.');
  const allowed = new Set([...previous.map(f => path.basename(f.path)), ...names.values()]);
  for (const name of await readdir(target)) {
    const info = await lstat(path.join(target, name));
    if (!allowed.has(name) || !info.isFile() || info.isSymbolicLink()) fail('Unexpected file in the managed design folder; reconcile before attaching.');
  }
  const files = [];
  for (const source of accepted) {
    if (source.path.startsWith('artifacts/design/')) fail('Accepted-folder sources must be immutable writer snapshots outside the current folder.');
    const file = await within(directory, source.path), original = await readFile(file, 'utf8');
    if (digest(original) !== source.hash) fail(`Changed accepted design: ${source.path}`);
    const body = original.replace(/\]\((?:<([^>]+)>|([^\s)]+))\)/g, (match, angled, plain) => {
      const href = angled ?? plain;
      if (/^[a-z][a-z0-9+.-]*:|^[#\/]/i.test(href)) return match;
      const [relative, anchor] = href.split('#');
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(source.path), relative));
      const link = names.get(resolved) ?? path.posix.relative('artifacts/design', resolved);
      return `](<${link}${anchor === undefined ? '' : '#' + anchor}>)`;
    });
    const name = names.get(source.path);
    await atomicWrite(path.join(target, name), body);
    files.push({ path: `artifacts/design/${name}`, hash: digest(body), source: source.path, source_hash: source.hash });
  }
  for (const old of previous) if (!files.some(f => f.path === old.path)) await unlink(await within(directory, old.path)).catch(e => { if (e.code !== 'ENOENT') throw e; });
  state.design_folder = { path: 'artifacts/design', files };
}

// Standalone detailed design has no Epic controller. Keep only its current
// accepted-set manifest and publication receipts here, never in the attach folder.
cli(import.meta.url, async argv => {
  const o = args(argv, ['--directory', '--input']);
  if (!o.directory) fail('Supply --directory for the standalone design run.');
  const receipt = path.join(o.directory, 'miw-design-publication.json');
  let state;
  try { state = JSON.parse(await readFile(receipt, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') throw e; }
  const input = await jsonInput(o.input);
  if (o.command === 'prepare') {
    if (input.accepted !== true || !input.reference?.trim()) fail('Record actual full-document acceptance.');
    state ??= { autonomy: 'interactive', design_layout_version: 1, publication: [] };
    state.lld = input.lld; state.lld_documents = input.documents ?? []; state.lld_accepted_hash = input.lld?.hash; state.lld_stale = false;
    state.architecture = input.hld; state.architecture_accepted_hash = input.hld?.hash; state.architecture_stale = false;
    state.acceptance_reference = input.reference;
    await syncDesignFolder(o.directory, state);
  } else if (o.command === 'invalidate' && state) {
    if (!['hld', 'lld'].includes(input.design) || !input.reference?.trim()) fail('Name the invalidated design and actual revision instruction.');
    if (input.design === 'hld') state.architecture_stale = true;
    state.lld_stale = true;
    await syncDesignFolder(o.directory, state);
  } else if (o.command === 'record' && state) recordDesignPublication(state, input);
  else fail('Usage: epic-design.mjs prepare|invalidate|record --directory RUN --input JSON');
  await atomicWrite(receipt, JSON.stringify(state, null, 2) + '\n');
  return { state, bindings: Object.fromEntries(['hld', 'lld'].map(k => [k, designBinding(state, k)])) };
});
