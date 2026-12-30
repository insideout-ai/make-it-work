#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { access, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { parseState } from './render-status.mjs';

const run = promisify(execFile);

/** Open a visual-flow run's dashboard in the person's browser. Not opening it is an answer, never a failure. */
export async function openDashboard(statePath, { platform = process.platform, env = process.env, exec = run } = {}) {
  const state = path.resolve(statePath);
  const dashboard = state.replace(/-state\.md$/, '-status.html');
  const skipped = (reason) => ({ opened: false, dashboard, reason });
  if (dashboard === state) throw new Error('--state must name a workflow state file.');
  const { fields } = parseState(await readFile(state, 'utf8'), state);
  if (fields.visual_flow_version !== '1') return skipped('This run has no visual flow.');
  if (fields.autonomy === 'autopilot') return skipped('Autopilot does not open a browser.');
  if (env.CI || env.SSH_CONNECTION || env.SSH_TTY) return skipped('No local browser in this session.');
  const command = platform === 'darwin' ? 'open' : platform === 'linux' && (env.DISPLAY || env.WAYLAND_DISPLAY) ? 'xdg-open' : null;
  if (!command) return skipped('No supported browser command.');
  try {
    await access(dashboard);
    await exec(command, [dashboard], { timeout: 10_000 });
    return { opened: true, dashboard };
  } catch (error) { return skipped(`The browser did not open: ${error.message}`); }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [flag, state, ...rest] = process.argv.slice(2);
  if (flag !== '--state' || !state || rest.length) {
    console.error('Usage: node open-dashboard.mjs --state <state>');
    process.exitCode = 1;
  } else {
    try { console.log(JSON.stringify(await openDashboard(state))); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
