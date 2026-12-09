import { createHash, createHmac, randomUUID } from 'node:crypto';
import { BUNDLED_PRICING, modelKey, PRICING_URL } from './cost-pricing.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const unique = values => [...new Set(values)].sort();
const finite = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const count = n => Number.isSafeInteger(n) && n >= 0;
const coverageValues = ['full', 'partial', 'uncertain', 'unavailable'];
const types = ['Bug', 'Story', 'Task', 'Sub-task', 'Epic'];
const iso = value => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : null;
const blocks = e => Array.isArray(e.message?.content) ? e.message.content : [];
const texts = e => typeof e.message?.content === 'string' ? e.message.content : blocks(e).filter(b => b.type === 'text').map(b => b.text).join('\n');
const source = (member, line) => ({ sha256: member.sha256, line });
const evidence = rows => {
  if (!Array.isArray(rows) || !rows.length || !rows.every(r => /^[a-f0-9]{64}$/.test(r.sha256) && Number.isSafeInteger(r.line) && r.line > 0)) throw new Error('Evidence requires member SHA-256 and positive physical line numbers.');
  return rows.map(r => ({ sha256: r.sha256, line: r.line }));
};

/** Private extraction candidate: text and external identifiers must never be tracked. */
export function extractStatistics(input) {
  const limitations = new Set(input.limitations), streams = [], manifests = new Map();
  for (const member of input.members) {
    if (member.name.endsWith('miw-manifest.json')) {
      try {
        const m = JSON.parse(member.text);
        for (const e of m.entries ?? []) {
          const captured = input.members.find(x => x.container === member.container && x.name === e.name);
          if (e.status === 'captured' && (!captured || captured.sha256 !== e.sha256)) limitations.add('manifest-mismatch-or-missing-member');
          manifests.set(`${member.container}:${e.name}`, { role: e.role, agentId: e.agentId });
        }
      } catch { limitations.add('invalid-manifest'); }
    }
  }
  for (const member of input.members.filter(m => m.name.toLowerCase().endsWith('.jsonl'))) {
    const events = [];
    member.text.split('\n').forEach((line, index) => {
      if (!line.trim()) return;
      try { events.push({ event: JSON.parse(line), locator: source(member, index + 1) }); }
      catch { limitations.add('malformed-jsonl'); }
    });
    const hint = manifests.get(`${member.container}:${member.name}`);
    const agent = hint?.agentId ?? /(?:^|\/)(?:miw-)?agent-([^/]+?)(?:-transcript)?\.jsonl$/i.exec(member.name)?.[1];
    const role = hint?.role ?? (agent || member.name.includes('/subagents/') ? 'agent' : 'main');
    streams.push({ member, events, role, agent });
  }
  const sessions = new Map(), mainOwners = new Map();
  for (const stream of streams.filter(s => s.role === 'main')) {
    const ids = unique(stream.events.flatMap(({ event: e }) => e.type === 'session_meta' && e.payload?.id ? [`codex:${e.payload.id}`] : typeof e.sessionId === 'string' && !e.agentId ? [`claude:${e.sessionId}`] : []));
    const identity = ids.length === 1 ? ids[0] : `unknown:${stream.member.sha256}`;
    const session = sessions.get(identity) ?? { identity, identityKnown: ids.length === 1, ticket: null, ticketCandidates: [], coverage: 'unavailable', coverageEvidence: [], workflow: null, net: [], reportedCosts: [], requests: [], missingUsage: [], sources: [], captured: null, limitations: [], launches: [] };
    sessions.set(identity, session); mainOwners.set(stream, session);
    const calls = new Set(stream.events.flatMap(({ event: e }) => blocks(e).filter(b => b.type === 'tool_use' && ['Agent', 'Task'].includes(b.name)).map(b => b.id)));
    for (const { event: e } of stream.events) {
      if (e.type === 'user' && typeof e.toolUseResult?.agentId === 'string' && blocks(e).some(b => b.type === 'tool_result' && calls.has(b.tool_use_id) && !b.is_error)) session.launches.push(e.toolUseResult.agentId);
      if (e.type === 'user' && !e.isMeta && !e.isSynthetic) session.ticketCandidates.push(...[...texts(e).matchAll(/\b[A-Z][A-Z0-9_]+-\d+\b/g)].map(m => m[0]));
    }
  }
  const process = (stream, session, main) => {
    session.sources.push(stream.member.sha256, ...stream.member.lineage);
    const times = session.captured ? [session.captured.start, session.captured.end] : [];
    const calls = new Set(stream.events.flatMap(({ event: e }) => blocks(e).filter(b => b.type === 'tool_use' && ['Agent', 'Task'].includes(b.name)).map(b => b.id)));
    for (const { event: e, locator } of stream.events) {
      if (e.isMeta || e.isSynthetic || (main && (e.isSidechain || e.parent_tool_use_id || e.parentToolUseId))) continue;
      if (e.type === 'user' && typeof e.toolUseResult?.agentId === 'string' && blocks(e).some(b => b.type === 'tool_result' && calls.has(b.tool_use_id) && !b.is_error)) session.launches.push(e.toolUseResult.agentId);
      if (main && ['user', 'assistant'].includes(e.type) && iso(e.timestamp)) times.push(iso(e.timestamp));
      if (e.type !== 'assistant') continue;
      const m = e.message;
      if (!m?.usage || !m.id) { session.missingUsage.push(m?.id ?? `line:${locator.sha256}:${locator.line}`); continue; }
      if (m.model === '<synthetic>') continue;
      session.requests.push({ identity: m.id, model: m.model, usage: m.usage, evidence: [locator] });
    }
    times.sort();
    if (times.length) session.captured = { start: times[0], end: times.at(-1) };
  };
  for (const [stream, owner] of mainOwners) process(stream, owner, true);
  const pending = new Set(streams.filter(s => s.role === 'agent'));
  let advanced = true;
  while (pending.size && advanced) {
    advanced = false;
    for (const stream of pending) {
      let owners = [...new Set([...mainOwners].filter(([main, s]) => s.launches.includes(stream.agent) && main.member.container === stream.member.container).map(([, s]) => s))];
      if (!owners.length) owners = [...new Set([...mainOwners].filter(([main]) => stream.member.name.startsWith(main.member.name.replace(/\.jsonl$/i, '') + '/')).map(([, s]) => s))];
      if (owners.length === 1) { process(stream, owners[0], false); pending.delete(stream); advanced = true; }
    }
  }
  if (pending.size) limitations.add('unattributed-child-stream');
  for (const session of sessions.values()) {
    for (const id of unique(session.launches)) if (!streams.some(s => s.role === 'agent' && s.agent === id && [...mainOwners].some(([m, o]) => o === session && m.member.container === s.member.container))) session.limitations.push('missing-child-transcript');
    session.ticketCandidates = unique(session.ticketCandidates); session.sources = unique(session.sources);
    session.missingUsage = unique(session.missingUsage).filter(id => !session.requests.some(r => r.identity === id));
    if (!session.identityKnown) session.limitations.push('unknown-session-identity');
    if (!session.requests.length) session.limitations.push('unsupported-or-unavailable-usage');
    session.limitations.push(...[...limitations].filter(x => ['malformed-jsonl', 'manifest-mismatch-or-missing-member', 'invalid-manifest', 'unattributed-child-stream'].includes(x)));
    delete session.launches;
  }
  return { version: 1, attachments: input.attachments, limitations: unique(limitations), sessions: [...sessions.values()], reports: input.members.filter(m => !m.name.endsWith('.jsonl')).map(m => ({ sha256: m.sha256, name: m.name, text: m.text })) };
}

export function newIdentityMap() { return { version: 1, storeId: randomUUID(), secret: randomUUID(), tickets: {}, sessions: {} }; }
export function newStatisticsStore(map) { return { version: 1, storeId: map.storeId, pricing: {}, tickets: [], sessions: [], batches: [] }; }
const fingerprint = (map, kind, value) => createHmac('sha256', map.secret).update(`${kind}:${value}`).digest('hex');
const anonymous = (map, kind, value) => map[kind][value] ??= randomUUID();
function normalizeUsage(u, model) {
  if (!u || !count(u.input_tokens) || !count(u.output_tokens) || !count(u.cache_read_input_tokens ?? 0) || !count(u.cache_creation_input_tokens ?? 0)) return null;
  if (u.speed && u.speed !== 'standard' || u.service_tier && !['standard', 'default'].includes(u.service_tier)) return null;
  if (u.inference_geo && !['us', 'global'].includes(u.inference_geo)) return null;
  const write = u.cache_creation_input_tokens ?? 0, read = u.cache_read_input_tokens ?? 0;
  if (u.input_tokens + write + read > 200000 && /claude-sonnet-4(?:-5)?$/.test(model)) return null;
  const writes = u.cache_creation;
  const write1h = writes?.ephemeral_1h_input_tokens ?? 0;
  const write5m = writes?.ephemeral_5m_input_tokens ?? (writes ? 0 : write);
  if (![write1h, write5m].every(count) || write1h + write5m !== write) return null;
  return { input: u.input_tokens, output: u.output_tokens, read, write1h, write5m,
    multiplier: u.inference_geo === 'us' ? 1.1 : 1, cacheTtlAssumed: write > 0 && !writes };
}

function measuredTime(raw, allowedSources, net = false) {
  if (raw === null || raw === undefined) return null;
  const refs = evidence(raw.evidence);
  if (!refs.every(r => allowedSources.has(r.sha256))) throw new Error('Timing evidence is outside supplied sources.');
  if (!finite(raw.minutes) || raw.scope !== 'workflow') throw new Error('Timing requires nonnegative minutes and workflow scope.');
  if (net && (raw.measured !== true || !['ai', 'developer'].includes(raw.actor))) throw new Error('Net timing requires explicit measurement and actor.');
  const start = iso(raw.start), end = iso(raw.end);
  if ((raw.start || raw.end) && (!start || !end || end < start || Math.abs((Date.parse(end) - Date.parse(start)) / 60000 - raw.minutes) > 1)) throw new Error('Timing endpoints do not reconcile.');
  return { minutes: raw.minutes, scope: 'workflow', ...(start ? { start, end } : {}), ...(net ? { actor: raw.actor, measured: true } : {}), evidence: refs };
}

/** Pure merge. Both arguments are copied; errors cannot partially update callers. */
export function recordStatistics(previous, identities, candidate, jira = {}, now = new Date().toISOString()) {
  if (candidate.version !== 1 || previous.version !== 1 || identities?.version !== 1 || typeof identities.secret !== 'string' || !identities.tickets || !identities.sessions || previous.storeId !== identities.storeId) throw new Error('Statistics identity map missing or incompatible; restore it before cumulative recording.');
  const store = structuredClone(previous), map = structuredClone(identities);
  const pricing = { source: PRICING_URL, verifiedAt: BUNDLED_PRICING.verifiedAt, origin: 'bundled', models: BUNDLED_PRICING.models };
  const pricingId = hash(JSON.stringify(pricing)); store.pricing[pricingId] = pricing;
  const allowedSources = new Set(candidate.sessions.flatMap(s => s.sources).concat(candidate.reports?.map(r => r.sha256) ?? [], candidate.attachments));
  if (![...allowedSources].every(s => /^[a-f0-9]{64}$/.test(s))) throw new Error('Source fingerprint invalid.');
  const batchIds = [], unresolved = [];
  for (const raw of candidate.sessions) {
    if (!raw.identityKnown || !raw.identity || raw.identity.startsWith('unknown:')) { unresolved.push('unknown-session-identity'); continue; }
    const id = anonymous(map, 'sessions', raw.identity);
    const session = store.sessions.find(s => s.id === id) ?? { id, ticketId: null, requests: [], missingUsage: [], sources: [], limitations: [], history: [] };
    if (!store.sessions.includes(session)) store.sessions.push(session);
    if (!coverageValues.includes(raw.coverage)) throw new Error('Invalid workflow coverage.');
    let refs = [];
    if (raw.coverage !== 'unavailable') {
      refs = evidence(raw.coverageEvidence);
      if (!refs.every(r => allowedSources.has(r.sha256))) throw new Error('Coverage evidence is outside supplied sources.');
    }
    let ticketId = null;
    if (raw.ticket) {
      if (!/^[A-Z][A-Z0-9_]+-\d+$/.test(raw.ticket)) throw new Error('Invalid private ticket association.');
      ticketId = anonymous(map, 'tickets', raw.ticket);
      let ticket = store.tickets.find(t => t.id === ticketId);
      if (!ticket) { ticket = { id: ticketId, history: [] }; store.tickets.push(ticket); }
      const metadata = jira[raw.ticket];
      if (metadata) {
        const issueType = types.includes(metadata.issueType) ? metadata.issueType : 'Other';
        const recordedSp = metadata.storyPoints === null || metadata.storyPoints === undefined ? null : metadata.storyPoints;
        if (recordedSp !== null && !finite(recordedSp)) throw new Error('Invalid Jira estimate.');
        const assumed = recordedSp === null ? ({ Bug: 1, Story: 2 }[issueType] ?? null) : null;
        const override = metadata.overrideSp;
        if (override !== undefined && !finite(override)) throw new Error('Invalid SP override.');
        const metadataSource = metadata.source ?? 'jira';
        if (!['jira', 'captured', 'user'].includes(metadataSource)) throw new Error('Invalid estimate source.');
        const metadataEvidence = metadataSource === 'jira' ? [] : evidence(metadata.evidence);
        if (!metadataEvidence.every(r => allowedSources.has(r.sha256))) throw new Error('Estimate evidence is outside supplied sources.');
        const next = { issueType, recordedSp, sp: override ?? recordedSp ?? assumed, spBasis: override !== undefined ? 'user-override' : recordedSp !== null ? metadataSource : assumed !== null ? 'assumed' : 'unavailable', metadataSource, evidence: metadataEvidence };
        if (JSON.stringify(next) !== JSON.stringify(ticket.estimate)) { if (ticket.estimate) ticket.history.push({ at: ticket.observedAt, estimate: ticket.estimate }); ticket.estimate = next; ticket.observedAt = now; }
      }
    }
    // A new unresolved capture must not erase an earlier established association.
    if (ticketId && session.ticketId && ticketId !== session.ticketId) throw new Error('Session ticket association conflicts with history.');
    if (ticketId) session.ticketId = ticketId;
    const metrics = {
      coverage: raw.coverage, coverageEvidence: refs,
      workflow: measuredTime(raw.workflow, allowedSources),
      net: (raw.net ?? []).map(n => measuredTime(n, allowedSources, true)),
      reportedCosts: (raw.reportedCosts ?? []).map(c => {
        if (!finite(c.usd) || !['session', 'workflow', 'partial'].includes(c.scope)) throw new Error('Invalid reported cost.');
        const e = evidence(c.evidence); if (!e.every(r => allowedSources.has(r.sha256))) throw new Error('Reported cost evidence is outside supplied sources.');
        return { usd: c.usd, scope: c.scope, evidence: e };
      }),
    };
    const oldMetrics = session.metrics;
    // Unannotated duplicate evidence keeps earlier annotations rather than downgrading them.
    if (raw.coverage !== 'unavailable' || !oldMetrics) {
      if (oldMetrics && JSON.stringify(oldMetrics) !== JSON.stringify(metrics)) session.history.push({ metrics: oldMetrics });
      session.metrics = metrics;
    }
    const interval = raw.captured;
    if (interval) {
      const start = iso(interval.start), end = iso(interval.end);
      if (!start || !end || end < start) throw new Error('Invalid captured session endpoints.');
      session.captured = session.captured ? { start: [start, session.captured.start].sort()[0], end: [end, session.captured.end].sort().at(-1) } : { start, end };
    }
    session.sources = unique([...session.sources, ...raw.sources]);
    session.limitations = unique(raw.limitations.filter(x => ['missing-child-transcript', 'unsupported-or-unavailable-usage', 'unknown-session-identity', 'malformed-jsonl', 'manifest-mismatch-or-missing-member', 'invalid-manifest', 'unattributed-child-stream'].includes(x)));
    session.missingUsage = unique([...session.missingUsage, ...raw.missingUsage.map(x => fingerprint(map, 'request', x))]);
    for (const request of raw.requests) {
      const key = modelKey(request.model), knownModel = Object.hasOwn(pricing.models, key) ? key : null;
      const rid = fingerprint(map, 'request', request.identity), usage = normalizeUsage(request.usage, key);
      const locators = evidence(request.evidence);
      if (!locators.every(r => allowedSources.has(r.sha256))) throw new Error('Usage evidence is outside supplied sources.');
      const next = { id: rid, model: knownModel, usage, pricingId, evidence: locators };
      const old = session.requests.find(r => r.id === rid);
      if (!old) session.requests.push(next);
      else {
        const withoutOutput = u => u && { ...u, output: 0 };
        if (old.model !== next.model || JSON.stringify(withoutOutput(old.usage)) !== JSON.stringify(withoutOutput(next.usage))) old.conflict = true;
        else if (old.usage && next.usage.output > old.usage.output) old.usage.output = next.usage.output;
        old.evidence = [...new Map([...old.evidence, ...locators].map(e => [`${e.sha256}:${e.line}`, e])).values()];
      }
    }
    session.missingUsage = session.missingUsage.filter(rid => !session.requests.some(r => r.id === rid && r.usage));
    batchIds.push(id);
  }
  const sources = unique(candidate.attachments), sessionIds = unique(batchIds);
  const batchId = hash(JSON.stringify([[...candidate.attachments].sort(), sessionIds]));
  const limitations = unique([...unresolved, ...candidate.limitations.filter(x => ['unreadable-input', 'unsupported-input', 'unreadable-archive-or-text', 'malformed-jsonl', 'manifest-mismatch-or-missing-member', 'invalid-manifest', 'unattributed-child-stream'].includes(x))]);
  if (!store.batches.some(b => b.id === batchId)) store.batches.push({ id: batchId, sources, attachmentCount: candidate.attachments.length, sessionIds, limitations });
  return { store, identities: map, batchId };
}

function unionMinutes(intervals) {
  const sorted = intervals.map(i => [Date.parse(i.start), Date.parse(i.end)]).sort((a, b) => a[0] - b[0]);
  let total = 0, end = -Infinity;
  for (const [a, b] of sorted) { total += Math.max(0, b - Math.max(a, end)); end = Math.max(end, b); }
  return total / 60000;
}
const sum = (rows, fn) => rows.reduce((n, r) => n + fn(r), 0);
const ratio = (n, d) => d > 0 ? n / d : null;
const quantile = (values, p) => { const a = [...values].sort((x, y) => x - y), i = (a.length - 1) * p; return a[Math.floor(i)] + (a[Math.ceil(i)] - a[Math.floor(i)]) * (i % 1); };

export function summarizeStatistics(store, sessionIds = null) {
  const sessions = store.sessions.filter(s => !sessionIds || sessionIds.includes(s.id));
  const owners = new Map();
  for (const s of store.sessions) for (const r of s.requests) { const o = owners.get(r.id) ?? new Set(); o.add(s.id); owners.set(r.id, o); }
  const rows = store.tickets.flatMap(ticket => {
    const group = sessions.filter(s => s.ticketId === ticket.id); if (!group.length) return [];
    let usd = 0, completeCost = true;
    for (const s of group) {
      if (!s.requests.length || s.missingUsage.length || s.limitations.length) completeCost = false;
      for (const r of s.requests) {
        const rates = store.pricing[r.pricingId]?.models[r.model];
        if (!rates || !r.usage || r.conflict || owners.get(r.id).size > 1) { completeCost = false; continue; }
        const u = r.usage; usd += (u.input * rates.input + u.output * rates.output + u.read * rates.read + u.write5m * rates.write5m + u.write1h * rates.write1h) / 1e6 * u.multiplier;
      }
    }
    const allTiming = group.every(s => s.metrics.workflow);
    const intervals = group.map(s => s.metrics.workflow);
    const workflowMinutes = !allTiming ? null : group.length === 1 ? intervals[0].minutes : intervals.every(i => i.start && i.end) ? unionMinutes(intervals) : null;
    const netMinutes = {};
    for (const actor of ['ai', 'developer']) {
      const values = group.map(s => s.metrics.net.filter(n => n.actor === actor));
      netMinutes[actor] = values.every(v => v.length === 1) ? group.length === 1 ? values[0][0].minutes : values.every(v => v[0].start && v[0].end) ? unionMinutes(values.map(v => v[0])) : null : null;
    }
    const coverages = group.map(s => s.metrics.coverage);
    return [{ id: ticket.id, sessions: group.length, ...ticket.estimate, usd, completeCost,
      workflowMinutes, capturedMinutes: group.every(s => s.captured) ? unionMinutes(group.map(s => s.captured)) : null,
      netMinutes, partial: coverages.includes('partial'), uncertain: coverages.includes('uncertain'), timingUnclassified: coverages.includes('unavailable'),
      reportedCosts: group.flatMap(s => s.metrics.reportedCosts) }];
  });
  const cohorts = [
    ['All eligible', rows],
    ['Excluding partial', rows.filter(r => !r.partial)],
    ['Excluding partial/uncertain', rows.filter(r => !r.partial && !r.uncertain && !r.timingUnclassified)],
  ].map(([label, population]) => {
    const eligible = population.filter(r => finite(r.sp) && r.sp > 0);
    const costs = eligible.filter(r => r.completeCost), times = eligible.filter(r => r.workflowMinutes !== null);
    const costSp = sum(costs, r => r.sp), timeSp = sum(times, r => r.sp), totalUsd = sum(costs, r => r.usd);
    const net = {};
    for (const actor of ['ai', 'developer']) { const measured = eligible.filter(r => r.netMinutes[actor] !== null); const sp = sum(measured, r => r.sp); net[actor] = { tickets: measured.length, sp, minutesPerSp: ratio(sum(measured, r => r.netMinutes[actor]), sp) }; }
    return { label, tickets: eligible.length, sessions: sum(eligible, r => r.sessions), assumedTickets: eligible.filter(r => r.spBasis === 'assumed').length,
      costTickets: costs.length, costSp, totalUsd, usdPerSp: ratio(totalUsd, costSp), medianUsdPerSp: costs.length ? quantile(costs.map(r => r.usd / r.sp), .5) : null,
      timeTickets: times.length, timeSp, workflowMinutesPerSp: ratio(sum(times, r => r.workflowMinutes), timeSp), net };
  });
  const priced = rows.filter(r => r.completeCost && r.sp > 0), values = priced.map(r => r.usd / r.sp);
  let outliers = null;
  if (values.length >= 4) {
    const q1 = quantile(values, .25), q3 = quantile(values, .75), iqr = q3 - q1;
    const unusual = priced.filter(r => r.usd / r.sp < q1 - 1.5 * iqr || r.usd / r.sp > q3 + 1.5 * iqr);
    const retained = priced.filter(r => !unusual.includes(r));
    outliers = { method: 'Tukey 1.5 IQR, inclusive quartiles', tickets: unusual.map(r => r.id), usdPerSpWithoutOutliers: ratio(sum(retained, r => r.usd), sum(retained, r => r.sp)) };
  }
  return { sessions: sessions.length, tickets: rows.length, unassociatedSessions: sessions.filter(s => !s.ticketId).length, cohorts, outliers, rows };
}

export function statisticsMarkdown(store, batchId) {
  const money = n => n === null ? 'n/a' : `$${n.toFixed(2)}`;
  const number = n => n === null || n === undefined ? 'n/a' : Number(n.toFixed(2)).toString();
  const output = ['# Workflow statistics', '', 'API-equivalent token estimates, not invoices or total engineering cost. Story Points are counted once per ticket. Assumptions: missing Bug = 1 SP; missing Story = 2 SP; recorded estimates and explicit overrides take precedence.', '', 'Workflow time is gross elapsed, including waits, for the evidenced workflow scope. Captured-session cost has a broader scope. Net time remains unavailable unless explicitly measured. Cost and timing coverage have separate denominators.', ''];
  if (store.sessions.some(s => s.requests.some(r => r.usage?.cacheTtlAssumed))) output.push('Pricing limitation: cache writes without TTL metadata use the documented 5-minute-write assumption.', '');
  const tables = (title, stats) => {
    output.push(`## ${title}`, '', `${stats.sessions} sessions; ${stats.tickets} associated tickets; ${stats.unassociatedSessions} unassociated sessions.`, '', '| Sample | Tickets / sessions | Assumed tickets | Cost tickets / SP | API USD | USD/SP | Median USD/SP | Time tickets / SP | Gross workflow min/SP |', '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
    for (const c of stats.cohorts) output.push(`| ${c.label} | ${c.tickets} / ${c.sessions} | ${c.assumedTickets} | ${c.costTickets} / ${number(c.costSp)} | ${money(c.costTickets ? c.totalUsd : null)} | ${money(c.usdPerSp)} | ${money(c.medianUsdPerSp)} | ${c.timeTickets} / ${number(c.timeSp)} | ${number(c.workflowMinutesPerSp)} |`);
    output.push('', '“Full” coverage means no earlier omitted workflow work was identified; it does not certify full-ticket delivery or active work. Unknown coverage remains out of the strict row.', '');
    for (const actor of ['ai', 'developer']) { const n = stats.cohorts[0].net[actor]; output.push(`Measured net ${actor} min/SP: ${number(n.minutesPerSp)} (${n.tickets} tickets / ${number(n.sp)} SP).`); }
    output.push('', stats.outliers ? `Outlier sensitivity: ${stats.outliers.tickets.length} tickets under ${stats.outliers.method}${stats.outliers.tickets.length ? ` (${stats.outliers.tickets.join(', ')})` : ''}. Cost/SP excluding those tickets: ${money(stats.outliers.usdPerSpWithoutOutliers)}. Outliers remain included above.` : 'Outlier sensitivity unavailable: fewer than four priced tickets.', '');
  };
  const batch = store.batches.find(b => b.id === batchId);
  if (batch) { tables('Current batch', summarizeStatistics(store, batch.sessionIds)); output.push(`Batch source attachments: ${batch.attachmentCount}; distinct source fingerprints: ${batch.sources.length}; input/identity limitation codes: ${batch.limitations.join(', ') || 'none'}.`, ''); }
  tables('Cumulative', summarizeStatistics(store));
  output.push('## Anonymous ticket detail', '', '| Ticket | Sessions | Type | SP | Basis | Observed API USD | Cost coverage | Workflow minutes | Timing coverage |', '| --- | ---: | --- | ---: | --- | ---: | --- | ---: | --- |');
  for (const r of summarizeStatistics(store).rows) output.push(`| ${r.id} | ${r.sessions} | ${r.issueType ?? 'Unknown'} | ${number(r.sp)} | ${r.spBasis ?? 'unavailable'} | ${money(r.usd)} | ${r.completeCost ? 'Captured usage priced' : 'Incomplete; excluded from cost averages'} | ${number(r.workflowMinutes)} | ${r.partial ? 'Partial' : r.uncertain ? 'Uncertain' : r.timingUnclassified ? 'Unavailable' : 'No earlier omitted work identified'} |`);
  output.push('', '## Reported cost observations', '', 'These source claims are separate from reconstructed costs and must not be added to them.', '');
  const observations = summarizeStatistics(store).rows.flatMap(r => r.reportedCosts.map(c => `- ${r.id}: ${money(c.usd)} (${c.scope}).`));
  output.push(...(observations.length ? observations : ['No reported cost observations recorded.']), '', 'Anonymous evidence locators and pricing snapshots are retained in data.json. No private Jira identifiers, source filenames or internal links are stored here.', '');
  return output.join('\n');
}
