#!/usr/bin/env node
// The full, masked structure of one logged message, as flow-page `lines`. Usage:
//   message-lines.mjs <raw.json> --message '<start of the log message>' [--label <service>] [--at HH:MM:SS.mmm] [--max 400]
// <raw.json> = the raw file timeline.mjs or csv-timeline.mjs names on its "raw:" line (already masked).
// When several lines match, the longest is used. Reads only that file; prints a JSON array.
import { readFileSync } from 'node:fs';
import { inspectToLines } from '../lib/message-lines.mjs';
import { UsageError, parseCli, runCli } from '../lib/cli.mjs';

await runCli(async () => {
  const { values, positionals } = parseCli({
    message: { type: 'string' },
    label: { type: 'string' },
    at: { type: 'string' },
    max: { type: 'string', default: '400' },
  }, { requireEnv: false });
  const [path] = positionals;
  if (!path || !values.message) throw new UsageError("usage: message-lines.mjs <raw.json> --message '<start of the log message>' [--label <service>] [--at HH:MM:SS.mmm]");
  const hits = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(hits)) throw new UsageError(`${path} is not a raw timeline file (a JSON list of log lines)`);
  const clock = (hit) => new Date(hit.timestamp ?? 0).toISOString().slice(11, 23);
  const size = (hit) => (typeof hit.params === 'string' ? hit.params : JSON.stringify(hit.params ?? '')).length;
  const matching = hits
    .filter((hit) => String(hit.message ?? '').startsWith(values.message))
    .filter((hit) => !values.label || hit.label === values.label)
    .filter((hit) => !values.at || clock(hit).startsWith(values.at));
  if (!matching.length) throw new Error(`no log line in ${path} starts with "${values.message}"${values.label ? ` from ${values.label}` : ''}${values.at ? ` at ${values.at}` : ''}`);
  const hit = matching.sort((a, b) => size(b) - size(a))[0];
  const lines = inspectToLines(hit.params ?? '', { max: Math.max(1, Number.parseInt(values.max, 10) || 400) });
  process.stdout.write(`${JSON.stringify(lines)}\n`);
});
