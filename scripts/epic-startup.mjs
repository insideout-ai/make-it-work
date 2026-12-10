import { artifactJoin } from './lib/artifact-path.mjs';

export function epicStartup(initialized) {
  const { run, directory, state } = initialized;
  if (state.workflow !== 'epic') return {};
  const dashboard = artifactJoin(directory, 'dashboard.html');
  const target = encodeURI(dashboard).replace(/[?#]/g, encodeURIComponent);
  const startup_message = `[Open Epic dashboard](<${target}>)`;
  return { startup_version: 1, startup_message, run, directory, workflow: 'epic',
    state_path: artifactJoin(directory, 'state.json'), dashboard,
    phase: state.phase, status: state.status,
    next_action: { type: 'assistant_message', delivery_status: 'not_sent', text: startup_message,
      instruction: 'Emit this exact clickable link now as a standalone assistant response with no tools, then finish the response. Tool output has NOT sent it. The Stop hook verifies chat and continues intake automatically without a user reply.' },
    continuation: 'continue_epic_intake_without_user_reply' };
}
