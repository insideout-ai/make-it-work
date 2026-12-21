// Native question evidence for the initial offer only. Never answers a request.
import { compactionRequired } from './compaction.mjs';

const normalize = value => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
const parent = event => ['assistant', 'user'].includes(event.type) && !event.isMeta && !event.isSynthetic &&
  !event.isSidechain && !event.parent_tool_use_id && !event.parentToolUseId;
const chat = value => normalize((typeof value === 'string' ? value : '').replace(/```[\s\S]*?```/g, '').replace(/^\s*>.*$/gm, '').replace(/`[^`]*`/g, ''));
const failureExplained = text => /\b(?:AskUserQuestion|question[- ]tool|question prompt)\b/i.test(text) &&
  /\b(?:fail\w*|unavailable|error|could not|cannot|couldn't|unable)\b/i.test(text);
const fallbackShown = (value, pending) => {
  const text = chat(value);
  return text.includes(normalize(pending.question)) && pending.choices.every(choice => text.includes(normalize(choice.label))) && failureExplained(text);
};

// Version 2 has no offer: the wait itself must show the saved command. Code blocks count here.
function commandHold(input, pending, events) {
  const since = Date.parse(pending.requested_at);
  const shown = text => typeof text === 'string' && text.includes('/compact ');
  for (const event of events) {
    if (event.type !== 'assistant' || !parent(event) || !(Date.parse(event.timestamp) >= since)) continue;
    for (const part of Array.isArray(event.message?.content) ? event.message.content : []) if (part.type === 'text' && shown(part.text)) return null;
  }
  // Stop supplies final chat before its JSONL record necessarily flushes.
  if (shown(input.last_assistant_message)) return null;
  return `The saved compaction pause has not shown its command. Display next_action.compact_command exactly, as a copyable line, with the recovery link and the resume invocation. Say the user can run it and then say continue, or just say continue to go on without compacting. Keep pending request ${pending.id}; do not recreate it, ask a question about it or answer it on the user's behalf.`;
}

export function compactionPresentationHold(input, state, events) {
  const { fields, pendingInputs = [] } = state;
  if (input.hook_event_name !== 'Stop' || fields.status !== 'Paused' || !compactionRequired(fields)) return null;
  if (fields.compaction_version === '2') {
    const waiting = fields.compaction_checkpoint === 'awaiting-continuation' && pendingInputs.find(item => item.blocking && item.kind === 'compaction');
    return waiting ? commandHold(input, waiting, events) : null;
  }
  if (fields.compaction_checkpoint !== 'offered') return null;
  const pending = pendingInputs.find(item => item.blocking && item.kind === 'compaction');
  if (!pending) return null;
  const since = Math.max(Date.parse(pending.requested_at), Date.parse(fields.start_time));
  const calls = new Map();
  let failedAt = -1, fallback = false;
  const matches = q => q?.multiSelect === false && normalize(q.question) === normalize(pending.question) &&
    Array.isArray(q.options) && q.options.length === pending.choices.length && q.options.every((option, i) => normalize(option?.label) === normalize(pending.choices[i].label));
  for (const event of events) {
    if (!parent(event) || !(Date.parse(event.timestamp) >= since)) continue;
    for (const part of Array.isArray(event.message?.content) ? event.message.content : []) {
      if (event.type === 'assistant' && part.type === 'tool_use' && typeof part.id === 'string' && part.name === 'AskUserQuestion' &&
          !calls.has(part.id) && Array.isArray(part.input?.questions) && part.input.questions.some(matches)) calls.set(part.id, { failed: false });
      if (event.type === 'user' && part.type === 'tool_result' && calls.has(part.tool_use_id) && !calls.get(part.tool_use_id).failed && part.is_error) {
        calls.get(part.tool_use_id).failed = true;
        failedAt = Date.parse(event.timestamp); fallback = false;
      }
      if (event.type === 'assistant' && part.type === 'text' && failedAt >= 0 && Date.parse(event.timestamp) >= failedAt) {
        fallback ||= fallbackShown(part.text, pending);
      }
    }
  }
  if ([...calls.values()].some(call => !call.failed) || fallback) return null;
  // Stop supplies final chat before its JSONL record necessarily flushes.
  if (failedAt >= 0 && fallbackShown(input.last_assistant_message, pending)) return null;
  return `The saved compaction offer has not been presented through AskUserQuestion. If the user has already answered in chat, resolve-input with that actual answer without asking again. Otherwise call AskUserQuestion now with multiSelect: false, this full question and these choices: ${JSON.stringify({ question: pending.question, choices: pending.choices })}. Keep pending request ${pending.id}; do not recreate or answer it on the user's behalf. Only after a real question-tool error may you explain that failure and present the full saved question and both choices in chat. Do not show the manual /compact command until Compact first is selected.`;
}
