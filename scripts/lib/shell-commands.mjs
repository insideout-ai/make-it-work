// Inspect literal shell commands, never evaluate them. Quoted examples and here-doc
// bodies are data, not controller invocations. Dynamic shell words are untrusted.
export function shellCommands(source) {
  const commands = [], heredocs = [];
  let words = [], word = '', started = false, dynamic = false, quote = null, delimiter = false;
  const flush = () => {
    if (!started) return;
    if (delimiter) { heredocs.push({ value: word, tabs: delimiter === 'tabs' }); delimiter = false; }
    else words.push(dynamic ? null : word);
    word = ''; started = false; dynamic = false;
  };
  const finish = () => { flush(); if (words.length) commands.push(words); words = []; };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quote) {
      if (c === quote) quote = null;
      else if (c === '\\' && quote === '"' && /["\\$`\n]/.test(source[i + 1] ?? '')) word += source[++i];
      else { word += c; if (quote === '"' && /[$`]/.test(c)) dynamic = true; }
      continue;
    }
    if (c === '"' || c === "'") { quote = c; started = true; continue; }
    if (c === '\\') { if (source[i + 1] === '\n') i++; else { word += source[++i] ?? ''; started = true; } continue; }
    // Subshells/substitutions require a shell parser; never mistake their contents
    // for a completed top-level call. Ordinary quoted payloads remain supported.
    if (c === '`' || c === '$' && source[i + 1] === '(') return [];
    if (c === '#' && !started) { while (i < source.length && source[i] !== '\n') i++; i--; continue; }
    if (/\s/.test(c)) {
      flush();
      if (c === '\n') {
        finish();
        for (const doc of heredocs.splice(0)) {
          let found = false;
          while (i < source.length) {
            const end = source.indexOf('\n', i + 1), next = end < 0 ? source.length : end;
            const line = source.slice(i + 1, next);
            i = next;
            if ((doc.tabs ? line.replace(/^\t+/, '') : line) === doc.value) { found = true; break; }
          }
          if (!found) return commands;
        }
      }
      continue;
    }
    if (';|&()<>'.includes(c)) {
      flush();
      if (c === '<' && source[i + 1] === '<' && source[i + 2] !== '<') {
        i++; delimiter = source[i + 1] === '-' ? (i++, 'tabs') : true;
      } else if ('<>'.includes(c)) {
        // Redirections cannot supply arguments to node.
        words.push(c);
      } else { finish(); if (source[i + 1] === c) i++; }
      continue;
    }
    word += c; started = true; if (/[$`]/.test(c)) dynamic = true;
  }
  if (!quote) finish();
  return commands;
}

