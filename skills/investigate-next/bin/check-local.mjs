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
  const catalog_path = join(SKILL, 'catalog.yaml');
  let catalog = null;
  if (existsSync(catalog_path)) {
    try {
      catalog = { count: loadCatalog(catalog_path).length };
    } catch (err) {
      catalog = { error: err.message };
    }
  }
  const playbook_dir = join(SKILL, 'references', 'local', 'playbooks');
  const rows = checkLocal({
    config: json(process.env.INVESTIGATE_CONFIG || join(SKILL, 'config.local.json')),
    catalog,
    example: json(join(SKILL, 'config.local.example.json')),
    hops: json(join(FLOW_KIT, 'flow-hops.local.json')),
    actors: json(join(FLOW_KIT, 'flow-actors.local.json')),
    baseHops: json(join(FLOW_KIT, 'flow-hops.json')) ?? {},
    baseActors: json(join(FLOW_KIT, 'flow-actors.json')) ?? { actors: {}, of: {} },
    notes: files(join(SKILL, 'references', 'local')),
    playbooks: files(playbook_dir).filter((name) => name.endsWith('.md')).map((name) => ({ name, text: readFileSync(join(playbook_dir, name), 'utf8') })),
  });
  process.stdout.write(`${formatLocal(rows)}\n`);
});
