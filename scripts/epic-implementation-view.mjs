import { batchOf, batchLive } from './lib/epic-batch-state.mjs';
import { attempts, activeAttempt } from './lib/epic-implementation-state.mjs';
import { escapeHtml as escape } from './lib/workflow-dashboard.mjs';
import { formatStageDuration } from './epic-timing.mjs';
import { refinementOnly } from './lib/epic-preparation.mjs';

const link = (file, label) => file ? `<a href="${escape(file.split('/').map(encodeURIComponent).join('/'))}">${label}</a>` : '—';
const timestamp = value => value ? `<span class="ts" data-ts="${escape(value)}">${escape(value)}</span>` : '—';
const elapsed = observation => Number.isFinite(observation?.elapsed_ms) && observation.elapsed_ms >= 0
  ? formatStageDuration(observation.elapsed_ms) : 'Unavailable';
function costSummary(cost) {
  if (cost?.status === 'partial' && Number.isFinite(cost.usd) && cost.usd >= 0) return `~$${cost.usd.toFixed(2)} (partial)`;
  return cost?.status === 'calculating' ? 'Calculating…' : 'Unavailable';
}
export const implementationActive = state => batchLive(batchOf(state)) || attempts(state).some(activeAttempt);
// Only the latest attempt for each current slice contributes to Epic progress.
export function implementationSummary(state) {
  const records = attempts(state);
  const current = (state.slices ?? []).map(slice => ({ slice, record: records.filter(a => a.slice_id === slice.id).at(-1) }));
  const completed = current.filter(({ record }) => record?.status === 'Complete' && !record.needs_reconciliation).length;
  const waiting = current.filter(({ record }) => !record?.needs_reconciliation && ['Paused', 'Prepared'].includes(record?.status)).length;
  const batch = batchOf(state);
  const latest = current.map(({ record }) => record).filter(Boolean);
  const result = { records, current, completed, waiting, total: current.length, batch,
    status: 'Optional · Not started', tone: 'optional', active: false, record: null };
  if (state.phase !== 'complete' || state.status !== 'Complete') return result;
  const set = (status, tone, record = null) => Object.assign(result, { status, tone, active: ['running', 'waiting', 'attention'].includes(tone), record });
  const reconcile = latest.find(a => a.needs_reconciliation);
  if (reconcile) return set('Needs reconciliation', 'attention', reconcile);
  const child = latest.find(a => ['Prepared', 'Launch unconfirmed', 'Session started', 'In Progress', 'Paused', 'Session exited'].includes(a.status));
  if (child) {
    if (child.session_exit && !['Paused', 'Prepared'].includes(child.status)) return set('Session exited', 'attention', child);
    const status = { Prepared: 'Waiting for launch approval', 'Session started': 'Starting session', Paused: 'Waiting for input' }[child.status] ?? child.status;
    return set(status, ['Prepared', 'Paused'].includes(child.status) ? 'waiting' : child.status === 'Session exited' ? 'attention' : 'running', child);
  }
  const failed = latest.find(a => ['Stopped', 'Launch failed'].includes(a.status));
  if (failed) return set(failed.status, 'attention', failed);
  const allComplete = result.total > 0 && completed === result.total;
  if (allComplete && (!batch?.shared || (batch.status === 'Complete' && batch.finalization?.status === 'complete'
      && current.every(({ slice, record }) => batch.slice_ids.includes(slice.id)
        && batch.checkpoints?.[slice.id]?.plan.attempt_id === record.attempt_id)))) return set('Complete', 'complete');
  if (batch?.status === 'Prepared') return set('Waiting for launch approval', 'waiting');
  if (batch?.status === 'Waiting for input') return set('Waiting for input', 'waiting');
  if (batch?.status === 'Paused') return set('Paused', 'waiting');
  if (batch?.status === 'Cancelled') return set('Cancelled', 'neutral');
  if (allComplete && batch?.shared) {
    if (batch.finalization?.status === 'failed') return set('Combined validation failed', 'attention');
    return set('Finalizing Epic', 'running');
  }
  if (batch?.status === 'Running') return set('In progress', 'running');
  if (latest.some(a => a.status === 'Cancelled')) return set('Cancelled', 'neutral');
  if (completed) return set('Ready for next slice', 'neutral');
  return result;
}

export function renderImplementationStep(state) {
  if (state.workflow === 'architecture') return '';
  if (refinementOnly(state)) return `<li class="phase-step outside-scope">
    <span class="line" aria-hidden="true"></span>
    <span class="phase-dot" aria-hidden="true"></span>
    <span class="phase-label">Implement slices<span class="phase-skill">(implement)</span></span>
    <span class="phase-status muted">Outside this run</span>
  </li>`;
  const summary = implementationSummary(state);
  const { status, tone, active, record, batch } = summary;
  const complete = tone === 'complete';
  const dot = complete ? 'passed' : tone === 'attention' ? 'failed' : tone === 'waiting' ? 'current paused' : tone === 'running' ? 'current' : tone === 'optional' ? 'optional' : '';
  const target = state.implementation_orchestration || (state.phase === 'complete' && state.status === 'Complete');
  const label = 'Implement slices';
  const savedAt = record?.observation?.checkpoint_at ?? record?.created_at ?? batch?.updated_at;
  const freshness = active ? `<small data-implementation-updated="${escape(savedAt ?? '')}">Last saved observation</small>` : '';
  return `<li class="phase-step${tone === 'optional' ? ' optional-step' : ''}"${active ? ' aria-current="step"' : ''}>
    <span class="line${complete ? ' line-green' : ''}" aria-hidden="true"></span>
    <span class="phase-dot ${dot}" aria-hidden="true">${complete ? '✓' : tone === 'attention' ? '!' : ''}</span>
    <span class="phase-label${active ? ' current-label' : ''}">${target ? `<a href="#slice-implementation">${label}</a>` : label}<span class="phase-skill">(implement)</span></span>
    <span class="phase-status ${complete ? 'status-complete' : tone === 'waiting' || tone === 'attention' ? 'status-paused' : tone === 'running' ? 'status-in-progress' : ''}">${escape(status)}</span>
    <small>${summary.completed}/${summary.total} complete</small>
    ${record ? `<small>${escape(record.slice_id)}${record.observation?.dashboard ? ` · ${link(record.observation.dashboard, 'Implementation dashboard')}` : ''}</small>` : ''}
    ${freshness}
  </li>`;
}

export function renderImplementations(state) {
  if (!state.implementation_orchestration) return state.workflow !== 'architecture' && state.phase === 'complete' && state.status === 'Complete'
    ? '<section aria-label="Slice implementation progress" id="slice-implementation" tabindex="-1"><h2>Implementation</h2><p>Implementation has not started.</p></section>' : '';
  const { records, current, completed, waiting, batch } = implementationSummary(state);
  const rows = current.map(({ slice, record: a }) => {
    const o = a?.observation;
    const status = a?.needs_reconciliation ? 'Needs reconciliation' : a?.status === 'Prepared' ? 'Waiting for launch approval' : a?.status === 'Paused' ? 'Waiting for input' : a?.status ?? 'Not started';
    return `<tr><td>${escape(slice.id)} — ${escape(slice.title)}</td><td>${escape(status)}${a?.session_exit ? `<small>Session exited (${escape(a.session_exit.code)})</small>` : ''}</td>
      <td>${escape(o?.phase ?? '—')}${o?.activity ? `<small>${escape(o.activity)}</small>` : ''}</td>
      <td>${escape(a?.warning ?? o?.scope_warning ?? o?.waiting ?? (a?.needs_reconciliation ? 'Reconcile this attempt before launch' : a?.status === 'Prepared' ? 'Launch session / Choose another slice / Not now' : '—'))}</td>
      <td title="Elapsed time includes waits and pauses; measured through the saved checkpoint.">${o ? elapsed(o) : '—'}</td>
      <td${o?.cost?.reason ? ` title="${escape(o.cost.reason)}"` : ''}>${o ? costSummary(o.cost) : '—'}${o?.cost?.path ? `<small>${link(o.cost.path, 'Cost details')}</small>` : ''}</td>
      <td>${timestamp(o?.checkpoint_at ?? a?.created_at)}${a && activeAttempt(a) ? `<small data-implementation-updated="${escape(o?.checkpoint_at ?? a.created_at)}">Last saved observation</small>` : ''}</td>
      <td>${link(o?.dashboard, 'Implementation dashboard')}${o?.package ? `<br>${link(o.package, 'Final package')}` : ''}</td>
      <td>${escape(a?.execution ? (batchOf(state)?.checkpoints?.[slice.id] ? 'Local checkpoint committed' : 'Local checkpoint pending') : o?.delivery?.lifecycle ?? o?.delivery?.status ?? 'Not recorded')}</td></tr>`;
  }).join('');
  const batchAction = batch && ['Prepared', 'Paused', 'Waiting for input'].includes(batch.status)
    ? `<p class="batch-action"><strong>${escape(batch.reason || batch.status)}</strong></p>` : '';
  const batchBlockers = batch?.blockers?.length
    ? `<ul>${batch.blockers.map(b => `<li>${escape(b.id ?? b.attempt ?? 'Slice')}: ${escape(b.reason ?? b.warning)}</li>`).join('')}</ul>` : '';
  const finalization = batch?.shared && batch.finalization;
  const validation = finalization && (finalization.package || (finalization.status && !/^pending$/i.test(finalization.status)))
    ? `<p>Combined validation: ${escape(finalization.status ?? 'Unavailable')}${finalization.package ? ` · ${link(finalization.package, 'Combined Epic package')}` : ''}</p>` : '';
  const batchDetails = batch ? `<details aria-label="Slice Autopilot batch"><summary>Execution details</summary>
    <p>Sequential Autopilot · ${escape(batch.status)}${batch.reason ? ` · ${escape(batch.reason)}` : ''}</p>
    ${batch.shared ? `<p>Shared Epic checkouts · ${Object.keys(batch.checkpoints ?? {}).length} checkpointed · ${escape(batch.shared.testing.mode)} · Publication: ${escape(batch.finalization?.publication ?? 'Not published')}</p>
      <ul>${batch.shared.repos.map(r => `<li>${escape(r.id)}: ${escape(r.branch)} · ${escape(r.root)}</li>`).join('')}</ul>` : ''}
    <p>Current slice: ${escape(records.find(a => a.attempt_id === batch.current_attempt)?.slice_id ?? 'None')} · Last coordinator checkpoint: ${timestamp(batch.updated_at)}. Saved status does not prove the coordinator is still running.</p>
    </details>` : '';
  const historical = records.filter(a => !current.some(c => c.record === a));
  return `<section aria-label="Slice implementation progress" id="slice-implementation" tabindex="-1"><h2>Implementation</h2>${batchAction}${batchBlockers}${validation}
    <p><strong>${completed} of ${state.slices.length} slices implemented</strong> · ${waiting} waiting for input.</p>
    <div class="table-scroll"><table><thead><tr><th>Slice</th><th>Implementation</th><th>Stage / activity</th><th>Waiting / blocker</th><th>Elapsed</th><th>Estimated cost</th><th>Last update</th><th>Details</th><th>Delivery</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${batchDetails}
    ${historical.length ? `<h3>Earlier / retired attempts</h3><ul>${historical.map(a => `<li>${escape(a.slice_id)} · ${escape(a.status)} · ${escape(a.attempt_id)} · ${link(a.observation?.dashboard, 'Dashboard')}</li>`).join('')}</ul>` : ''}
    </section><script>(() => { const refresh = () => { document.querySelectorAll('[data-implementation-updated]').forEach(el => { const at = Date.parse(el.dataset.implementationUpdated); el.textContent = !Number.isFinite(at) || Date.now() - at > 10800000 ? 'No recent update — current session state unknown' : 'Last saved observation'; }); }; refresh(); setInterval(refresh, 15000); })();</script>`;
}
