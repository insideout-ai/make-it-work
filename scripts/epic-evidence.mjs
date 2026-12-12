#!/usr/bin/env node
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { epicOutputDirectory, epicRelative } from './lib/epic-layout.mjs';
import { constants } from 'node:fs';
import { open } from 'node:fs/promises';
import { args, atomicWrite, cli, withLock } from './lib/artifacts.mjs';
import { artifactJoin } from './lib/artifact-path.mjs';
import { readFile } from './lib/artifact-io.mjs';
import { prepareFeedbackArchive } from './feedback-archive.mjs';
import { COST_COMPUTE_BUDGET_MS } from './lib/cost-limits.mjs';
import { computeCost } from './lib/cost-runner.mjs';
import { epicCostIntervals } from './lib/epic-stages.mjs';
import { epicEvidenceBinding, validateEpicEvidence, evidenceSettled } from './epic-evidence-state.mjs';
import { implementationOfferAction } from './epic-handoff.mjs';

const active = new Map();
const unavailable = reason => ({ status: 'unavailable', reason });
const missingPathLimitation = 'No runtime transcript path supplied; main and sub-agent transcripts could not be discovered.';
const missingTranscriptCost = 'No captured runtime transcript is available; pricing was not started.';

async function validateRecoveryTranscript(file) {
  if (!file || path.extname(file) !== '.jsonl') throw new Error('Recovery requires --transcript with a readable JSONL runtime transcript.');
  const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size === 0 || stat.size > 256 * 1024 * 1024) throw new Error('Recovery transcript must be a nonempty regular file within the 256 MiB capture limit.');
    const records = (await handle.readFile('utf8')).split('\n').filter(line => line.trim());
    if (!records.length || records.some(line => {
      try { const event = JSON.parse(line); return !event || typeof event.type !== 'string'; }
      catch { return true; }
    })) throw new Error('Recovery transcript must contain valid JSONL runtime records.');
  } finally { await handle.close(); }
}
export async function captureEpicEvidence({ root, run, transcriptPath, retryMissingTranscript = false, compute = computeCost, archive = prepareFeedbackArchive, enabled = process.env.MIW_ESTIMATE_COST !== '0', signal }) {
  if (retryMissingTranscript && !transcriptPath) return unavailable('Recovery transcript rejected: --retry-missing-transcript requires --transcript SESSION_JSONL.');
  const { inspectEpicRun, updateEpicRun } = await import('./epic-workflow.mjs');
  let inspected;
  try { inspected = await inspectEpicRun({ root, run }); }
  catch { return unavailable('Epic state could not be read; preparation remains unchanged.'); }
  const binding = epicEvidenceBinding(inspected.state);
  if (!binding) return { status: 'not-eligible' };
  if (inspected.problems.length) return unavailable('Reconcile changed Epic artifacts before capture.');
  const dir = inspected.directory, key = `${dir}:${binding.stateHash}`;
  if (active.has(key)) return active.get(key);
  const pending = (async () => {
    const result = await capture();
    // Optional capture failures must not prevent the implementation offer. Use
    // only a still-current, verified completion; all concurrent callers share it.
    try {
      const latest = await inspectEpicRun({ root, run });
      if (!latest.problems.length && epicEvidenceBinding(latest.state)?.stateHash === binding.stateHash) {
        return { ...result, ...implementationOfferAction(latest.state, root) };
      }
    } catch { /* Preserve the optional capture outcome if re-inspection fails. */ }
    return result;
  })();
  active.set(key, pending);
  try { return await pending; } finally { active.delete(key); }

  async function capture() {
    const suffix = `r${binding.revision}-${binding.stateHash.slice(0, 16)}`;
    let reports;
    try { reports = await epicOutputDirectory(dir, inspected.state, 'reports'); }
    catch { return unavailable('Session evidence output directory is unavailable; preparation remains complete.'); }
    const receiptPath = artifactJoin(reports, `epic-evidence-${suffix}.json`);
    let costPath = artifactJoin(reports, `epic-cost-${suffix}.json`);
    let receipt, receiptSource;
    async function save() {
      receipt.updatedAt = new Date().toISOString();
      await atomicWrite(receiptPath, JSON.stringify(receipt, null, 2) + '\n');
    }
    async function project(stage) {
      await updateEpicRun({ root, run, signal, event: { type: 'evidence', id: `evidence-${binding.stateHash}${receipt.recovery ? `-recovery-${receipt.recovery.id}` : ''}-${stage}`, outcome: receipt,
        reference: receipt.cost.path ?? receipt.archive.path ?? epicRelative(dir, receiptPath),
        text: stage === 'complete' ? (receipt.cost.status === 'partial' ? `Estimated preparation cost: ~$${receipt.cost.usd.toFixed(2)} (partial); session evidence captured.` : `Session evidence settled; preparation cost ${receipt.cost.status}.`) : stage === 'archive' ? 'Local transcript capture settled; calculating preparation cost.' : 'Preparing local session transcript ZIP.' } });
    }
    try {
      return await withLock(receiptPath, async () => {
        const latest = await inspectEpicRun({ root, run });
        if (epicEvidenceBinding(latest.state)?.stateHash !== binding.stateHash) return unavailable('Epic completion changed before capture.');
        // Receipt is authoritative if dashboard/state projection was interrupted.
        try {
          const handle = await open(receiptPath, constants.O_RDONLY | constants.O_NOFOLLOW);
          try {
            if (!(await handle.stat()).isFile()) throw new Error('Receipt is not regular');
            receiptSource = await handle.readFile('utf8');
            receipt = validateEpicEvidence(latest.state, JSON.parse(receiptSource));
          }
          finally { await handle.close(); }
        } catch (error) { if (error.code !== 'ENOENT') throw error; }
        let recovery;
        if (retryMissingTranscript && !receipt?.recovery) {
          if (!receipt || !evidenceSettled(receipt) || receipt.archive.status !== 'saved' || receipt.archive.capturedTranscripts !== 0 ||
              !receipt.archive.limitations?.includes(missingPathLimitation) || receipt.cost.status !== 'unavailable' || receipt.cost.reason !== missingTranscriptCost) {
            return unavailable('Recovery is only available for a settled missing-transcript-path capture of the current completion.');
          }
          try { await validateRecoveryTranscript(transcriptPath); }
          catch (error) { return unavailable(`Recovery transcript rejected: ${error.code ?? error.message}`); }
          const previousPath = artifactJoin(reports, `epic-evidence-${suffix}-before-recovery.json`);
          // Keep the original receipt and its ZIP/cost report. Only one explicit
          // recovery is allowed per completion; the canonical receipt records it.
          await atomicWrite(previousPath, receiptSource);
          recovery = { id: randomUUID().replaceAll('-', ''), previousReceipt: epicRelative(dir, previousPath), requestedAt: new Date().toISOString() };
          receipt = null;
          costPath = artifactJoin(reports, `epic-cost-${suffix}-recovery-${recovery.id}.json`);
        }
        if (receipt) {
          if (!evidenceSettled(receipt)) {
            // Owning lock has been released: the earlier attempt was interrupted.
            if (receipt.archive.status === 'capturing') receipt.archive = unavailable('Transcript capture was interrupted; it was not repeated.');
            if (['pending', 'calculating'].includes(receipt.cost.status)) receipt.cost = unavailable('Cost calculation was interrupted; it was not repeated.');
            await save();
          }
          await project('complete');
          return { ...receipt, reused: true };
        }
        receipt = { version: 1, ...binding, ...(recovery ? { recovery } : {}), startedAt: new Date().toISOString(), archive: { status: 'capturing' }, cost: { status: 'pending' } };
        await save();
        await project('started');
        let result;
        try { result = await archive({ root, runDirectory: dir, outputDirectory: reports, transcriptPath, run: { ...binding, pluginVersion: latest.state.plugin_version } }); }
        catch { result = unavailable('Transcript capture failed.'); }
        receipt.archive = result.status === 'saved' ? { status: 'saved', path: epicRelative(dir, result.archivePath), capturedTranscripts: result.capturedTranscripts, limitations: result.limitations ?? [] } : unavailable(result.reason ?? 'Transcript capture failed.');
        receipt.cost = !enabled ? { status: 'disabled' } : { status: 'calculating', startedAt: new Date().toISOString() };
        await save(); await project('archive');
        let estimate;
        if (!enabled) estimate = { status: 'disabled' };
        else if (receipt.archive.capturedTranscripts === 0) estimate = unavailable(missingTranscriptCost);
        else if (receipt.archive.status !== 'saved') estimate = unavailable('No saved transcript archive is available.');
        else {
          const runDirectory = path.join(path.resolve(root), 'make-it-work', run);
          const stateFile = artifactJoin(dir, 'state.json');
          const input = { ...binding, workflow: 'drive-the-epic', archivePath: path.join(dir, receipt.archive.path), phaseIntervals: epicCostIntervals(latest.state),
            runReferences: [run, `make-it-work/${run}`, dir, runDirectory, stateFile, `make-it-work/${run}/${path.basename(stateFile)}`] };
          try {
            const budget = Math.max(1, COST_COMPUTE_BUDGET_MS - (Date.now() - Date.parse(receipt.cost.startedAt)));
            let timer;
            try { estimate = await Promise.race([compute(input, budget), new Promise(resolve => {
              timer = setTimeout(() => resolve(unavailable('Cost calculation exceeded its execution limit.')), budget);
            })]); } finally { clearTimeout(timer); }
          } catch { estimate = unavailable('Cost calculator failed.'); }
        }
        const cost = { ...estimate, version: 1, ...binding, startedAt: receipt.cost.startedAt ?? receipt.startedAt, finishedAt: new Date().toISOString() };
        // Even unavailable/disabled reports are stable and explicit, never a zero.
        await atomicWrite(costPath, JSON.stringify(cost, null, 2) + '\n');
        receipt.cost = { ...cost, path: epicRelative(dir, costPath) };
        receipt = validateEpicEvidence(latest.state, receipt);
        await save(); await project('complete');
        return receipt;
      }, { signal });
    } catch (error) {
      // Never remove/take over another caller's lock or change preparation status.
      const result = unavailable(`Session evidence could not settle (${error.code ?? 'CAPTURE_FAILED'}); preparation remains complete. Reuse any saved receipt on explicit recovery.`);
      return { ...result, warning: result.reason };
    }
  }
}
cli(import.meta.url, async argv => {
  const retryMissingTranscript = argv.includes('--retry-missing-transcript');
  if (argv.filter(value => value === '--retry-missing-transcript').length > 1) throw new Error('Duplicate --retry-missing-transcript option.');
  const o = args(['capture', ...argv.filter(value => value !== '--retry-missing-transcript')], ['--root', '--run', '--transcript']);
  if (!o.root || !o.run) throw new Error('Usage: epic-evidence.mjs --root PROJECT --run RUN [--transcript SESSION_JSONL] [--retry-missing-transcript]');
  if (retryMissingTranscript && !o.transcript) throw new Error('--retry-missing-transcript requires --transcript SESSION_JSONL.');
  return captureEpicEvidence({ root: o.root, run: o.run, transcriptPath: o.transcript, retryMissingTranscript });
});
