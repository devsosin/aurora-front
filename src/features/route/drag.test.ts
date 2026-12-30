import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDrag, nearestSlot, slotsOf } from './drag';

const box = (top: number) => ({ top, bottom: top + 40 });

describe('where a place can land', () => {
  // Two places, 60 apart, then a heading, and two more.
  const days = [
    [box(20), box(80)],
    [box(180), box(240)],
  ];

  it('is before, between and after the others of every day', () => {
    const slots = slotsOf(days, { day: 0, index: 0 });
    expect(slots).toEqual([
      { day: 0, index: 0, y: 20, isOwn: true },
      { day: 0, index: 1, y: 120, isOwn: false },
      { day: 1, index: 0, y: 180, isOwn: false },
      { day: 1, index: 1, y: 240, isOwn: false },
      { day: 1, index: 2, y: 280, isOwn: false },
    ]);
    expect(nearestSlot(slots, 0)).toMatchObject({ day: 0, index: 0 });
    expect(nearestSlot(slots, 160)).toMatchObject({ day: 1, index: 0 });
    expect(nearestSlot(slots, 900)).toMatchObject({ day: 1, index: 2 });
  });

  it('is also the day that has lost its only place', () => {
    const slots = slotsOf([[box(20)], [box(120)]], { day: 0, index: 0 });
    expect(slots.map(({ day, index, isOwn }) => [day, index, isOwn])).toEqual([
      [0, 0, true],
      [1, 0, false],
      [1, 1, false],
    ]);
  });
});

/** Three rows of 40, each 60 below the last one. jsdom has no layout. */
function setUp() {
  document.body.innerHTML = `<div id="list"><section style="--day: red"><ol>${[1, 2, 3]
    .map((id) => `<li><div data-row="${id}"><a href="#x">곳</a><button>빼기</button></div></li>`)
    .join('')}</ol></section><i id="mark" hidden></i></div>`;
  const [list, mark] = ['#list', '#mark'].map((id) => document.querySelector<HTMLElement>(id));
  if (!list || !mark) throw new Error('A part is missing');
  Object.defineProperty(list, 'offsetHeight', { get: () => 160 });
  list.setPointerCapture = () => undefined;
  list.hasPointerCapture = () => true;
  list.querySelectorAll('li').forEach((place, i) => {
    for (const part of [place, ...place.children]) {
      part.getBoundingClientRect = () => new DOMRect(0, i * 60, 300, 40);
    }
  });
  const onMove = vi.fn();
  const drag = createDrag(list, { mark, onMove, makeRoom: () => () => undefined });
  const part = (id: number, inside = 'a') => {
    const found = list.querySelector<HTMLElement>(`[data-row="${id}"] ${inside}`);
    if (!found) throw new Error('No such place');
    return found;
  };
  const finger = (on: HTMLElement, type: string, y?: number) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    Object.assign(event, { touches: y === undefined ? [] : [{ clientX: 50, clientY: y }] });
    on.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const mouse = (on: HTMLElement, type: string, y: number) => {
    const init = { bubbles: true, pointerType: 'mouse', buttons: 1, clientX: 50, clientY: y };
    on.dispatchEvent(new PointerEvent(type, init));
  };
  return { list, mark, onMove, drag, part, finger, mouse };
}

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('a place that is dragged', () => {
  it('leaves with the mouse, and lands where the mark is', () => {
    const { list, mark, onMove, part, mouse } = setUp();
    mouse(part(1), 'pointerdown', 20);
    mouse(list, 'pointermove', 22);
    expect(list.dataset).not.toHaveProperty('dragging');
    mouse(list, 'pointermove', 90);
    expect(list.dataset).toHaveProperty('dragging');
    expect(mark.hidden).toBe(false);
    expect(mark.style.top).toBe('120px');
    mouse(list, 'pointerup', 90);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      1,
      expect.objectContaining({ day: 0, index: 1 }),
    );
    expect(mark.hidden).toBe(true);
    // The click that follows does not open the link.
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    part(1).dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
  });

  it('follows a finger only after it has rested', () => {
    const { list, onMove, part, finger } = setUp();
    finger(part(1), 'touchstart', 20);
    expect(finger(part(1), 'touchmove', 40)).toBe(false);
    vi.advanceTimersByTime(500);
    expect(finger(part(1), 'touchmove', 90)).toBe(false);
    finger(part(1), 'touchend');
    expect(onMove).not.toHaveBeenCalled();

    finger(part(3), 'touchstart', 140);
    vi.advanceTimersByTime(500);
    // A mouse on the same computer
    list.dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', buttons: 0 }));
    expect(finger(part(3), 'touchmove', 10)).toBe(true);
    expect(finger(part(3), 'touchend')).toBe(true);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      3,
      expect.objectContaining({ day: 0, index: 0 }),
    );
  });

  it('goes back with Escape, with a second finger, and where it came from', () => {
    const { list, onMove, part, finger, mouse } = setUp();
    mouse(part(1), 'pointerdown', 20);
    mouse(list, 'pointermove', 120);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    mouse(list, 'pointerup', 120);

    mouse(part(1), 'pointerdown', 20);
    mouse(list, 'pointermove', 120);
    mouse(list, 'pointermove', 21);
    mouse(list, 'pointerup', 21);

    finger(part(1), 'touchstart', 20);
    vi.advanceTimersByTime(500);
    finger(part(1), 'touchmove', 120);
    const second = new Event('touchstart', { bubbles: true });
    Object.assign(second, { touches: [{}, {}] });
    part(2).dispatchEvent(second);
    finger(part(1), 'touchend');
    expect(onMove).not.toHaveBeenCalled();
    expect(part(1).parentElement?.style.transform).toBe('');
  });

  it('goes to a day, to a new one, and back to none', () => {
    const { list, mark, onMove, part, mouse } = setUp();
    const undated = document.createElement('div');
    undated.dataset['undated'] = '';
    undated.innerHTML = '<ul><li><div data-row="9"><a href="#x">곳</a></div></li></ul>';
    const newDay = document.createElement('p');
    newDay.dataset['newDay'] = '';
    list.prepend(undated);
    list.append(newDay);
    // Above the three rows of the day, and below them
    for (const element of [undated, ...undated.querySelectorAll('li, div')]) {
      element.getBoundingClientRect = () => new DOMRect(0, -80, 300, 60);
    }
    newDay.getBoundingClientRect = () => new DOMRect(0, 180, 300, 40);
    list.getBoundingClientRect = () => new DOMRect(0, -80, 300, 300);

    mouse(part(9), 'pointerdown', -50);
    mouse(list, 'pointermove', 20);
    expect(undated).not.toHaveAttribute('data-over');
    expect(mark.hidden).toBe(false);
    mouse(list, 'pointerup', 20);
    expect(onMove).toHaveBeenLastCalledWith(9, expect.objectContaining({ day: 0, index: 0 }));

    mouse(part(9), 'pointerdown', -50);
    mouse(list, 'pointermove', 240);
    expect(newDay).toHaveAttribute('data-over');
    expect(mark.hidden).toBe(true);
    mouse(list, 'pointerup', 240);
    expect(onMove).toHaveBeenLastCalledWith(9, expect.objectContaining({ day: 1, index: 0 }));
    expect(newDay).not.toHaveAttribute('data-over');

    mouse(part(2), 'pointerdown', 80);
    mouse(list, 'pointermove', -60);
    expect(undated).toHaveAttribute('data-over');
    mouse(list, 'pointerup', -60);
    expect(onMove).toHaveBeenLastCalledWith(2, null);

    // Within the part without days there is no order to change.
    onMove.mockClear();
    mouse(part(9), 'pointerdown', -50);
    mouse(list, 'pointermove', -40);
    mouse(list, 'pointerup', -40);
    expect(onMove).not.toHaveBeenCalled();
  });

  it('goes to a day without a place as a whole', () => {
    const { list, mark, onMove, part, mouse } = setUp();
    const day = document.createElement('section');
    day.innerHTML = '<h3>2일차</h3><p data-empty-day></p><ol></ol>';
    list.append(day);
    const zone = day.querySelector<HTMLElement>('p');
    if (!zone) throw new Error('A part is missing');
    zone.getBoundingClientRect = () => new DOMRect(0, 220, 300, 40);
    mouse(part(1), 'pointerdown', 20);
    mouse(list, 'pointermove', 260);
    expect(zone).toHaveAttribute('data-over');
    expect(mark.hidden).toBe(true);
    mouse(list, 'pointerup', 260);
    expect(onMove).toHaveBeenCalledExactlyOnceWith(
      1,
      expect.objectContaining({ day: 1, index: 0 }),
    );
    expect(zone).not.toHaveAttribute('data-over');
  });

  it('is not taken by its button', () => {
    const { list, onMove, part, mouse } = setUp();
    mouse(part(1, 'button'), 'pointerdown', 20);
    mouse(list, 'pointermove', 120);
    mouse(list, 'pointerup', 120);
    expect(onMove).not.toHaveBeenCalled();
  });
});
