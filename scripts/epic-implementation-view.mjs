import { batchOf, batchLive } from './lib/epic-batch-state.mjs';
import { attempts, activeAttempt } from './lib/epic-implementation-state.mjs';
import { escapeHtml as escape } from './lib/workflow-dashboard.mjs';
import { formatStageDuration } from './epic-timing.mjs';

const link = (file, label) => file ? `<a href="${escape(file.split('/').map(encodeURIComponent).join('/'))}">${label}</a>` : '—';
const timestamp = value => value ? `<span class="ts" data-ts="${escape(value)}">${escape(value)}</span>` : '—';
const elapsed = observation => Number.isFinite(observation?.elapsed_ms) && observation.elapsed_ms >= 0
  ? formatStageDuration(observation.elapsed_ms) : 'Unavailable';
function costSummary(cost) {
  if (cost?.status === 'partial' && Number.isFinite(cost.usd) && cost.usd >= 0) return `~$${cost.usd.toFixed(2)} (partial)`;
  return cost?.status === 'calculating' ? 'Calculating…' : 'Unavailable';
}
export const implementationActive = state => batchLive(batchOf(state)) || attempts(state).some(activeAttempt);
export function renderImplementations(state) {
  if (!state.implementation_orchestration) return '';
  const records = attempts(state);
  const current = state.slices.map(slice => ({ slice, record: records.filter(a => a.slice_id === slice.id).at(-1) }));
  const completed = current.filter(({ record }) => record?.status === 'Complete' && !record.needs_reconciliation).length;
  const waiting = current.filter(({ record }) => !record?.needs_reconciliation && ['Paused', 'Prepared'].includes(record?.status)).length;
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
  const batch = batchOf(state);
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
  return `<section aria-label="Slice implementation progress"><h2>Implementation</h2>${batchAction}${batchBlockers}${validation}
    <p><strong>${completed} of ${state.slices.length} slices implemented</strong> · ${waiting} waiting for input.</p>
    <div class="table-scroll"><table><thead><tr><th>Slice</th><th>Implementation</th><th>Stage / activity</th><th>Waiting / blocker</th><th>Elapsed</th><th>Estimated cost</th><th>Last update</th><th>Details</th><th>Delivery</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${batchDetails}
    ${historical.length ? `<h3>Earlier / retired attempts</h3><ul>${historical.map(a => `<li>${escape(a.slice_id)} · ${escape(a.status)} · ${escape(a.attempt_id)} · ${link(a.observation?.dashboard, 'Dashboard')}</li>`).join('')}</ul>` : ''}
    </section><script>(() => { const refresh = () => { document.querySelectorAll('[data-implementation-updated]').forEach(el => { const at = Date.parse(el.dataset.implementationUpdated); el.textContent = !Number.isFinite(at) || Date.now() - at > 10800000 ? 'No recent update — current session state unknown' : 'Last saved observation'; }); }; refresh(); setInterval(refresh, 15000); })();</script>`;
}
