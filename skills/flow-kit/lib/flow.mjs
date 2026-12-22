// Flow spec -> one self-contained HTML page.
// The spec is written by hand (or by the model) from evidence already gathered; this module only
// checks it and drops it into the template. It never reaches a log, a database or the network.
import { readFileSync } from 'node:fs';
import { localPath } from './local-files.mjs';
import { fileURLToPath } from 'node:url';

// diagram: one drawn path per request, the message stepping along it; click a block or an arrow for its detail.
// lane: one column per service, the requests as rows. blocks: services as blocks joined by arrows that show what travelled.
export const TEMPLATES = {
  diagram: fileURLToPath(new URL('./flow-template-diagram.html', import.meta.url)),
  lane: fileURLToPath(new URL('./flow-template.html', import.meta.url)),
  blocks: fileURLToPath(new URL('./flow-template-blocks.html', import.meta.url)),
};
const TRANSFER_KINDS = ['http', 'tcp', 'queue', 'async', 'event', 'file'];
// A template asks for one flow, or for the whole process (every flow of a schema 3 spec).
const PLACEHOLDERS = /\/\*__(FLOW|PROCESS)__\*\/null/g;

// A spec that says "schema": 2 is held to every rule below. One without it is an older page:
// it still renders, under the rules it was written for. "schema": 3 is a process made of flows.
export const CURRENT_SCHEMA = 2;
export const PROCESS_SCHEMA = 3;
export const isLegacy = (spec) => spec?.schema !== CURRENT_SCHEMA && spec?.schema !== PROCESS_SCHEMA;
// The services a page may draw, by id, each with the one label it is drawn under. The shipped list is a
// generic example; an organisation keeps its real service map in flow-hops.local.json and
// flow-actors.local.json (never committed; see local-files.mjs for where), and those entries win.
const HOPS_FILE = '.claude/skills/flow-kit/lib/flow-hops.json';
const HOPS_LOCAL_FILE = 'flow-hops.local.json';
const readJson = (name, { optional = false } = {}) => {
  try {
    // A local file is the organisation's own: it lives in the workspace, not beside this code.
    const path = optional ? localPath('flow-kit', `lib/${name}`) : new URL(`./${name}`, import.meta.url);
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    if (optional && error.code === 'ENOENT') return null;
    throw new Error(`${name}: ${error.message}`);
  }
};

/**
 * The shipped service list and actor map with the local ones laid over them.
 * hops: { id: label }. actors: { actors: { key: label }, of: { hop id: actor key } }. A local entry wins.
 */
export function mergeServiceMap(base_hops, base_actors, local_hops, local_actors) {
  return {
    hops: { ...base_hops, ...(local_hops || {}) },
    actors: { ...base_actors.actors, ...(local_actors?.actors || {}) },
    actor_of: { ...base_actors.of, ...(local_actors?.of || {}) },
  };
}

const SERVICE_MAP = mergeServiceMap(
  readJson('flow-hops.json'),
  readJson('flow-actors.json'),
  readJson(HOPS_LOCAL_FILE, { optional: true }),
  readJson('flow-actors.local.json', { optional: true }),
);
export const HOPS = SERVICE_MAP.hops;
// The overview draws actors, not services: every service id maps to one. Our own code (connectors
// included) is the platform, the one actor the code names. The rest are outside parties: the shipped set is a
// card-payments default, and flow-actors.local.json relabels it or adds an organisation's own.
export const ACTORS = SERVICE_MAP.actors;
export const ACTOR_OF = SERVICE_MAP.actor_of;
const OWN_ACTOR = 'platform';
// Names that only mean something in the Services view: our services' ids and labels that read as code.
const SERVICE_NAMES = Object.entries(HOPS)
  .filter(([id]) => (ACTOR_OF[id] ?? OWN_ACTOR) === OWN_ACTOR)
  .flatMap(([id, label]) => [id, label])
  .filter((name) => /[_-]/.test(name))
  .sort((a, b) => b.length - a.length);

const SOURCES = ['observed', 'designed'];
// ok        did its job
// differs   this request was different here from the start; nothing changed it
// diverge   this hop changed the request
// rejected  stopped or refused the request, correctly, given what it received: a result, not the cause
// fail      the cause: the hop whose behaviour has to change
// skipped   never reached
// proposed  expected with the fix
const STATUSES = ['ok', 'differs', 'diverge', 'rejected', 'fail', 'skipped', 'proposed'];
// What was left outside the path: the alert channel, the merchant, the caller, our own records.
const EFFECT_KINDS = ['alert', 'webhook', 'answer', 'record'];
const FIX_STATES = ['proposed', 'in_progress', 'merged', 'deployed'];
const REQUIRED_NOTES = ['state_now', 'scope', 'fix', 'workaround', 'not_verified', 'verdict'];
// A long request id and a card number (12-19 digits): neither belongs on the page in full.
const LONG_DIGIT_RUN = /\d{12,}/;

const TICKET_KEY = /^[A-Z][A-Z0-9]+-\d+$/;
const TICKET_TYPES = ['bug', 'feature'];
const ENVS = ['qa', 'prod'];
const KINDS = { bug: ['works', 'fails', 'fix'], feature: ['today', 'after', 'alternative'] };
// A full variant lists every step; a proposed one lists only its changes, from a base of these kinds.
const FULL_KINDS = ['works', 'fails', 'today'];
const BASE_KINDS = { fix: ['works', 'fails'], after: ['today'], alternative: ['today'] };
const PROPOSED_ORIGINS = ['ticket', 'claude', 'user'];
const CAUSES = ['bug', 'customer', 'setup', 'external'];
const SUBJECT_KINDS = ['operation_id', 'uid', 'arn', 'token', 'file', 'text'];
const shortLine = (value, max) => typeof value === 'string' && value.trim() && value.length <= max && !value.includes('\n');
const IMPACT_KEYS = ['services', 'files', 'config', 'db', 'flows_affected', 'risks', 'open_questions'];

export class FlowSpecError extends Error {
  constructor(problems) {
    super(`flow spec is not valid:\n- ${problems.join('\n- ')}`);
    this.name = 'FlowSpecError';
    this.problems = problems;
  }
}

function strings(value, path, out) {
  if (typeof value === 'string') out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((item, i) => strings(item, `${path}[${i}]`, out));
  else if (value && typeof value === 'object') Object.entries(value).forEach(([k, v]) => strings(v, `${path}.${k}`, out));
  return out;
}

const filled = (value) => (typeof value === 'string' ? Boolean(value.trim()) : Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string' && item.trim()));

/**
 * A proposed variant lists only the hops its fix changes. Every other step is copied from the
 * request it repairs, with its evidence, so the two rows cannot tell a different story about a
 * hop the fix does not touch.
 */
export function expandFlow(spec) {
  if (!spec || typeof spec !== 'object' || !Array.isArray(spec.variants)) return spec;
  const variants = spec.variants.map((variant) => {
    if (!variant?.proposed || !Array.isArray(variant.changes) || variant.steps) return variant;
    const base = spec.variants.find((v) => v?.id === variant.from) ?? spec.variants.filter((v) => v && !v.proposed).at(-1);
    if (!base || !Array.isArray(base.steps)) return variant;
    const changed = new Map(variant.changes.map((change) => [change?.hop, change]));
    const steps = base.steps.map((step) => (changed.has(step?.hop) ? { ...changed.get(step.hop), status: 'proposed' } : { ...step, unchanged: true }));
    // An arrow the failing request never sent is sent once the hop it leads to is repaired.
    const transfers = { ...(variant.transfers || {}) };
    for (const [key, carried] of Object.entries(base.transfers || {})) {
      if (carried?.sent === false && changed.has(key.split('>')[1]) && !(key in transfers)) transfers[key] = { note: 'Sent once the fix is in.' };
    }
    return { ...variant, from: base.id, transfers_from: variant.transfers_from ?? base.id, steps, transfers };
  });
  return { ...spec, variants };
}

/**
 * One flow of a process, ready to draw: proposed kinds are marked proposed, a full variant gets a
 * "not reached" step for a hop that only a proposed change adds, then changes expand as in schema 2.
 */
function expandProcessFlow(flow) {
  if (!flow || typeof flow !== 'object' || !Array.isArray(flow.variants)) return flow;
  const hops = Array.isArray(flow.hops) ? flow.hops : [];
  const order = new Map(hops.map((hop, i) => [hop?.id, i]));
  const added = hops.filter((hop) => hop?.added_by);
  const variants = flow.variants.map((variant) => {
    if (variant?.kind in BASE_KINDS) return { ...variant, proposed: true };
    if (!Array.isArray(variant?.steps) || !added.length) return variant;
    const steps = [...variant.steps];
    for (const hop of added) {
      if (steps.some((step) => step?.hop === hop.id)) continue;
      const at = steps.findIndex((step) => (order.get(step?.hop) ?? -1) > order.get(hop.id));
      steps.splice(at === -1 ? steps.length : at, 0, { hop: hop.id, status: 'skipped', title: 'Not reached', computed: true });
    }
    return { ...variant, steps };
  });
  const expanded = withDiffs(expandFlow({ ...flow, variants }));
  return {
    ...expanded,
    // The page groups by actor in both views: the overview by box, the services view to fold the merchant and its terminal.
    hops: hops.map((hop) => ({ ...hop, actor: ACTOR_OF[hop?.id] ?? OWN_ACTOR })),
    variants: expanded.variants.map((variant) => (Array.isArray(variant?.steps) ? { ...variant, overview: actorPath(expanded, variant) } : variant)),
  };
}

/** Each line of a message structure with its field path (parents' keys, an array item by position) and its value. */
function withPaths(lines) {
  const stack = [];
  const items = [-1];
  return (Array.isArray(lines) ? lines : []).map((line) => {
    const depth = Number(line?.depth) || 0;
    const text = String(line?.text ?? '');
    let key;
    let value;
    if (text.startsWith('-')) {
      items[depth] = (items[depth] ?? -1) + 1;
      key = `[${items[depth]}]`;
      value = text.slice(1).trim();
    } else {
      const match = /^([^:]+):(?:\s(.*))?$/.exec(text);
      key = match ? match[1] : text;
      value = match?.[2] ?? null;
    }
    stack.length = depth;
    const path = [...stack, key].join('.');
    stack[depth] = key;
    items[depth + 1] = -1;
    return { ...line, depth, text, path, value };
  });
}

// Fields that differ between any two requests (ids, times, counters): a diff marks them, but they point at no problem.
const VOLATILE = /(^|_)(uid|rrn|id|ids|token|time|date|timestamp|trace|seq|sequence|stan|nonce|file_no|session|created|updated|expires?|expiration|at|ms|retrieval_reference_number|signature|salt|filler|auth|auth_num|authorizations?_number|approval(_code)?)(_|$)|date_and_time|_time$|^time_/i;
// Fixed-width messages pad an unused field with blanks or with zeros: either way it is empty.
const EMPTY = /^[\s0…*]*$/;
const sameValue = (a, b) => a === b || (a !== null && b !== null && EMPTY.test(a) && EMPTY.test(b));
const isVolatile = (path) => VOLATILE.test(String(path).split('.').filter((part) => !part.startsWith('[')).at(-1) ?? '');

/**
 * A message compared with the same message of the request that worked, field by field, like a diff:
 * { count, lines: [{ depth, text, path, mark?: 'changed' | 'added' | 'removed', was? }] } in `other`'s order;
 * a field only the first one has is put back where it sat, before the next field both have.
 */
export function diffLines(base, other) {
  const a = withPaths(base);
  const b = withPaths(other);
  const in_a = new Map(a.map((line) => [line.path, line]));
  const in_b = new Set(b.map((line) => line.path));
  const before = new Map();
  let pending = [];
  for (const line of a) {
    if (in_b.has(line.path)) { if (pending.length) before.set(line.path, pending); pending = []; } else pending.push(line);
  }
  const out = [];
  let count = 0;
  const strip = ({ depth, text, path }) => ({ depth, text, path });
  // `count` leaves out the volatile ones: it is the number of differences worth a look.
  // Only a new value is noise; a field one message has and the other lacks is always a difference.
  const marked = (line, mark, extra = {}) => {
    const volatile = mark === 'changed' && isVolatile(line.path);
    if (!volatile) count += 1;
    return { ...strip(line), mark, ...extra, ...(volatile ? { volatile: true } : {}) };
  };
  const removed = (lines) => { for (const line of lines) out.push(marked(line, 'removed')); };
  for (const line of b) {
    removed(before.get(line.path) ?? []);
    const old = in_a.get(line.path);
    if (!old) out.push(marked(line, 'added'));
    else if (!sameValue(old.value, line.value)) out.push(marked(line, 'changed', { was: old.value ?? '' }));
    else out.push(strip(line));
  }
  removed(pending);
  return { count, lines: out };
}

/** Every request's messages compared with those of the first request that worked (works, or today). */
function withDiffs(flow) {
  const variants = Array.isArray(flow?.variants) ? flow.variants : [];
  const base = variants.find((variant) => !variant?.proposed && Array.isArray(variant?.steps));
  if (!base) return flow;
  const carriedOf = (variant) => {
    const from = variant?.transfers_from ? variants.find((v) => v?.id === variant.transfers_from)?.transfers : null;
    return { ...(from || {}), ...(variant?.transfers || {}) };
  };
  const base_carried = carriedOf(base);
  return {
    ...flow,
    variants: variants.map((variant) => {
      const diffs = {};
      for (const [key, carried] of Object.entries(carriedOf(variant))) {
        if (!carried?.lines?.length) continue;
        if (variant === base) diffs[key] = { count: 0, lines: withPaths(carried.lines).map(({ depth, text, path }) => ({ depth, text, path })) };
        else if (base_carried[key]?.lines?.length) diffs[key] = diffLines(base_carried[key].lines, carried.lines);
      }
      return Object.keys(diffs).length ? { ...variant, diffs } : variant;
    }),
  };
}

// At actor level only these differences are told apart; the finer ones live in the services view.
const ACTOR_STATUS = ['ok', 'rejected', 'proposed', 'fail'];

/**
 * One request drawn by actor. Consecutive services of one actor are one box.
 * { boxes: [{ actor, label, hops, status }],
 *   arrows: [{ key, data, lines, off }]   the request, between boxes[i] and boxes[i + 1],
 *   back:   [{ … } | null]                 the answer from boxes[i + 1] back to boxes[i],
 *   later:  [{ key, from, to, data, lines, when, off }]  everything else that crossed actors: a webhook, a next-day file }
 * A transfer's `phase` decides where it goes; without one, a tcp or http message to the box just before is the answer.
 */
export function actorPath(flow, variant) {
  const hops = Array.isArray(flow?.hops) ? flow.hops : [];
  const transfers = Array.isArray(flow?.transfers) ? flow.transfers : [];
  const steps = Array.isArray(variant?.steps) ? variant.steps : [];
  const stepOf = (id) => steps.find((step) => step?.hop === id);
  const base = variant?.transfers_from ? flow.variants?.find((v) => v?.id === variant.transfers_from)?.transfers : null;
  const carried = { ...(base || {}), ...(variant?.transfers || {}) };
  const actorOf = (id) => ACTOR_OF[id] ?? OWN_ACTOR;

  const boxes = [];
  const box_of = new Map();
  for (const hop of hops) {
    const parent = hop?.side_of ? box_of.get(hop.side_of) : null;
    if (parent) { parent.hops.push(hop.id); box_of.set(hop.id, parent); continue; }
    const actor = actorOf(hop?.id);
    const label = actor === OWN_ACTOR ? ACTORS[OWN_ACTOR] : hop?.label;
    let box = boxes.at(-1);
    if (!box || box.actor !== actor || box.label !== label) { box = { actor, label, hops: [] }; boxes.push(box); }
    box.hops.push(hop?.id);
    box_of.set(hop?.id, box);
  }
  for (const box of boxes) {
    const reached = box.hops.map(stepOf).filter((step) => step && step.status !== 'skipped');
    box.status = !reached.length ? 'skipped' : ACTOR_STATUS.slice(1).reverse().find((status) => reached.some((step) => step.status === status)) ?? 'ok';
  }

  const crossing = (t) => {
    const key = `${t.from}>${t.to}`;
    const mine = carried[key];
    return {
      key,
      data: mine?.data ?? t.data ?? t.label ?? '',
      lines: mine?.lines ?? t.lines ?? [],
      when: t.when ?? null,
      off: mine?.sent === false || stepOf(t.from)?.status === 'skipped',
    };
  };
  const drawn = new Set();
  const arrows = boxes.slice(1).map((box, i) => {
    const prev = boxes[i];
    const t = transfers.find((x) => x?.to === box.hops[0] && prev.hops.includes(x?.from)) ?? transfers.find((x) => box.hops.includes(x?.to) && prev.hops.includes(x?.from));
    if (!t) return { key: null, data: '', off: box.status === 'skipped' };
    drawn.add(`${t.from}>${t.to}`);
    const arrow = crossing(t);
    return { ...arrow, off: arrow.off || box.status === 'skipped' };
  });
  const back = arrows.map(() => null);
  const later = [];
  for (const t of transfers) {
    const from = box_of.get(t?.from);
    const to = box_of.get(t?.to);
    if (!from || !to || from === to || drawn.has(`${t.from}>${t.to}`)) continue;
    const i = boxes.indexOf(from);
    const j = boxes.indexOf(to);
    const phase = t.phase ?? (j === i - 1 && ['tcp', 'http'].includes(t.kind) ? 'response' : 'later');
    if (phase === 'response' && j === i - 1 && !back[j]) back[j] = crossing(t);
    else later.push({ ...crossing(t), from: from.label, to: to.label });
  }
  return { boxes, arrows, back, later };
}

/** Any spec as a process: a schema 3 spec with every flow expanded, anything older as one flow. */
export function expandProcess(spec) {
  if (spec?.schema !== PROCESS_SCHEMA) return toProcess(expandFlow(spec));
  return { ...spec, flows: Array.isArray(spec.flows) ? spec.flows.map(expandProcessFlow) : [] };
}

export function toProcess(flow) {
  return { schema: flow.schema ?? 1, title: flow.title, summary: flow.answer, flows: [{ ...flow, id: 'main', title: flow.title }] };
}

/**
 * The rules a "schema": 2 spec is held to on top of the ones every spec meets. A flow of a
 * schema 3 process meets them too, except the notes, fix_status and the required effects.
 */
function validateCurrent(spec, raw_variants, hop_ids, problems, { in_process = false } = {}) {
  if (!in_process) {
    for (const key of REQUIRED_NOTES) {
      if (!filled(spec[key])) problems.push(`${key} is required (write "none" when there is none)`);
    }
  }

  for (const hop of spec.hops || []) {
    if (!(hop?.id in HOPS)) problems.push(`hop "${hop?.id}": not in ${HOPS_FILE}; use the id listed there, or add this service to ${HOPS_LOCAL_FILE} first (and its actor to flow-actors.local.json)`);
    else if (hop.label !== HOPS[hop.id]) problems.push(`hop "${hop.id}": label must be "${HOPS[hop.id]}" (${HOPS_FILE}); what is specific to this case goes in role`);
  }

  // Only a declared transfer is drawn, so every hop on the path needs the one that reaches it.
  const side_of = new Map((spec.hops || []).map((hop) => [hop?.id, hop?.side_of]));
  const chain = (spec.hops || []).filter((hop) => !hop?.side_of);
  chain.slice(1).forEach((hop) => {
    const reached = (spec.transfers || []).some((t) => t?.to === hop.id && t?.from !== hop.id && side_of.get(t?.from) !== hop.id);
    if (!reached) problems.push(`hop "${hop.id}": no declared transfer reaches it; declare the one that does, from its real sender`);
  });

  const has_proposed = spec.variants.some((variant) => variant?.proposed);
  if (has_proposed && !in_process) {
    const status = spec.fix_status;
    if (!FIX_STATES.includes(status?.state)) problems.push(`fix_status.state must be one of ${FIX_STATES.join(', ')}`);
    else if (status.state !== 'proposed' && !status.ticket) problems.push(`fix_status.ticket is required when the state is ${status.state}`);
  }

  spec.variants.forEach((variant, i) => {
    const name = `variant "${variant?.id}"`;
    const steps = Array.isArray(variant?.steps) ? variant.steps : [];
    if (steps.filter((step) => step?.status === 'fail').length > 1) {
      problems.push(`${name}: more than one step is "fail"; only the hop whose behaviour has to change is the cause, and a hop that stopped correctly is "rejected"`);
    }

    const effects = Array.isArray(variant?.effects) ? variant.effects : [];
    if (!effects.length && !in_process) problems.push(`${name}: effects needs at least one entry: what the alert channel, the merchant, the caller and our records were left with`);
    effects.forEach((effect, n) => {
      const at = `${name} effect ${n + 1}`;
      if (!EFFECT_KINDS.includes(effect?.kind)) problems.push(`${at}: kind must be one of ${EFFECT_KINDS.join(', ')}`);
      if (!filled(effect?.text)) problems.push(`${at}: text is required`);
      // null is an honest answer: nobody has checked whether this is what should have happened.
      if (![true, false, null].includes(effect?.ok)) problems.push(`${at}: ok must be true, false, or null when that was not verified: is this what should have happened?`);
      if (spec.source === 'observed' && !variant.proposed && !(Array.isArray(effect?.evidence) && effect.evidence.length)) problems.push(`${at}: needs at least one evidence entry`);
    });

    for (const [key, carried] of Object.entries(variant?.transfers || {})) {
      if (carried?.changed && carried?.differs) problems.push(`${name} transfer "${key}": changed (a hop altered it) and differs (it was different from the start) cannot both be set`);
    }

    if (!variant?.proposed) return;
    const raw = raw_variants[i];
    if (Array.isArray(raw?.steps)) problems.push(`${name}: a proposed variant lists "changes" (only the hops the fix changes), not "steps"`);
    const changes = Array.isArray(raw?.changes) ? raw.changes : [];
    if (!changes.length) problems.push(`${name}: changes needs at least one entry`);
    const changed = new Set();
    for (const change of changes) {
      const at = `${name} change "${change?.hop}"`;
      if (!hop_ids.has(change?.hop)) problems.push(`${at}: unknown hop`);
      if (changed.has(change?.hop)) problems.push(`${at}: listed more than once`);
      changed.add(change?.hop);
      if (!filled(change?.title)) problems.push(`${at}: title is required`);
    }
    const base = spec.variants.find((v) => v?.id === variant.from);
    const cause = base?.steps?.find((step) => step?.status === 'fail');
    if (cause && changes.length && !changed.has(cause.hop)) {
      problems.push(`${name}: the fix leaves hop "${cause.hop}" as it is, yet "${base.id}" marks that hop "fail". Either the fix changes it, or it is not the cause and is "rejected"`);
    }
  });
}

/** Every problem found in the spec; an empty list means it can be rendered. */
export function validateFlow(spec) {
  if (!spec || typeof spec !== 'object') return ['spec must be an object'];
  if (spec.schema === PROCESS_SCHEMA) return validateProcess(spec);
  const problems = [];
  if (spec.schema !== undefined && spec.schema !== CURRENT_SCHEMA) problems.push(`schema must be ${CURRENT_SCHEMA} or ${PROCESS_SCHEMA}`);
  const raw_variants = Array.isArray(spec.variants) ? spec.variants : [];
  spec = expandFlow(spec);

  for (const key of ['title', 'answer']) {
    if (typeof spec[key] !== 'string' || !spec[key].trim()) problems.push(`${key} is required`);
  }
  validateFlowBody(spec, raw_variants, problems, { strict: !isLegacy(spec) });
  digitRuns(spec, problems);
  return problems;
}

/** The checks one flow meets, whether it is a whole schema 2 spec or one flow of a process. */
function validateFlowBody(spec, raw_variants, problems, { strict, in_process = false }) {
  if (!SOURCES.includes(spec.source)) problems.push(`source must be one of ${SOURCES.join(', ')}`);

  const hops = Array.isArray(spec.hops) ? spec.hops : [];
  if (hops.length < 2) problems.push('hops needs at least two entries');
  const hop_ids = new Set(hops.map((hop) => hop?.id));
  if (hop_ids.size !== hops.length) problems.push('hop ids must be unique');
  const added = new Set(hops.filter((hop) => hop?.added_by).map((hop) => hop.id));

  const variants = Array.isArray(spec.variants) ? spec.variants : [];
  if (!variants.length) problems.push('variants needs at least one entry');

  for (const variant of variants) {
    const name = `variant "${variant?.id}"`;
    if (!variant?.id || !variant?.label) problems.push(`${name}: id and label are required`);
    const steps = Array.isArray(variant?.steps) ? variant.steps : [];
    const seen = new Set();
    for (const step of steps) {
      const at = `${name} hop "${step?.hop}"`;
      if (!hop_ids.has(step?.hop)) problems.push(`${at}: unknown hop`);
      if (seen.has(step?.hop)) problems.push(`${at}: more than one step`);
      seen.add(step?.hop);
      if (!STATUSES.includes(step?.status)) problems.push(`${at}: status must be one of ${STATUSES.join(', ')}`);
      // A step that claims to describe what happened must say how we know.
      const claims_fact = !variant.proposed && step?.status !== 'skipped' && step?.status !== 'proposed';
      if (claims_fact && !(Array.isArray(step?.evidence) && step.evidence.length)) problems.push(`${at}: needs at least one evidence entry`);
    }
    for (const id of hop_ids) {
      if (!seen.has(id)) problems.push(`${name}: no step for hop "${id}"`);
    }
  }

  const transfers = Array.isArray(spec.transfers) ? spec.transfers : [];
  const transfer_keys = new Set();
  for (const transfer of transfers) {
    const key = `${transfer?.from}>${transfer?.to}`;
    transfer_keys.add(key);
    if (!hop_ids.has(transfer?.from) || !hop_ids.has(transfer?.to)) problems.push(`transfer "${key}": unknown hop`);
    if (!TRANSFER_KINDS.includes(transfer?.kind)) problems.push(`transfer "${key}": kind must be one of ${TRANSFER_KINDS.join(', ')}`);
    if (!transfer?.label) problems.push(`transfer "${key}": label is required`);
    if (transfer?.phase !== undefined && !['request', 'response', 'later'].includes(transfer.phase)) problems.push(`transfer "${key}": phase must be one of request, response, later`);
    if (transfer?.when !== undefined && !shortLine(transfer.when, 40)) problems.push(`transfer "${key}": when must be one short line (40 characters at most), e.g. "next morning"`);
    if (transfer?.data !== undefined && !shortLine(transfer.data, 80)) problems.push(`transfer "${key}": data must be one short line (80 characters at most): what crossed, e.g. "25.00 EUR · saved card · online"`);
    // A call that only a proposed change adds has not happened yet, so nothing can be cited for it.
    const proposed_only = added.has(transfer?.from) || added.has(transfer?.to);
    if (spec.source === 'observed' && !proposed_only && !(Array.isArray(transfer?.evidence) && transfer.evidence.length)) problems.push(`transfer "${key}": needs at least one evidence entry`);
  }
  for (const hop of hops) {
    if (hop?.side_of && !hop_ids.has(hop.side_of)) problems.push(`hop "${hop.id}": side_of names an unknown hop`);
  }
  for (const variant of variants) {
    for (const key of Object.keys(variant?.transfers || {})) {
      if (!transfer_keys.has(key)) problems.push(`variant "${variant.id}": transfer "${key}" is not declared in transfers`);
      const data = variant.transfers[key]?.data;
      if (data !== undefined && !shortLine(data, 80)) problems.push(`variant "${variant.id}" transfer "${key}": data must be one short line (80 characters at most)`);
    }
  }

  if (spec.spotlight) {
    const spot = spec.spotlight;
    const stages = Array.isArray(spot.stages) ? spot.stages : [];
    if (!stages.length) problems.push('spotlight.stages needs at least one entry');
    if (spec.source === 'observed' && !spot.check?.ref) problems.push('spotlight.check.ref is required: the file:line of the rule that reads the object');
    const variant_ids = new Set(variants.map((variant) => variant?.id));
    for (const row of Array.isArray(spot.rows) ? spot.rows : []) {
      const at = `spotlight row "${row?.variant}"`;
      if (!variant_ids.has(row?.variant)) problems.push(`${at}: unknown variant`);
      if (!Array.isArray(row?.shapes) || row.shapes.length !== stages.length) problems.push(`${at}: needs one shape per stage`);
      if (typeof row?.result?.found !== 'boolean' || !row?.result?.value) problems.push(`${at}: result needs found (true/false) and value`);
    }
    if (!Array.isArray(spot.rows) || !spot.rows.length) problems.push('spotlight.rows needs at least one entry');
  }

  if (strict && variants.length) validateCurrent(spec, raw_variants, hop_ids, problems, { in_process });
}

function digitRuns(spec, problems) {
  for (const [path, value] of strings(spec, 'spec', [])) {
    if (LONG_DIGIT_RUN.test(value)) problems.push(`${path}: contains 12 or more digits in a row; shorten ids (…1234) and never include a card number`);
  }
}

/** Kind, origin, base, impact and revises of each variant, read as written (before expanding). */
function validateVariants(flow, kinds, problems, { has_ticket = true } = {}) {
  const raw = Array.isArray(flow.variants) ? flow.variants : [];
  const by_id = new Map(raw.map((variant) => [variant?.id, variant]));
  // The page finds a variant by id; a second one with the same id would never be shown.
  if (by_id.size !== raw.length) problems.push('variant ids must be unique');
  for (const variant of raw) {
    const name = `variant "${variant?.id}"`;
    if (kinds && !kinds.includes(variant?.kind)) problems.push(`${name}: kind must be one of ${kinds.join(', ')}`);
    if (FULL_KINDS.includes(variant?.kind)) {
      if (variant.origin !== 'observed') problems.push(`${name}: origin must be "observed"`);
      if (variant.changes !== undefined) problems.push(`${name}: a full variant lists "steps", not "changes"`);
      continue;
    }
    const bases = BASE_KINDS[variant?.kind];
    if (!bases) continue;
    if (!PROPOSED_ORIGINS.includes(variant.origin)) problems.push(`${name}: origin must be one of ${PROPOSED_ORIGINS.join(', ')}`);
    else if (variant.origin === 'ticket' && !has_ticket) problems.push(`${name}: origin "ticket" needs a ticket; this page started from an id, so a fix is "claude" or "user"`);
    if (!bases.includes(by_id.get(variant.from)?.kind)) problems.push(`${name}: from must name a ${bases.join(' or ')} variant in this flow`);
    const impact = variant.impact;
    if (!impact || typeof impact !== 'object' || Array.isArray(impact)) {
      problems.push(`${name}: impact is required: ${IMPACT_KEYS.join(', ')}, each a list of strings (empty when none)`);
    } else {
      for (const key of IMPACT_KEYS) {
        const list = impact[key];
        if (!Array.isArray(list) || !list.every((item) => typeof item === 'string' && item.trim())) problems.push(`${name}: impact.${key} must be a list of strings (empty when none)`);
      }
    }
    if (variant.revises !== undefined) {
      const revised = by_id.get(variant.revises);
      if (!revised || revised === variant || revised.kind !== variant.kind) problems.push(`${name}: revises must name another ${variant.kind} variant in this flow`);
      else {
        const seen = new Set([variant.id]);
        for (let at = revised; at?.revises !== undefined; at = by_id.get(at.revises)) {
          if (seen.has(at.revises)) { problems.push(`${name}: revises makes a loop (${[...seen, at.revises].join(' → ')}); the first version revises nothing`); break; }
          seen.add(at.id);
        }
      }
    }
  }
  for (const hop of Array.isArray(flow.hops) ? flow.hops : []) {
    if (hop?.added_by === undefined) continue;
    const changes = by_id.get(hop.added_by)?.changes;
    if (!Array.isArray(changes) || !changes.some((change) => change?.hop === hop.id)) problems.push(`hop "${hop.id}": added_by "${hop.added_by}", but that variant does not change it`);
  }
}

/** A full variant runs to the end of the process; ending on its failure needs a word on what follows. */
function validateEnds(flow, problems) {
  const chain = (Array.isArray(flow.hops) ? flow.hops : []).filter((hop) => !hop?.side_of);
  for (const variant of Array.isArray(flow.variants) ? flow.variants : []) {
    if (variant?.proposed || !Array.isArray(variant?.steps)) continue;
    const last = chain.map((hop) => variant.steps.find((step) => step?.hop === hop?.id)).filter((step) => step && step.status !== 'skipped').at(-1);
    if (['fail', 'rejected'].includes(last?.status) && !filled(last.next)) {
      problems.push(`variant "${variant.id}": ends on "${last.hop}" (${last.status}); say in that step's next what happens after it`);
    }
  }
}

/** The rules a "schema": 3 spec, a process made of flows, is held to. */
function validateProcess(spec) {
  const problems = [];
  for (const key of ['title', 'summary']) {
    if (!filled(spec[key])) problems.push(`${key} is required`);
  }
  // A page starts from a Jira ticket, or from one request's id (an operation id, a token…): its subject.
  if (spec.ticket !== undefined) {
    if (!TICKET_KEY.test(spec.ticket?.key ?? '')) problems.push('ticket.key must be a Jira key such as PAY-123');
    if (!TICKET_TYPES.includes(spec.ticket?.type)) problems.push(`ticket.type must be one of ${TICKET_TYPES.join(', ')}`);
  } else if (spec.subject !== undefined) {
    if (!SUBJECT_KINDS.includes(spec.subject?.kind)) problems.push(`subject.kind must be one of ${SUBJECT_KINDS.join(', ')}`);
    if (!filled(spec.subject?.id)) problems.push('subject.id is required: the id the page started from, shortened (…5379)');
  } else problems.push('a ticket or a subject is required');
  if (!ENVS.includes(spec.env)) problems.push(`env must be one of ${ENVS.join(', ')}`);
  const flows = Array.isArray(spec.flows) ? spec.flows : [];
  if (!flows.length) problems.push('flows needs at least one entry');
  if (new Set(flows.map((flow) => flow?.id)).size !== flows.length) problems.push('flow ids must be unique');
  if (spec.main !== undefined && !flows.some((flow) => flow?.id === spec.main)) problems.push('main must name a flow; it is the one drawn first');
  // A first page goes up while the rest is still traced; the page says so until status is done.
  if (spec.brief !== undefined) {
    // The four lines at the top of the page: which process, what failed (or changes), where, why.
    for (const key of ['process', 'what', 'where', 'why']) {
      const line = spec.brief?.[key];
      if (!shortLine(line, 100)) { problems.push(`brief.${key} must be one short line (100 characters at most)`); continue; }
      // The brief is read with the overview: it names actors. Service names belong to the Services view.
      const service = SERVICE_NAMES.find((name) => line.includes(name));
      if (service) problems.push(`brief.${key}: name the actor (${Object.values(ACTORS).join(', ')}), not the service "${service}"`);
    }
  }
  if (spec.diagnosis !== undefined && spec.ticket?.type === 'feature') problems.push('diagnosis is for bug tickets: a feature has nothing that failed');
  if (spec.diagnosis !== undefined) {
    // For support and sales: is it ours to fix, the customer's to change, a setting, or someone else's decline?
    if (!CAUSES.includes(spec.diagnosis?.cause)) problems.push(`diagnosis.cause must be one of ${CAUSES.join(', ')}`);
    if (!shortLine(spec.diagnosis?.action, 160)) problems.push('diagnosis.action is required: what to do, in one line (160 characters at most)');
  }
  if (spec.status !== undefined && !['building', 'done'].includes(spec.status)) problems.push('status must be one of building, done');
  if (spec.building !== undefined && !(filled(spec.building) && spec.building.length <= 160 && !spec.building.includes('\n'))) problems.push('building must be one short line (160 characters at most): what is still being done');

  for (const flow of flows) {
    if (!flow || typeof flow !== 'object') {
      problems.push('every flow must be an object');
      continue;
    }
    const own = [];
    for (const key of ['id', 'title', 'end']) {
      if (!filled(flow[key])) own.push(`${key} is required`);
    }
    // Shown under the flow's name among the related flows, so it has to fit on one line.
    if (flow.why !== undefined && !(filled(flow.why) && flow.why.length <= 160 && !flow.why.includes('\n'))) own.push('why must be one short line (160 characters at most)');
    // Without a ticket, the request asked about is read as a possible bug: works, fails and fixes.
    validateVariants(flow, KINDS[spec.ticket ? spec.ticket.type : 'bug'], own, { has_ticket: spec.ticket !== undefined });
    const expanded = expandProcessFlow(flow);
    validateFlowBody(expanded, Array.isArray(flow.variants) ? flow.variants : [], own, { strict: true, in_process: true });
    validateEnds(expanded, own);
    problems.push(...own.map((problem) => `flow "${flow.id}": ${problem}`));
  }
  digitRuns(spec, problems);
  return problems;
}

/** The finished page as a string. Throws FlowSpecError when the spec does not validate. */
export function renderFlow(spec, template = readFileSync(TEMPLATES.lane, 'utf8')) {
  const problems = validateFlow(spec);
  if (problems.length) throw new FlowSpecError(problems);
  if (!template.match(PLACEHOLDERS)) throw new Error('flow template has no data placeholder');
  // "<" is escaped so no value can close the script element it is embedded in.
  const json = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
  const process = expandProcess(spec);
  // lane and blocks draw one flow: a process gives its first.
  const flow = spec.schema === PROCESS_SCHEMA ? process.flows[0] : expandFlow(spec);
  // One pass, so a value that happens to spell the other placeholder is never replaced.
  return template
    .replace(PLACEHOLDERS, (_, which) => json(which === 'PROCESS' ? process : flow))
    .replace('__TITLE__', () => spec.title.replace(/[<>&]/g, ''));
}
