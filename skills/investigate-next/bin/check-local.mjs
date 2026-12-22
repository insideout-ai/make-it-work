#!/usr/bin/env node
// The state of your organisation's local files: what is filled in, what --init still has to write,
// what is broken. Usage:
//   check-local.mjs
// Lines read: ok | todo | problem, the file, and why. Reads only local files; reaches no source.
// Always exits 0: a missing file is a finding, not a failure.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { checkLocal, formatLocal } from '../lib/local-check.mjs';
import { loadCatalog } from '../lib/catalog.mjs';
import { runCli } from '../lib/cli.mjs';
import { localRoot, locateLocal } from '../../flow-kit/lib/local-files.mjs';

const SKILL = fileURLToPath(new URL('..', import.meta.url));
const FLOW_KIT = fileURLToPath(new URL('../../flow-kit/lib/', import.meta.url));

function json(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    throw new Error(`${path} is not valid JSON: ${err.message}`);
  }
}
const files = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => entry.name) : []);

await runCli(async () => {
  const local = (skill, path) => locateLocal(skill, path);
  const where = { config: local('investigate-next', 'config.local.json'), catalog: local('investigate-next', 'catalog.yaml'), notes: local('investigate-next', join('references', 'local')), hops: local('flow-kit', join('lib', 'flow-hops.local.json')), actors: local('flow-kit', join('lib', 'flow-actors.local.json')) };
  const catalog_path = where.catalog.path;
  let catalog = null;
  if (existsSync(catalog_path)) {
    try {
      catalog = { count: loadCatalog(catalog_path).length };
    } catch (err) {
      catalog = { error: err.message };
    }
  }
  const playbook_dir = join(where.notes.path, 'playbooks');
  const rows = checkLocal({
    config: json(process.env.INVESTIGATE_CONFIG || where.config.path),
    catalog,
    example: json(join(SKILL, 'config.local.example.json')),
    hops: json(where.hops.path),
    actors: json(where.actors.path),
    baseHops: json(join(FLOW_KIT, 'flow-hops.json')) ?? {},
    baseActors: json(join(FLOW_KIT, 'flow-actors.json')) ?? { actors: {}, of: {} },
    notes: files(where.notes.path),
    playbooks: files(playbook_dir).filter((name) => name.endsWith('.md')).map((name) => ({ name, text: readFileSync(join(playbook_dir, name), 'utf8') })),
  });
  process.stdout.write(`${formatLocal(rows)}\n`);
  // Where each lives, so nobody has to guess: the workspace's local folder, or an older place inside the skill folder.
  process.stdout.write(`local folder: ${localRoot()}\n`);
  const old = Object.entries(where).filter(([, at]) => at.found === 'skill').map(([name]) => name);
  if (old.length) process.stdout.write(`still inside the skill folder (a skills update can replace it; move it to the local folder): ${old.join(', ')}\n`);
});
