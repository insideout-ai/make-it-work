// Build genuine pre-refinement state for compatibility tests and saved-run evals.
import { writeFile } from 'node:fs/promises';
import { artifactJoin } from '../lib/artifact-path.mjs';
import { initEpicRun as initCurrentEpicRun } from '../epic-workflow.mjs';
export async function initLegacyEpicRun(options) {
  const result = await initCurrentEpicRun(options);
  delete result.state.implementation_handoff_version;
  delete result.state.implementation_execution_version;
  delete result.state.implementation_handoff;
  delete result.state.design_layout_version;
  delete result.state.design_publication_version;
  delete result.state.design_folder;
  delete result.state.artifact_layout_version;
  delete result.state.quality_review_version;
  delete result.state.quality_pending;
  delete result.state.quality_history;
  delete result.state.quality_accepted;
  delete result.state.timing_version;
  delete result.state.stage_binding_version;
  delete result.state.activity_version;
  delete result.state.activity;
  delete result.state.evidence_version;
  delete result.state.evidence_history;
  delete result.state.refinement_version;
  delete result.state.questions;
  delete result.state.followup;
  await writeFile(artifactJoin(result.directory, 'state.json'), JSON.stringify(result.state, null, 2) + '\n');
  return result;
}
