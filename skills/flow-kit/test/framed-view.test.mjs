import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const diagram = readFileSync(new URL('../lib/flow-template-diagram.html', import.meta.url), 'utf8');

// A page framed in an implement dashboard is reloaded with it. It tells the dashboard where it is, as the
// hash that opens it there again; the dashboard side is tested in implement's visual-flow.test.mjs.
test('the page reports its view to a page that frames it, and to nobody when it stands alone', () => {
  assert.match(diagram, /if \(window\.parent === window\) return;/);
  assert.match(diagram, /window\.parent\.postMessage\(\{ type: 'flow-view', hash: viewHash\(\) \}, '\*'\)/);
  assert.match(diagram, /reportView\(\);\n  \}\n\n  let typed = '';/, 'every redraw reports the view');
  assert.match(diagram, /addEventListener\('scroll', \(\) => \{ clearTimeout\(view_timer\); view_timer = setTimeout\(reportView, 200\); \}/);
});

test('every part of the view the hash writes is read back when the page opens', () => {
  const written = [...diagram.slice(diagram.indexOf('function viewHash()'), diagram.indexOf('function reportView()')).matchAll(/[`'](flow|view|open|ov|y|fix)\b|'(step)' : '(sel)'/g)]
    .flatMap((match) => match.slice(1).filter(Boolean));
  assert.deepEqual([...new Set(written)].sort(), ['fix', 'flow', 'open', 'ov', 'sel', 'step', 'view', 'y']);
  for (const key of written) assert.match(diagram, new RegExp(`wanted\\.(?:has|get)\\('${key}'\\)`), `#${key} is read on load`);
});

test('a hash names only fixes of the flow it opens, and only a step that exists', () => {
  assert.match(diagram, /FLOW\.variants\.some\(\(variant\) => variant\.proposed && variant\.id === id\)\) page\.open\.add\(id\)/);
  assert.match(diagram, /if \(wanted\.has\('sel'\) && !wanted\.has\('step'\)\) state\.sel = Math\.max\(0, Math\.min\(seq\.length - 1,/);
});
