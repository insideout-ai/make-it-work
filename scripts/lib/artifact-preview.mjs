import path from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { Marked } from '../vendor/marked/marked.mjs';
import { artifactPath } from './artifact-path.mjs';
import { artifactDirectory, atomicWrite } from './artifacts.mjs';
import { escapeHtml as escape } from './workflow-dashboard.mjs';
import { jsonArtifactMarkdown } from './json-artifact-preview.mjs';

let diagramScripts;
function diagramRuntime() {
  if (!diagramScripts) {
    // Escape script-tokenizer delimiters before hashing the exact embedded bytes.
    const safeScript = text => text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
    const scripts = [
      readFileSync(new URL('../vendor/mermaid/mermaid.tiny.txt', import.meta.url), 'utf8'),
      readFileSync(new URL('./artifact-diagrams-client.txt', import.meta.url), 'utf8'),
    ].map(safeScript);
    diagramScripts = {
      policy: scripts.map(script => "'sha256-" + createHash('sha256').update(script).digest('base64') + "'").join(' '),
      html: scripts.map(script => `<script>${script}</script>`).join('\n'),
    };
  }
  return diagramScripts;
}

const encodePath = (value) => value.split(path.sep).map(encodeURIComponent).join('/');
const unescape = (value) => value.replace(/&(amp|quot|#39|lt|gt);/g, (_, entity) => ({ amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' })[entity]);
const inside = (base, file) => { const relative = path.relative(base, file); return relative && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative); };

// Allow ordinary document navigation, never executable or data URLs. Decode
// entities before checking: Markdown can spell javascript: as javascript&#58;.
function safeUrl(value, image = false) {
  let check = value.replace(/&#(x[0-9a-f]+|[0-9]+);?/gi, (_, code) => {
    const number = code[0].toLowerCase() === 'x' ? parseInt(code.slice(1), 16) : Number(code);
    return number <= 0x10ffff ? String.fromCodePoint(number) : '';
  }).replace(/&colon;?/gi, ':').replace(/&(?:tab|newline);?/gi, '').replace(/[\s\u0000-\u001f\u007f]/g, '');
  try { check = decodeURIComponent(check).replace(/[\s\u0000-\u001f\u007f]/g, ''); } catch { return null; }
  if (check.startsWith('//') || check.includes('\\')) return null;
  const scheme = check.match(/^([a-z][a-z0-9+.-]*):/i)?.[1]?.toLowerCase();
  if (scheme && !(image ? [] : ['https', 'http', 'mailto']).includes(scheme)) return null;
  // Remote images use alt text instead: previews remain offline and do not make
  // network requests just because a document mentions an external image.
  if (image && (scheme || check.startsWith('/'))) return null;
  return value;
}

export function renderArtifactPreview(markdown, { filename, sourcePath = filename, dashboardHref, originalHref, originalLabel = 'Open original Markdown', wideTables = false, resolveUrl = value => value }) {
  let hasDiagrams = false;
  const slugs = new Map();
  const parser = new Marked({ gfm: true, renderer: {
    html({ text }) { return escape(text); },
    code(token) {
      if (token.lang?.trim().split(/\s+/)[0].toLowerCase() !== 'mermaid') return this.constructor.prototype.code.call(this, token);
      hasDiagrams = true;
      return `<figure class="diagram"><p class="diagram-status" role="status"><span>Diagram preview requires JavaScript.</span> <a href="${escape(originalHref)}">Open original Markdown</a></p><div class="diagram-output" role="region" aria-label="Diagram" tabindex="0" hidden></div><pre class="diagram-source" hidden>${escape(token.text)}</pre></figure>\n`;
    },
    heading({ tokens, depth }) {
      const text = this.parser.parseInline(tokens);
      const base = text.replace(/<[^>]*>/g, '').toLowerCase().replace(/[^\p{L}\p{N}_\s-]/gu, '').trim().replace(/\s/g, '-') || 'section';
      const count = slugs.get(base) ?? 0;
      slugs.set(base, count + 1);
      return `<h${depth} id="${escape(base + (count ? `-${count}` : ''))}">${text}</h${depth}>\n`;
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      const url = safeUrl(href);
      const resolved = url === null ? null : resolveUrl(url);
      return url === null ? text : `<a href="${escape(resolved)}"${title ? ` title="${escape(title)}"` : ''}>${text}</a>`;
    },
    image({ href, title, text }) {
      const url = safeUrl(href, true);
      const resolved = url === null ? null : resolveUrl(url);
      return url === null ? escape(text) : `<img src="${escape(resolved)}" alt="${escape(text)}"${title ? ` title="${escape(title)}"` : ''} loading="lazy">`;
    },
    table(token) { return `<div class="table-scroll" role="region" aria-label="Document table" tabindex="0">${this.constructor.prototype.table.call(this, token)}</div>`; },
  } });
  const tokens = parser.lexer(markdown);
  const renderPlain = (parts) => {
    parts.links = tokens.links;
    return parser.parser(parts);
  };
  const renderInline = token => renderPlain([{ type: 'paragraph', tokens: token.tokens }]).replace(/^<p>|<\/p>\n$/g, '');
  const renderTokens = (parts) => {
    const start = parts.findIndex(t => t.type === 'heading' && t.depth === 2 && t.text === 'Use Cases & Requirements');
    if (start < 0) return renderPlain(parts);
    let end = parts.findIndex((t, i) => i > start && t.type === 'heading' && t.depth <= 2);
    if (end < 0) end = parts.length;
    const cases = [];
    const groups = new Map();
    for (let i = start + 1; i < end; i += 1) {
      const token = parts[i];
      if (token.type !== 'heading') continue;
      if (!/^UC[-\u2011\u2013]?\d+\b/i.test(token.text.replace(/\*|`/g, ''))) {
        groups.set(token.depth, token);
        for (const depth of groups.keys()) if (depth > token.depth) groups.delete(depth);
        continue;
      }
      let stop = parts.findIndex((t, index) => index > i && index < end && t.type === 'heading' && t.depth <= token.depth);
      if (stop < 0) stop = end;
      const group = [...groups].filter(([depth]) => depth < token.depth).sort((a, b) => b[0] - a[0])[0]?.[1];
      cases.push({ start: i, end: stop, group });
      i = stop - 1;
    }
    if (!cases.length) return renderPlain(parts);
    const before = renderPlain(parts.slice(0, start + 1));
    let cursor = start + 1;
    const rows = [], details = [];
    for (const entry of cases) {
      details.push(renderPlain(parts.slice(cursor, entry.start)));
      const heading = renderPlain([parts[entry.start]]);
      const id = heading.match(/ id="([^"]+)"/)[1];
      const title = renderInline(parts[entry.start]);
      const body = parts.slice(entry.start + 1, entry.end);
      const first = body.find(t => t.type !== 'space');
      const summary = first?.type === 'paragraph' && !/^\*\*Acceptance Criteria/i.test(first.text) ? renderPlain([first]) : '—';
      const group = entry.group ? renderInline(entry.group) : '—';
      rows.push(`<tr><td><a href="#${id}">${title}</a></td><td>${group}</td><td>${summary}</td></tr>`);
      details.push(`<details class="use-case" id="${id}"><summary>${heading.replace(/ id="[^"]+"/, '').trim()}</summary>${renderPlain(body)}</details>`);
      cursor = entry.end;
    }
    const table = `<div class="table-scroll" role="region" aria-label="Use case summary" tabindex="0"><table class="use-case-table"><thead><tr><th scope="col">Use case</th><th scope="col">Group</th><th scope="col">Summary</th></tr></thead><tbody>${rows.join('\n')}</tbody></table></div>`;
    return before + table + details.join('\n') + renderPlain(parts.slice(cursor, end)) + renderTokens(parts.slice(end));
  };
  const backlogStart = tokens.findIndex(t => t.type === 'heading' && t.depth === 2 && t.text === 'Full slice backlog');
  let content;
  if (backlogStart < 0) content = renderTokens(tokens);
  else {
    let end = tokens.findIndex((t, i) => i > backlogStart && t.type === 'heading' && t.depth <= 2);
    if (end < 0) end = tokens.length;
    const starts = tokens.flatMap((t, i) => i > backlogStart && i < end && t.type === 'heading'
      && t.depth === 3 && /^S-[1-9]\d*$/.test(t.text) ? [i] : []);
    if (!starts.length) content = renderTokens(tokens);
    else {
      const before = renderTokens(tokens.slice(0, starts[0]));
      const contextHeadings = new Set(['Open items', 'Parallel suitability', 'Architecture context', 'Detailed-design context', 'Hard prerequisites', 'Recommended after']);
      const rows = starts.map((start, i) => {
        const section = tokens.slice(start + 1, starts[i + 1] ?? end);
        const title = section.findIndex(t => t.type !== 'space');
        const isTitle = section[title]?.type === 'paragraph' && section[title].tokens?.length === 1 && section[title].tokens[0].type === 'strong';
        const body = section.slice(isTitle ? title + 1 : 0);
        const nav = body.findIndex(t => t.type === 'paragraph' && t.tokens?.some(x => x.type === 'link' && x.text === 'Back to slice index')
          && t.tokens.some(x => x.type === 'link' && x.text === 'Open individual Markdown'));
        const navigation = nav >= 0 ? body.splice(nav, 1) : [];
        const context = body.findIndex(t => (t.type === 'heading' && t.depth >= 4 && contextHeadings.has(t.text))
          || (t.type === 'paragraph' && t.tokens?.[0]?.type === 'strong' && t.tokens[0].text === 'Readiness:'));
        const identity = renderTokens([tokens[start], ...(isTitle ? [section[title]] : []), ...navigation]);
        const requirements = renderTokens(context < 0 ? body : body.slice(0, context));
        const review = context < 0 ? '' : renderTokens(body.slice(context));
        return `<tr><td>${identity}</td><td>${requirements}</td><td>${review}</td></tr>`;
      });
      content = before
        + `<div class="table-scroll" role="region" aria-label="Full slice backlog" tabindex="0"><table class="backlog-table"><colgroup><col class="backlog-identity"><col class="backlog-requirements"><col class="backlog-context"></colgroup><thead><tr><th scope="col">Slice</th><th scope="col">Story / objective and acceptance criteria</th><th scope="col">Readiness and context</th></tr></thead><tbody>${rows.join('\n')}</tbody></table></div>`
        + renderTokens(tokens.slice(end));
    }
  }
  const runtime = hasDiagrams ? diagramRuntime() : null;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; ${runtime ? `script-src ${runtime.policy}; ` : ''}style-src 'unsafe-inline'; img-src file: 'self'; base-uri 'none'; form-action 'none'">
<title>${escape(filename)} — Make-It-Work</title>
<style>
  :root { color-scheme: light; --ink: #1a1a1a; --muted: #596773; --blue: #096bae; --line: #dce3e9; --paper: #fff; --canvas: #f3f6f9; }
  * { box-sizing: border-box; }
  body { margin: 0; color: var(--ink); background: var(--canvas); font: 17px/1.7 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  a { color: var(--blue); text-underline-offset: .18em; }
  a:hover { text-decoration-thickness: 2px; }
  :focus-visible { outline: 2px solid var(--blue); outline-offset: 4px; }
  .reader-nav { padding: 22px 56px; display: flex; align-items: center; flex-wrap: wrap; gap: 12px 24px; font-size: 14px; }
  .reader-nav .filename { flex: 1; color: var(--muted); overflow-wrap: anywhere; min-width: 140px; }
  main { margin: 0 24px 48px; padding: 32px; background: var(--paper); border: 1px solid var(--line); border-top: 3px solid var(--blue); border-radius: 4px; }
  article { overflow-wrap: anywhere; }
  h1, h2, h3, h4, h5, h6 { line-height: 1.25; scroll-margin-top: 24px; }
  h1 { font-size: 2.05rem; letter-spacing: -.025em; margin: 0 0 1.5rem; }
  h2 { font-size: 1.4rem; margin: 2.5rem 0 1rem; padding-bottom: .5rem; border-bottom: 1px solid var(--line); }
  h3 { font-size: 1.1rem; margin-top: 2rem; }
  p, ul, ol, blockquote { margin: 1rem 0; }
  li + li { margin-top: .35rem; }
  li > p { margin: .5rem 0; }
  code { font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace; font-size: .86em; background: #edf2f7; padding: .15em .35em; border-radius: 3px; }
  pre { margin: 1.5rem 0; padding: 20px 24px; background: #f3f6f9; border: 1px solid var(--line); border-radius: 4px; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 4; }
  pre code { padding: 0; background: transparent; border-radius: 0; }
  .diagram { margin: 1.5rem 0; }
  .diagram-output { overflow-x: auto; padding: 20px; border: 1px solid var(--line); border-radius: 4px; background: #fafcfe; }
  .diagram-output svg { display: block; max-width: none !important; height: auto; margin: auto; }
  .diagram-source[hidden] { display: none; }
  @media print { .diagram-output svg { max-width: 100% !important; } }
  .table-scroll { overflow-x: auto; margin: 1.5rem 0; }
  table { width: 100%; border-collapse: collapse; font-size: .9rem; line-height: 1.5; }
  th, td { text-align: left; padding: 12px 16px; border: 1px solid var(--line); vertical-align: top; min-width: ${wideTables ? '130px' : '100px'}; }
  ${wideTables ? 'td { white-space: pre-wrap; }' : ''}
  th { background: #edf2f7; font-weight: 600; }
  tr:nth-child(even) td { background: #f8fafc; }
  .backlog-table { table-layout: fixed; min-width: 900px; }
  .backlog-identity { width: 18%; }
  .backlog-requirements { width: 46%; }
  .backlog-context { width: 36%; }
  .backlog-table td > :first-child { margin-top: 0; }
  .backlog-table td > :last-child { margin-bottom: 0; }
  .use-case-table td > p { margin: 0; }
  .use-case { margin: 1rem 0; padding: 16px 20px; border: 1px solid var(--line); border-radius: 4px; scroll-margin-top: 24px; }
  .use-case summary { cursor: pointer; color: var(--blue); }
  .use-case summary > :is(h3, h4, h5, h6) { display: inline; margin: 0; font-size: 1.1rem; }
  .use-case:target { border-color: var(--blue); }
  @media print { .use-case::details-content { display: block; } }
  blockquote { border-left: 3px solid var(--blue); padding: .1rem 1.25rem; color: var(--muted); margin-left: 0; }
  img { max-width: 100%; height: auto; }
  hr { border: 0; border-top: 1px solid var(--line); margin: 2rem 0; }
  input[type="checkbox"] { accent-color: var(--blue); }
  @media (max-width: 640px) { body { font-size: 16px; } .reader-nav { padding: 18px 20px; } .filename { order: 3; flex-basis: 100% !important; } main { margin: 0 0 32px; border-left: 0; border-right: 0; border-radius: 0; padding: 30px 20px 44px; } h1 { font-size: 1.65rem; } pre { padding: 14px; } th, td { padding: 10px; } }
  @media print { body { background: white; } .reader-nav { display: none; } main { max-width: none; margin: 0; border: 0; padding: 0; } article { max-width: none; } pre, tr { break-inside: avoid; } }
</style>
</head>
<body>
<nav class="reader-nav" aria-label="Artifact navigation"><a href="${escape(dashboardHref)}">Back to dashboard</a><span class="filename">Source: ${escape(sourcePath)}</span><a href="${escape(originalHref)}">${escape(originalLabel)}</a></nav>
<main><article>${content}</article></main>
${runtime?.html ?? ''}
</body>
</html>\n`;
}

export function renderJsonArtifactPreview(source, options) {
  const { markdown, completeJson } = jsonArtifactMarkdown(source, options.filename);
  const html = renderArtifactPreview(markdown, { ...options, originalLabel: 'Open original JSON', wideTables: true });
  // Only this generated disclosure is trusted HTML. All record content is escaped.
  return html.replace('</article>', () => `<details><summary>Complete JSON / source</summary><pre><code>${escape(completeJson)}</code></pre></details></article>`);
}

// Work on the finished dashboard so every Markdown and JSON link is covered, including
// audit and feedback links and links rewritten for versioned artifact naming.
export async function generateArtifactPreviews(html, { dashboardPath, previewDirectory, sourceRoot }) {
  const directory = path.dirname(dashboardPath);
  const base = await realpath(directory);
  const previews = new Map();
  const matches = [...html.matchAll(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g)];
  for (const match of matches) {
    if (/\sdownload(?:\s|=|>)/i.test(match[0])) continue;
    if (previews.has(match[1])) continue;
    let href;
    const parts = unescape(match[1]).match(/^([^?#]+)(\?[^#]*)?(#.*)?$/);
    if (!parts) continue;
    try { href = decodeURIComponent(parts[1]); } catch { continue; }
    const relative = href, suffix = (parts[2] ?? '') + (parts[3] ?? '');
    if (!/\.(md|json)$/i.test(relative) || /^[a-z][a-z0-9+.-]*:|^[\/\\]/i.test(relative) || relative.includes('\\')) continue;
    const source = path.resolve(artifactPath(path.resolve(directory, relative)));
    if (!inside(path.resolve(directory), source)) continue;
    try {
      if (!(await lstat(source)).isFile() || !inside(base, await realpath(source))) continue;
      let previewPath = artifactPath(`${source}.preview.html`);
      if (previewDirectory) {
        const relativePreview = path.join(previewDirectory, `${path.relative(directory, source)}.preview.html`);
        const parent = await artifactDirectory(directory, path.dirname(relativePreview));
        previewPath = path.join(parent, path.basename(relativePreview));
      }
      const previewParent = path.dirname(previewPath);
      const resolveUrl = value => {
        if (!previewDirectory || /^[a-z][a-z0-9+.-]*:|^[#\/]/i.test(value)) return value;
        const match = value.match(/^([^?#]*)(.*)$/);
        try {
          return encodePath(path.relative(previewParent, path.resolve(path.dirname(source), decodeURIComponent(match[1] || path.basename(source))))) + match[2];
        } catch { return value; }
      };
      const contents = await readFile(source, 'utf8');
      const render = /\.json$/i.test(source) ? renderJsonArtifactPreview : renderArtifactPreview;
      await atomicWrite(previewPath, render(contents, {
        filename: path.basename(source), sourcePath: path.relative(sourceRoot ?? directory, source).split(path.sep).join('/'), originalHref: encodePath(path.relative(previewParent, source)), resolveUrl,
        dashboardHref: encodePath(path.relative(previewParent, dashboardPath)),
      }));
      previews.set(match[1], encodePath(path.relative(directory, previewPath)) + suffix);
    } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  return html.replace(/<a\b[^>]*\bhref="([^"]+)"[^>]*>/g, (tag, href) => {
    if (/\sdownload(?:\s|=|>)/i.test(tag) || !previews.has(href)) return tag;
    return tag.replace(`href="${href}"`, `href="${escape(previews.get(href))}"`)
      .replace(/\s(?:target|rel)="[^"]*"/g, '').replace(/>$/, ' target="_blank" rel="noopener noreferrer">');
  });
}
