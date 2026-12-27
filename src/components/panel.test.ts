import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPanel } from './panel';

const GAP = 300;
const SCREEN = 800;
const BAR = 16;

/** The parts of the panel with the sizes of a phone. jsdom has no layout. */
function setUp(pageHeight = 5000) {
  const sizes = { gap: GAP, page: pageHeight };
  document.body.innerHTML =
    '<main><div></div><div><div><button></button></div><div><h1 tabindex="-1">곳</h1></div></div></main>';
  const [scroller, gap, bar, page] = ['main', 'main > div', 'div > div', 'div > div + div'].map(
    (selector) => document.querySelector<HTMLElement>(selector),
  );
  if (!scroller || !gap || !bar || !page) throw new Error('A part is missing');
  Object.defineProperty(scroller, 'clientHeight', { get: () => SCREEN });
  Object.defineProperty(gap, 'offsetHeight', { get: () => sizes.gap });
  Object.defineProperty(bar, 'offsetHeight', { get: () => BAR });
  Object.defineProperty(page, 'offsetHeight', { get: () => sizes.page });
  const scroll = (top: number) => {
    scroller.scrollTop = top;
    scroller.dispatchEvent(new Event('scroll'));
  };
  vi.spyOn(scroller, 'scrollTo').mockImplementation((to?: ScrollToOptions | number) => {
    if (typeof to === 'object') scroll(to.top ?? 0);
  });
  const onCover = vi.fn();
  const panel = createPanel(onCover);
  const detach = panel.attach(scroller);
  panel.open('list', true);
  /** What the user sees: the height of the sheet, and how far the page is scrolled in it */
  const seen = () => {
    const cut = -Number.parseFloat(page.style.marginTop || '0') || 0;
    return {
      sheet:
        scroller.scrollTop >= sizes.gap ? 'full' : scroller.scrollTop === 0 ? 'half' : 'between',
      top: cut + Math.max(0, scroller.scrollTop - sizes.gap),
    };
  };
  const go = (to: string, restores: boolean) => {
    panel.leave('list');
    panel.open(to, restores);
  };
  const touch = (on: HTMLElement, type: string, y?: number) => {
    const event = new Event(type, { bubbles: true });
    Object.assign(event, { touches: y === undefined ? [] : [{ clientY: y }] });
    on.dispatchEvent(event);
  };
  const rest = () => vi.advanceTimersByTime(200);
  return { panel, scroller, bar, page, sizes, scroll, seen, go, touch, rest, onCover, detach };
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

it('goes up and down with the handle, and says when it rests', () => {
  const { panel, seen, rest, onCover } = setUp();
  expect(seen()).toEqual({ sheet: 'half', top: 0 });
  panel.toggle();
  expect(seen()).toEqual({ sheet: 'full', top: 0 });
  expect(onCover).not.toHaveBeenCalled();
  rest();
  expect(onCover).toHaveBeenLastCalledWith(true);
  panel.toggle();
  rest();
  expect(seen()).toEqual({ sheet: 'half', top: 0 });
  expect(onCover).toHaveBeenLastCalledWith(false);
});

it('keeps the place in the list when the handle takes the sheet down and up', () => {
  const { panel, scroll, scroller, page, seen, rest } = setUp();
  scroll(GAP + 1200);
  rest();
  panel.toggle();
  rest();
  expect(seen()).toEqual({ sheet: 'half', top: 1200 });
  panel.toggle();
  expect(seen()).toEqual({ sheet: 'full', top: 1200 });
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
  expect(seen()).toEqual({ sheet: 'full', top: 1200 });
  expect(page.style.marginTop).toBe('-1200px');
  rest();
  expect(page.style.marginTop).toBe('-1200px');
  touch(bar, 'touchend');
  rest();
  expect(page.style.marginTop).toBe('');
  expect(seen()).toEqual({ sheet: 'full', top: 1200 });
});

it('gives back what is cut off when the list is pulled down at half height', () => {
  const { panel, page, scroll, seen, touch, rest } = setUp();
  scroll(GAP + 100);
  panel.toggle();
  rest();
  touch(page, 'touchstart', 500);
  touch(page, 'touchmove', 560);
  expect(seen()).toEqual({ sheet: 'half', top: 40 });
  touch(page, 'touchmove', 540);
  expect(seen()).toEqual({ sheet: 'half', top: 40 });
  touch(page, 'touchmove', 700);
  expect(seen()).toEqual({ sheet: 'half', top: 0 });
});

it('keeps the height between pages, and the place in the list', () => {
  const { panel, scroll, seen, go, rest } = setUp();
  scroll(GAP + 900);
  go('place', false);
  expect(seen()).toEqual({ sheet: 'full', top: 0 });
  expect(document.querySelector('h1')).toHaveFocus();
  panel.toggle();
  rest();
  panel.open('list', true);
  expect(seen()).toEqual({ sheet: 'half', top: 900 });
});

it('keeps the height over a page without a map, and when the phone is turned', () => {
  const { panel, scroller, scroll, sizes, seen, go, onCover } = setUp();
  scroll(GAP + 900);
  sizes.gap = 0;
  go('check', false);
  resized();
  expect(scroller.scrollTop).toBe(0);
  expect(onCover).toHaveBeenLastCalledWith(false);
  sizes.gap = 150;
  panel.open('list', true);
  resized();
  expect(seen()).toEqual({ sheet: 'full', top: 900 });
  expect(onCover).toHaveBeenLastCalledWith(true);
});

it('leaves no empty sheet when the page becomes shorter at half height', () => {
  const { panel, scroll, sizes, seen, rest } = setUp();
  scroll(GAP + 3000);
  panel.toggle();
  rest();
  sizes.page = 1000;
  resized();
  expect(seen()).toEqual({ sheet: 'half', top: 1000 - (SCREEN - GAP - BAR) });
});

it('is no sheet without a gap', () => {
  const { panel, scroller, sizes, scroll, seen, onCover, rest } = setUp();
  sizes.gap = 0;
  resized();
  scroll(400);
  panel.toggle();
  rest();
  expect(scroller.scrollTop).toBe(400);
  expect(onCover).not.toHaveBeenCalledWith(true);
  // The window becomes narrow: the sheet comes in at half height, with the page where it was.
  sizes.gap = GAP;
  resized();
  expect(seen()).toEqual({ sheet: 'half', top: 400 });
});
