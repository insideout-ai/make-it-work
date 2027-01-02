import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { WORKFLOW_SCROLL_HINTS, WORKFLOW_THEME } from './workflow-dashboard.mjs';

const themeKey = 'make-it-work.dashboard-theme';

function loadTheme(browser) {
  const dataset = {};
  const select = { parentElement: { hidden: true }, addEventListener: (event, callback) => { select[event] = callback; } };
  const events = {};
  runInNewContext(WORKFLOW_THEME.replace(/<\/?script>/g, ''), {
    document: {
      documentElement: { dataset },
      getElementById: id => id === 'dashboard-theme' ? select : null,
      addEventListener: (event, callback) => { events[event] = callback; },
    },
    window: browser,
  });
  const beforeReady = dataset.dashboardTheme;
  assert.equal(select.parentElement.hidden, true);
  events.DOMContentLoaded();
  assert.equal(select.parentElement.hidden, false);
  return {
    beforeReady,
    select,
    dataset,
    choose(value) { select.value = value; select.change(); },
  };
}

test('dashboard theme starts at System, restores explicit choices before ready, and clears them on System', () => {
  const storage = new Map([[themeKey, 'invalid']]);
  const browser = {
    localStorage: {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      removeItem: key => storage.delete(key),
    },
    history: { state: null },
  };
  let page = loadTheme(browser);
  assert.equal(page.beforeReady, undefined);
  assert.equal(page.select.value, 'system');
  for (const choice of ['dark', 'light']) {
    page.choose(choice);
    assert.equal(page.dataset.dashboardTheme, choice);
    assert.equal(storage.get(themeKey), choice);
    page = loadTheme(browser);
    assert.equal(page.beforeReady, choice);
    assert.equal(page.select.value, choice);
  }
  page.choose('system');
  assert.equal(page.dataset.dashboardTheme, undefined);
  assert.equal(storage.has(themeKey), false);
  assert.equal(loadTheme(browser).select.value, 'system');
});

test('dashboard theme falls back to history when storage is blocked or read-only', () => {
  const deny = () => { throw new Error('Storage unavailable'); };
  const history = { state: { other: true }, replaceState(state) { this.state = state; } };
  const browser = { history, get localStorage() { return deny(); } };
  loadTheme(browser).choose('dark');
  assert.equal(loadTheme(browser).beforeReady, 'dark');
  assert.equal(history.state.other, true);

  const readOnly = { history, localStorage: { getItem: () => 'light', setItem: deny, removeItem: deny } };
  loadTheme(readOnly).choose('system');
  assert.equal(loadTheme(readOnly).beforeReady, undefined);
  assert.equal(loadTheme(readOnly).select.value, 'system');

  loadTheme({ history, localStorage: { getItem: () => null, removeItem() {} } }).choose('system');
  assert.equal(history.state[themeKey], undefined);
  assert.equal(history.state.other, true);

  const unavailable = { history: { state: null, replaceState: deny }, get localStorage() { return deny(); } };
  const page = loadTheme(unavailable);
  page.choose('light');
  assert.equal(page.dataset.dashboardTheme, 'light');
});

function fixture({ scrollWidth, clientWidth, scrollLeft = 0 }) {
  const events = {};
  const attributes = {};
  const timeline = {
    scrollWidth, clientWidth, scrollLeft, children: [{}],
    nextElementSibling: {
      classList: { contains: name => name === 'timeline-scroll-hint' },
      setAttribute: (name, value) => { attributes[name] = value; },
    },
    addEventListener: (name, callback) => { events[name] = callback; },
    querySelector: () => null,
  };
  return { timeline, events, visible: () => attributes['data-overflow'] === 'true' };
}

test('timeline hints track hidden later steps, scrolling, resizing and late layout changes independently', async () => {
  const fitting = fixture({ scrollWidth: 560, clientWidth: 600 });
  const overflowing = fixture({ scrollWidth: 1200, clientWidth: 1000 });
  const windowEvents = {};
  const observers = [];
  let fontsReady;
  const fonts = { ready: new Promise(resolve => { fontsReady = resolve; }) };
  runInNewContext(WORKFLOW_SCROLL_HINTS.replace(/<\/?script>/g, ''), {
    document: { querySelectorAll: () => [fitting.timeline, overflowing.timeline], fonts },
    window: { addEventListener: (event, callback) => { (windowEvents[event] ??= []).push(callback); } },
    ResizeObserver: class {
      constructor(callback) { this.callback = callback; this.targets = []; observers.push(this); }
      observe(target) { this.targets.push(target); }
    },
  });
  assert.equal(fitting.visible(), false, 'Narrow timelines that fit need no hint');
  assert.equal(overflowing.visible(), true, 'Overflow needs a hint even above 900px');
  overflowing.timeline.scrollLeft = 199.5;
  overflowing.events.scroll();
  assert.equal(overflowing.visible(), false, 'Treat subpixel end positions as the end');
  overflowing.timeline.scrollLeft = 50;
  overflowing.events.scroll();
  assert.equal(overflowing.visible(), true);
  overflowing.timeline.clientWidth = 1200;
  overflowing.timeline.scrollLeft = 0;
  windowEvents.resize.forEach(callback => callback());
  assert.equal(overflowing.visible(), false);
  fitting.timeline.scrollWidth = 800;
  observers[0].callback();
  assert.equal(fitting.visible(), true, 'Content growth updates the hint');
  assert.deepEqual(observers[0].targets, [fitting.timeline, ...fitting.timeline.children]);
  fitting.timeline.scrollWidth = 560;
  fontsReady();
  await fonts.ready;
  assert.equal(fitting.visible(), false, 'Font loading updates the hint');
});

test('timeline hints initialize without optional browser observers or font APIs', () => {
  const { timeline, visible } = fixture({ scrollWidth: 800, clientWidth: 600 });
  runInNewContext(WORKFLOW_SCROLL_HINTS.replace(/<\/?script>/g, ''), {
    document: { querySelectorAll: () => [timeline] },
    window: { addEventListener() {} },
  });
  assert.equal(visible(), true);
});

test('each page load centers the current step horizontally and clamps at either end', () => {
  for (const [stepLeft, expected] of [[0, 0], [550, 300], [850, 600], [1100, 600]]) {
    const { timeline, visible } = fixture({ scrollWidth: 1200, clientWidth: 600 });
    timeline.getBoundingClientRect = () => ({ left: 40 });
    const step = { getBoundingClientRect: () => ({ left: 40 + stepLeft - timeline.scrollLeft, width: 100 }) };
    timeline.querySelector = () => ({ closest: () => step });
    const windowEvents = {};
    const load = () => runInNewContext(WORKFLOW_SCROLL_HINTS.replace(/<\/?script>/g, ''), {
      document: { querySelectorAll: () => [timeline] },
      window: { addEventListener: (name, callback) => { windowEvents[name] = callback; } },
      requestAnimationFrame: callback => callback(),
    });
    load();
    assert.equal(timeline.scrollLeft, expected);
    assert.equal(visible(), expected < 600);
    timeline.scrollLeft = 0;
    windowEvents.load();
    assert.equal(timeline.scrollLeft, expected, 'Center after browser load/restoration');
    timeline.scrollLeft = 0;
    load();
    assert.equal(timeline.scrollLeft, expected, 'Center again on HTML refresh');
  }
});

test('late font layout centers once more unless the user has started navigating the timeline', async () => {
  for (const interaction of [null, 'pointerdown', 'wheel', 'touchstart', 'keydown']) {
    const { timeline, events } = fixture({ scrollWidth: 1600, clientWidth: 600 });
    let stepLeft = 800;
    timeline.getBoundingClientRect = () => ({ left: 0 });
    timeline.querySelector = () => ({ closest: () => ({
      getBoundingClientRect: () => ({ left: stepLeft - timeline.scrollLeft, width: 100 }),
    }) });
    let fontsReady;
    const fonts = { ready: new Promise(resolve => { fontsReady = resolve; }) };
    runInNewContext(WORKFLOW_SCROLL_HINTS.replace(/<\/?script>/g, ''), {
      document: { querySelectorAll: () => [timeline], fonts },
      window: { addEventListener() {} },
    });
    assert.equal(timeline.scrollLeft, 550);
    stepLeft = 900;
    if (interaction) {
      events[interaction]();
      timeline.scrollLeft = 100;
    }
    fontsReady();
    await fonts.ready;
    assert.equal(timeline.scrollLeft, interaction ? 100 : 650);
  }
});
