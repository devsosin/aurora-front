import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createPanel } from './panel';

const VIEW = 300;
const SCREEN = 800;
const STRIP = 100;
/** How far down the sheet is at each height */
const DOWN = { low: SCREEN - STRIP, middle: VIEW, high: 0 };

/** The parts of the panel with the sizes of a phone. jsdom has no layout. */
function setUp() {
  const sizes = { screen: SCREEN, view: VIEW };
  document.body.innerHTML =
    '<main><div><p></p><i></i><button></button></div><div><h1 tabindex="-1">곳</h1><input type="search" /></div></main>';
  const [scroller, bar, strip, view, page] = ['main', 'main > div', 'p', 'i', 'div + div'].map(
    (selector) => document.querySelector<HTMLElement>(selector),
  );
  if (!scroller || !bar || !strip || !view || !page) throw new Error('A part is missing');
  Object.defineProperty(scroller, 'clientHeight', { get: () => sizes.screen });
  Object.defineProperty(strip, 'offsetHeight', { get: () => STRIP });
  Object.defineProperty(view, 'offsetHeight', { get: () => sizes.view });
  const onRest = vi.fn();
  const panel = createPanel(onRest);
  panel.attach(scroller);
  panel.open('list', true);
  /** How far down the sheet is, or is going */
  const down = () => Number(/translateY\((.*)px\)/.exec(scroller.style.transform)?.[1]);
  const isSmooth = () => scroller.style.transition.startsWith('transform');
  const rest = () => vi.advanceTimersByTime(250);
  const touch = (on: HTMLElement, type: string, at?: { x?: number; y: number }, time = 0) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: time });
    const touches = at ? [{ clientX: at.x ?? 100, clientY: at.y }] : [];
    Object.assign(event, { touches });
    on.dispatchEvent(event);
    return event.defaultPrevented;
  };
  /** A finger that goes through these points, 100 ms apart, or 10 for a flick */
  const drag = (on: HTMLElement, ys: number[], isFlick = false) => {
    const pace = isFlick ? 10 : 100;
    ys.forEach((y, i) => touch(on, i === 0 ? 'touchstart' : 'touchmove', { y }, i * pace));
    touch(on, 'touchend', undefined, (ys.length - 1) * pace + (isFlick ? 5 : 100));
  };
  const goTo = (height: 'low' | 'high') => {
    if (height === 'high') panel.toggle();
    else drag(page, [100, 110, 600]);
    rest();
  };
  const go = (to: string, restores: boolean) => {
    panel.leave('list');
    panel.open(to, restores);
  };
  return { panel, scroller, bar, page, sizes, down, isSmooth, touch, drag, goTo, go, rest, onRest };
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
  vi.stubGlobal(
    'DOMMatrixReadOnly',
    class {
      m42: number;
      constructor(transform: string) {
        this.m42 = Number(/translateY\((.*)px\)/.exec(transform)?.[1]);
      }
    },
  );
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

it('starts at middle height, and goes on with the handle', () => {
  const { panel, goTo, down, isSmooth, rest, onRest } = setUp();
  expect(down()).toBe(DOWN.middle);
  panel.toggle();
  expect(down()).toBe(DOWN.high);
  expect(isSmooth()).toBe(true);
  expect(onRest).not.toHaveBeenCalled();
  rest();
  expect(onRest).toHaveBeenLastCalledWith('high');
  panel.toggle();
  rest();
  expect(down()).toBe(DOWN.middle);
  goTo('low');
  expect(onRest).toHaveBeenLastCalledWith('low');
  panel.toggle();
  rest();
  expect(onRest).toHaveBeenLastCalledWith('middle');
});

it('follows the finger, and moves on in the moment it is lifted', () => {
  const { page, down, isSmooth, touch } = setUp();
  touch(page, 'touchstart', { y: 500 });
  // The browser must not scroll. Nothing moves before the direction is clear.
  expect(touch(page, 'touchmove', { y: 502 }, 10)).toBe(false);
  expect(touch(page, 'touchmove', { y: 510 }, 100)).toBe(true);
  expect(down()).toBe(DOWN.middle);
  touch(page, 'touchmove', { y: 550 }, 200);
  expect(down()).toBe(DOWN.middle + 40);
  expect(isSmooth()).toBe(false);
  touch(page, 'touchmove', { y: 450 }, 300);
  expect(down()).toBe(DOWN.middle - 60);
  touch(page, 'touchend', undefined, 400);
  expect(down()).toBe(DOWN.middle);
  expect(isSmooth()).toBe(true);
});

it.each([
  ['a flick up', [500, 490, 470], true, DOWN.high],
  ['a flick down', [500, 510, 530], true, DOWN.low],
  ['a short drag up', [500, 490, 400], false, DOWN.middle],
  ['a long drag up', [500, 490, 300], false, DOWN.high],
  ['a long drag down', [500, 510, 760], false, DOWN.low],
])('ends %s from the middle at the right height', (_, ys, isFlick, end) => {
  const { page, drag, down } = setUp();
  drag(page, ys, isFlick);
  expect(down()).toBe(end);
});

it('scrolls the page with what the finger has left above the upper end', () => {
  const { page, scroller, down, touch } = setUp();
  touch(page, 'touchstart', { y: 700 });
  touch(page, 'touchmove', { y: 690 }, 100);
  touch(page, 'touchmove', { y: 340 }, 200);
  expect([down(), scroller.scrollTop]).toEqual([0, 50]);
  touch(page, 'touchmove', { y: 440 }, 300);
  expect([down(), scroller.scrollTop]).toEqual([50, 0]);
});

it('leaves a high page to the browser, but for a pull at its start', () => {
  const { page, scroller, goTo, down, touch } = setUp();
  goTo('high');
  expect(scroller.style.overflowY).toBe('');
  scroller.scrollTop = 400;
  touch(page, 'touchstart', { y: 300 });
  expect(touch(page, 'touchmove', { y: 330 }, 10)).toBe(false);
  expect(down()).toBe(DOWN.high);
  // The browser has scrolled it to its start, and the finger goes on.
  scroller.scrollTop = 0;
  touch(page, 'touchmove', { y: 700 }, 200);
  touch(page, 'touchmove', { y: 720 }, 300);
  expect(down()).toBe(390);
});

it('leaves a row that is swept sideways to the browser', () => {
  const { page, down, touch } = setUp();
  touch(page, 'touchstart', { x: 300, y: 500 });
  expect(touch(page, 'touchmove', { x: 280, y: 505 }, 10)).toBe(false);
  touch(page, 'touchmove', { x: 200, y: 560 }, 20);
  touch(page, 'touchend', undefined, 25);
  expect(down()).toBe(DOWN.middle);
});

it('is caught by a finger on its way', () => {
  const { panel, page, scroller, down, isSmooth, touch } = setUp();
  panel.toggle();
  scroller.style.transform = 'translateY(120px)'; // Where it is seen by now
  touch(page, 'touchstart', { y: 400 });
  expect(down()).toBe(120);
  expect(isSmooth()).toBe(false);
  touch(page, 'touchmove', { y: 410 }, 100);
  touch(page, 'touchmove', { y: 430 }, 200);
  expect(down()).toBe(140);
  touch(page, 'touchend', undefined, 400);
  expect(down()).toBe(DOWN.high);
});

it('jumps where less motion is wanted', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { panel, down, isSmooth, onRest } = setUp();
  panel.toggle();
  expect(down()).toBe(DOWN.high);
  expect(isSmooth()).toBe(false);
  expect(onRest).toHaveBeenLastCalledWith('high');
});

it('lets nothing but the handle be reached in a low sheet', () => {
  const { panel, page, goTo } = setUp();
  document.querySelector('h1')?.focus();
  goTo('low');
  expect(page).toHaveAttribute('inert');
  expect(document.querySelector('button')).toHaveFocus();
  panel.toggle();
  expect(page).not.toHaveAttribute('inert');
});

it('opens a place that was asked for at middle height, and goes back to the low sheet', () => {
  const { panel, goTo, go, rest, down } = setUp();
  goTo('low');
  go('place', false);
  rest();
  expect(down()).toBe(DOWN.middle);
  panel.leave('place');
  panel.travel(true);
  panel.open('list', true);
  rest();
  expect(down()).toBe(DOWN.low);
});

it('keeps the height between pages, and the place in the list at any height', () => {
  const { panel, scroller, goTo, go, rest, down } = setUp();
  goTo('high');
  scroller.scrollTop = 900;
  go('place', false);
  expect([down(), scroller.scrollTop]).toEqual([DOWN.high, 0]);
  expect(document.querySelector('h1')).toHaveFocus();
  panel.toggle();
  rest();
  panel.open('list', true);
  expect([down(), scroller.scrollTop]).toEqual([DOWN.middle, 900]);
});

it('goes from height to height with a wheel, once for each turn, and with keys', () => {
  const { scroller, down, rest } = setUp();
  const wheel = (deltaY: number, time: number) => {
    const event = new WheelEvent('wheel', { deltaY });
    Object.defineProperty(event, 'timeStamp', { value: time });
    scroller.dispatchEvent(event);
  };
  wheel(-20, 1000);
  wheel(-20, 1050);
  expect(down()).toBe(DOWN.low);
  wheel(20, 2000);
  expect(down()).toBe(DOWN.middle);
  rest();
  scroller.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
  expect(down()).toBe(DOWN.high);
});

it('says how much of the map is covered once it is seen again', () => {
  const { panel, goTo } = setUp();
  expect(panel.covered()).toBe(SCREEN - VIEW);
  goTo('high');
  expect(panel.covered()).toBe(SCREEN - VIEW);
  panel.toggle();
  goTo('low');
  expect(panel.covered()).toBe(STRIP);
});

it('keeps the height when the phone is turned, and is no sheet without a map', () => {
  const { panel, scroller, sizes, goTo, down, rest, onRest } = setUp();
  goTo('high');
  sizes.view = 0;
  resized();
  expect(scroller.style.transform).toBe('');
  expect(onRest).toHaveBeenLastCalledWith(null);
  panel.toggle();
  rest();
  expect(scroller.style.transform).toBe('');
  sizes.view = 150;
  sizes.screen = 400;
  resized();
  expect(down()).toBe(0);
  expect(onRest).toHaveBeenLastCalledWith('high');
  panel.toggle();
  expect(down()).toBe(150);
});

it('lets the end of a page scroll into sight below a sheet that stays', () => {
  const { panel, scroller, page, goTo } = setUp();
  const height = 1000;
  Object.defineProperty(scroller, 'scrollHeight', {
    get: () => height + (parseFloat(page.style.paddingBottom) || 0),
  });
  const end = panel.makeRoom();
  expect(page.style.paddingBottom).toBe(`${DOWN.middle}px`);
  end();
  expect(page.style.paddingBottom).toBe('');

  // What is only in sight because of the room stays, until the sheet has risen.
  const endLater = panel.makeRoom();
  scroller.scrollTop = 400;
  endLater();
  expect(page.style.paddingBottom).toBe(`${DOWN.middle}px`);
  goTo('high');
  expect(page.style.paddingBottom).toBe('');
});
