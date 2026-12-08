import assert from 'node:assert/strict';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { WORKFLOW_SCROLL_HINTS } from './workflow-dashboard.mjs';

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
