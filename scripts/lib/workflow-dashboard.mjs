// Shared presentation for the implement and drive-the-epic dashboards.
export const escapeHtml = (value) => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');

export function renderWorkflowHeader({ workflow, title, logoBase64, badges, assessmentBadges = '', pluginVersion = null, usageSnapshot = null, ticketLinkHtml = '' }) {
  const usage = usageSnapshot;
  const metadata = [`<span class="plugin-version">${pluginVersion ? `Plugin v${escapeHtml(pluginVersion)}` : 'Plugin version: Unknown'}</span>`];
  if (usage?.context_percent != null) {
    const capacity = usage.context_capacity ? ` of ${new Intl.NumberFormat('en', { notation: 'compact' }).format(usage.context_capacity)}` : '';
    metadata.push(`Context: ${escapeHtml(`${usage.context_percent}%${capacity}`)}`);
  }
  if (usage?.estimated_cost_usd != null) metadata.push(`Estimated session cost: ${escapeHtml(`~$${usage.estimated_cost_usd.toFixed(2)}`)}`);
  if (metadata.length > 1 && usage?.captured_at) metadata.push(`Captured at ${escapeHtml(usage.captured_at)}`);
  if (ticketLinkHtml) metadata.splice(1, 0, ticketLinkHtml);
  return `<div class="header-row">
  <a href="https://insideoutai.io/make-it-work" target="_blank" rel="noopener noreferrer">
    <img class="workflow-logo" src="data:image/png;base64,${escapeHtml(logoBase64)}" alt="InsideOut AI">
  </a>
  <h1>Make-It-Work: ${escapeHtml(workflow)}: <em>${escapeHtml(title)}</em></h1>
  <div class="header-badges" aria-label="Workflow settings">${badges}${assessmentBadges ? `<span class="assessment-badge-row" role="group" aria-label="Change assessment">${assessmentBadges}</span>` : ''}</div>
</div>
<div class="workflow-header-details">
  <p class="workflow-metadata">${metadata.join(' · ')}</p>
  <label class="dashboard-theme" hidden>Theme
    <select id="dashboard-theme" autocomplete="off">
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>
</div>`;
}

export const WORKFLOW_THEME = `<script>
  (() => {
    const key = 'make-it-work.dashboard-theme';
    const root = document.documentElement;
    const isOverride = theme => theme === 'light' || theme === 'dark';
    function applyTheme(theme) {
      if (isOverride(theme)) root.dataset.dashboardTheme = theme;
      else delete root.dataset.dashboardTheme;
    }

    let savedTheme;
    try { savedTheme = window.localStorage.getItem(key); } catch {}
    // A retained history preference also covers readable but unwritable storage.
    const theme = window.history.state?.[key] ?? savedTheme;
    applyTheme(theme);

    document.addEventListener('DOMContentLoaded', () => {
      const select = document.getElementById('dashboard-theme');
      if (!select) return;
      select.value = isOverride(theme) ? theme : 'system';
      select.addEventListener('change', () => {
        const choice = select.value;
        applyTheme(choice);
        let saved = false;
        try {
          if (isOverride(choice)) window.localStorage.setItem(key, choice);
          else window.localStorage.removeItem(key);
          saved = true;
        } catch {}

        const state = window.history.state;
        if (!saved || state?.[key] != null) {
          const nextState = { ...state };
          if (saved) delete nextState[key];
          else nextState[key] = choice;
          try { window.history.replaceState(nextState, ''); } catch {}
        }
      });
      select.parentElement.hidden = false;
    }, { once: true });
  })();
</script>`;

const DARK_COLORS = `
    color-scheme: dark;
    --accent: #8dcbff;
    --accent-ring: rgba(141, 203, 255, 0.28);
    --artwork-surface: #d3e0ea;
    --border: #5b7183;
    --canvas: #121b23;
    --danger-dot: #ffaba2;
    --danger-dot-text: #281717;
    --danger-surface: #3c2628;
    --danger-text: #ffaba2;
    --info-surface: #1b3144;
    --interrupted-border: #c48e40;
    --interrupted-surface: #392c1c;
    --interrupted-text: #f2c378;
    --muted: #aab9c5;
    --optional-dot: #8a9bab;
    --optional-line: #8294a4;
    --outside-border: #718598;
    --outside-surface: #283540;
    --paused: #f2c378;
    --paused-ring: rgba(242, 195, 120, 0.23);
    --pending-dot: #f2c378;
    --pending-link: #ffe0aa;
    --pending-muted: #cfbb99;
    --pending-surface: #31271c;
    --pending-text: #f2d09a;
    --skipped-border: #778c9e;
    --skipped-stripe: #30424f;
    --subtle-surface: #263541;
    --success-border: #538368;
    --success-dot: #89d6a4;
    --success-dot-text: #142019;
    --success-label: #89d6a4;
    --success-surface: #1d352a;
    --success-text: #89d6a4;
    --surface: #1a2530;
    --text: #e4edf4;
    --timestamp-warning: #f2c378;
    --warning-border: #9c7945;
    --warning-surface: #392c1c;
    --warning-text: #f2c378;`;

export const WORKFLOW_STYLES = `
  :root {
    color-scheme: light;
    --accent: #096bae;
    --accent-ring: rgba(9, 107, 174, 0.25);
    --artwork-surface: transparent;
    --border: #dce3e9;
    --canvas: #f3f6f9;
    --danger-dot: #e53935;
    --danger-dot-text: #fff;
    --danger-surface: #fce8e6;
    --danger-text: #a61c00;
    --info-surface: #f0f7fe;
    --interrupted-border: #e8a317;
    --interrupted-surface: #fff7e6;
    --interrupted-text: #8a5a00;
    --muted: #596773;
    --optional-dot: #778590;
    --optional-line: #8b969f;
    --outside-border: #b6bfc7;
    --outside-surface: #e4e8ec;
    --paused: #e65100;
    --paused-ring: rgba(230,81,0,0.12);
    --pending-dot: #b78012;
    --pending-link: #72520f;
    --pending-muted: #65582d;
    --pending-surface: #fffaf0;
    --pending-text: #594719;
    --skipped-border: #b4bcc3;
    --skipped-stripe: #eef0f2;
    --subtle-surface: #edf2f7;
    --success-border: #b7dfc0;
    --success-dot: #4caf50;
    --success-dot-text: #fff;
    --success-label: #2e7d32;
    --success-surface: #e6f4ea;
    --success-text: #1e6231;
    --surface: #fff;
    --text: #1a1a1a;
    --timestamp-warning: #b54708;
    --warning-border: #e8d9a0;
    --warning-surface: #fff6e0;
    --warning-text: #805400;
  }
  @media screen {
    :root[data-dashboard-theme="dark"] {${DARK_COLORS}
    }
  }
  @media screen and (prefers-color-scheme: dark) {
    :root:not([data-dashboard-theme]) {${DARK_COLORS}
    }
  }
  * { box-sizing: border-box; }
  body { font-family: -apple-system, sans-serif; width: 100%; margin: 0; padding: 1.5rem 2rem; color: var(--text); background: var(--canvas); }
  a { color: var(--accent); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
  h1 { font-size: 1.4rem; margin: 0; }
  h2 { font-size: 1.1rem; margin: 1rem 0 0.5rem; }
  /* Badges: neutral information, favorable assessment, caution, high concern. */
  .pill { display: inline-block; padding: 0.15rem 0.6rem; border-radius: 1rem; font-size: 0.85rem; color: var(--muted); background: var(--subtle-surface); margin-right: 0.3rem; }
  .pill[title] { cursor: help; border-bottom: 1px dotted var(--border); }
  table { border-collapse: collapse; width: 100%; margin: 0.75rem 0; background: var(--surface); }
  th, td { text-align: left; border-bottom: 1px solid var(--border); padding: 0.3rem 0.5rem; font-size: 0.9rem; }
  .step-duration { color: var(--muted); font-size: 0.8em; font-style: italic; white-space: nowrap; }
  .readiness-result p, .readiness-result ul { margin: 0.3rem 0; }
  .readiness-result details { margin-top: 0.4rem; font-size: 0.85em; overflow-wrap: anywhere; }
  .readiness-result summary { cursor: pointer; color: var(--muted); }
  .repository-location { margin-top: 0.35rem; font-size: 0.85em; }
  .repository-location summary { cursor: pointer; }
  .repository-location p { margin: 0.4rem 0; max-width: 48ch; overflow-wrap: anywhere; }
  .timestamp-warning { color: var(--timestamp-warning); font-size: 0.8em; font-style: italic; white-space: nowrap; }
  .next-action { background: var(--warning-surface); border: 1px solid var(--warning-border); padding: 0.75rem 1rem; border-radius: 0.4rem; }
  .pending-input { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; box-sizing: border-box; min-height: 64px; margin: 0.75rem 0; padding: 0.875rem 1rem; overflow-wrap: anywhere; background: var(--pending-surface); }
  .pending-title { display: flex; align-items: center; gap: 0.625rem; font-size: 0.9rem; font-weight: 600; color: var(--pending-text); }
  .pending-title::before { content: ''; flex: 0 0 8px; height: 8px; border-radius: 50%; background: var(--pending-dot); }
  .pending-reference, .pending-details { margin-left: auto; font-size: 0.85rem; }
  .pending-reference, .pending-details summary { color: var(--pending-link); text-underline-offset: 3px; }
  .pending-details summary { cursor: pointer; }
  :is(.pending-reference, .pending-details summary):focus-visible { outline: 2px solid var(--pending-link); outline-offset: 4px; }
  .pending-details[open] { flex-basis: 100%; margin-left: 0; }
  .pending-details p, .pending-details ul { margin: 0.75rem 0 0; }
  .pending-qualifier { display: block; font-size: 0.8rem; margin-top: 0.2rem; color: var(--pending-muted); }
  .pending-question { white-space: pre-wrap; }
  .complete { background: var(--success-surface); border: 1px solid var(--success-border); padding: 0.75rem 1rem; border-radius: 0.4rem; }
  .session-timing { font-size: 0.75rem; color: var(--muted); }
  .assessment-low, .risk-low { color: var(--success-text); background: var(--success-surface); }
  .assessment-medium, .risk-medium, .assessment-warning, .ticket-updates-unknown { color: var(--warning-text); background: var(--warning-surface); }
  .assessment-high, .risk-high { color: var(--danger-text); background: var(--danger-surface); }
  .delivery-details { margin: 1.25rem 0; }
  .delivery-details table { min-width: 1100px; }
  .delivery-details td { vertical-align: top; overflow-wrap: anywhere; max-width: 24rem; }
  .delivery-details details { margin-top: .5rem; }
  .delivery-details summary { cursor: pointer; }

  .workflow-header-details { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 0 1rem; }
  .workflow-metadata { min-width: 0; color: var(--muted); font-size: 0.8rem; overflow-wrap: anywhere; margin: 0.3rem 0 0.8rem; }
  .dashboard-theme { color: var(--muted); font-size: 0.8rem; margin: 0.3rem 0 0.8rem; white-space: nowrap; }
  .dashboard-theme select { font: inherit; margin-inline-start: 0.25rem; min-height: 24px; color: var(--text); background: var(--surface); border: 1px solid var(--optional-dot); border-radius: 0.25rem; }
  @media print { .dashboard-theme { display: none; } }
  .header-row { display: grid; grid-template-columns: auto minmax(0, 1fr) fit-content(40%); align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
  .header-row h1 { min-width: 0; overflow-wrap: anywhere; }
  .header-row img { height: 56px; width: auto; flex-shrink: 0; display: block; }
  .workflow-logo, .ticket-sketch { background: var(--artwork-surface); border-radius: 0.35rem; }
  .header-badges { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0.4rem; min-width: 0; max-width: 100%; }
  .header-badges .pill { margin-right: 0; white-space: nowrap; }
  .assessment-badge-row { display: flex; flex-wrap: wrap; flex-basis: 100%; justify-content: flex-end; gap: 0.4rem; }

  .phase-timeline { display: flex; align-items: flex-start; width: 100%; margin: 1rem 0 0.75rem; overflow-x: auto; overflow-y: visible; padding-top: 1rem; padding-bottom: 0.5rem; }
  .timeline-scroll-hint { display: none; }
  .phase-timeline + .timeline-scroll-hint { display: none; margin: 0 0 0.75rem; color: var(--muted); font-size: 0.8rem; }
  .phase-timeline + .timeline-scroll-hint[data-overflow="true"] { display: block; }
  .phase-step { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 10rem; position: relative; padding-inline: 0.5rem; box-sizing: border-box; }
  .phase-step .line { position: absolute; top: 14px; left: -50%; width: 100%; height: 3px; background: var(--border); z-index: 0; }
  .phase-step:first-child .line { display: none; }
  .phase-step .line.line-green { background: var(--success-dot); }
  .phase-dot { width: 28px; height: 28px; border-radius: 50%; z-index: 1; border: 3px solid var(--border); background: var(--surface); display: flex; align-items: center; justify-content: center; cursor: default; }
  .phase-dot.passed { background: var(--success-dot); border-color: var(--success-dot); color: var(--success-dot-text); }
  .phase-dot.failed { background: var(--danger-dot); border-color: var(--danger-dot); color: var(--danger-dot-text); }
  .phase-dot.current { width: 40px; height: 40px; margin-top: -6px; margin-bottom: -6px; background: var(--surface); border-color: var(--accent); box-shadow: 0 0 0 4px var(--accent-ring); position: relative; }
  .phase-dot.current.spinning::after {
    content: ""; position: absolute; top: -6px; left: -6px; right: -6px; bottom: -6px;
    border-radius: 50%; border: 3px solid transparent; border-top-color: var(--accent); border-right-color: var(--accent);
    animation: phase-spin 0.9s linear infinite;
  }
  @keyframes phase-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .phase-dot.current.spinning::after { animation: none; }
  }
  .phase-step.optional-step .line { background: none; border-top: 3px dashed var(--optional-line); }
  .phase-dot.optional { border: 2px dashed var(--optional-dot); background: var(--surface); }
  .phase-dot.skipped { border: 2px dashed var(--skipped-border); background: repeating-linear-gradient(45deg, var(--surface), var(--surface) 3px, var(--skipped-stripe) 3px, var(--skipped-stripe) 6px); cursor: help; }
  .phase-label { margin-top: 0.4rem; font-size: 0.75rem; text-align: center; color: var(--muted); }
  .phase-skill { display: block; white-space: nowrap; }
  .optional-step .phase-label { color: var(--muted); }
  .phase-label.current-label { font-weight: 700; color: var(--text); }
  .phase-mode { margin-top: 0.1rem; font-size: 0.62rem; color: var(--muted); text-align: center; }
  .current-activity, .feedback-progress { width: 100%; margin: 0.75rem 0 1rem; padding: 0.65rem 0.85rem; background: var(--info-surface); border-left: 3px solid var(--accent); border-radius: 0.2rem; overflow-wrap: anywhere; }
  .current-activity strong, .feedback-progress strong { font-size: 0.8rem; color: var(--accent); }
  .phase-activity { margin: 0.3rem 0 0; font-size: 0.85rem; line-height: 1.45; }
  .activity-updated { margin: 0.4rem 0 0; font-size: 0.75rem; color: var(--muted); }
  .current-activity.interrupted { background: var(--interrupted-surface); border-left-color: var(--interrupted-border); }
  .current-activity.interrupted strong { color: var(--interrupted-text); }
  .activity-stale { margin: 0.4rem 0 0; font-size: 0.75rem; color: var(--interrupted-text); }
  .phase-duration { margin-top: 0.1rem; font-size: 0.65rem; color: var(--muted); text-align: center; font-style: italic; }
  .phase-cost { margin-top: 0.35rem; font-size: 0.75rem; color: var(--accent); text-align: center; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; max-width: 100%; }
  .phase-cost-rounds { display: block; font-size: 0.7rem; color: var(--muted); }
  .phase-status { margin-top: 0.15rem; font-size: 0.68rem; font-weight: 600; text-align: center; }
  .phase-status.status-in-progress { color: var(--accent); }
  .phase-status.status-paused, .phase-status.status-stopped { color: var(--paused); }
  .phase-status.status-complete { color: var(--success-label); }

  .artifact-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.6rem; max-width: 1100px; }
  .artifact-tile { background: var(--surface); border: 1px solid var(--border); border-radius: 0.4rem; padding: 0.6rem 0.75rem; min-width: 0; }
  .artifact-tile .label { font-size: 0.75rem; color: var(--muted); text-transform: uppercase; letter-spacing: 0.03em; }
  .artifact-tile a { font-size: 0.85rem; word-break: break-all; }
  .artifact-tile .none { font-size: 0.9rem; color: var(--muted); }
  .feedback-note { margin: 0.75rem 0 0; font-size: 0.9rem; line-height: 1.45; color: var(--muted); }

  @media (max-width: 900px) {
    .header-row { grid-template-columns: auto minmax(0, 1fr); }
    .header-badges { grid-column: 1 / -1; justify-content: flex-start; }
    .assessment-badge-row { justify-content: flex-start; }
    .phase-timeline { overflow-x: scroll; }
    .artifact-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 100%; }
    .timeline-scroll-hint { display: block; margin: 0 0 0.75rem; color: var(--muted); font-size: 0.8rem; }
  }
  @media (max-width: 540px) {
    body { padding: 1rem 0.75rem; }
    .pending-reference, .pending-details { margin-left: 1.125rem; }
    .header-badges .pill { white-space: normal; overflow-wrap: anywhere; }
    .artifact-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
`;

export const WORKFLOW_SCROLL_HINTS = `<script>
  document.querySelectorAll('.phase-timeline').forEach(function (timeline) {
    var hint = timeline.nextElementSibling;
    if (!hint || !hint.classList.contains('timeline-scroll-hint')) return;
    function updateHint() {
      hint.setAttribute('data-overflow', String(timeline.scrollWidth - timeline.clientWidth - timeline.scrollLeft > 1));
    }
    var userInteracted = false;
    ['pointerdown', 'wheel', 'touchstart', 'keydown'].forEach(function (event) {
      timeline.addEventListener(event, function () { userInteracted = true; }, { passive: true });
    });
    function centerCurrentStep() {
      if (userInteracted) return;
      var current = timeline.querySelector('[aria-current="step"], .phase-dot.current, .phase-dot.failed');
      var step = current && current.closest('.phase-step');
      if (!step) return;
      var bounds = step.getBoundingClientRect();
      var left = timeline.scrollLeft + bounds.left - timeline.getBoundingClientRect().left + bounds.width / 2 - timeline.clientWidth / 2;
      timeline.scrollLeft = Math.max(0, Math.min(left, timeline.scrollWidth - timeline.clientWidth));
      updateHint();
    }
    timeline.addEventListener('scroll', updateHint, { passive: true });
    window.addEventListener('resize', updateHint);
    if (typeof ResizeObserver !== 'undefined') {
      var observer = new ResizeObserver(updateHint);
      observer.observe(timeline);
      Array.from(timeline.children).forEach(function (step) { observer.observe(step); });
    }
    window.addEventListener('load', function () { requestAnimationFrame(centerCurrentStep); }, { once: true });
    if (document.fonts) document.fonts.ready.then(function () { centerCurrentStep(); updateHint(); });
    centerCurrentStep();
    updateHint();
  });
</script>`;

export const WORKFLOW_TIMESTAMPS = `<script>
  (function () {
    function pad(n) { return String(n).padStart(2, '0'); }
    function gmtLabel(date) {
      var offsetMin = -date.getTimezoneOffset();
      var sign = offsetMin >= 0 ? '+' : '-';
      var abs = Math.abs(offsetMin);
      return 'GMT' + sign + pad(Math.floor(abs / 60)) + ':' + pad(abs % 60);
    }
    document.querySelectorAll('.ts').forEach(function (cell) {
      var raw = cell.getAttribute('data-ts');
      if (!raw) return;
      var d = new Date(raw);
      if (isNaN(d.getTime())) { cell.textContent = raw; return; }
      var datePart = d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
      var timePart = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
      cell.textContent = datePart + ', ' + timePart + ' (' + gmtLabel(d) + ')';
      if (d.getTime() > Date.now()) {
        var warning = document.createElement('span');
        warning.className = 'timestamp-warning';
        warning.textContent = ' (future relative to this device)';
        warning.title = 'This entry is later than the device clock. Its captured timestamp may be invalid.';
        cell.appendChild(warning);
      }
    });
    function updateWaitingTimes() {
      document.querySelectorAll('[data-wait-since]').forEach(function (cell) {
        var since = Date.parse(cell.getAttribute('data-wait-since'));
        var delta = Date.now() - since;
        if (!isFinite(delta) || delta < 0) { cell.textContent = 'elapsed unavailable on this device'; return; }
        var seconds = Math.floor(delta / 1000);
        var minutes = Math.floor(seconds / 60);
        var hours = Math.floor(minutes / 60);
        cell.textContent = (hours ? hours + 'h ' + minutes % 60 + 'm' : minutes ? minutes + 'm ' + seconds % 60 + 's' : seconds + 's');
      });
    }
    updateWaitingTimes();
    if (document.querySelector('[data-wait-since]')) setInterval(updateWaitingTimes, 1000);
    document.querySelectorAll('[data-stale-since]').forEach(function (cell) {
      var hours = (Date.now() - Date.parse(cell.getAttribute('data-stale-since'))) / 3600000;
      if (!isFinite(hours) || hours < Number(cell.getAttribute('data-stale-after-hours'))) return;
      cell.textContent = 'No update for ' + Math.floor(hours) + 'h. The session may have ended; resume the run to continue it.';
      cell.hidden = false;
    });
  })();
// Completed feedback projections hydrate once. Only current phase timers tick;
// neither path makes network requests or changes saved workflow state.
(function () {
function updateElapsed(element) {
  var live = element.getAttribute('data-elapsed-live') === 'true';
  var start = Number(element.getAttribute('data-elapsed-start'));
  var minimum = Number(element.getAttribute('data-elapsed-min-end'));
  var end = live ? Date.now() : Math.max(Date.now(), minimum);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start || (live && (!Number.isFinite(minimum) || end < minimum))) {
    if (live) element.textContent = 'Elapsed unavailable on this device';
    return;
  }
  var seconds = Math.floor((end - start) / 1000);
  var days = Math.floor(seconds / 86400); seconds %= 86400;
  var hours = Math.floor(seconds / 3600); seconds %= 3600;
  var minutes = Math.floor(seconds / 60); seconds %= 60;
  element.textContent = [days ? days + 'd' : '', hours ? hours + 'h' : '', minutes ? minutes + 'm' : '', seconds || (!days && !hours && !minutes) ? seconds + 's' : ''].filter(Boolean).join(' ');
}
document.querySelectorAll('[data-elapsed-start]').forEach(updateElapsed);
var timers = document.querySelectorAll('[data-elapsed-live="true"]');
if (timers.length) setInterval(function () { timers.forEach(updateElapsed); }, 1000);
})();
</script>`;
