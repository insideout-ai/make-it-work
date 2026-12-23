const escape = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

function repositoryNotes(repo, historical = false, latestRemoteAvailable = false) {
  // Old selections have no comparison metadata. Never invent a current check.
  if (!repo?.start_point || !Object.hasOwn(repo, 'remote_base')) return '—';
  const remote = repo.remote_base;
  if (!remote) return `<details class="repository-note"><summary>${historical ? 'Startup: freshness unknown' : 'Freshness unknown'}</summary><p>Remote-tracking base unavailable when this selection was prepared. Preview preparation does not fetch the remote.${historical ? ' This is historical creation evidence, not current branch status.' : ''}</p></details>`;
  if (!(remote.behind > 0)) return '—';
  const base = escape(repo.base), ref = escape(remote.ref);
  const count = escape(remote.behind), commits = remote.behind === 1 ? 'commit' : 'commits';
  const atBase = repo.start_point.sha === repo.base_sha;
  const summary = historical ? `Startup: local ${base} was ${count} ${commits} behind ${ref}`
    : `${atBase ? '⚠' : `⚠ Local ${base}:`} ${count} ${commits} behind ${ref}`;
  const start = atBase
    ? `${historical ? 'The approved start was' : 'The proposed start is'} the older local ${base} commit <code>${escape(repo.start_point.sha)}</code>.`
    : `${historical ? 'The approved' : 'The proposed'} starting commit <code>${escape(repo.start_point.sha)}</code> differs from local ${base}: ${escape(repo.start_point.ahead)} ahead, ${escape(repo.start_point.behind)} behind that base. ${repo.start_point.sha === remote.sha ? `This start matches the locally known ${ref} commit.` : `Local-base lag alone does not establish how this start compares with ${ref}.`}`;
  const choice = latestRemoteAvailable && repo.action === 'worktree' && repo.start_point.sha !== remote.sha
    ? `Choose Use latest remote ${base} in chat to fetch and refresh the preview${atBase ? `, or explicitly approve the older local ${base} starting point` : ', or approve the exact starting point shown'}.`
    : repo.action === 'worktree' ? 'Approve the exact starting point shown in chat, or choose Change checkout choice to return to checkout selection.'
      : 'Approve the exact starting point shown in chat, or return to repository selection to revise it.';
  return `<details class="repository-note${historical ? ' historical' : ' caution'}"><summary>${summary}</summary><p>${historical ? 'At selection time, local' : 'Local'} ${base} ${historical ? 'was' : 'is'} ${escape(remote.ahead)} ahead, ${count} behind the locally known ${ref} (<code>${escape(remote.sha)}</code>). ${start}</p>${historical ? '' : `<p>${choice} Changing the start requires a new preview and approval.</p>`}<p class="repository-note-context">Snapshot when this selection was prepared; preview preparation does not fetch the remote.${historical ? ' Historical creation evidence, not current branch status; later synchronization is not checked here.' : ' Approval remains in chat.'}</p></details>`;
}

function startPoint(repo) {
  const start = repo.start_point;
  const label = repo.action === 'worktree' ? 'Create isolated worktree at' : repo.action === 'create' ? 'Create at current HEAD' : repo.action === 'switch' ? 'Switch to existing branch at' : 'Keep current HEAD';
  const comparison = repo.comparison_base_sha ? `<br>Review and package comparison commit: <code>${escape(repo.comparison_base_sha)}</code>.` : '';
  return `${label} ${escape(start?.sha ?? repo.target_head ?? repo.baseline.head)}${repo.action === 'worktree' ? `<br>Source: ${escape(repo.source_root)}<br>Worktree: ${escape(repo.root)}<br>Source local edits stay in the source checkout.` : ''}${comparison}${start ? `<br>${start.ahead} ahead, ${start.behind} behind ${escape(repo.base)}${start.sha !== repo.base_sha ? '<br><strong>Starting commit differs from base; approval includes this starting point.</strong>' : ''}` : ''}${repo.base_ref ? `<br>No local ${escape(repo.base)} branch; the base is the locally known ${escape(repo.base_ref)} (${escape(repo.base_sha)}; local tracking ref; preview preparation does not fetch). It moves when the repository is fetched.` : repo.remote_base ? `<br>Local base: ${repo.remote_base.ahead} ahead, ${repo.remote_base.behind} behind ${escape(repo.remote_base.ref)} (${escape(repo.remote_base.sha)}; local tracking ref; preview preparation does not fetch)` : '<br>Remote-tracking base unavailable; freshness unknown.'}`;
}

export function renderScopePreview(journal) {
  // Tracking refs can survive removal of a remote. Only advertise a fetch when
  // every selected worktree recorded a configured origin during preparation.
  const latestRemoteAvailable = journal.plan.repos.every(repo => repo.action === 'worktree' && repo.has_origin === true);
  const rows = journal.plan.repos.map((repo) => `<tr><td>${escape(repo.id)}</td><td>${escape(repo.role)}</td><td>${escape(repo.reason)}</td><td>${escape(repo.baseline.branch)}</td><td>${escape(repo.base)}</td><td>${escape(repo.action)} → ${escape(repo.branch)}<br>${startPoint(repo)}</td><td>${escape(journal.progress[repo.id]?.status ?? 'Pending')}</td><td class="repository-notes">${repositoryNotes(repo, journal.progress[repo.id]?.status === 'applied', latestRemoteAvailable)}</td></tr>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="15"><title>${escape(journal.plan.ticket)} — Repository selection</title><style>body{font:16px system-ui;margin:40px auto;max-width:1200px;padding:0 24px;color:#243147;background:#f6f8fb}table{border-collapse:collapse;width:100%;background:white}th,td{text-align:left;padding:14px;border-bottom:1px solid #dde3eb}code{overflow-wrap:anywhere}.scroll{overflow:auto}
  th, td { vertical-align: top; }
  .repository-notes { min-width: 220px; max-width: 34rem; overflow-wrap: anywhere; }
  .repository-note { padding: .4rem .6rem; border-radius: .25rem; color: #596773; background: #edf2f7; }
  .repository-note.caution { color: #805400; background: #fff6e0; }
  .repository-note summary { cursor: pointer; font-weight: 600; }
  .repository-note p { margin: .5rem 0 0; font-size: .85rem; }
  .repository-note .repository-note-context { font-size: .8rem; }
</style></head><body><h1>${escape(journal.plan.ticket)} — Repository selection</h1><p>This report shows the code repositories and branches selected for this ticket, the proposed changes to that selection, and recorded results. Review the table before confirming a proposed selection in the workflow chat.</p><p>Base is the comparison branch. HEAD is the current commit, or saved code revision; ahead and behind count commits relative to the base. A worktree is a separate working folder for a repository. The plan hash identifies the exact selection being approved.</p><p>Workspace: ${escape(journal.plan.artifact_root)}</p><p>${journal.plan.repos.length} selected repositories · ${escape(journal.status)}</p><p>Confirm the exact repository and branch selection in chat before branch creation or switching.</p><div class="scroll"><table><thead><tr><th>Repository</th><th>Role</th><th>Selection evidence</th><th>Current branch</th><th>Base</th><th>Proposed action</th><th>Result</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table></div>${journal.notes?.length ? `<h2>Base branch notes</h2><ul>${journal.notes.map((note) => `<li>${escape(note)}</li>`).join('')}</ul>` : ''}<p>Plan hash: <code>${escape(journal.hash)}</code></p>${journal.error ? `<p>${escape(journal.error)}</p>` : ''}<h2>Selection history</h2><ul>${journal.history.map((item) => `<li>${escape(item.time)} · ${escape(item.status)} · ${escape(item.repos.map((repo) => `${repo.id}: ${repo.branch} → ${repo.base}`).join('; '))}</li>`).join('') || '<li>No earlier selection</li>'}</ul></body></html>`;
}

export function renderWorkspacePanel(state, scope = null) {
  if (state.fields.workspace_version !== '1') return '';
  const contract = JSON.parse(state.fields.workspace_contract);
  const snapshots = JSON.parse(state.fields.workspace_snapshot);
  const locationLabel = contract.checkout === 'worktree' ? 'Worktree location' : 'Checkout location';
  const rows = contract.repos.map((repo) => {
    const current = snapshots.find((entry) => entry.root === repo.root);
    const mismatch = current?.branch && current.branch !== repo.branch
      ? ` <strong>⚠ Branch differs from approved: ${escape(repo.branch)}</strong>` : '';
    // A proposed replacement journal must not masquerade as approved history.
    const selected = contract.approval_hash && scope?.hash === contract.approval_hash
      ? scope.plan.repos.find(item => item.id === repo.id && item.root === repo.root && item.branch === repo.branch && item.base === repo.base) : null;
    return `<tr><td><strong>${escape(repo.id)}</strong><details class="repository-location"><summary>${locationLabel}</summary><p>${escape(repo.root)}</p></details></td><td>${escape(current?.branch ?? 'Unknown')}${mismatch}</td><td>${escape(repo.base)}</td><td class="repository-notes">${repositoryNotes(selected, true)}</td></tr>`;
  }).join('');
  const proposed = scope && scope.hash !== contract.approval_hash ? `<h3>Proposed scope change — ${escape(scope.status)}</h3><p>The workflow still uses the approved scope below until the revised selection is approved, applied and registered.</p><ul>${scope.plan.repos.map((repo) => `<li>${escape(repo.id)}: ${escape(repo.action)} → ${escape(repo.branch)} (base ${escape(repo.base)}) · ${escape(repo.reason)}<br>${startPoint(repo)}</li>`).join('')}</ul>` : '';
  return `<section class="panel" aria-label="Repositories">${proposed}<div style="overflow-x:auto"><table><thead><tr><th>Repository</th><th>Working branch</th><th>Base</th><th>Notes</th></tr></thead><tbody>${rows}</tbody></table></div>${scope?.history?.length ? `<details><summary>Selection history</summary><ul>${scope.history.map((item) => `<li>${escape(item.time)} · ${escape(item.status)} · ${escape(item.repos.map((repo) => repo.id).join(', '))}</li>`).join('')}</ul></details>` : ''}</section>`;
}
