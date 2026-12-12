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
    <img src="data:image/png;base64,${escapeHtml(logoBase64)}" alt="InsideOut AI">
  </a>
  <h1>Make-It-Work: ${escapeHtml(workflow)}: <em>${escapeHtml(title)}</em></h1>
  <div class="header-badges" aria-label="Workflow settings">${badges}${assessmentBadges ? `<span class="assessment-badge-row" role="group" aria-label="Change assessment">${assessmentBadges}</span>` : ''}</div>
</div>
<p class="workflow-metadata">${metadata.join(' · ')}</p>`;
}

export const WORKFLOW_STYLES = `
  * { box-sizing: border-box; }
  body { font-family: -apple-system, sans-serif; width: 100%; margin: 0; padding: 1.5rem 2rem; color: #1a1a1a; background: #f3f6f9; }
  a { color: #096bae; }
  h1 { font-size: 1.4rem; margin: 0; }
  h2 { font-size: 1.1rem; margin: 1rem 0 0.5rem; }
  /* Badges: neutral information, favorable assessment, caution, high concern. */
  .pill { display: inline-block; padding: 0.15rem 0.6rem; border-radius: 1rem; font-size: 0.85rem; color: #596773; background: #edf2f7; margin-right: 0.3rem; }
  .pill[title] { cursor: help; border-bottom: 1px dotted #dce3e9; }
  table { border-collapse: collapse; width: 100%; margin: 0.75rem 0; background: #fff; }
  th, td { text-align: left; border-bottom: 1px solid #dce3e9; padding: 0.3rem 0.5rem; font-size: 0.9rem; }
  .step-duration { color: #596773; font-size: 0.8em; font-style: italic; white-space: nowrap; }
  .readiness-result p, .readiness-result ul { margin: 0.3rem 0; }
  .readiness-result details { margin-top: 0.4rem; font-size: 0.85em; overflow-wrap: anywhere; }
  .readiness-result summary { cursor: pointer; color: #596773; }
  .repository-location { margin-top: 0.35rem; font-size: 0.85em; }
  .repository-location summary { cursor: pointer; }
  .repository-location p { margin: 0.4rem 0; max-width: 48ch; overflow-wrap: anywhere; }
  .timestamp-warning { color: #b54708; font-size: 0.8em; font-style: italic; white-space: nowrap; }
  .next-action { background: #fff6e0; border: 1px solid #e8d9a0; padding: 0.75rem 1rem; border-radius: 0.4rem; }
  .pending-input { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.5rem; box-sizing: border-box; min-height: 64px; margin: 0.75rem 0; padding: 0.875rem 1rem; overflow-wrap: anywhere; background: #fffaf0; }
  .pending-title { display: flex; align-items: center; gap: 0.625rem; font-size: 0.9rem; font-weight: 600; color: #594719; }
  .pending-title::before { content: ''; flex: 0 0 8px; height: 8px; border-radius: 50%; background: #b78012; }
  .pending-reference, .pending-details { margin-left: auto; font-size: 0.85rem; }
  .pending-reference, .pending-details summary { color: #72520f; text-underline-offset: 3px; }
  .pending-details summary { cursor: pointer; }
  :is(.pending-reference, .pending-details summary):focus-visible { outline: 2px solid #72520f; outline-offset: 4px; }
  .pending-details[open] { flex-basis: 100%; margin-left: 0; }
  .pending-details p, .pending-details ul { margin: 0.75rem 0 0; }
  .pending-qualifier { display: block; font-size: 0.8rem; margin-top: 0.2rem; color: #65582d; }
  .pending-question { white-space: pre-wrap; }
  .complete { background: #e6f4ea; border: 1px solid #b7dfc0; padding: 0.75rem 1rem; border-radius: 0.4rem; }
  .session-timing { font-size: 0.75rem; color: #596773; }
  .assessment-low, .risk-low { color: #1e6231; background: #e6f4ea; }
  .assessment-medium, .risk-medium, .assessment-warning, .ticket-updates-unknown { color: #805400; background: #fff6e0; }
  .assessment-high, .risk-high { color: #a61c00; background: #fce8e6; }
  .delivery-details { margin: 1.25rem 0; }
  .delivery-details table { min-width: 1100px; }
  .delivery-details td { vertical-align: top; overflow-wrap: anywhere; max-width: 24rem; }
  .delivery-details details { margin-top: .5rem; }
  .delivery-details summary { cursor: pointer; }
  .delivery-updated { font-size: 0.85rem; color: #596773; }

  .workflow-metadata { color: #596773; font-size: 0.8rem; overflow-wrap: anywhere; margin: 0.3rem 0 0.8rem; }
  .header-row { display: grid; grid-template-columns: auto minmax(0, 1fr) fit-content(40%); align-items: center; gap: 0.75rem; margin-bottom: 0.5rem; }
  .header-row h1 { min-width: 0; overflow-wrap: anywhere; }
  .header-row img { height: 56px; width: auto; flex-shrink: 0; display: block; }
  .header-badges { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0.4rem; min-width: 0; max-width: 100%; }
  .header-badges .pill { margin-right: 0; white-space: nowrap; }
  .assessment-badge-row { display: flex; flex-wrap: wrap; flex-basis: 100%; justify-content: flex-end; gap: 0.4rem; }

  .phase-timeline { display: flex; align-items: flex-start; width: 100%; margin: 1rem 0 0.75rem; overflow-x: auto; overflow-y: visible; padding-top: 1rem; padding-bottom: 0.5rem; }
  .timeline-scroll-hint { display: none; }
  .phase-timeline + .timeline-scroll-hint { display: none; margin: 0 0 0.75rem; color: #596773; font-size: 0.8rem; }
  .phase-timeline + .timeline-scroll-hint[data-overflow="true"] { display: block; }
  .phase-step { display: flex; flex-direction: column; align-items: center; flex: 1; min-width: 10rem; position: relative; padding-inline: 0.5rem; box-sizing: border-box; }
  .phase-step .line { position: absolute; top: 14px; left: -50%; width: 100%; height: 3px; background: #dce3e9; z-index: 0; }
  .phase-step:first-child .line { display: none; }
  .phase-step .line.line-green { background: #4caf50; }
  .phase-dot { width: 28px; height: 28px; border-radius: 50%; z-index: 1; border: 3px solid #dce3e9; background: #fff; display: flex; align-items: center; justify-content: center; cursor: default; }
  .phase-dot.passed { background: #4caf50; border-color: #4caf50; color: #fff; }
  .phase-dot.failed { background: #e53935; border-color: #e53935; color: #fff; }
  .phase-dot.current { width: 40px; height: 40px; margin-top: -6px; margin-bottom: -6px; background: #fff; border-color: #096bae; box-shadow: 0 0 0 4px rgba(9, 107, 174, 0.25); position: relative; }
  .phase-dot.current.spinning::after {
    content: ""; position: absolute; top: -6px; left: -6px; right: -6px; bottom: -6px;
    border-radius: 50%; border: 3px solid transparent; border-top-color: #096bae; border-right-color: #096bae;
    animation: phase-spin 0.9s linear infinite;
  }
  @keyframes phase-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) {
    .phase-dot.current.spinning::after { animation: none; }
  }
  .phase-step.optional-step .line { background: none; border-top: 3px dashed #8b969f; }
  .phase-dot.optional { border: 2px dashed #778590; background: #fff; }
  .phase-dot.skipped { border: 2px dashed #b4bcc3; background: repeating-linear-gradient(45deg, #fff, #fff 3px, #eef0f2 3px, #eef0f2 6px); cursor: help; }
  .phase-label { margin-top: 0.4rem; font-size: 0.75rem; text-align: center; color: #596773; }
  .phase-skill { display: block; white-space: nowrap; }
  .optional-step .phase-label { color: #596773; }
  .phase-label.current-label { font-weight: 700; color: #1a1a1a; }
  .phase-mode { margin-top: 0.1rem; font-size: 0.62rem; color: #596773; text-align: center; }
  .current-activity, .feedback-progress { width: 100%; margin: 0.75rem 0 1rem; padding: 0.65rem 0.85rem; background: #f0f7fe; border-left: 3px solid #096bae; border-radius: 0.2rem; overflow-wrap: anywhere; }
  .current-activity strong, .feedback-progress strong { font-size: 0.8rem; color: #096bae; }
  .phase-activity { margin: 0.3rem 0 0; font-size: 0.85rem; line-height: 1.45; }
  .activity-updated { margin: 0.4rem 0 0; font-size: 0.75rem; color: #596773; }
  .current-activity.interrupted { background: #fff7e6; border-left-color: #e8a317; }
  .current-activity.interrupted strong { color: #8a5a00; }
  .activity-stale { margin: 0.4rem 0 0; font-size: 0.75rem; color: #8a5a00; }
  .phase-duration { margin-top: 0.1rem; font-size: 0.65rem; color: #596773; text-align: center; font-style: italic; }
  .phase-cost { margin-top: 0.35rem; font-size: 0.75rem; color: #096bae; text-align: center; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; max-width: 100%; }
  .phase-cost-rounds { display: block; font-size: 0.7rem; color: #596773; }
  .phase-status { margin-top: 0.15rem; font-size: 0.68rem; font-weight: 600; text-align: center; }
  .phase-status.status-in-progress { color: #096bae; }
  .phase-status.status-paused, .phase-status.status-stopped { color: #e65100; }
  .phase-status.status-complete { color: #2e7d32; }

  .artifact-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 0.6rem; max-width: 1100px; }
  .artifact-tile { background: #fff; border: 1px solid #dce3e9; border-radius: 0.4rem; padding: 0.6rem 0.75rem; min-width: 0; }
  .artifact-tile .label { font-size: 0.75rem; color: #596773; text-transform: uppercase; letter-spacing: 0.03em; }
  .artifact-tile a { font-size: 0.85rem; word-break: break-all; }
  .artifact-tile .none { font-size: 0.9rem; color: #596773; }
  .feedback-note { margin: 0.75rem 0 0; font-size: 0.9rem; line-height: 1.45; color: #596773; }

  @media (max-width: 900px) {
    .header-row { grid-template-columns: auto minmax(0, 1fr); }
    .header-badges { grid-column: 1 / -1; justify-content: flex-start; }
    .assessment-badge-row { justify-content: flex-start; }
    .phase-timeline { overflow-x: scroll; }
    .artifact-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); max-width: 100%; }
    .timeline-scroll-hint { display: block; margin: 0 0 0.75rem; color: #596773; font-size: 0.8rem; }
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
