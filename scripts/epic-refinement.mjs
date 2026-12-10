import { fail, requireText } from './lib/artifacts.mjs';
import { Marked } from './vendor/marked/marked.mjs';

const markdown = new Marked();
export function epicOpenItems(input) {
  const items = [...(input.open_items ?? []), ...input.categories.flatMap(c => c.open_items ?? [])];
  for (const category of input.categories) {
    markdown.walkTokens(markdown.lexer(category.content ?? ''), token => {
      if (token.type !== 'blockquote') return;
      for (const paragraph of token.tokens) {
        const match = paragraph.type === 'paragraph' && paragraph.text.match(/^Open item:\s+([\s\S]+)$/i);
        if (match) items.push(match[1].replace(/\n/g, ' ').trim());
      }
    });
  }
  return [...new Set(items)];
}

export const unresolvedQuestions = state => (state.questions ?? []).filter(q => q.status !== 'resolved');
export const openQuestions = (state, category) => unresolvedQuestions(state).filter(q => q.status === 'open' && (!category || q.category === category));
export const followupPhase = state => state.followup?.status === 'active'
  ? (state.followup.round === 'product' ? 'product-followup' : 'architecture-followup') : null;

export function mergeQuestions(state, questions = []) {
  if (!Array.isArray(questions)) fail('questions must be an array.');
  state.questions ??= [];
  const seen = new Set();
  for (const value of questions) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) fail('Question must be an object.');
    for (const field of ['id', 'text', 'origin_stage', 'reference']) requireText(value[field], `Question ${field}`);
    if (seen.has(value.id)) fail('Duplicate question ID.');
    seen.add(value.id);
    if (!['product', 'architecture'].includes(value.category)) fail('Question category must be product or architecture.');
    if (value.category === 'architecture' && !['hld', 'lld'].includes(value.design_scope)) fail('Architecture question needs hld or lld design_scope.');
    for (const field of ['slice_ids', 'sections', 'covers']) {
      if (!Array.isArray(value[field] ?? []) || (value[field] ?? []).some(s => typeof s !== 'string' || !s.trim())) fail(`Question ${field} must be a text array.`);
    }
    const old = state.questions.find(q => q.id === value.id);
    const { status: suppliedStatus, resolution: suppliedResolution, ...metadata } = value;
    const next = { ...metadata, status: old?.status ?? 'open', ...(old?.resolution ? { resolution: old.resolution } : {}) };
    if (old && (old.category !== next.category || old.origin_stage !== next.origin_stage || old.reference !== next.reference || old.text !== next.text)) fail('Keep question identity and provenance stable; add a new ID for a different question.');
    if (old) Object.assign(old, next); else state.questions.push(next);
    if (state.followup?.status === 'active' && !state.followup.question_ids.includes(value.id)) state.followup.question_ids.push(value.id);
  }
}

export function requireQuestionCoverage(state, texts) {
  for (const text of new Set(texts)) {
    const resolved = (state.questions ?? []).find(q => q.status === 'resolved' && (q.text === text || (q.covers ?? []).includes(text)));
    if (resolved) fail(`Remove resolved question ${resolved.id} from current open items; rewrite mixed items to retain only the unanswered decision, with matching question coverage.`);
    if (!unresolvedQuestions(state).some(q => q.text === text || (q.covers ?? []).includes(text))) fail(`Classify unresolved item in questions before continuing: ${text}`);
  }
}

export function requireProductDecisions(state, stage) {
  for (const q of unresolvedQuestions(state).filter(q => q.category === 'product')) {
    if (q.status === 'open' || (state.autonomy !== 'autopilot' && (q.status !== 'deferred' || q.resolution?.source !== 'user'))) {
      fail(`Answer or explicitly defer pending product question ${q.id} before ${stage}; research or policy/automatic deferral is not user deferral.`);
    }
  }
}

export function offerFollowup(state, pending) {
  const product = openQuestions(state, 'product').length;
  const architecture = openQuestions(state, 'architecture').length;
  const research = unresolvedQuestions(state).filter(q => q.status === 'research').length;
  state.followup = { status: 'offered', revision: state.revision, question_ids: openQuestions(state).map(q => q.id) };
  state.phase = 'followup-review';
  pending(state, `Draft backlog saved. ${product} product questions, ${architecture} architecture questions, ${research} research items. Review now or keep unresolved items?`, 'product-followup', 'followup-review');
  state.pending.options = ['Review now (Recommended)', 'Keep unresolved items'];
}

export function questionLines(questions = [], sliceId = null) {
  const remaining = questions.filter(q => q.status !== 'resolved' && (!sliceId || !(q.slice_ids ?? []).length || q.slice_ids.includes(sliceId)));
  if (!remaining.length) return [];
  return ['## Open questions', '', ...['product', 'architecture'].flatMap(category => {
    const group = remaining.filter(q => q.category === category);
    return group.length ? [`### ${category === 'product' ? 'Product' : 'Architecture'} questions`, '', ...group.map(q =>
      `- **${q.id}** (${q.status}): ${q.text} — Source: ${q.origin_stage}, ${q.reference}. Affects: ${[...(q.slice_ids ?? []), ...(q.sections ?? [])].join(', ') || 'Epic'}.${q.resolution ? ` ${q.resolution.text}` : ''}`), ''] : [];
  })];
}
