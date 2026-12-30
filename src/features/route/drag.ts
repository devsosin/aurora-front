import type { Position } from '../../lib/trip/days';

/** A mouse that moves less has clicked. */
const MOUSE_SLOP = 4;
/** A finger that moves more before it has rested scrolls the list, or moves the panel. */
const TOUCH_SLOP = 8;
/** So long a finger rests on a place to take it: shorter than the menu of the browser. */
const REST_MS = 280;
/** So close to the end of what is seen, the list scrolls: faster further out. */
const EDGE = 64;
/** Pixels per millisecond at the very end */
const SPEED = 0.8;
/** The browser may send a click after the drop. */
const CLICK_MS = 300;

/** The marks in the page: a day holds places, and a place its row. */
const DAY = 'section';
const PLACE = 'li';
const ROW = '[data-row]';
/** What makes room for the place, one below the other */
const PARTS = 'section > :not(ol), li, [data-new-day]';
/** Above the days: the places without one, in no order */
const UNDATED = '[data-undated]';
/** Instead of the places of a day that has none */
const EMPTY_DAY = '[data-empty-day]';
/** Below them, only while something is dragged */
const NEW_DAY = '[data-new-day]';

/** Where the dragged place can land, from the top of the list: its upper end would be there. */
export interface Slot extends Position {
  y: number;
  /** Where it came from */
  isOwn: boolean;
  /** This part takes it as a whole: nothing makes room in it. */
  zone?: HTMLElement;
}

interface Box {
  top: number;
  bottom: number;
}

/** The days as boxes of their places. `from` is the dragged one, if it is on a day. */
export const slotsOf = (days: Box[][], from: Position): Slot[] =>
  days.flatMap((day, i) => {
    const own = i === from.day ? day[from.index] : undefined;
    const others = day.filter((box) => box !== own);
    return Array.from({ length: others.length + 1 }, (_, index) => {
      const isOwn = own !== undefined && index === from.index;
      const next = isOwn ? own : others[index];
      return { day: i, index, y: next?.top ?? others.at(-1)?.bottom ?? 0, isOwn };
    });
  });

export const nearestSlot = (slots: Slot[], y: number) =>
  slots.reduce<Slot | undefined>(
    (best, slot) => (best && Math.abs(best.y - y) <= Math.abs(slot.y - y) ? best : slot),
    undefined,
  );

interface Drag {
  row: HTMLElement;
  id: number;
  x: number;
  y: number;
  isTouch: boolean;
  /** Of the event that took it */
  time: number;
  timer?: ReturnType<typeof setTimeout>;
  /** Set once the place has left its row */
  lifted?: Lifted;
}

interface Lifted {
  slots: Slot[];
  /** The part for places without a day, and where it ends */
  undated: (Slot & { bottom: number }) | null;
  slot: Slot | undefined;
  /** What moves down when the place will land above it */
  parts: { element: HTMLElement; top: number }[];
  /** The own part of the place, which can move down too */
  place: HTMLElement;
  /** What scrolls the list, if anything does, and where it was */
  scroller: HTMLElement | null;
  scrolled: number;
  /** Of the row within the list */
  top: number;
  height: number;
  /** Where the pointer is */
  at: number;
  frame: number;
  end: () => void;
}

interface DragOptions {
  /** Lies in the space that opens where the place will land. */
  mark: HTMLElement;
  /** `null`: it has no day any more. The day after the last one is a new one. */
  onMove: (id: number, to: Position | null) => void;
  /** Lets the whole list scroll into sight. Returns what ends that. */
  makeRoom: () => () => void;
}

/**
 * Drags places by their rows: with a mouse at once, with a finger after it has rested. The page
 * is laid out only once, at the start: what makes room on the way moves with `transform`.
 */
export function createDrag(list: HTMLElement, { mark, onMove, makeRoom }: DragOptions) {
  let drag: Drag | null = null;
  let droppedAt = -Infinity;
  const listeners = new AbortController();
  const { signal } = listeners;

  const cancel = () => {
    if (!drag) return;
    const { row, timer, lifted } = drag;
    clearTimeout(timer);
    drag = null;
    if (!lifted) return;
    droppedAt = performance.now();
    cancelAnimationFrame(lifted.frame);
    document.removeEventListener('keydown', onKeyDown, true);
    delete list.dataset['dragging'];
    delete row.dataset['lifted'];
    delete list.dataset['open'];
    markZone(null);
    for (const { element } of lifted.parts) element.style.transform = '';
    row.style.transform = '';
    mark.hidden = true;
    lifted.end();
  };

  const markZone = (zone: HTMLElement | null) => {
    for (const part of list.querySelectorAll<HTMLElement>(`${UNDATED}, ${EMPTY_DAY}, ${NEW_DAY}`)) {
      part.toggleAttribute('data-over', part === zone);
    }
  };

  /** Puts the row at the pointer, and opens a space where it would land. */
  const follow = ({ row, y }: Drag, lifted: Lifted) => {
    const { top, height, scroller, scrolled, slots, undated, parts, place } = lifted;
    const wanted = top + lifted.at - y + (scroller?.scrollTop ?? 0) - scrolled;
    const now = Math.max(0, Math.min(slots.at(-1)?.y ?? 0, wanted));
    const slot = undated && now + height / 2 < undated.bottom ? undated : nearestSlot(slots, now);
    const opens = slot !== undefined && !slot.isOwn && !slot.zone;
    const isBelow = (from: number) => opens && from >= slot.y;
    row.style.transform = `translateY(${now - top - (isBelow(top) ? height : 0)}px)`;
    if (!slot || slot === lifted.slot) return;
    lifted.slot = slot;
    for (const part of parts) {
      part.element.style.transform = isBelow(part.top) ? `translateY(${height}px)` : '';
      // The row must stay at the pointer meanwhile.
      part.element.style.transition = part.element === place ? 'none' : '';
    }
    list.toggleAttribute('data-open', opens);
    markZone(slot.isOwn ? null : (slot.zone ?? null));
    mark.hidden = !opens;
    mark.style.top = `${slot.y}px`;
    const day = list.querySelectorAll<HTMLElement>(DAY)[slot.day];
    mark.style.setProperty('--day', day?.style.getPropertyValue('--day') ?? '');
  };

  /** Scrolls while the pointer is near an end of what is seen, and went there. */
  const scroll = (of: Drag, lifted: Lifted, before: number) => {
    const { scroller } = lifted;
    if (!scroller) return;
    let position = scroller.scrollTop;
    const step = (time: number) => {
      const { top, bottom } = scroller.getBoundingClientRect();
      const [start, end] = [top + EDGE, Math.min(bottom, window.innerHeight) - EDGE];
      const beyond = lifted.at < start ? lifted.at - start : Math.max(0, lifted.at - end);
      const moved = lifted.at - of.y;
      if (beyond && Math.abs(moved) > TOUCH_SLOP && Math.sign(beyond) === Math.sign(moved)) {
        // The browser may round what it scrolls to.
        if (Math.abs(position - scroller.scrollTop) > 1) position = scroller.scrollTop;
        const speed = Math.max(-1, Math.min(1, beyond / EDGE)) * SPEED;
        const last = scroller.scrollHeight - scroller.clientHeight;
        position = Math.max(0, Math.min(last, position + speed * Math.min(100, time - before)));
        scroller.scrollTop = position;
        follow(of, lifted);
      }
      before = time;
      lifted.frame = requestAnimationFrame(step);
    };
    lifted.frame = requestAnimationFrame(step);
  };

  const lift = (of: Drag) => {
    const listTop = list.getBoundingClientRect().top;
    const boxOf = (part: Element) => {
      const { top, bottom } = part.getBoundingClientRect();
      return { top: top - listTop, bottom: bottom - listTop };
    };
    const sections = [...list.querySelectorAll(DAY)];
    const days = sections.map((day) => [...day.querySelectorAll(PLACE)]);
    const place = of.row.closest<HTMLElement>(PLACE);
    const day = days.findIndex((places) => places.some((other) => other === place));
    const index = days[day]?.findIndex((other) => other === place) ?? -1;
    if (!place) return;
    // First: it brings the new day into the page.
    list.dataset['dragging'] = '';
    const { top, height } = of.row.getBoundingClientRect();
    const slots = slotsOf(
      days.map((places) => places.map(boxOf)),
      { day, index },
    ).map((slot) => {
      const zone = sections[slot.day]?.querySelector<HTMLElement>(EMPTY_DAY);
      return zone ? { ...slot, y: boxOf(zone).top, zone } : slot;
    });
    const newDay = list.querySelector<HTMLElement>(NEW_DAY);
    if (newDay) {
      const box = boxOf(newDay);
      const y = (box.top + box.bottom) / 2;
      slots.push({ day: days.length, index: 0, y, isOwn: false, zone: newDay });
    }
    const zone = list.querySelector<HTMLElement>(UNDATED);
    const undated = zone && {
      ...{ day: -1, index: 0, y: 0, isOwn: index < 0, zone },
      bottom: boxOf(zone).bottom,
    };
    const end = makeRoom();
    const scroller = scrollerOf(list);
    const lifted: Lifted = {
      slots,
      undated,
      slot: undefined,
      parts: [...list.querySelectorAll<HTMLElement>(PARTS)].map((element) => ({
        element,
        top: boxOf(element).top,
      })),
      place,
      scroller,
      scrolled: scroller?.scrollTop ?? 0,
      top: top - listTop,
      height,
      at: of.y,
      frame: 0,
      end,
    };
    of.lifted = lifted;
    getSelection()?.removeAllRanges();
    list.parentElement?.style.setProperty('--lifted', `${height}px`);
    of.row.dataset['lifted'] = '';
    document.addEventListener('keydown', onKeyDown, true);
    follow(of, lifted);
    scroll(of, lifted, performance.now());
  };

  /** Says that the place has come loose. Not on every phone. */
  const liftByTouch = (of: Drag) => {
    clearTimeout(of.timer);
    lift(of);
    if ('vibrate' in navigator) navigator.vibrate(10);
  };

  const press = (event: Event, x: number, y: number, isTouch: boolean) => {
    const { target, timeStamp: time } = event;
    cancel();
    droppedAt = -Infinity;
    if (!(target instanceof Element) || target.closest('button')) return;
    const row = target.closest<HTMLElement>(ROW);
    if (!row) return;
    const taken: Drag = { row, id: Number(row.dataset['row']), x, y, isTouch, time };
    drag = taken;
    if (!isTouch) return;
    taken.timer = setTimeout(liftByTouch, REST_MS, taken);
  };

  const move = ({ timeStamp }: Event, x: number, y: number) => {
    if (!drag) return;
    if (!drag.lifted) {
      const isFar = Math.hypot(x - drag.x, y - drag.y) > (drag.isTouch ? TOUCH_SLOP : MOUSE_SLOP);
      if (!isFar) return;
      if (!drag.isTouch) lift(drag);
      // It did rest: a busy phone only has not come to say so.
      else if (timeStamp - drag.time >= REST_MS) liftByTouch(drag);
      else {
        cancel();
        return;
      }
    }
    if (!drag.lifted) return;
    drag.lifted.at = y;
    follow(drag, drag.lifted);
  };

  const drop = () => {
    if (!drag) return;
    const { id, lifted } = drag;
    cancel();
    const slot = lifted?.slot;
    if (slot && !slot.isOwn) onMove(id, slot === lifted.undated ? null : slot);
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    cancel();
  };

  // A mouse. What a finger does comes as touch events, which alone can keep the browser from scrolling.
  // On a computer with both, the mouse has no say in what a finger drags.
  const isMouse = (event: PointerEvent) => event.pointerType === 'mouse' && !drag?.isTouch;
  list.addEventListener(
    'pointerdown',
    (event) => {
      if (isMouse(event) && event.button === 0) press(event, event.clientX, event.clientY, false);
    },
    { signal },
  );
  list.addEventListener(
    'pointermove',
    (event) => {
      if (!isMouse(event) || !drag) return;
      // Let go outside of the window
      if (event.buttons === 0) {
        cancel();
        return;
      }
      move(event, event.clientX, event.clientY);
      if (drag.lifted && !list.hasPointerCapture(event.pointerId)) {
        list.setPointerCapture(event.pointerId);
      }
    },
    { signal },
  );
  list.addEventListener(
    'pointerup',
    (event) => {
      if (isMouse(event)) drop();
    },
    { signal },
  );
  list.addEventListener(
    'pointercancel',
    (event) => {
      if (isMouse(event)) cancel();
    },
    { signal },
  );

  list.addEventListener(
    'touchstart',
    (event) => {
      const finger = event.touches[0];
      if (event.touches.length > 1 || !finger) cancel();
      else press(event, finger.clientX, finger.clientY, true);
    },
    { passive: true, signal },
  );
  list.addEventListener(
    'touchmove',
    (event) => {
      const finger = event.touches[0];
      if (!finger) return;
      move(event, finger.clientX, finger.clientY);
      if (!drag) return;
      // The panel must not follow the finger, and the browser must not scroll.
      event.stopPropagation();
      if (drag.lifted && event.cancelable) event.preventDefault();
    },
    { passive: false, signal },
  );
  list.addEventListener(
    'touchend',
    (event) => {
      const isLifted = drag?.lifted !== undefined;
      drop();
      // No click on what is below the finger
      if (isLifted && event.cancelable) event.preventDefault();
    },
    { passive: false, signal },
  );
  list.addEventListener('touchcancel', cancel, { signal });

  list.addEventListener(
    'click',
    (event) => {
      if (performance.now() - droppedAt > CLICK_MS) return;
      event.preventDefault();
      event.stopPropagation();
    },
    { capture: true, signal },
  );
  // A finger that rests on a link opens a menu, which would take the finger away.
  list.addEventListener(
    'contextmenu',
    (event) => {
      if (drag?.isTouch) event.preventDefault();
    },
    { signal },
  );
  list.addEventListener(
    'wheel',
    (event) => {
      if (drag?.lifted) event.stopPropagation();
    },
    { passive: true, signal },
  );

  return {
    cancel,
    detach: () => {
      cancel();
      listeners.abort();
    },
  };
}

/** The nearest part of the page around the list that has more than it shows */
function scrollerOf(list: HTMLElement): HTMLElement | null {
  let part = list.parentElement;
  while (part) {
    const { overflowY } = getComputedStyle(part);
    const canScroll = overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'hidden';
    if (canScroll && part.scrollHeight > part.clientHeight) return part;
    part = part.parentElement;
  }
  return null;
}
