#!/usr/bin/env node
// Turns a flow spec into one self-contained HTML page. Usage:
//   render-flow.mjs <flow.json> [out.html] [--template diagram|lane|blocks]
// Default template: lane. Default output: the spec's name with .html (lane) or .<template>.html.
// Reads no log, database or network. Exit 0 ok, 1 unexpected error, 4 the spec was refused.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { renderFlow, isLegacy, FlowSpecError, TEMPLATES } from '../lib/flow.mjs';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    template: { type: 'string', default: 'lane' },
  },
});
const { template } = values;
const [spec_path, out_arg] = positionals;
if (!spec_path || !TEMPLATES[template]) {
  console.error(`usage: render-flow.mjs <flow.json> [out.html] [--template ${Object.keys(TEMPLATES).join('|')}]`);
  process.exit(1);
}

try {
  const suffix = template === 'lane' ? '.html' : `.${template}.html`;
  const out_path = out_arg ?? spec_path.replace(/(\.flow)?\.json$/, '') + suffix;
  const spec = JSON.parse(readFileSync(spec_path, 'utf8'));
  writeFileSync(out_path, renderFlow(spec, readFileSync(TEMPLATES[template], 'utf8')));
  // A flow folder holds a page and a chat built from real logs: masked, but not for a commit. The folder
  // ignores itself, so it stays out of git in any repository, whatever that repository ignores.
  const ignore = join(dirname(spec_path), '.gitignore');
  if (basename(spec_path) === 'flow.json' && !existsSync(ignore)) writeFileSync(ignore, '# Built from real logs by /visual-code-flow. Delete this file to commit the folder on purpose.\n*\n');
  console.log(out_path);
  // An older page still renders, but a new one must not slip through as one.
  if (isLegacy(spec)) console.error('note: this spec has no "schema" field, so it was rendered as an older page, without the current checks.');
} catch (error) {
  console.error(error.message);
  process.exit(error instanceof FlowSpecError ? 4 : 1);
}
