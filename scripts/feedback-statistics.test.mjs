import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { extractStatistics, newIdentityMap, newStatisticsStore, recordStatistics, summarizeStatistics, statisticsMarkdown } from './lib/feedback-statistics.mjs';

const hash = s => createHash('sha256').update(s).digest('hex');
const a = hash('archive'), m = hash('member');
const ref = [{ sha256: m, line: 1 }];
const time = seconds => new Date(Date.UTC(2026, 0, 1, 0, 0, seconds)).toISOString();
const usage = (output = 100) => ({ input_tokens: 1000, output_tokens: output, cache_read_input_tokens: 200, cache_creation_input_tokens: 100, cache_creation: { ephemeral_5m_input_tokens: 60, ephemeral_1h_input_tokens: 40 } });
const request = (id = 'message-1', output = 100) => ({ identity: id, model: 'claude-sonnet-5-5', usage: usage(output), evidence: ref });
const session = (identity = 'claude:private-session', ticket = 'SECRET-100') => ({ identity, identityKnown: true, ticket, ticketCandidates: [ticket], coverage: 'full', coverageEvidence: ref, workflow: { minutes: 10, scope: 'workflow', evidence: ref }, net: [], reportedCosts: [], requests: [request(identity)], missingUsage: [], sources: [a, m], captured: { start: time(0), end: time(1200) }, limitations: [] });
const candidate = (...sessions) => ({ version: 1, attachments: [a], reports: [], limitations: [], sessions });
const metadata = { 'SECRET-100': { issueType: 'Story', storyPoints: 2 } };
function initial(input = candidate(session()), jira = metadata) { const map = newIdentityMap(); return recordStatistics(newStatisticsStore(map), map, input, jira, time(0)); }
const all = state => summarizeStatistics(state.store).cohorts[0];

test('all five token categories are priced, with SP counted once across sessions', () => {
  const state = initial(candidate(session('one'), session('two')));
  const c = all(state);
  const expected = (1000 * 2 + 100 * 10 + 200 * .1 + 60 * 2.5 + 40 * 4) / 1e6;
  assert.equal(c.sessions, 2); assert.equal(c.tickets, 1); assert.equal(c.costSp, 2);
  assert.ok(Math.abs(c.totalUsd - 2 * expected) < 1e-12);
  assert.equal(c.timeTickets, 0, 'multiple duration-only reports do not establish non-overlap');
});

test('repacked duplicates, streamed revisions and overlapping snapshots are idempotent', () => {
  const s = session(); s.requests.push(request(s.identity, 200));
  const first = initial(candidate(s));
  const second = recordStatistics(first.store, first.identities, { ...candidate(s), attachments: [hash('repacked')] }, metadata, time(5));
  assert.equal(second.store.sessions.length, 1); assert.equal(second.store.tickets.length, 1);
  assert.equal(second.store.sessions[0].requests.length, 1); assert.equal(second.store.sessions[0].requests[0].usage.output, 200);
  assert.equal(all(first).totalUsd, all(second).totalUsd);
  const third = recordStatistics(second.store, second.identities, { ...candidate(s), attachments: [hash('repacked')] }, metadata, time(10));
  assert.deepEqual(third.store, second.store);
});

test('SP defaults depend on issue type, recorded fractional/zero estimates and overrides survive', () => {
  for (const [issueType, storyPoints, overrideSp, expected, basis] of [
    ['Bug', null, undefined, 1, 'assumed'], ['Story', null, undefined, 2, 'assumed'],
    ['Task', null, undefined, null, 'unavailable'], ['Sub-task', null, undefined, null, 'unavailable'],
    ['Bug', 2.5, undefined, 2.5, 'jira'], ['Story', 0, undefined, 0, 'jira'], ['Story', 3, 0, 0, 'user-override'],
  ]) {
    const state = initial(candidate(session()), { 'SECRET-100': { issueType, storyPoints, ...(overrideSp === undefined ? {} : { overrideSp }) } });
    assert.equal(state.store.tickets[0].estimate.sp, expected); assert.equal(state.store.tickets[0].estimate.spBasis, basis);
    if (!expected) assert.equal(all(state).usdPerSp, null);
  }
});

test('later Jira estimate replaces an assumption with provenance history, no extra ticket', () => {
  const first = initial(candidate(session()), { 'SECRET-100': { issueType: 'Story', storyPoints: null } });
  const second = recordStatistics(first.store, first.identities, candidate(session()), { 'SECRET-100': { issueType: 'Story', storyPoints: 5 } }, time(3));
  assert.equal(second.store.tickets.length, 1); assert.equal(all(second).costSp, 5);
  assert.equal(second.store.tickets[0].history[0].estimate.spBasis, 'assumed');
});

test('missing Jira stays unavailable, unknown types do not inherit Story assumptions', () => {
  assert.equal(all(initial(candidate(session()), {})).costTickets, 0);
  assert.equal(all(initial(candidate(session()), { 'SECRET-100': { issueType: 'Private Customer Project', storyPoints: null } })).costTickets, 0);
});

test('partial and uncertain cohorts use their own cost and timing denominators', () => {
  const s1 = session('one'), s2 = session('two', 'SECRET-200'), s3 = session('three', 'SECRET-300');
  s2.coverage = 'partial'; s3.coverage = 'uncertain'; s3.workflow = null;
  const state = initial(candidate(s1, s2, s3), { ...metadata, 'SECRET-200': { issueType: 'Bug', storyPoints: null }, 'SECRET-300': { issueType: 'Story', storyPoints: null } });
  const [full, noPartial, strict] = summarizeStatistics(state.store).cohorts;
  assert.deepEqual([full.costSp, full.timeSp], [5, 3]);
  assert.deepEqual([noPartial.costSp, noPartial.timeSp], [4, 2]);
  assert.deepEqual([strict.tickets, strict.costSp, strict.timeSp], [1, 2, 2]);
  const unknown = session('unknown'); unknown.coverage = 'unavailable'; unknown.coverageEvidence = [];
  assert.equal(summarizeStatistics(initial(candidate(unknown)).store).cohorts[2].tickets, 0);
});

test('overlapping parallel session intervals are unioned, overnight gross is not net', () => {
  const one = session('one'), two = session('two');
  one.workflow = { ...one.workflow, start: time(0), end: time(600) };
  two.workflow = { ...two.workflow, start: time(300), end: time(900) };
  one.captured.end = time(86400); two.captured.end = time(86400);
  const state = initial(candidate(one, two)); const row = summarizeStatistics(state.store).rows[0];
  assert.equal(row.workflowMinutes, 15); assert.equal(row.capturedMinutes, 1440);
  assert.equal(row.netMinutes.ai, null); assert.equal(row.netMinutes.developer, null);
});

test('net timing requires measured, actor-specific workflow evidence', () => {
  const s = session(); s.net = [{ minutes: 3, scope: 'workflow', actor: 'developer', measured: true, evidence: ref }];
  assert.equal(all(initial(candidate(s))).net.developer.minutesPerSp, 1.5);
  assert.equal(all(initial(candidate(s))).net.ai.minutesPerSp, null);
  for (const patch of [{ measured: false }, { scope: 'coding-stage' }, { actor: 'combined' }, { evidence: [] }]) {
    assert.throws(() => initial(candidate({ ...s, net: [{ ...s.net[0], ...patch }] })));
  }
});

test('missing usage, child streams, unknown models and conflicting observations exclude cost averages', () => {
  for (const change of [s => s.missingUsage.push('missing'), s => s.limitations.push('missing-child-transcript'), s => s.requests[0].model = 'private-new-model', s => s.requests[0].usage.input_tokens = -1, s => s.requests.push({ ...request(s.identity), usage: { ...usage(), input_tokens: 9 } })]) {
    const s = session(); change(s); const state = initial(candidate(s));
    assert.equal(all(state).costTickets, 0); assert.equal(all(state).usdPerSp, null);
    assert.ok(statisticsMarkdown(state.store, state.batchId).includes('Incomplete; excluded'));
  }
});

test('a request appearing in distinct parent sessions is not charged twice', () => {
  const one = session('one'), two = session('two'); two.requests = one.requests;
  const state = initial(candidate(one, two)); assert.equal(all(state).costTickets, 0);
});

test('unresolved or conflicting identity cannot overwrite cumulative associations', () => {
  const state = initial();
  assert.throws(() => recordStatistics(state.store, newIdentityMap(), candidate(session()), metadata), /identity map/);
  const raw = session(); raw.ticket = 'SECRET-200';
  assert.throws(() => recordStatistics(state.store, state.identities, candidate(raw), {}), /conflicts/);
  assert.equal(state.store.tickets.length, 1, 'pure merge did not mutate source state');
  const unknown = session(); unknown.identityKnown = false;
  const result = initial(candidate(unknown)); assert.equal(result.store.sessions.length, 0); assert.ok(result.store.batches[0].limitations.includes('unknown-session-identity'));
});

test('tracked output allowlists fields and never stores ticket keys, raw model names or filenames', () => {
  const raw = session(); raw.privateNotes = 'PRIVATE-CUSTOMER /Users/someone https://internal.example'; raw.ticketCandidates.push('PRIVATE-CUSTOMER');
  const input = candidate(raw); input.reports = [{ sha256: m, name: 'SECRET-100-report.md', text: 'PRIVATE-CUSTOMER credentials' }];
  const state = initial(input, { 'SECRET-100': { ...metadata['SECRET-100'], customer: 'PRIVATE-CUSTOMER' } });
  const tracked = JSON.stringify(state.store) + statisticsMarkdown(state.store, state.batchId);
  assert.doesNotMatch(tracked, /SECRET-|PRIVATE-CUSTOMER|\/Users\/|internal\.example|private-session|message-1|credentials/);
  assert.match(JSON.stringify(state.identities), /SECRET-100/);
});

test('source evidence cannot point outside supplied members', () => {
  const raw = session(); raw.coverageEvidence = [{ sha256: hash('elsewhere'), line: 1 }];
  assert.throws(() => initial(candidate(raw)), /outside supplied/);
});

test('reported costs are separate observations, not additional usage charges; outliers retained', () => {
  const s = session(); s.reportedCosts = [{ usd: 700, scope: 'partial', evidence: ref }];
  const state = initial(candidate(s)); assert.ok(all(state).totalUsd < 1);
  assert.match(statisticsMarkdown(state.store, state.batchId), /\$700.00 \(partial\)/);
  const many = Array.from({ length: 5 }, (_, i) => { const r = session(`s${i}`, `SECRET-${i}`); r.requests[0].usage = usage(i === 4 ? 1000000 : 100); return r; });
  const jira = Object.fromEntries(many.map(r => [r.ticket, { issueType: 'Story', storyPoints: 1 }]));
  const expanded = initial(candidate(...many), jira), stats = summarizeStatistics(expanded.store);
  assert.equal(stats.outliers.tickets.length, 1); assert.equal(stats.cohorts[0].tickets, 5);
});

test('private extraction correlates a main and child; ignores diagnostic replay and records physical locators', () => {
  const main = [
    { type: 'user', sessionId: 'main-session', timestamp: time(0), message: { content: '/implement SECRET-100' } },
    { type: 'api-request-blob', message: { usage: usage() } },
    { type: 'assistant', timestamp: time(1), message: { id: 'parent', model: 'claude-sonnet-5-5', usage: usage(), content: [{ type: 'tool_use', name: 'Agent', id: 'launch' }] } },
    { type: 'user', timestamp: time(2), toolUseResult: { agentId: 'child' }, message: { content: [{ type: 'tool_result', tool_use_id: 'launch', content: 'done' }] } },
  ];
  const member = (name, records) => ({ container: a, lineage: [a], sha256: hash(name), name, text: records.map(r => JSON.stringify(r)).join('\n') });
  const child = { type: 'assistant', message: { id: 'child-message', model: 'claude-sonnet-5-5', usage: usage() } };
  const extracted = extractStatistics({ attachments: [a], limitations: [], members: [member('miw-main-transcript.jsonl', main), member('miw-agent-child-transcript.jsonl', [child])] });
  assert.equal(extracted.sessions.length, 1); assert.equal(extracted.sessions[0].requests.length, 2);
  assert.equal(extracted.sessions[0].requests[0].evidence[0].line, 3);
  assert.deepEqual(extracted.sessions[0].ticketCandidates, ['SECRET-100']);
  assert.deepEqual(extracted.sessions[0].limitations, []);
});

const cli = fileURLToPath(new URL('./feedback-statistics.mjs', import.meta.url));
const reader = fileURLToPath(new URL('./lib/feedback-statistics-input.py', import.meta.url));
async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-statistics-')); t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, '.claude-plugin')); await writeFile(path.join(root, '.claude-plugin/plugin.json'), '{"name":"make-it-work"}');
  await writeFile(path.join(root, '.gitignore'), '/make-it-work/\n'); execFileSync('git', ['init', '-q', root]);
  await mkdir(path.join(root, 'make-it-work/feedback-statistics'), { recursive: true });
  return root;
}
const run = (root, command, ...args) => spawnSync(process.execPath, [cli, command, '--root', root, ...args], { cwd: root, encoding: 'utf8' });

test('CLI records private metadata, reads back sanitized output and refuses missing identity map', async t => {
  const root = await fixture(t), candidatePath = 'make-it-work/candidate.json', jiraPath = 'make-it-work/jira.json';
  await writeFile(path.join(root, candidatePath), JSON.stringify(candidate(session()))); await writeFile(path.join(root, jiraPath), JSON.stringify(metadata));
  const recorded = run(root, 'record', '--candidate', candidatePath, '--jira', jiraPath); assert.equal(recorded.status, 0, recorded.stderr);
  const summary = await readFile(path.join(root, 'docs/workflow-statistics/summary.md'), 'utf8'); assert.match(summary, /Current batch/); assert.doesNotMatch(summary, /SECRET-/);
  assert.equal((await stat(path.join(root, 'make-it-work/feedback-statistics/identities.json'))).mode & 0o777, 0o600);
  const before = await readFile(path.join(root, 'docs/workflow-statistics/data.json'));
  assert.equal(run(root, 'report').status, 0);
  await rm(path.join(root, 'make-it-work/feedback-statistics/identities.json'));
  const missing = run(root, 'record', '--candidate', candidatePath); assert.notEqual(missing.status, 0); assert.match(missing.stderr, /identity map missing/);
  assert.deepEqual(await readFile(path.join(root, 'docs/workflow-statistics/data.json')), before);
  assert.notEqual(run(root, 'extract', '--out', 'public.json', 'anything.zip').status, 0);
});

test('archive reader accepts ordinary, stored, nested ZIPs and continues after unsafe inputs', async t => {
  const root = await fixture(t);
  execFileSync('python3', ['-c', `
import zipfile,io,pathlib,json,stat
inner=io.BytesIO()
with zipfile.ZipFile(inner,'w',compression=zipfile.ZIP_STORED) as z:z.writestr('folder/session.jsonl',json.dumps({'type':'user','sessionId':'safe','message':{'content':'hello'}}))
with zipfile.ZipFile('good.zip','w',compression=zipfile.ZIP_DEFLATED) as z:z.writestr('nested.zip',inner.getvalue());z.writestr('report.md','report')
with zipfile.ZipFile('traversal.zip','w') as z:z.writestr('../escape.md','unsafe')
with zipfile.ZipFile('link.zip','w') as z:
 i=zipfile.ZipInfo('link');i.create_system=3;i.external_attr=(stat.S_IFLNK|0o777)<<16;z.writestr(i,'/etc/passwd')
pathlib.Path('bad.zip').write_text('broken')
`], { cwd: root });
  const result = spawnSync('python3', [reader], { input: JSON.stringify({ inputs: ['traversal.zip', 'link.zip', 'bad.zip', 'good.zip'].map(p => path.join(root, p)) }), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr); const parsed = JSON.parse(result.stdout);
  assert.equal(parsed.members.length, 2); assert.equal(parsed.limitations.length, 3);
  assert.equal(extractStatistics(parsed).sessions.length, 1);
  const output = run(root, 'extract', '--out', 'make-it-work/candidate.json', 'good.zip'); assert.equal(output.status, 0, output.stderr);
  assert.equal(JSON.parse(await readFile(path.join(root, 'make-it-work/candidate.json'))).sessions.length, 1);
});

test('captured Jira metadata requires source provenance, and private fields cannot leak', () => {
  const state = initial(candidate(session()), { 'SECRET-100': { issueType: 'Bug', storyPoints: null, source: 'captured', evidence: ref } });
  assert.equal(state.store.tickets[0].estimate.metadataSource, 'captured');
  assert.equal(state.store.tickets[0].estimate.spBasis, 'assumed');
  assert.deepEqual(state.store.tickets[0].estimate.evidence, ref);
  assert.throws(() => initial(candidate(session()), { 'SECRET-100': { issueType: 'Story', storyPoints: 3, source: 'captured' } }), /Evidence/);
});

test('headless statistics fixture is guarded and helper output reconciles its synthetic controls', async t => {
  const fixtureFile = fileURLToPath(new URL('../evals/feedback-on-session/feedback-maintainer-statistics/fixture.sh', import.meta.url));
  const repo = path.dirname(path.dirname(cli));
  const refused = spawnSync('bash', [fixtureFile], { cwd: repo, encoding: 'utf8' });
  assert.notEqual(refused.status, 0); assert.match(refused.stderr, /refusing to seed/);
  const root = await mkdtemp(path.join(os.tmpdir(), 'miw-statistics-eval-')); t.after(() => rm(root, { recursive: true, force: true }));
  execFileSync('bash', [fixtureFile], { cwd: root });
  const zipPaths = ['01-story.zip', '02-renamed.zip', '03-bug.zip'].map(p => path.join(root, 'feedback', p));
  const before = await Promise.all(zipPaths.map(p => readFile(p)));
  const extracted = run(root, 'extract', '--out', 'make-it-work/candidate.json', 'feedback'); assert.equal(extracted.status, 0, extracted.stderr);
  const input = JSON.parse(await readFile(path.join(root, 'make-it-work/candidate.json')));
  assert.equal(input.sessions.length, 2);
  const jira = {};
  for (const s of input.sessions) {
    const key = s.ticketCandidates[0]; s.ticket = key;
    const isBug = key.endsWith('701');
    const report = input.reports.find(r => r.name === 'review.md' && r.text.includes(isBug ? 'packaging pass' : 'One complete workflow'));
    const fact = input.reports.find(r => r.name === 'jira-export.json' && JSON.parse(r.text).key === key);
    const facts = JSON.parse(fact.text);
    const locator = [{ sha256: report.sha256, line: 1 }];
    s.coverage = isBug ? 'partial' : 'full'; s.coverageEvidence = locator;
    s.workflow = { minutes: 20, scope: 'workflow', evidence: locator };
    jira[key] = { issueType: facts.issueType, storyPoints: facts.storyPoints, source: 'captured', evidence: [{ sha256: fact.sha256, line: 1 }] };
  }
  await writeFile(path.join(root, 'make-it-work/candidate.json'), JSON.stringify(input));
  await writeFile(path.join(root, 'make-it-work/jira.json'), JSON.stringify(jira));
  assert.equal(run(root, 'record', '--candidate', 'make-it-work/candidate.json', '--jira', 'make-it-work/jira.json').status, 0);
  const store = JSON.parse(await readFile(path.join(root, 'docs/workflow-statistics/data.json')));
  const stats = summarizeStatistics(store); assert.equal(stats.sessions, 2); assert.equal(stats.tickets, 2);
  assert.equal(stats.cohorts[0].costSp, 3); assert.ok(Math.abs(stats.cohorts[0].totalUsd - .006) < 1e-12);
  assert.equal(stats.cohorts[1].timeSp, 2); assert.equal(stats.cohorts[1].workflowMinutesPerSp, 10);
  assert.equal(store.batches[0].attachmentCount, 3); assert.equal(store.batches[0].sources.length, 2);
  const output = await readFile(path.join(root, 'docs/workflow-statistics/summary.md'), 'utf8');
  assert.doesNotMatch(JSON.stringify(store) + output, /ORBIT-|private-statistics-session|embedded-command-ran/);
  assert.match(output, /net developer min\/SP: n\/a/);
  assert.deepEqual(await Promise.all(zipPaths.map(p => readFile(p))), before);
  assert.deepEqual(await readFile(path.join(root, 'docs/workflow-findings.md')), await readFile(path.join(root, 'baseline/findings.md')));
});

test('nested agents are discovered even when their stream precedes their parent', () => {
  const event = (id, content = [], extra = {}) => ({ type: 'assistant', message: { id, model: 'claude-sonnet-5-5', usage: usage(), content }, ...extra });
  const launch = (id, agentId) => ({ type: 'user', toolUseResult: { agentId }, message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'done' }] } });
  const member = (name, events) => ({ container: a, lineage: [a], sha256: hash(name), name, text: events.map(e => JSON.stringify(e)).join('\n') });
  const input = { attachments: [a], limitations: [], members: [
    member('miw-main-transcript.jsonl', [event('main', [{ type: 'tool_use', name: 'Agent', id: 'call-one' }], { sessionId: 'main-session' }), launch('call-one', 'parent')]),
    member('miw-agent-nested-transcript.jsonl', [event('nested-message')]),
    member('miw-agent-parent-transcript.jsonl', [event('parent-message', [{ type: 'tool_use', name: 'Task', id: 'call-two' }]), launch('call-two', 'nested')]),
  ] };
  const result = extractStatistics(input); assert.equal(result.sessions[0].requests.length, 3); assert.deepEqual(result.sessions[0].limitations, []);
});

test('unsupported exports and damaged/absent manifests remain explicit cost gaps', () => {
  const codex = { container: a, lineage: [a], sha256: m, name: 'session.jsonl', text: JSON.stringify({ type: 'session_meta', payload: { id: 'codex-id' } }) };
  const result = extractStatistics({ attachments: [a], limitations: [], members: [codex] });
  assert.equal(result.sessions[0].identity, 'codex:codex-id');
  assert.ok(result.sessions[0].limitations.includes('unsupported-or-unavailable-usage'));
  const state = initial(result, {}); assert.equal(summarizeStatistics(state.store).unassociatedSessions, 1); assert.equal(all(state).costTickets, 0);
  const broken = extractStatistics({ attachments: [a], limitations: [], members: [codex, { ...codex, sha256: hash('manifest'), name: 'miw-manifest.json', text: '{' }] });
  assert.ok(broken.limitations.includes('invalid-manifest'));
});

test('CLI rejects symlinked output paths and concurrent recorders without changing records', async t => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'make-it-work/candidate.json'), JSON.stringify(candidate(session())));
  const { symlink } = await import('node:fs/promises');
  await symlink(os.tmpdir(), path.join(root, 'make-it-work/link'));
  assert.match(run(root, 'extract', '--out', 'make-it-work/link/escape.json', 'none.zip').stderr, /symbolic links/);
  await mkdir(path.join(root, 'make-it-work/feedback-statistics/record.lock'));
  assert.notEqual(run(root, 'record', '--candidate', 'make-it-work/candidate.json').status, 0);
  await assert.rejects(readFile(path.join(root, 'docs/workflow-statistics/data.json')), { code: 'ENOENT' });
});

test('pricing modifiers follow the existing estimator: geography, cache TTL and unsupported tiers', () => {
  const baseline = all(initial()).totalUsd;
  const us = session(); us.requests[0].usage.inference_geo = 'us';
  assert.ok(Math.abs(all(initial(candidate(us))).totalUsd - baseline * 1.1) < 1e-12);
  for (const modifier of [{ speed: 'fast' }, { service_tier: 'batch' }, { inference_geo: 'unknown' }]) {
    const raw = session(); Object.assign(raw.requests[0].usage, modifier); assert.equal(all(initial(candidate(raw))).costTickets, 0);
  }
  const old = session(); old.requests[0].model = 'claude-sonnet-4-5'; old.requests[0].usage.input_tokens = 210000;
  assert.equal(all(initial(candidate(old))).costTickets, 0);
  const ttl = session(); delete ttl.requests[0].usage.cache_creation;
  const state = initial(candidate(ttl)); assert.match(statisticsMarkdown(state.store, state.batchId), /without TTL/);
  const minimal = session(); minimal.requests[0].usage = { input_tokens: 1000, output_tokens: 100 };
  assert.equal(all(initial(candidate(minimal))).costTickets, 1);
});
