import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkLocal, formatLocal } from '../lib/local-check.mjs';
import { CONFIG, configFile } from './support/config.mjs';

const BASE = { baseHops: { merchant: 'Merchant' }, baseActors: { actors: { merchant: 'Merchant', gateway: 'Gateway', platform: 'Platform' }, of: { merchant: 'merchant' } } };
const state = (rows, item) => rows.find((row) => row.item === item);
// The test config uses example hosts on purpose; a filled-in one has real names.
const FILLED = JSON.parse(JSON.stringify(CONFIG).replaceAll('.example.internal', '.corp.test').replaceAll('.example.net', '.corp.test'));

test('a fresh install: everything is still to do, and nothing is a problem', () => {
  const rows = checkLocal({ config: null, catalog: null, hops: null, actors: null, ...BASE });
  assert.deepEqual(rows.map((row) => row.state), ['todo', 'todo', 'todo', 'todo', 'ok']);
  assert.match(state(rows, 'config.local.json').detail, /no environment exists/);
  assert.match(state(rows, 'catalog.yaml').detail, /starts empty/);
});

test('the shipped template copied as it is still counts as to do, naming the unfilled keys', () => {
  const template = JSON.parse(readFileSync(new URL('../config.local.example.json', import.meta.url), 'utf8'));
  const row = state(checkLocal({ config: template, ...BASE }), 'config.local.json');
  assert.equal(row.state, 'todo');
  assert.match(row.detail, /envs\.qa\.os\.host/);
  assert.match(row.detail, /envs\.qa\.mysql\.user/);
});

test("the template's example ids and noise are to do until they are replaced", () => {
  const example = JSON.parse(readFileSync(new URL('../config.local.example.json', import.meta.url), 'utf8'));
  const copied = { ...FILLED, ids: example.ids, timeline: example.timeline };
  const rows = checkLocal({ config: copied, example, ...BASE });
  assert.equal(state(rows, 'id formats').state, 'todo');
  assert.match(state(rows, 'id formats').detail, /template's example/);
  assert.equal(state(rows, 'timeline noise').state, 'todo');
  const own = { ...copied, ids: { uid: { digits: 23 } }, timeline: { noise: ['^Codec/'] } };
  const mine = checkLocal({ config: own, example, ...BASE });
  assert.equal(state(mine, 'id formats').state, 'ok');
  assert.equal(state(mine, 'timeline noise').state, 'ok');
});

test('a filled-in setup is all ok', () => {
  const rows = checkLocal({
    config: FILLED,
    catalog: { count: 3 },
    hops: { billing: 'billing-service', acme_pay: 'Acme Pay' },
    actors: { actors: { platform: 'Our Co' }, of: { billing: 'platform', acme_pay: 'gateway' } },
    notes: ['data-sources.md'],
    playbooks: [{ name: 'card.md', text: '# Playbook: card payment' }],
    ...BASE,
  });
  assert.ok(rows.every((row) => row.state === 'ok'), formatLocal(rows));
  assert.match(state(rows, 'service map').detail, /2 services \(2 of your own\)/);
});

test('a broken config is a problem that names its key', () => {
  const broken = structuredClone(FILLED);
  broken.envs.qa.os.auth = 'basic';
  assert.match(state(checkLocal({ config: broken, ...BASE }), 'config.local.json').detail, /auth must be one of/);
  assert.equal(state(checkLocal({ config: {}, ...BASE }), 'config.local.json').state, 'problem');
});

test('a service with no actor is to do; an actor that does not exist is a problem', () => {
  const hops = { billing: 'billing-service' };
  assert.match(state(checkLocal({ config: FILLED, hops, actors: null, ...BASE }), 'service map').detail, /no actor .* for: billing/);
  const wrong = state(checkLocal({ config: FILLED, hops, actors: { of: { billing: 'bank' } }, ...BASE }), 'service map');
  assert.equal(wrong.state, 'problem');
  assert.match(wrong.detail, /billing→bank/);
  assert.equal(state(checkLocal({ config: FILLED, hops: { 'Billing-Service': 'x' }, actors: null, ...BASE }), 'service map').state, 'problem');
});

test('an actor the local file adds is a real actor', () => {
  const hops = { freight_line: 'Freight line' };
  const actors = { actors: { carrier: 'Carrier' }, of: { freight_line: 'carrier' } };
  assert.equal(state(checkLocal({ config: FILLED, hops, actors, ...BASE }), 'service map').state, 'ok');
});

test('a playbook drafted from code stays to do until a real run confirms it', () => {
  const playbooks = [{ name: 'card.md', text: 'ok' }, { name: 'refund.md', text: '> UNVERIFIED: drafted from code' }];
  const row = state(checkLocal({ config: FILLED, playbooks, ...BASE }), 'playbooks');
  assert.equal(row.state, 'todo');
  assert.match(row.detail, /2 written, 1 still UNVERIFIED: refund\.md/);
});

test('a catalog that does not load is a problem', () =>
  assert.equal(state(checkLocal({ config: FILLED, catalog: { error: 'catalog: entry 1 …' }, ...BASE }), 'catalog.yaml').state, 'problem'));

test('the CLI prints one line per item and exits 0', () => {
  const cli = fileURLToPath(new URL('../bin/check-local.mjs', import.meta.url));
  const result = spawnSync('node', [cli], { encoding: 'utf8', env: { ...process.env, INVESTIGATE_CONFIG: configFile() } });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^(ok|todo|problem)\s+config\.local\.json/m);
  assert.match(result.stdout, /^(ok|todo)\s+service map/m);
});
