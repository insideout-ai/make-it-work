import { attempts, activeAttempt } from './lib/epic-implementation-state.mjs';
import { escapeHtml as escape } from './lib/workflow-dashboard.mjs';

const link = (file, label) => file ? `<a href="${escape(file.split('/').map(encodeURIComponent).join('/'))}">${label}</a>` : '—';
export const implementationActive = state => attempts(state).some(activeAttempt);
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
      <td>${escape(o?.checkpoint_at ?? a?.created_at ?? '—')}${a && activeAttempt(a) ? `<small data-implementation-updated="${escape(o?.checkpoint_at ?? a.created_at)}">Last saved observation</small>` : ''}</td>
      <td>${link(o?.dashboard, 'Implementation dashboard')}${o?.package ? `<br>${link(o.package, 'Final package')}` : ''}</td>
      <td>${escape(o?.delivery?.lifecycle ?? o?.delivery?.status ?? 'Not recorded')}</td></tr>`;
  }).join('');
  const historical = records.filter(a => !current.some(c => c.record === a));
  return `<section aria-label="Slice implementation progress"><h2>Implementation</h2>
    <p><strong>${completed} of ${state.slices.length} slices implemented</strong> · ${waiting} waiting for input.</p>
    <p>Saved checkpoints only. Preparation, implementation and delivery are separate. Launch the next slice from the Epic conversation.</p>
    <div class="table-scroll"><table><thead><tr><th>Slice</th><th>Implementation</th><th>Stage / activity</th><th>Waiting / blocker</th><th>Last update</th><th>Details</th><th>Delivery</th></tr></thead><tbody>${rows}</tbody></table></div>
    ${historical.length ? `<h3>Earlier / retired attempts</h3><ul>${historical.map(a => `<li>${escape(a.slice_id)} · ${escape(a.status)} · ${escape(a.attempt_id)} · ${link(a.observation?.dashboard, 'Dashboard')}</li>`).join('')}</ul>` : ''}
    </section><script>(() => { const refresh = () => { document.querySelectorAll('[data-implementation-updated]').forEach(el => { const at = Date.parse(el.dataset.implementationUpdated); el.textContent = !Number.isFinite(at) || Date.now() - at > 10800000 ? 'No recent update — current session state unknown' : 'Last saved observation'; }); }; refresh(); setInterval(refresh, 15000); })();</script>`;
}
