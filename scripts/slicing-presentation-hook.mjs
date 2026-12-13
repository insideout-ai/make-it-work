#!/usr/bin/env node
import path from 'node:path';
import { constants } from 'node:fs';
import { mkdir, open } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { shellCommands } from './lib/shell-commands.mjs';
import { renderApproachPreview } from './slices.mjs';
import { runtimeObjects } from '../skills/implement/scripts/runtime-output.mjs';
import { atomicWrite, digest } from './lib/artifacts.mjs';
import { Marked } from './vendor/marked/marked.mjs';

const controller = fileURLToPath(new URL('./slices.mjs', import.meta.url));
const parent = e => !e.isMeta && !e.isSynthetic && !e.isSidechain && !e.parent_tool_use_id && !e.parentToolUseId;
const contentText = value => typeof value === 'string' ? value : (Array.isArray(value) ? value : []).filter(p => p.type === 'text').map(p => p.text).join('\n');
const normalize = value => value.replace(/\s+/g, ' ').trim();
const prose = value => normalize(value.replace(/```[\s\S]*?```/g, ''));
const previewWords = value => normalize(value.replace(/[*`"“”]/g, '').replace(/[‘’]/g, "'")).toLowerCase();
function sameTitle(a, b) {
  const words = value => value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  a = words(a); b = words(b);
  return Boolean(a && b && (a.includes(b) || b.includes(a)));
}
function includesPreview(text, preview) {
  const tokens = new Marked().lexer(text.replace(/```[\s\S]*?```/g, ''));
  function hasExamples(tokens) {
    for (const token of tokens ?? []) {
      if (token.type === 'list') {
        const titles = token.items.map(item => previewWords(item.text));
        if (!token.ordered && titles.length >= 2 && titles.length <= 3 && new Set(titles).size === titles.length &&
            titles.every(title => title && !/^(fit|tradeoff|example slices):/i.test(title)) &&
            token.items.every(item => !item.tokens.some(t => t.type === 'list'))) return true;
        if (token.items.some(item => hasExamples(item.tokens))) return true;
      } else if (token.tokens && hasExamples(token.tokens)) return true;
    }
    return false;
  }
  // Verify completeness, not literal wording of examples. Their meaning and
  // quality remain part of the existing semantic review, not this chat gate.
  return tokens.some(token => token.type === 'list' && token.ordered && token.items.length === preview.options.length &&
    preview.options.every((option, i) => {
      const item = token.items[i], section = previewWords(item.text);
      const label = previewWords(option.label).replace(/\s*\(recommended\)/g, '');
      return section.includes(label) && /\bFit:\s+\S/i.test(section) && /\bTradeoff:\s+\S/i.test(section) &&
        hasExamples(item.tokens) && (!option.recommended || section.includes('(recommended)'));
    }));
}
async function readRegular(file, limit = 256 * 1024 * 1024) {
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > limit) throw new Error('Not a bounded regular file.');
    return await handle.readFile('utf8');
  } finally { await handle.close(); }
}
function calls(command, cwd) {
  const found = [];
  for (const words of shellCommands(command)) {
    if (words[0] === 'cd' && words.length === 2 && words[1]) { cwd = path.resolve(cwd, words[1]); continue; }
    if (!words[0] || path.basename(words[0]) !== 'node' || !words[1] || path.resolve(cwd, words[1]) !== controller ||
        !['preview', 'check', 'render', 'write'].includes(words[2])) continue;
    const index = words.indexOf('--input');
    found.push({ action: words[2], input: index >= 0 && words[index + 1] ? path.resolve(cwd, words[index + 1]) : null });
  }
  return found;
}

// Only paired, successful parent tool results can establish preview/summary
// obligations. Tool output, examples and nested agents never deliver chat.
export async function slicingPresentationProgress(events, cwd) {
  const pending = new Map(); let previews = [], summary = null, summaryDelivered = false, boundary = null;
  for (const event of events) {
    if (!parent(event)) continue;
    const content = event.message?.content;
    if (event.type === 'user' && (typeof content === 'string' || Array.isArray(content) && !content.some(p => p.type === 'tool_result'))) {
      pending.clear(); previews = []; summary = null; summaryDelivered = false;
      boundary = digest(JSON.stringify([event.uuid, event.message]));
    }
    for (const block of Array.isArray(content) ? content : []) {
      if (event.type === 'assistant' && block.type === 'tool_use' && ['Bash', 'exec_command'].includes(block.name)) {
        const command = block.input?.command ?? block.input?.cmd;
        if (typeof command === 'string' && block.id) pending.set(block.id, calls(command, cwd));
      }
      if (event.type === 'user' && block.type === 'tool_result' && !block.is_error && pending.has(block.tool_use_id)) {
        const output = contentText(block.content), paired = pending.get(block.tool_use_id);
        pending.delete(block.tool_use_id);
        for (const call of paired) {
          if (call.action === 'preview') {
            try {
              const input = JSON.parse(await readRegular(call.input, 1024 * 1024));
              const rendered = renderApproachPreview(input), expected = normalize(rendered);
              // A heading proves the validated renderer ran even if a caller
              // truncated its output. Chat must still contain every option.
              if (normalize(output).includes(normalize(rendered.split('\n')[0]))) {
                previews.push({ title: input.title, options: input.options, hash: digest(expected), delivered: false });
              }
            } catch { /* Unverifiable preview results do not establish delivery. */ }
          }
          if (call.action === 'write') for (const result of runtimeObjects(output)) {
            if (result.saved_files_verified === true && typeof result.chat_summary === 'string' && result.chat_summary.trim()) {
              summary = result.chat_summary; summaryDelivered = false;
            }
          }
        }
      }
      if (event.type === 'assistant' && block.type === 'text') {
        const text = prose(block.text ?? '');
        for (const preview of previews) if (includesPreview(block.text ?? '', preview)) preview.delivered = true;
        if (summary && text.includes(normalize(summary))) summaryDelivered = true;
      }
    }
  }
  return { previews, summary, summaryDelivered, boundary };
}

export async function slicingPresentationHook(input) {
  if (!['PreToolUse', 'Stop'].includes(input.hook_event_name) || !input.transcript_path) return {};
  const cwd = input.cwd ?? process.cwd();
  let generating = [];
  if (input.hook_event_name === 'PreToolUse') {
    if (!['Bash', 'exec_command'].includes(input.tool_name)) return {};
    const command = input.tool_input?.command ?? input.tool_input?.cmd;
    if (typeof command !== 'string') return {};
    generating = calls(command, cwd).filter(call => call.action !== 'preview');
    if (!generating.length) return {};
  }
  try {
    const lines = (await readRegular(input.transcript_path)).split('\n');
    const events = lines.flatMap((line, index) => {
      if (!line.trim()) return [];
      try { return [JSON.parse(line)]; }
      catch (error) { if (index !== lines.length - 1) throw error; return []; }
    });
    const progress = await slicingPresentationProgress(events, cwd);
    const sessionHash = digest(`${input.session_id ?? ''}\0${path.resolve(input.transcript_path)}`);
    const binding = { version: 1, sessionHash, boundary: progress.boundary };
    const receiptFile = path.join(cwd, 'make-it-work', `miw-slicing-chat-${digest(JSON.stringify(binding)).slice(0, 16)}.json`);
    let confirmed = [];
    try {
      const receipt = JSON.parse(await readRegular(receiptFile, 1024 * 1024));
      if (receipt.source === 'Stop' && /^[a-f0-9]{64}$/.test(receipt.messageHash ?? '') &&
          Object.entries(binding).every(([k, v]) => receipt[k] === v) && Array.isArray(receipt.previews)) confirmed = receipt.previews;
    } catch { /* A missing/unreadable receipt never certifies chat. */ }
    for (const call of generating) {
      let candidate;
      try { candidate = JSON.parse(await readRegular(call.input, 1024 * 1024)); }
      catch { continue; } // Let the helper report its own invalid/missing input.
      // A user-selected approach has no automatic-selection preview obligation.
      if (!/autopilot/i.test(candidate.approach ?? '')) continue;
      if (progress.previews.some(p => sameTitle(p.title, candidate.title) && (p.delivered || confirmed.includes(p.hash)))) continue;
      return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason:
        `The automatic slicing approach preview for ${candidate.title} needs a standalone ASSISTANT CHAT RESPONSE before another tool. Run node "${controller}" preview --input <absolute-approaches.json> with 2–3 tailored approaches, fits, tradeoffs, example titles and one recommendation. Present all of that content and announce the automatic choice, then END THE RESPONSE without another tool. The Stop hook verifies the delivered chat and continues backlog generation automatically, without waiting for the user. Explanatory prose and Markdown formatting are allowed. Do not remove the Autopilot marker or change the input to bypass this check.` } };
    }
    if (input.hook_event_name === 'Stop' && progress.summary && !progress.summaryDelivered &&
        !prose(input.last_assistant_message ?? '').includes(normalize(progress.summary))) {
      return { decision: 'block', reason: `The saved backlog is ready, but its exact summary has not been delivered in assistant chat. Send the following chat_summary verbatim, including its table and overview link. Keep the slice count, chosen approach, assumptions and Jira-skip disclosures around this exact block. Do not paraphrase rows, regenerate artifacts, or request user acknowledgment.\n\n${progress.summary}` };
    }
    if (input.hook_event_name === 'Stop' && !progress.summary) {
      const delivered = progress.previews.filter(p => includesPreview(input.last_assistant_message ?? '', p));
      if (delivered.length) {
        await mkdir(path.dirname(receiptFile), { recursive: true });
        await atomicWrite(receiptFile, JSON.stringify({ ...binding, previews: [...new Set([...confirmed, ...delivered.map(p => p.hash)])],
          source: 'Stop', messageHash: digest(input.last_assistant_message) }) + '\n');
        return { decision: 'block', reason: 'The slicing approach preview was delivered in assistant chat. Continue backlog generation now using the existing input and chosen approach. The preview is confirmed; do not repeat it, wait for user acknowledgment, or remove the Autopilot marker. Finish the saved backlog and decision log, then include the exact writer chat_summary in the final response with the slice count, chosen approach and Jira/assumption disclosures.' };
      }
    }
    return {};
  } catch {
    return { systemMessage: 'Slicing chat verification is unavailable. Verify the actual approach preview before generating the backlog and send the writer\'s chat_summary verbatim; keep recovery tools available.' };
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let input = ''; for await (const chunk of process.stdin) input += chunk;
  try { process.stdout.write(JSON.stringify(await slicingPresentationHook(JSON.parse(input || '{}'))) + '\n'); }
  catch { process.stdout.write('{}\n'); }
}
