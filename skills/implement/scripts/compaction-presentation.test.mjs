import assert from 'node:assert/strict';
import test from 'node:test';
import { compactionPresentationHold } from './compaction-presentation.mjs';

const at = '2026-01-01T10:01:00.000Z';
const pending = { id: 'offer:compact', kind: 'compaction', blocking: true, requested_at: at,
  question: 'Context usage unavailable. Planning is saved. Compact before implementation?',
  choices: [{ id: 'compact', label: 'Compact first (Recommended)' }, { id: 'continue', label: 'Continue' }] };
const state = { fields: { status: 'Paused', phase: 'write-tests', compaction_version: '1', compaction_checkpoint: 'offered', start_time: '2026-01-01T10:00:00.000Z' }, pendingInputs: [pending] };
const event = (type, ...content) => ({ type, timestamp: at, message: { role: type, content } });
const question = () => event('assistant', { type: 'tool_use', id: 'question', name: 'AskUserQuestion', input: { questions: [{
  question: pending.question, multiSelect: false, options: pending.choices.map(({ label }) => ({ label, description: 'Choice consequence' })) }] } });
const error = () => event('user', { type: 'tool_result', tool_use_id: 'question', is_error: true, content: 'Tool unavailable' });
const fallback = `The question tool failed. ${pending.question}\n- ${pending.choices[0].label}\n- Continue`;
const check = (events = [], extra = {}, saved = state) => compactionPresentationHold({ hook_event_name: 'Stop', ...extra }, saved, events);

test('only a matching native parent question counts as initial-offer presentation', () => {
  assert.match(check(), /AskUserQuestion/);
  assert.ok(check([event('assistant', { type: 'text', text: fallback })]));
  assert.equal(check([question()]), null); // Native question can still be waiting for an answer.
  const spaced = question(); spaced.message.content[0].input.questions[0].question = pending.question.replaceAll(' ', '\n ');
  assert.equal(check([spaced]), null);
  for (const change of [
    q => { q.timestamp = '2026-01-01T10:00:30.000Z'; },
    q => { q.isSidechain = true; }, q => { q.isSynthetic = true; }, q => { q.isMeta = true; },
    q => { q.parent_tool_use_id = 'child'; }, q => { q.parentToolUseId = 'child'; },
    q => { q.type = 'api-request'; },
    q => { q.message.content[0].input.questions[0].question = 'An unrelated question?'; },
    q => { q.message.content[0].input.questions[0].multiSelect = true; },
    q => { q.message.content[0].input.questions[0].options.pop(); },
    q => { q.message.content[0].input.questions[0].options.reverse(); },
    q => { q.message.content[0].input.questions = 'malformed'; },
    q => { q.message.content[0].input.questions = [null]; },
  ]) { const q = question(); change(q); assert.ok(check([q])); }
  assert.ok(check([event('assistant', { type: 'text', text: JSON.stringify(question()) })]));
});

test('text fallback needs an actual matching failure and full subsequent assistant chat', () => {
  const text = value => event('assistant', { type: 'text', text: value });
  assert.ok(check([text(fallback)]));
  assert.ok(check([question(), error()]));
  assert.ok(check([question(), error(), question()])); // Repeated tool IDs cannot erase a failure.
  assert.equal(check([question(), error(), text(fallback)]), null);
  assert.equal(check([question(), error(), text(fallback), error()]), null);
  assert.equal(check([question(), error()], { last_assistant_message: fallback }), null);
  assert.ok(check([text(fallback), question(), error()]));
  assert.ok(check([question(), error(), text(fallback.replace(pending.question, 'Compact?'))]));
  assert.ok(check([question(), error(), text(fallback.replace('The question tool failed.', ''))]));
  assert.ok(check([question(), error(), text('```\n' + fallback + '\n```')]));
  assert.ok(check([question(), error(), { ...text(fallback), isSidechain: true }]));
  assert.ok(check([question(), error(), { ...text(fallback), isSynthetic: true }]));
  const other = question(); other.message.content[0].input.questions[0].question = 'Other?';
  assert.ok(check([other, error(), text(fallback)]));
  assert.equal(check([question(), error(), { ...question(), message: { ...question().message, content: [{ ...question().message.content[0], id: 'retry' }] } }]), null);
});

test('later continuation, explicit resolutions, legacy, and unrelated waits are untouched', () => {
  for (const changes of [{ status: 'In Progress' }, { status: 'Stopped' }, { compaction_checkpoint: 'awaiting-continuation' },
    { compaction_checkpoint: 'declined' }, { compaction_checkpoint: 'skipped' }, { compaction_version: undefined }, { phase: 'execute' }]) {
    assert.equal(check([], {}, { ...state, fields: { ...state.fields, ...changes } }), null);
  }
  assert.equal(check([], {}, { ...state, pendingInputs: [] }), null);
  assert.equal(check([], { hook_event_name: 'PreToolUse' }), null);
});
