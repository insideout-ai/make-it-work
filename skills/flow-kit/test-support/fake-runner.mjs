// Stands in for bin/implement-runner.mjs in tests: same JSON lines, no Claude run behind it.
import { createInterface } from 'node:readline';
const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const QUESTION = { question: 'Which mode?', header: 'Mode', multiSelect: false, options: [{ label: 'Guided', description: 'asks' }, { label: 'Autonomous', description: 'does' }] };
createInterface({ input: process.stdin }).on('line', (line) => {
  const message = JSON.parse(line);
  if (message.type === 'start') {
    out({ type: 'init', session_id: 's1', command: 'make-it-work:implement', command_known: true });
    out({ type: 'text', text: `prompt was: ${message.prompt} card 4580123412341234` });
    out({ type: 'ask', id: 'a1', kind: 'question', tool: 'AskUserQuestion', input: { questions: [QUESTION] } });
  } else if (message.type === 'answer' && message.id === 'a1') {
    out({ type: 'text', text: `answer was: ${JSON.stringify(message.reply.answers)}` });
    out({ type: 'ask', id: 'a2', kind: 'permission', tool: 'Bash', input: { command: 'npm test' } });
  } else if (message.type === 'answer' && message.id === 'a2') {
    out({ type: 'text', text: `decision was: ${message.reply.decision}` });
    out({ type: 'turn', outcome: 'success', error: false });
  } else if (message.type === 'say') {
    out({ type: 'text', text: `you said: ${message.text}` });
  } else if (message.type === 'stop') {
    process.exit(0);
  }
});
