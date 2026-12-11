// Existing lifecycle fixtures represent saved runs predating grouped outputs.
import { readFile, writeFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { initializeWorkflow } from '../../skills/implement/scripts/workflow.mjs';
import { generateDashboard } from '../../skills/implement/scripts/render-status.mjs';

export async function initializeFlatWorkflow(...args) {
  const result = await initializeWorkflow(...args);
  const directory = path.dirname(result.state);
  const markerFile = path.join(directory, 'miw-run.json');
  const marker = JSON.parse(await readFile(markerFile, 'utf8'));
  delete marker.artifact_layout_version;
  delete marker.workflow;
  await writeFile(markerFile, JSON.stringify(marker));
  await writeFile(result.state, (await readFile(result.state, 'utf8')).replace(/^artifact_layout_version: 1\n/m, ''));
  delete result.fields.artifact_layout_version;
  delete result.output_directories;
  for (const category of ['artifacts', 'reports', 'previews']) await rm(path.join(directory, category), { recursive: true, force: true });
  await generateDashboard(result.state);
  return result;
}
