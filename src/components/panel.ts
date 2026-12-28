import { createContext, use, useLayoutEffect } from 'react';
import type { PanelHeight, Stops } from './panelStops';
import { next, nearest, settle, stopsOf } from './panelStops';
import { isMotionReduced, isTouch } from './screen';

/** From any height to any other: fast at the start, a short end, and no bounce. */
const MOVE_MS = 190;
/** The movement starts so far in: its first frame would show the sheet where it was. */
const HEAD_START_MS = 16;
const EASE = 'cubic-bezier(0.25, 0.75, 0.4, 1)';
/** The direction of a finger is clear after so many pixels. */
const SLOP = 4;
/** A finger that stood still for so long before it was lifted did not flick. */
const HOLD_MS = 80;
/** So close to the top the sheet counts as there: the next touch already scrolls its page. */
const ALMOST = 12;
/** Movements of a wheel that follow each other this closely are one. */
const WHEEL_MS = 200;
/** The strip of the low sheet comes in over this last part of the way down. */
const STRIP_FADE = 96;

/** One line on the page, for the strip that is left of a low sheet */
export interface PanelLine {
  title: string;
  /** Left out where it does not fit */
  note?: string;
}

/** The parts of the panel, in the order of `AppShell` */
interface Parts {
  scroller: HTMLElement;
  bar: HTMLElement;
  /** What is left of the sheet when it is low */
  strip: HTMLElement;
  /** Not seen: as high as the map above a sheet at middle height */
  view: HTMLElement;
  handle: HTMLElement;
  page: HTMLElement;
}

function partsOf(scroller: HTMLElement): Parts {
  const [bar, page] = scroller.children;
  const [strip, view, handle] = bar?.children ?? [];
  if (
    !(bar instanceof HTMLElement && page instanceof HTMLElement) ||
    !(strip instanceof HTMLElement && view instanceof HTMLElement) ||
    !(handle instanceof HTMLElement)
  ) {
    throw new Error('The panel lacks a part');
  }
  return { scroller, bar, strip, view, handle, page };
}

const measure = ({ scroller, strip, view }: Parts): Stops =>
  view.offsetHeight
    ? stopsOf(scroller.clientHeight - strip.offsetHeight, view.offsetHeight)
    : stopsOf(0, 0);

/** One finger on the panel */
interface Touch {
  x: number;
  y: number;
  /** Where the sheet and its page were when the finger took them */
  up: number;
  top: number;
  /** Where the page is now */
  scrolled: number;
  /** The height it started from */
  from: number;
  /** What follows it: nothing yet, the sheet, or what the browser scrolls: the page, or a row in it */
  moves: 'nothing' | 'sheet' | 'page' | 'row';
  isOnBar: boolean;
  /** Its last movements */
  trail: { y: number; time: number }[];
}

/**
 * The panel scrolls instead of the window: where its pages were, and which one was last.
 *
 * On a phone it is also a sheet over the map, which rests at three heights. It is as tall as the
 * whole area and moves down with `transform`, so that its page is never laid out again. Below the
 * upper end the finger moves it here and not by scrolling: the browser would add its own momentum
 * and take its own time. At the upper end the page scrolls as any other.
 */
export function createPanel(
  onRest: (height: PanelHeight | null) => void = () => undefined,
  /** What the strip of a low sheet says */
  onLine: (line: PanelLine) => void = () => undefined,
) {
  const positions = new Map<string, number>();
  /** Pages that were left with a low sheet */
  const leftLow = new Set<string>();
  let parts: Parts | null = null;
  let last: string | null = null;
  let isBack = false;
  /** The next page is there because of the map: whoever moves it goes on with that. */
  let isAside = false;
  /** Something had the focus before that page. */
  let hadFocus = false;
  /** Where the sheet is, or where it is going */
  let height: PanelHeight = 'middle';
  /** `high` is 0 where the panel is no sheet. */
  let stops: Stops = stopsOf(0, 0);
  /** How far the sheet is raised from low */
  let up = 0;
  let isMoving = false;
  let touch: Touch | null = null;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  /** Of the map: moves with the sheet, so that it is not covered. */
  let rider: HTMLElement | null = null;
  /** What a sheet hides below the screen is added to its page, so that all of it can be scrolled to. */
  let hasRoom = false;
  /** Of the page: sticks to its lower end, which is out of sight below the upper height. */
  let footer: HTMLElement | null = null;

  const isSheet = () => stops.high > 0;

  /** Puts the sheet there, and what goes with it. */
  const place = (panel: Parts, to: number, isSmooth = false) => {
    const { scroller, strip, page } = panel;
    up = to;
    const down = stops.high - to;
    if (!isSmooth) page.style.paddingBottom = hasRoom && down ? `${down}px` : '';
    const move = (element: HTMLElement, property: 'transform' | 'opacity', value: string) => {
      element.style.transition = isSmooth
        ? `${property} ${MOVE_MS}ms ${EASE} -${HEAD_START_MS}ms`
        : 'none';
      element.style[property] = value;
    };
    move(scroller, 'transform', isSheet() ? `translateY(${down}px)` : '');
    const shown = isSheet() ? Math.max(0, 1 - to / STRIP_FADE) : 0;
    if (shown || !isSmooth) strip.style.visibility = shown ? '' : 'hidden';
    move(strip, 'opacity', String(shown));
    if (rider) {
      move(rider, 'transform', isSheet() ? `translateY(${-Math.min(to, stops.middle)}px)` : '');
    }
    if (footer) {
      const end = footer.offsetTop + footer.offsetHeight - scroller.scrollTop;
      const hidden = Math.min(down, stops.high - stops.middle) - (scroller.clientHeight - end);
      move(footer, 'transform', hidden > 0 ? `translateY(${-hidden}px)` : '');
    }
  };

  /** Stops the sheet where it is seen. */
  const hold = (panel: Parts) => {
    if (!isMoving) return;
    clearTimeout(restTimer);
    isMoving = false;
    const { transform } = getComputedStyle(panel.scroller);
    const seen = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m42 : 0;
    place(panel, Math.min(stops.high, Math.max(0, stops.high - seen)));
  };

  /** Only a high sheet scrolls. In a low one nothing can be reached but the handle. */
  const lock = ({ scroller, page, handle }: Parts) => {
    const isLow = isSheet() && height === 'low';
    scroller.style.overflowY = isSheet() && height !== 'high' ? 'hidden' : '';
    if (isLow && page.contains(document.activeElement)) handle.focus({ preventScroll: true });
    if (page.hasAttribute('inert') !== isLow) page.toggleAttribute('inert', isLow);
  };

  const rest = () => {
    if (!parts) return;
    isMoving = false;
    if (height === 'high') hasRoom = false;
    if (isSheet()) place(parts, stops[height]);
    lock(parts);
    onRest(isSheet() ? height : null);
  };

  const moveSheet = (panel: Parts, to: PanelHeight) => {
    clearTimeout(restTimer);
    height = to;
    // The page becomes inert at rest: until then that would only delay the movement.
    if (to !== 'low') lock(panel);
    if (isMotionReduced()) {
      rest();
      return;
    }
    isMoving = true;
    place(panel, stops[to], true);
    restTimer = setTimeout(rest, MOVE_MS);
  };

  /** One height further in this direction, if there is one */
  const step = (panel: Parts, direction: number) => {
    const to = next(height, direction);
    if (to) moveSheet(panel, to);
  };

  /** Scrolls until this part of the page is at the top. */
  const show = ({ scroller, bar }: Parts, part: HTMLElement) => {
    const edge = isSheet()
      ? bar.getBoundingClientRect().bottom
      : scroller.getBoundingClientRect().top;
    const distance = part.getBoundingClientRect().top - edge;
    scroller.scrollTo({
      top: Math.max(0, scroller.scrollTop + distance),
      behavior: isMotionReduced() ? 'auto' : 'smooth',
    });
  };

  const onTouchStart = (panel: Parts, event: TouchEvent) => {
    const finger = event.touches[0];
    if (!isSheet() || !finger || !(event.target instanceof Element)) return;
    if (event.touches.length > 1 || event.target.closest('dialog')) return;
    if (isMoving) {
      hold(panel);
      if (height === 'high' && stops.high - up < ALMOST) rest();
    }
    touch = {
      x: finger.clientX,
      y: finger.clientY,
      up,
      top: panel.scroller.scrollTop,
      scrolled: panel.scroller.scrollTop,
      from: stops[nearest(stops, up)],
      moves: 'nothing',
      isOnBar: panel.bar.contains(event.target),
      trail: [{ y: finger.clientY, time: event.timeStamp }],
    };
  };

  const take = ({ scroller }: Parts, by: Touch, y: number) => {
    const top = scroller.scrollTop;
    Object.assign(by, { moves: 'sheet', y, up, top, scrolled: top });
  };

  const onTouchMove = (panel: Parts, event: TouchEvent) => {
    const finger = event.touches[0];
    if (!touch || !finger || event.touches.length > 1) return;
    const { scroller } = panel;
    const { clientX: x, clientY: y } = finger;
    const lastY = touch.trail.at(-1)?.y ?? y;
    if (touch.moves === 'nothing') {
      const [right, down] = [x - touch.x, y - touch.y];
      if (Math.hypot(right, down) < SLOP) return;
      const isOwn =
        touch.isOnBar ||
        up < stops.high ||
        (down > 0 && scroller.scrollTop <= 0 && !isInside(event));
      if (Math.abs(right) > Math.abs(down) && !touch.isOnBar) touch.moves = 'row';
      else if (isOwn) take(panel, touch, y);
      else touch.moves = 'page';
    } else if (
      // The browser has scrolled the page back to its start, and the finger goes on.
      touch.moves === 'page' &&
      up === stops.high &&
      scroller.scrollTop <= 0 &&
      y > lastY &&
      !isInside(event)
    ) {
      take(panel, touch, lastY);
      scroller.style.overflowY = 'hidden';
    }
    touch.trail = [
      ...touch.trail.filter(({ time }) => event.timeStamp - time < HOLD_MS),
      { y, time: event.timeStamp },
    ];
    if (touch.moves !== 'sheet') return;
    if (event.cancelable) event.preventDefault();
    const to = touch.up + touch.y - y;
    // What the finger has left above the upper end scrolls the page, and comes back with it.
    const top = touch.top + (touch.isOnBar ? 0 : Math.max(0, to - stops.high));
    if (top !== touch.scrolled) scroller.scrollTop = touch.scrolled = top;
    place(panel, Math.min(stops.high, Math.max(0, to)));
  };

  const onTouchEnd = (panel: Parts, event: TouchEvent) => {
    if (!touch || event.touches.length > 0) return;
    const { moves, trail, from } = touch;
    touch = null;
    // A tap, unless it stopped the sheet on its way
    if (moves !== 'sheet' && Object.values(stops).includes(up)) return;
    const [first, end] = [trail[0], trail.at(-1)];
    const isFlick =
      event.type === 'touchend' &&
      moves === 'sheet' &&
      first &&
      end &&
      end.time > first.time &&
      event.timeStamp - end.time <= HOLD_MS;
    const speed = isFlick ? (first.y - end.y) / (end.time - first.time) : 0;
    moveSheet(panel, settle(stops, from, up, speed));
  };

  const attach = (scroller: HTMLElement) => {
    const panel = partsOf(scroller);
    const { view, handle, page } = panel;
    parts = panel;
    stops = measure(panel);
    place(panel, stops[height]);
    lock(panel);
    const listeners = new AbortController();
    const { signal } = listeners;
    const passive = { passive: true, signal };

    scroller.addEventListener(
      'touchstart',
      (event) => {
        onTouchStart(panel, event);
      },
      passive,
    );
    // Not passive: where the sheet follows the finger, the browser must not scroll.
    scroller.addEventListener(
      'touchmove',
      (event) => {
        onTouchMove(panel, event);
      },
      { passive: false, signal },
    );
    for (const type of ['touchend', 'touchcancel'] as const) {
      scroller.addEventListener(
        type,
        (event) => {
          onTouchEnd(panel, event);
        },
        passive,
      );
    }

    // A tap anywhere on a low sheet: what is seen of it belongs to a page that cannot be reached.
    scroller.addEventListener(
      'click',
      ({ target }) => {
        if (target !== handle) raise();
      },
      passive,
    );

    // With a mouse or keys the sheet goes from height to height, until its page scrolls.
    let wheeledAt = -Infinity;
    scroller.addEventListener(
      'wheel',
      ({ deltaY, timeStamp }) => {
        const isNew = timeStamp - wheeledAt > WHEEL_MS;
        wheeledAt = timeStamp;
        if (!isSheet() || !isNew || !deltaY) return;
        if (height !== 'high' || (deltaY < 0 && scroller.scrollTop <= 0)) step(panel, deltaY);
      },
      passive,
    );
    scroller.addEventListener(
      'keydown',
      ({ key, target }) => {
        if (!isSheet() || (target instanceof Element && target.closest(OWN_KEYS))) return;
        const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[key];
        if (!direction) return;
        if (height !== 'high' || (direction < 0 && scroller.scrollTop <= 0)) step(panel, direction);
      },
      passive,
    );

    page.addEventListener(
      'focusin',
      ({ target }) => {
        if (!(target instanceof HTMLElement) || !isSheet() || height === 'high') return;
        // The keyboard of a phone covers the sheet below: what is found needs the room.
        if (isTouch() && target.matches('input[type="search"]')) {
          moveSheet(panel, 'high');
          show(panel, target);
          return;
        }
        // The lower part of the sheet is out of sight.
        const end = target.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top;
        const isHidden = end > scroller.clientHeight - (stops.high - stops[height]);
        if (isHidden && target.matches(':focus-visible')) moveSheet(panel, 'high');
      },
      passive,
    );

    // The phone was turned, the map came or went, or the page became longer.
    const sizes = new ResizeObserver(() => {
      const now = measure(panel);
      if (now.high !== stops.high || now.middle !== stops.middle) {
        stops = now;
        touch = null;
        clearTimeout(restTimer);
        if (!isSheet()) place(panel, 0);
        rest();
      } else if (!isMoving && !touch) place(panel, up);
    });
    for (const part of [scroller, view, page]) sizes.observe(part);

    return () => {
      parts = null;
      touch = null;
      clearTimeout(restTimer);
      listeners.abort();
      sizes.disconnect();
    };
  };

  const raise = () => {
    if (parts && isSheet() && height === 'low') moveSheet(parts, 'middle');
  };

  return {
    /** Returns what detaches it. */
    attach,
    /**
     * The sheet stays as it is for the next page, but one that was asked for does not open in a low
     * sheet. Going back to a page whose sheet was low lowers it again, unless it is high by now.
     */
    open: (page: string, restores: boolean) => {
      if (parts && last !== null && last !== page) {
        hasRoom = false;
        parts.page.style.paddingBottom = '';
        parts.scroller.scrollTo({ top: restores ? (positions.get(page) ?? 0) : 0 });
        if (!isBack && !isAside) raise();
        else if (isBack && isSheet() && height === 'middle' && leftLow.has(page)) {
          moveSheet(parts, 'low');
        }
        const isLow = isSheet() && height === 'low';
        const heading = parts.page.querySelector('h1') ?? parts.scroller;
        // What had the focus on the map may be gone with the page.
        if (!isAside || (hadFocus && document.activeElement === document.body)) {
          (isLow ? parts.handle : heading).focus({ preventScroll: true });
        }
        isAside = false;
      }
      last = page;
    },
    /** The page starts again: what it lists is something else now. */
    toTop: () => {
      parts?.scroller.scrollTo({ top: 0 });
    },
    show: (part: HTMLElement) => {
      if (parts) show(parts, part);
    },
    leave: (page: string) => {
      if (!parts) return;
      positions.set(page, parts.scroller.scrollTop);
      if (isSheet() && height === 'low') leftLow.add(page);
      else leftLow.delete(page);
    },
    /** What the browser is about to open: a page one was on before, or one that was asked for */
    travel: (toBack: boolean) => {
      isBack = toBack;
    },
    /** Before a page that the map leads to: the sheet and the focus stay where they are. */
    stayAside: () => {
      isAside = true;
      hadFocus = document.activeElement !== document.body;
    },
    /** From low to middle, and between middle and high */
    toggle: () => {
      if (parts && isSheet()) moveSheet(parts, height === 'middle' ? 'high' : 'middle');
    },
    raise,
    /**
     * For something that is dragged through the page while the sheet stays: its end can be scrolled
     * to. Returns what ends that.
     */
    makeRoom: () => {
      if (!parts || !isSheet() || isMoving) return () => undefined;
      hasRoom = true;
      place(parts, up);
      return () => {
        if (!parts) return;
        const { scroller } = parts;
        const end = scroller.scrollHeight - scroller.clientHeight - (stops.high - up);
        // What was scrolled to stays in sight. The room goes as the sheet rises.
        if (scroller.scrollTop > end) return;
        hasRoom = false;
        place(parts, up);
      };
    },
    /** From high to middle: something on the map is to be seen. */
    uncover: () => {
      if (parts && isSheet() && height === 'high') moveSheet(parts, 'middle');
    },
    say: onLine,
    /** So much of the lower end of the map is covered. A high sheet covers it for now: what counts is the map that comes back. */
    covered: () => {
      if (!parts || !isSheet()) return 0;
      return (
        parts.scroller.clientHeight - (stops.high - stops[height === 'low' ? 'low' : 'middle'])
      );
    },
    /** Keeps a part of the map above the sheet. Returns what lets go of it. */
    carry: (element: HTMLElement) => {
      rider = element;
      if (parts) place(parts, up);
      return () => {
        rider = null;
      };
    },
    /** Keeps the sticky end of a page in sight. Returns what lets go of it. */
    keep: (element: HTMLElement) => {
      footer = element;
      if (parts) place(parts, up);
      return () => {
        footer = null;
      };
    },
  };
}

/** What needs the arrow keys for itself */
const OWN_KEYS = 'input, select, textarea, dialog, [role="slider"]';

/** In a field that has scrolled text of its own, the finger scrolls that. */
const isInside = ({ target }: TouchEvent) =>
  target instanceof HTMLTextAreaElement && target.scrollTop > 0;

export const PanelContext = createContext(createPanel());

interface PanelPage extends PanelLine {
  /** Coming back to it, it is where it was. */
  restores?: boolean;
}

/** A new page starts at the top with the focus on its heading. */
export function usePanelPage(page: string, { title, note, restores = false }: PanelPage) {
  const panel = use(PanelContext);
  useLayoutEffect(() => {
    panel.open(page, restores);
    return () => {
      panel.leave(page);
    };
  }, [panel, page, restores]);
  useLayoutEffect(() => {
    panel.say({ title, note });
  }, [panel, title, note]);
}
