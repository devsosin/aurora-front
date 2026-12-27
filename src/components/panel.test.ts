import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPanel } from './panel';

const VIEW = 300;
const GAP = 700;
const MIDDLE = GAP - VIEW;
const SCREEN = 800;
const BAR = 16;

/** The parts of the panel with the sizes of a phone. jsdom has no layout. */
function setUp(pageHeight = 5000) {
  const sizes = { gap: GAP, view: VIEW, page: pageHeight };
  document.body.innerHTML =
    '<main><div><div></div><div></div></div><section><div><p></p><button></button></div><div><h1 tabindex="-1">곳</h1><input type="search" /></div></section></main>';
  const [scroller, gap, view, bar, page] = [
    'main',
    'main > div',
    'main > div > div + div',
    'section > div',
    'section > div + div',
  ].map((selector) => document.querySelector<HTMLElement>(selector));
  if (!scroller || !gap || !view || !bar || !page) throw new Error('A part is missing');
  Object.defineProperty(scroller, 'clientHeight', { get: () => SCREEN });
  Object.defineProperty(gap, 'offsetHeight', { get: () => sizes.gap });
  Object.defineProperty(view, 'offsetHeight', { get: () => sizes.view });
  Object.defineProperty(bar, 'offsetHeight', { get: () => BAR });
  Object.defineProperty(page, 'offsetHeight', { get: () => sizes.page });
  const scroll = (top: number) => {
    scroller.scrollTop = top;
    scroller.dispatchEvent(new Event('scroll'));
  };
  vi.spyOn(scroller, 'scrollTo').mockImplementation((to?: ScrollToOptions | number) => {
    if (typeof to === 'object') scroll(to.top ?? 0);
  });
  const onRest = vi.fn();
  const panel = createPanel(onRest);
  const detach = panel.attach(scroller);
  panel.open('list', true);
  /** What the user sees: the height of the sheet, and how far the page is scrolled in it */
  const seen = () => {
    const cut = -Number.parseFloat(page.style.marginTop || '0') || 0;
    const at = { 0: 'low', [sizes.gap - sizes.view]: 'middle' }[scroller.scrollTop];
    return {
      sheet: scroller.scrollTop >= sizes.gap ? 'high' : (at ?? 'between'),
      top: cut + Math.max(0, scroller.scrollTop - sizes.gap),
    };
  };
  const go = (to: string, restores: boolean) => {
    panel.leave('list');
    panel.open(to, restores);
  };
  const touch = (on: HTMLElement, type: string, y?: number, time = 0) => {
    const event = new Event(type, { bubbles: true });
    Object.defineProperty(event, 'timeStamp', { value: time });
    Object.assign(event, { touches: y === undefined ? [] : [{ clientY: y }] });
    on.dispatchEvent(event);
  };
  const rest = () => vi.advanceTimersByTime(200);
  return { panel, scroller, bar, page, sizes, scroll, seen, go, touch, rest, onRest, detach };
}

let resized: () => void = () => undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resized = callback;
      }
      observe() {}
      disconnect() {}
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

it('starts at middle height, and goes on with the handle', () => {
  const { panel, scroll, seen, rest, onRest } = setUp();
  expect(seen()).toEqual({ sheet: 'middle', top: 0 });
  panel.toggle();
  expect(seen()).toEqual({ sheet: 'high', top: 0 });
  expect(onRest).not.toHaveBeenCalled();
  rest();
  expect(onRest).toHaveBeenLastCalledWith('high');
  panel.toggle();
  rest();
  expect(seen()).toEqual({ sheet: 'middle', top: 0 });
  scroll(0);
  rest();
  expect(onRest).toHaveBeenLastCalledWith('low');
  panel.toggle();
  rest();
  expect(seen()).toEqual({ sheet: 'middle', top: 0 });
  expect(onRest).toHaveBeenLastCalledWith('middle');
});

it('lets nothing but the handle be reached in a low sheet', () => {
  const { page, scroll, rest } = setUp();
  document.querySelector('h1')?.focus();
  scroll(0);
  rest();
  expect(page).toHaveAttribute('inert');
  expect(document.querySelector('button')).toHaveFocus();
  scroll(MIDDLE);
  rest();
  expect(page).not.toHaveAttribute('inert');
});

it.each([
  ['up', 'middle', MIDDLE, 460, GAP + 400, 'high'],
  ['up, short', 'middle', MIDDLE, 460, MIDDLE + 40, 'high'],
  ['down', 'high', GAP, 540, 0, 'middle'],
])('ends a flick %s from %s one height further', (_, __, from, to, thrown, sheet) => {
  const { page, scroll, touch, rest, seen } = setUp();
  scroll(from);
  rest();
  touch(page, 'touchstart', 500, 0);
  touch(page, 'touchmove', to, 40);
  scroll(from + 500 - to);
  touch(page, 'touchend', undefined, 41);
  scroll(thrown);
  rest();
  rest();
  expect(seen()).toEqual({ sheet, top: 0 });
});

it('opens a place that was asked for at middle height, and goes back to the low sheet', () => {
  const { panel, scroll, seen, go, rest } = setUp();
  scroll(0);
  rest();
  go('place', false);
  rest();
  expect(seen()).toEqual({ sheet: 'middle', top: 0 });
  panel.leave('place');
  panel.travel(true);
  panel.open('list', true);
  rest();
  expect(seen()).toEqual({ sheet: 'low', top: 0 });
});

it('says how much of the map is covered once it is seen again', () => {
  const { panel, scroll, rest } = setUp();
  expect(panel.covered()).toBe(SCREEN - VIEW);
  scroll(GAP);
  rest();
  expect(panel.covered()).toBe(SCREEN - VIEW);
  scroll(0);
  rest();
  expect(panel.covered()).toBe(SCREEN - GAP);
});

it('keeps the place in the list when the handle takes the sheet down and up', () => {
  const { panel, scroll, scroller, page, seen, rest } = setUp();
  scroll(GAP + 1200);
  rest();
  panel.toggle();
  rest();
  expect(seen()).toEqual({ sheet: 'middle', top: 1200 });
  panel.toggle();
  expect(seen()).toEqual({ sheet: 'high', top: 1200 });
  rest();
  // At rest it is an ordinary scrolled list again, up to its top.
  expect(page.style.marginTop).toBe('');
  expect(scroller.scrollTop).toBe(GAP + 1200);
});

it('changes nothing under a finger that is still down', () => {
  const { bar, page, scroll, seen, touch, rest } = setUp();
  scroll(GAP + 1200);
  rest();
  touch(bar, 'touchstart', 60);
  expect(seen()).toEqual({ sheet: 'high', top: 1200 });
  expect(page.style.marginTop).toBe('-1200px');
  rest();
  expect(page.style.marginTop).toBe('-1200px');
  touch(bar, 'touchend');
  rest();
  expect(page.style.marginTop).toBe('');
  expect(seen()).toEqual({ sheet: 'high', top: 1200 });
});

it('keeps the height between pages, and the place in the list', () => {
  const { panel, scroll, seen, go, rest } = setUp();
  scroll(GAP + 900);
  go('place', false);
  expect(seen()).toEqual({ sheet: 'high', top: 0 });
  expect(document.querySelector('h1')).toHaveFocus();
  panel.toggle();
  rest();
  panel.open('list', true);
  expect(seen()).toEqual({ sheet: 'middle', top: 900 });
});

it('keeps the height over a page without a map, and when the phone is turned', () => {
  const { panel, scroller, scroll, sizes, seen, go, onRest } = setUp();
  scroll(GAP + 900);
  sizes.gap = sizes.view = 0;
  go('check', false);
  resized();
  expect(scroller.scrollTop).toBe(0);
  expect(onRest).toHaveBeenLastCalledWith(null);
  sizes.gap = 350;
  sizes.view = 150;
  panel.open('list', true);
  resized();
  expect(seen()).toEqual({ sheet: 'high', top: 900 });
  expect(onRest).toHaveBeenLastCalledWith('high');
});

it('leaves no empty sheet when the page becomes shorter at middle height', () => {
  const { panel, scroll, sizes, seen, rest } = setUp();
  scroll(GAP + 3000);
  panel.toggle();
  rest();
  sizes.page = 1000;
  resized();
  expect(seen()).toEqual({ sheet: 'middle', top: 1000 - (SCREEN - VIEW - BAR) });
});

it('is no sheet without a gap', () => {
  const { panel, scroller, sizes, scroll, seen, onRest, rest } = setUp();
  sizes.gap = sizes.view = 0;
  resized();
  scroll(400);
  panel.toggle();
  rest();
  expect(scroller.scrollTop).toBe(400);
  expect(onRest).toHaveBeenLastCalledWith(null);
  // The window becomes narrow: the sheet comes in at middle height, with the page where it was.
  sizes.gap = GAP;
  sizes.view = VIEW;
  resized();
  expect(seen()).toEqual({ sheet: 'middle', top: 400 });
});
