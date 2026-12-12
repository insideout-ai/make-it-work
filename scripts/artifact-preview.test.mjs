import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { generateArtifactPreviews, renderArtifactPreview } from './lib/artifact-preview.mjs';
import { createHash } from 'node:crypto';
import { auditLink, qualifyAuditLinks } from './lib/audit-presentation.mjs';

const options = { filename: 'Session spec.md', originalHref: 'Session%20spec.md', dashboardHref: 'status.html' };
test('preview header shows an escaped source path and retains filename fallback', () => {
  const sourcePath = 'make-it-work/DEMO/artifacts/Session <spec> & details.md';
  const html = renderArtifactPreview('# Spec', { ...options, sourcePath });
  assert.match(html, /Source: make-it-work\/DEMO\/artifacts\/Session &lt;spec&gt; &amp; details.md<\/span>/);
  assert.match(html, /href="Session%20spec.md">Open original Markdown<\/a>/);
  assert.match(renderArtifactPreview('# Spec', options), /Source: Session spec.md<\/span>/);
});
test('requirements preview summarizes every use case and preserves complete criteria in closed disclosures', () => {
  const markdown = `# Drafts

## Use Cases & Requirements

Keep this introduction.

### Happy-path flows

#### UC-1: Save a draft
**As a** writer, **I want** to save, **so that** I can return.

**Acceptance Criteria:**

\`\`\`gherkin
Given a draft
When I save
Then its text persists
\`\`\`

##### Constraints
Keep all saved text.

### Edge and error cases

#### UC-2: Recover **unsaved** work
**As a** writer, I want [recovery](javascript:alert%281%29).

<script>alert(1)</script>

#### UC-3: Empty draft
\`\`\`gherkin
Then show an empty draft
\`\`\`

### Cross-Use-Case Acceptance Criteria
Shared checks remain visible.

## Rollout Plan
Release to writers.
`;
  const html = renderArtifactPreview(markdown, options);
  const table = html.match(/<table class="use-case-table">([\s\S]*?)<\/table>/)[1];
  assert.equal((table.match(/<tr><td>/g) ?? []).length, 3);
  assert.match(table, /href="#uc-1-save-a-draft"/);
  assert.match(table, /Happy-path flows/);
  assert.match(table, /Edge and error cases/);
  assert.match(table, /<strong>As a<\/strong> writer/);
  assert.doesNotMatch(table, /Then its text persists|Keep all saved text/);
  const details = [...html.matchAll(/<details class="use-case"([^>]*)>([\s\S]*?)<\/details>/g)];
  assert.equal(details.length, 3);
  for (const [, attributes] of details) assert.doesNotMatch(attributes, /\bopen\b/);
  assert.match(details[0][2], /<summary><h4>UC-1: Save a draft<\/h4><\/summary>/);
  assert.match(details[0][2], /language-gherkin/);
  assert.match(details[0][2], /Then its text persists/);
  assert.match(details[0][2], /Keep all saved text/);
  assert.match(details[1][2], /&lt;script&gt;/);
  assert.match(details[2][2], /Then show an empty draft/);
  assert.doesNotMatch(details.at(-1)[2], /Shared checks|Rollout Plan/);
  assert.ok(html.indexOf('class="use-case-table"') < html.indexOf('Keep this introduction.'));
  assert.match(html, /Shared checks remain visible/);
  assert.match(html, /Release to writers/);
  assert.doesNotMatch(html, /<script>|href="javascript:/);
  assert.equal(new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])).size, [...html.matchAll(/\bid="([^"]+)"/g)].length);
});

test('use-case formatting is scoped to the requirements section and falls back when no use cases exist', () => {
  for (const markdown of ['## Other section\n\n### UC-1: Save\n\nSave text.', '## Use Cases & Requirements\n\nGiven a draft\nWhen saved\nThen it persists.']) {
    const html = renderArtifactPreview(markdown, options);
    assert.doesNotMatch(html, /<table class="use-case-table"|<details class="use-case"/);
    assert.match(html, /Save text|Then it persists/);
  }
});

const example = `# Add payment details to the session line

Show the **payment date** in each session row. An ordinary paragraph should wrap naturally within the reader.

## Acceptance criteria

\`\`\`gherkin
Scenario: Paid session shows its payment date
  Given a session marked as payment received with a payment date
  When I view the Sessions page
  Then the row shows the payment date in dd/MM/yy format
\`\`\`

## Decision log

| Question | Answer |
| --- | --- |
| Unpaid session? | Show “–” |

- Preserve the original document
- [ ] Review the layout

[Acceptance criteria](#acceptance-criteria)
`;

test('renders the session spec as a standalone, offline document', () => {
  const html = renderArtifactPreview(example, options);
  assert.match(html, /<h1 id="add-payment-details-to-the-session-line">/);
  assert.match(html, /<strong>payment date<\/strong>/);
  assert.match(html, /<pre><code class="language-gherkin">Scenario:/);
  assert.match(html, /<th>Question<\/th>/);
  assert.match(html, /<td>Show “–”<\/td>/);
  assert.match(html, /<input disabled="" type="checkbox">/);
  assert.match(html, /href="#acceptance-criteria"/);
  assert.match(html, /id="acceptance-criteria"/);
  assert.match(html, /href="Session%20spec.md">Open original/);
  assert.match(html, /href="status.html">Back to dashboard/);
  assert.doesNotMatch(html, /<script|<link|http-equiv="refresh"/);
});

test('escapes raw HTML and rejects executable links, including encoded schemes', () => {
  const markdown = `<script>alert(1)</script>

<img src=x onerror=alert(1)>

[bad](javascript:alert%281%29) [entity](javascript&#58;alert%281%29)
[control](java&#x09;script:alert%281%29) [data](data:text/html,test)
[encoded](%6aavascript:alert%281%29) [external](https://example.com)
![remote](https://example.com/tracker.png) ![local](diagram.png)
`;
  const html = renderArtifactPreview(markdown, options);
  assert.doesNotMatch(html, /<script|<img src=x|href="(?:javascript|data|%6aavascript)|src="https:/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /href="https:\/\/example.com"/);
  assert.match(html, /src="diagram.png"/);
});

async function fixture(t) {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'miw-preview-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { directory, dashboardPath: path.join(directory, 'status.html') };
}

test('rewrites every existing local Markdown link, preserving names and other links', async (t) => {
  const f = await fixture(t);
  const filename = 'miw-session פרטים & spec.md';
  await writeFile(path.join(f.directory, filename), example);
  const encoded = encodeURIComponent(filename);
  const input = `<a href="${encoded}" title="Spec">Spec</a><a href="${encoded}#decision-log">Audit</a><a href="missing.md">Missing</a><a href="data.json">Data</a><a href="https://example.com/spec.md">Remote</a>`;
  const html = await generateArtifactPreviews(input, f);
  assert.ok(html.includes(`href="${encoded}.preview.html" title="Spec" target="_blank" rel="noopener noreferrer"`));
  assert.ok(html.includes(`href="${encoded}.preview.html#decision-log"`));
  assert.match(html, /href="missing.md">Missing/);
  assert.match(html, /href="data.json">Data/);
  assert.match(html, /href="https:\/\/example.com\/spec.md">Remote/);
  const preview = await readFile(path.join(f.directory, `${filename}.preview.html`), 'utf8');
  assert.match(preview, /<th>Question<\/th>/);
  assert.ok(preview.includes(`Source: ${filename.replace('&', '&amp;')}</span>`));
  assert.equal(await readFile(path.join(f.directory, filename), 'utf8'), example);
  await writeFile(path.join(f.directory, filename), '# Updated document');
  await generateArtifactPreviews(input, f);
  assert.match(await readFile(path.join(f.directory, `${filename}.preview.html`), 'utf8'), /<h1 id="updated-document">/);
});

test('Markdown downloads keep the original file when the same report has a preview link', async t => {
  const f = await fixture(t);
  await writeFile(path.join(f.directory, 'workflow-feedback.md'), '# Feedback');
  const download = '<a href="workflow-feedback.md" download>Download feedback file</a>';
  const html = await generateArtifactPreviews(`${download}<a href="workflow-feedback.md">Read feedback</a>`, f);
  assert.ok(html.includes(download));
  assert.match(html, /href="workflow-feedback.md.preview.html" target="_blank" rel="noopener noreferrer">Read feedback/);
});

test('JSON previews cover nested encoded paths, regenerate content, and preserve originals and downloads', async t => {
  const f = await fixture(t);
  await mkdir(path.join(f.directory, 'reports'));
  const filename = 'record פרטים & details.json';
  const relative = `reports/${filename}`;
  const encoded = `reports/${encodeURIComponent(filename)}`;
  const source = '{"value":false,"number":9007199254740993}';
  await writeFile(path.join(f.directory, relative), source);
  const download = `<a href="${encoded}" download>Download</a>`;
  const input = `${download}<a href="${encoded}">Read</a><a href="missing.json">Missing</a><a href="https://example.com/data.json">Remote</a>`;
  let html = await generateArtifactPreviews(input, f);
  assert.ok(html.includes(download));
  assert.ok(html.includes(`href="${encoded}.preview.html" target="_blank" rel="noopener noreferrer">Read`));
  assert.match(html, /href="missing.json">Missing/);
  assert.match(html, /href="https:\/\/example.com\/data.json">Remote/);
  const previewPath = path.join(f.directory, `${relative}.preview.html`);
  let preview = await readFile(previewPath, 'utf8');
  assert.ok(preview.includes(`href="${encodeURIComponent(filename)}">Open original JSON`));
  assert.match(preview, /href="..\/status.html">Back to dashboard/);
  assert.match(preview, /9007199254740993/); // source bytes survive numeric parsing
  assert.equal(await readFile(path.join(f.directory, relative), 'utf8'), source);
  await writeFile(path.join(f.directory, relative), '{bad');
  html = await generateArtifactPreviews(input, f);
  preview = await readFile(previewPath, 'utf8');
  assert.match(preview, /not valid JSON/);
  assert.match(html, /\.json.preview.html/);
  await rm(previewPath);
  await generateArtifactPreviews(download, f);
  await assert.rejects(readFile(previewPath), { code: 'ENOENT' });
});

test('JSON previews honor audit integrity and filesystem boundaries', async t => {
  const f = await fixture(t);
  const source = '{"version":1,"status":"partial","usd":0}';
  const filename = 'implementation-cost.json';
  await writeFile(path.join(f.directory, filename), source);
  const hash = createHash('sha256').update(source).digest('hex');
  const link = auditLink(filename, 'View cost details', 'DEMO', { hash });
  const qualify = html => qualifyAuditLinks(html, f.dashboardPath);
  assert.match(await generateArtifactPreviews(await qualify(link), f), /implementation-cost.json.preview.html/);
  await writeFile(path.join(f.directory, filename), '{"status":"changed"}');
  const unavailable = await generateArtifactPreviews(await qualify(link), f);
  assert.match(unavailable, /Original report unavailable/);
  assert.doesNotMatch(unavailable, /<a /);
  await symlink(path.join(f.directory, filename), path.join(f.directory, 'linked.json'));
  const skipped = '<a href="linked.json">Linked</a><a href="../outside.json">Outside</a>';
  assert.equal(await generateArtifactPreviews(skipped, f), skipped);
  await rm(path.join(f.directory, `${filename}.preview.html`));
  await symlink(path.join(f.directory, filename), path.join(f.directory, `${filename}.preview.html`));
  await assert.rejects(generateArtifactPreviews(`<a href="${filename}">Read</a>`, f), /Not a regular file/);
  assert.equal(await readFile(path.join(f.directory, filename), 'utf8'), '{"status":"changed"}');
});

test('nested artifact previews resolve their original and dashboard links correctly', async (t) => {
  const f = await fixture(t);
  await mkdir(path.join(f.directory, 'reports'));
  await writeFile(path.join(f.directory, 'reports', 'review.md'), '# Review');
  const html = await generateArtifactPreviews('<a href="reports%2Freview.md">Review</a>', f);
  assert.match(html, /href="reports\/review.md.preview.html"/);
  const preview = await readFile(path.join(f.directory, 'reports', 'review.md.preview.html'), 'utf8');
  assert.match(preview, /href="review.md">Open original/);
  assert.match(preview, /href="..\/status.html">Back to dashboard/);
});

test('does not read outside the run or overwrite symlink preview targets', async (t) => {
  const f = await fixture(t);
  const outside = await mkdtemp(path.join(os.tmpdir(), 'miw-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  const source = path.join(outside, 'private.md');
  await writeFile(source, '# Private');
  await symlink(source, path.join(f.directory, 'linked.md'));
  await symlink(outside, path.join(f.directory, 'linked-directory'));
  const links = `<a href="${source}">Absolute</a><a href="${path.relative(f.directory, source)}">Outside</a><a href="linked.md">Symlink</a><a href="linked-directory/private.md">Directory</a>`;
  assert.equal(await generateArtifactPreviews(links, f), links);
  await writeFile(path.join(f.directory, 'spec.md'), '# Spec');
  await symlink(source, path.join(f.directory, 'spec.md.preview.html'));
  await assert.rejects(generateArtifactPreviews('<a href="spec.md">Spec</a>', f), /Not a regular file/);
  assert.equal(await readFile(source, 'utf8'), '# Private');
});

test('honors versioned miw artifact naming without duplicate prefixes', async (t) => {
  const f = await fixture(t);
  const directory = path.join(f.directory, 'make-it-work', 'session');
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'miw-run.json'), '{"artifact_naming_version":1}');
  await writeFile(path.join(directory, 'miw-spec.md'), '# Versioned spec');
  const html = await generateArtifactPreviews('<a href="spec.md">Spec</a>', { dashboardPath: path.join(directory, 'miw-status.html') });
  assert.match(html, /href="miw-spec.md.preview.html"/);
  assert.match(await readFile(path.join(directory, 'miw-spec.md.preview.html'), 'utf8'), /href="miw-spec.md">Open original/);
  // Existing user-named sources retain their names even in a marked run;
  // derived files still follow the run's output naming rules.
  await writeFile(path.join(directory, 'custom.md'), '# Custom');
  const custom = await generateArtifactPreviews('<a href="custom.md">Custom</a>', { dashboardPath: path.join(directory, 'miw-status.html') });
  assert.match(custom, /href="miw-custom.md.preview.html"/);
  assert.match(await readFile(path.join(directory, 'miw-custom.md.preview.html'), 'utf8'), /href="custom.md">Open original/);
});

test('Mermaid previews embed exact hash-authorized scripts and preserve escaped source', async () => {
  const { createHash } = await import('node:crypto');
  const { Script } = await import('node:vm');
  const source = 'flowchart LR\n  A["$& </script><script>alert(1)</script>"] --> B["Save"]';
  const html = renderArtifactPreview('```mermaid\n' + source + '\n```\n\n```js\nconst value = 1;\n```', options);
  assert.doesNotMatch(html, /<summary>Diagram source/);
  assert.match(html, /<pre class="diagram-source" hidden>/);
  assert.match(html, /Diagram preview requires JavaScript/);
  assert.match(html, /href="Session%20spec.md">Open original Markdown/);
  assert.match(html, /&lt;\/script&gt;&lt;script&gt;alert/);
  assert.match(html, /class="language-js"/);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  assert.equal(scripts.length, 2);
  for (const script of scripts) {
    const hash = createHash('sha256').update(script).digest('base64');
    assert.ok(html.includes(`'sha256-${hash}'`));
    new Script(script);
  }
  const bundle = await readFile(new URL('./vendor/mermaid/mermaid.tiny.txt', import.meta.url), 'utf8');
  assert.equal(scripts[0], bundle.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'));
  assert.doesNotMatch(html, /<script[^>]+src=|script-src[^;]*(?:unsafe-inline|unsafe-eval)/);
  assert.match(scripts[1], /securityLevel: 'strict'/);
  assert.match(scripts[1], /Object.keys\(mermaid.mermaidAPI.getConfig\(\)\)/);
});

test('multiple diagrams each retain source and ordinary previews embed no runtime', () => {
  const html = renderArtifactPreview('```mermaid\nflowchart LR\n A --> B\n```\n\n```mermaid\ninvalid\n```', options);
  assert.equal((html.match(/<figure class="diagram">/g) ?? []).length, 2);
  assert.equal((html.match(/<script>/g) ?? []).length, 2);
  const ordinary = renderArtifactPreview('```text\nmermaid\n```', options);
  assert.doesNotMatch(ordinary, /<script>|script-src|<figure/);
});

test('diagram runtime renders each hidden source independently and retains Markdown fallback on failure', async () => {
  const { runInNewContext } = await import('node:vm');
  const runtime = await readFile(new URL('./lib/artifact-diagrams-client.txt', import.meta.url), 'utf8');
  function figure(text) {
    const source = { textContent: text, hidden: true };
    const message = { textContent: 'Diagram preview requires JavaScript.' };
    const fallback = { href: 'source.md' };
    const status = { hidden: false, querySelector: s => s === 'span' ? message : fallback };
    const output = { hidden: true, children: [], replaceChildren(...nodes) { this.children = nodes; } };
    return { source, status, message, fallback, output, querySelector: s => ({ '.diagram-source': source, '.diagram-status': status, '.diagram-status span': message, '.diagram-output': output })[s] };
  }
  const good = figure('flowchart LR\n A --> B'), bad = figure('invalid');
  const figures = [good, bad], calls = [];
  const root = { localName: 'svg', querySelectorAll: () => [] };
  const context = {
    document: { querySelectorAll: () => figures },
    window: { document: { importNode: node => node } },
    DOMParser: class { parseFromString() { return { documentElement: root }; } },
    mermaid: { mermaidAPI: { getConfig: () => ({}) }, initialize() {}, async render(id, source) {
      calls.push({ id, source }); if (source === 'invalid') throw Error('parse failed'); return { svg: '<svg/>' };
    } },
  };
  await runInNewContext(runtime, context);
  assert.deepEqual(calls.map(c => c.source), [good.source.textContent, bad.source.textContent]);
  assert.equal(good.output.hidden, false); assert.equal(good.status.hidden, true);
  assert.equal(good.output.children[0], root);
  assert.equal(bad.output.hidden, true); assert.equal(bad.status.hidden, false);
  assert.equal(bad.message.textContent, 'Diagram could not be rendered.');
  assert.equal(bad.fallback.href, 'source.md');
  assert.ok(figures.every(f => f.source.hidden));
  context.mermaid.initialize = () => { throw Error('runtime failed'); };
  await runInNewContext(runtime, context);
  for (const f of figures) assert.equal(f.message.textContent, 'Diagram could not be rendered.');
});

test('full backlog is a rich table with anchored identities, complete criteria and separate review context', async () => {
  const { renderSlices } = await import('./slices.mjs');
  const input = { version: 1, title: 'Review drafts', slices: [
    { id: 'S-1', title: 'Save a draft', summary: 'Keep work for later',
      content: '**As a** writer, **I want** to save, **so that** I can return.\n\n- **Given** a draft\n  **When** I save\n  **Then** its text persists\n\n```gherkin\nGiven saved text\nWhen reopened\nThen it is restored\n```\n\n<script>alert(1)</script>',
      preparation: 'Needs refinement', open_items: ['How long are drafts kept?'], hard: [], recommended: [] },
    { id: 'S-2', title: 'Measure recovery', summary: 'Recovery evidence', kind: 'spike',
      content: 'Time-box: one day.\n\nProduce recovery measurements and a go/no-go decision.',
      hard: ['S-1'], reasons: { 'S-1': 'Provides saved drafts.' } },
  ] };
  const result = renderSlices(input, 'review');
  const html = renderArtifactPreview(result.files[result.overview] + '\n\n## Publication results\n\nStill local.', options);
  const table = html.match(/<table class="backlog-table">([\s\S]*?)<\/table>/)?.[1];
  assert.ok(table, 'the full backlog is rendered as a table');
  const rows = [...table.matchAll(/<tr><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><td>([\s\S]*?)<\/td><\/tr>/g)];
  assert.equal(rows.length, 2);
  const [, identity, requirements, context] = rows[0];
  assert.match(identity, /id="s-1"/); assert.match(identity, /Save a draft/);
  assert.match(identity, /href="#slice-summary"/); assert.match(identity, /review-S-1-save-a-draft.md/);
  assert.match(requirements, /<strong>As a<\/strong> writer/);
  assert.match(requirements, /<ul>[\s\S]*<strong>Given<\/strong>/);
  assert.match(requirements, /class="language-gherkin"/);
  assert.match(requirements, /&lt;script&gt;alert/);
  assert.doesNotMatch(requirements, /<script>|Readiness:|How long are drafts kept/);
  assert.match(context, /Needs refinement/); assert.match(context, /How long are drafts kept/);
  assert.match(rows[1][2], /Produce recovery measurements and a go\/no-go decision/);
  assert.match(rows[1][3], /href="#s-1"/); assert.match(rows[1][3], /Provides saved drafts/);
  assert.match(html.slice(html.indexOf('</table>', html.indexOf('class="backlog-table"'))), /Publication results/);
  assert.doesNotMatch(renderArtifactPreview('## Full slice backlog\n\nNo slices saved.', options), /class="backlog-table"/);
});
