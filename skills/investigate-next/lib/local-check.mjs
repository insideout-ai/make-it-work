// What state the organisation's local files are in: what --init still has to write, and what is broken.
// Pure: bin/check-local.mjs reads the files and hands their contents here.
import { resolveEnv, envNames } from './env.mjs';
import { idFormats } from './ids.mjs';
import { timelineSettings } from './timeline.mjs';
import { configuredBlockedTables } from './guards.mjs';

// A value copied from config.local.example.json and never filled in.
const PLACEHOLDER = /^<.*>$|\.example\.(internal|net|com)$|^my-[a-z]+-profile$/;
const UNVERIFIED = /\bUNVERIFIED\b/;

function placeholders(node, path = '') {
  if (typeof node === 'string') return PLACEHOLDER.test(node) ? [path] : [];
  if (!node || typeof node !== 'object') return [];
  return Object.entries(node).flatMap(([key, value]) => placeholders(value, path ? `${path}.${key}` : key));
}

const attempt = (fn) => {
  try {
    fn();
    return null;
  } catch (err) {
    return err.message;
  }
};

/**
 * input = {
 *   config          parsed config.local.json, or null when there is none
 *   catalog         { count } | { error } | null when there is no catalog.yaml
 *   hops, actors    parsed flow-hops.local.json / flow-actors.local.json, or null
 *   baseHops, baseActors   the shipped maps
 *   example         the shipped config.local.example.json, or null: its ids and noise are examples, not yours
 *   notes           names of the files in references/local/ (not playbooks)
 *   playbooks       [{ name, text }] from references/local/playbooks/
 * }
 * Returns [{ item, state: 'ok' | 'todo' | 'problem', detail }].
 */
export function checkLocal({ config, catalog, hops, actors, example = null, baseHops = {}, baseActors = { actors: {}, of: {} }, notes = [], playbooks = [] }) {
  const rows = [];
  const add = (item, state, detail) => rows.push({ item, state, detail });

  if (!config) {
    add('config.local.json', 'todo', 'missing: no environment exists, so no source can be reached');
  } else {
    const names = envNames(config);
    const broken = [
      ...names.map((name) => attempt(() => resolveEnv(name, config))),
      attempt(() => idFormats(config)),
      attempt(() => timelineSettings(config)),
      attempt(() => configuredBlockedTables(config)),
    ].filter(Boolean);
    const unfilled = placeholders(config);
    if (!names.length) add('config.local.json', 'problem', 'defines no environment under "envs"');
    else if (broken.length) add('config.local.json', 'problem', broken.join('; '));
    else if (unfilled.length) add('config.local.json', 'todo', `still template values: ${unfilled.join(', ')}`);
    else add('config.local.json', 'ok', `environments: ${names.join(', ')}`);
    if (names.length && !broken.length) {
      const same = (mine, theirs) => mine !== undefined && theirs !== undefined && JSON.stringify(mine) === JSON.stringify(theirs);
      if (same(config.ids, example?.ids)) add('id formats', 'todo', "still the template's example ids: replace them with your own formats, or remove them");
      else add('id formats', config.ids?.uid || config.ids?.file ? 'ok' : 'todo', config.ids?.uid || config.ids?.file ? 'ids defined' : 'no ids.uid or ids.file: only operation ids and tokens are recognised');
      if (same(config.timeline, example?.timeline)) add('timeline noise', 'todo', "still the template's example noise and gateway marker: replace them with what your logs show, or remove them");
      else add('timeline noise', config.timeline?.noise?.length ? 'ok' : 'todo', config.timeline?.noise?.length ? `${config.timeline.noise.length} patterns` : 'none: every log line is printed');
    }
  }

  if (!hops) {
    add('service map', 'todo', 'no flow-hops.local.json: only the generic services can be drawn');
  } else {
    const actor_keys = new Set([...Object.keys(baseActors.actors ?? {}), ...Object.keys(actors?.actors ?? {})]);
    const actor_of = { ...(baseActors.of ?? {}), ...(actors?.of ?? {}) };
    const bad_ids = Object.keys(hops).filter((id) => !/^[a-z][a-z0-9_]*$/.test(id));
    const unmapped = Object.keys(hops).filter((id) => !(id in actor_of));
    const unknown = Object.entries(actors?.of ?? {}).filter(([, actor]) => !actor_keys.has(actor)).map(([id, actor]) => `${id}→${actor}`);
    const added = Object.keys(hops).filter((id) => !(id in baseHops)).length;
    if (bad_ids.length) add('service map', 'problem', `ids must be lower_snake_case: ${bad_ids.join(', ')}`);
    else if (unknown.length) add('service map', 'problem', `flow-actors.local.json maps to an actor that does not exist: ${unknown.join(', ')}`);
    else if (unmapped.length) add('service map', 'todo', `no actor in flow-actors.local.json for: ${unmapped.join(', ')} (they are drawn as the platform's own)`);
    else add('service map', 'ok', `${Object.keys(hops).length} services (${added} of your own), each with an actor`);
  }

  if (!notes.includes('data-sources.md')) add('references/local/data-sources.md', 'todo', 'missing: no label → repo table, no tables or collections');
  else add('references/local/data-sources.md', 'ok', 'present');

  const drafts = playbooks.filter((playbook) => UNVERIFIED.test(playbook.text)).map((playbook) => playbook.name);
  if (!playbooks.length) add('playbooks', 'todo', 'none in references/local/playbooks/');
  else if (drafts.length) add('playbooks', 'todo', `${playbooks.length} written, ${drafts.length} still UNVERIFIED: ${drafts.join(', ')}`);
  else add('playbooks', 'ok', `${playbooks.length} written, all confirmed by a real run`);

  if (!catalog) add('catalog.yaml', 'ok', 'none yet: it starts empty and grows with every investigation');
  else if (catalog.error) add('catalog.yaml', 'problem', catalog.error);
  else add('catalog.yaml', 'ok', `${catalog.count} known causes`);

  return rows;
}

export function formatLocal(rows) {
  const width = Math.max(...rows.map((row) => row.item.length));
  return rows.map((row) => `${row.state.padEnd(8)}${row.item.padEnd(width + 2)}${row.detail}`).join('\n');
}
