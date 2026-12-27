import { createContext, use, useLayoutEffect } from 'react';
import type { PanelHeight, Stops } from './panelStops';
import { FLICK, nearest, settle, stopsOf } from './panelStops';
import { isMotionReduced, isTouch } from './screen';

/** So long after the last movement the panel rests. Not `scrollend`: older Safari has none. */
const REST_MS = 120;
/** After so many of them the sheet goes where it should be without a movement. */
const MOST_WAITS = 5;
/** A finger that stood still for so long before it was lifted did not flick. */
const HOLD_MS = 80;
/** A flick goes on outside of the page's thread: so long it finds nothing to scroll, then it is over. */
const HALT_MS = 80;
/** The strip of the low sheet comes in over this last part of the way down. */
const STRIP_FADE = 96;
const SMOOTH = '0.3s cubic-bezier(0.22, 1, 0.36, 1)';

/** One line on the page, for the strip that is left of a low sheet */
export interface PanelLine {
  title: string;
  /** Left out where it does not fit */
  note?: string;
}

/** The parts of the panel, in the order of `AppShell` */
interface Parts {
  scroller: HTMLElement;
  gap: HTMLElement;
  /** The part of the gap that shows the map at middle height */
  view: HTMLElement;
  sheet: HTMLElement;
  bar: HTMLElement;
  /** What is left of the sheet when it is low */
  strip: HTMLElement;
  handle: HTMLElement;
  page: HTMLElement;
}

function partsOf(scroller: HTMLElement): Parts {
  const [gap, sheet] = scroller.children;
  const view = gap?.children[1];
  const [bar, page] = sheet?.children ?? [];
  const [strip, handle] = bar?.children ?? [];
  if (
    !(gap instanceof HTMLElement && view instanceof HTMLElement) ||
    !(sheet instanceof HTMLElement && bar instanceof HTMLElement && page instanceof HTMLElement) ||
    !(strip instanceof HTMLElement && handle instanceof HTMLElement)
  ) {
    throw new Error('The panel lacks a part');
  }
  return { scroller, gap, view, sheet, bar, strip, handle, page };
}

/**
 * The panel scrolls instead of the window: where its pages were, and which one was last.
 *
 * On a phone it is also a sheet over the map. The same scroller then starts with a gap: at 0 the
 * sheet is low, a part of the way through the gap it is at middle height, once the gap is scrolled
 * away it is high, and beyond that its page scrolls. The browser does all of the moving, so one
 * touch goes from the sheet to the page and back.
 *
 * A page that was scrolled when the sheet went down keeps its place by `cut`: so much of its top is
 * cut off until the sheet is high again and rests.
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
  /** Where the sheet is, or where it is going when it moves by itself */
  let height: PanelHeight = 'middle';
  let isMoving = false;
  /** So often it was not there yet when it should have come to rest */
  let waits = 0;
  let cut = 0;
  /** Without a gap the panel is no sheet. */
  let stops: Stops = { low: 0, middle: 0, high: 0 };
  let seenTop = 0;
  /** The height the sheet started from */
  let restedAt = 0;
  let isTouched = false;
  /** Where a flick has to end */
  let goal: { height: PanelHeight; top: number } | null = null;
  let restTimer: ReturnType<typeof setTimeout> | undefined;
  let haltTimer: ReturnType<typeof setTimeout> | undefined;
  /** Of the map: moves with the sheet, so that it is not covered. */
  let rider: HTMLElement | null = null;

  const measure = ({ gap, view }: Parts) => stopsOf(gap.offsetHeight, view.offsetHeight);

  /** How far the page is scrolled */
  const pageTop = ({ scroller }: Parts) => cut + Math.max(0, scroller.scrollTop - stops.high);

  const cutPage = ({ page }: Parts, top: number, isSmooth = false) => {
    if (isSmooth) {
      page.style.clipPath = `inset(${cut}px 0 0)`;
      page.getBoundingClientRect(); // Starts the transition from here.
    }
    cut = top;
    page.style.transition = isSmooth ? `margin-top ${SMOOTH}, clip-path ${SMOOTH}` : '';
    page.style.marginTop = top ? `${-top}px` : '';
    page.style.clipPath = top || isSmooth ? `inset(${top}px 0 0)` : '';
  };

  /** The most that can be cut off at middle height without an empty end */
  const maxCut = ({ scroller, view, bar, page }: Parts) =>
    Math.max(0, page.offsetHeight - (scroller.clientHeight - view.offsetHeight - bar.offsetHeight));

  /** What moves with the sheet but is not in it: only `transform` and `opacity`. */
  const follow = ({ scroller, strip }: Parts) => {
    const top = scroller.scrollTop;
    const shown = stops.high ? Math.max(0, 1 - top / STRIP_FADE) : 0;
    strip.style.opacity = String(shown);
    strip.style.visibility = shown ? '' : 'hidden';
    if (rider) rider.style.transform = `translateY(${-Math.min(top, stops.middle)}px)`;
  };

  /** In a low sheet nothing can be reached but the handle. */
  const lock = ({ page, handle }: Parts) => {
    const isLow = stops.high > 0 && height === 'low';
    if (isLow && page.contains(document.activeElement)) handle.focus({ preventScroll: true });
    page.toggleAttribute('inert', isLow);
  };

  /** Scrolls the page, and leaves the sheet at its height. */
  const scrollPage = (panel: Parts, top: number, behavior?: ScrollBehavior) => {
    seenTop = top;
    if (stops.high && height !== 'high') {
      cutPage(panel, Math.min(top, maxCut(panel)), behavior === 'smooth');
      if (!isMoving) panel.scroller.scrollTo({ top: stops[height] });
    } else {
      if (cut) cutPage(panel, 0);
      panel.scroller.scrollTo({ top: stops.high + top, ...(behavior && { behavior }) });
    }
  };

  /** The page stays as it is, but from here on the sheet can go down without scrolling it back. */
  const holdPage = (panel: Parts) => {
    if (!stops.high || panel.scroller.scrollTop <= stops.high) return;
    cutPage(panel, pageTop(panel));
    panel.scroller.scrollTo({ top: stops.high });
  };

  const stopHalt = ({ scroller }: Parts) => {
    clearTimeout(haltTimer);
    scroller.style.overflowY = '';
  };

  const moveSheet = (panel: Parts, to: PanelHeight) => {
    if (to !== 'high') holdPage(panel);
    height = to;
    goal = null;
    stopHalt(panel);
    isMoving = true;
    waits = 0;
    lock(panel);
    panel.scroller.scrollTo({
      top: stops[to],
      behavior: isMotionReduced() ? 'auto' : 'smooth',
    });
    restSoon();
  };

  /** Scrolls until this part of the page is at the top. */
  const show = (panel: Parts, part: HTMLElement) => {
    const edge = stops.high
      ? panel.bar.getBoundingClientRect().bottom
      : panel.scroller.getBoundingClientRect().top;
    const distance = part.getBoundingClientRect().top - edge;
    scrollPage(
      panel,
      Math.max(0, pageTop(panel) + distance),
      isMotionReduced() ? 'auto' : 'smooth',
    );
  };

  const rest = () => {
    if (!parts || isTouched) return;
    const top = parts.scroller.scrollTop;
    if (isMoving && stops.high && Math.abs(top - stops[height]) > 1) {
      // A slow phone may not even have started to move.
      waits += 1;
      if (waits >= MOST_WAITS) parts.scroller.scrollTo({ top: stops[height] });
      restSoon();
      return;
    }
    isMoving = false;
    if (stops.high) {
      // Scroll snap already did this, except for a mouse: a step of its wheel is short, so any counts.
      const to =
        goal?.height ?? settle(stops, restedAt, top, isTouch() ? 0 : Math.sign(top - restedAt));
      goal = null;
      if (Math.abs(top - stops[to]) > 1 && top < stops.high) {
        moveSheet(parts, to);
        return;
      }
      height = to;
      restedAt = stops[to];
      if (cut && to === 'high') scrollPage(parts, pageTop(parts));
    }
    lock(parts);
    onRest(stops.high ? height : null);
  };
  const restSoon = () => {
    clearTimeout(restTimer);
    restTimer = setTimeout(rest, REST_MS);
  };

  const attach = (scroller: HTMLElement) => {
    const panel = partsOf(scroller);
    const { gap, sheet, bar, handle, page } = panel;
    parts = panel;
    stops = measure(panel);
    if (stops.high) {
      scroller.scrollTop = stops[height] + (height === 'high' ? seenTop : 0);
      restedAt = stops[height];
    }
    lock(panel);
    follow(panel);
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };

    scroller.addEventListener(
      'scroll',
      () => {
        // While the gap changes, the browser scrolls too: that is not the user.
        if (gap.offsetHeight === stops.high) {
          const top = scroller.scrollTop;
          if (goal && (top - goal.top) * Math.sign(goal.top - restedAt) > 1) halt(goal.top);
          if (stops.high && !isMoving) height = nearest(stops, scroller.scrollTop);
          seenTop = pageTop(panel);
          follow(panel);
        }
        restSoon();
      },
      options,
    );

    scroller.addEventListener(
      'wheel',
      () => {
        isMoving = false;
      },
      options,
    );

    /** Ends what is left of a flick. */
    const halt = (top: number) => {
      scroller.style.overflowY = 'hidden';
      scroller.scrollTo({ top });
      clearTimeout(haltTimer);
      haltTimer = setTimeout(() => {
        scroller.scrollTo({ top });
        scroller.style.overflowY = '';
      }, HALT_MS);
    };
    /** The last movements of the finger */
    let trail: { y: number; time: number }[] = [];
    const onTouch = (event: TouchEvent) => {
      isTouched = event.touches.length > 0;
      const y = event.touches[0]?.clientY;
      if (event.type === 'touchstart') {
        isMoving = false;
        goal = null;
        // Also when it was caught on its way.
        if (stops.high) restedAt = stops[nearest(stops, scroller.scrollTop)];
        trail = [];
      }
      if (y !== undefined) {
        trail = [
          ...trail.filter(({ time }) => event.timeStamp - time < HOLD_MS),
          {
            y,
            time: event.timeStamp,
          },
        ];
        return;
      }
      const [first, end] = [trail[0], trail.at(-1)];
      const isHeld = !end || event.timeStamp - end.time > HOLD_MS;
      const speed =
        first && !isHeld && end.time > first.time ? (first.y - end.y) / (end.time - first.time) : 0;
      if (event.type === 'touchend') release(speed);
      restSoon();
    };
    /**
     * The browser snaps by itself. A very fast flick can jump over a height, or go on into the page,
     * and a short one may not count for it: `goal` is where the sheet has to end.
     */
    const release = (speed: number) => {
      const top = scroller.scrollTop;
      if (!stops.high || (restedAt === stops.high && top >= stops.high)) return;
      const to = settle(stops, restedAt, top, speed);
      // The finger may have gone on into the page: there it stays.
      if (Math.abs(speed) >= FLICK)
        goal = { height: to, top: Math.max(stops[to], to === 'high' ? top : 0) };
      if (goal && top >= stops.high) halt(goal.top);
      // Without motion there is no snapping to watch: the sheet is there when the finger is gone.
      else if (isMotionReduced() && top !== stops[to]) halt(stops[to]);
    };
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
      scroller.addEventListener(type, onTouch, options);
    }
    // The bar moves the sheet, also when the page is scrolled.
    bar.addEventListener(
      'touchstart',
      () => {
        holdPage(panel);
      },
      options,
    );

    // A tap anywhere on a low sheet: what is seen of it belongs to a page that cannot be reached.
    sheet.addEventListener(
      'click',
      ({ target }) => {
        if (target !== handle) raise();
      },
      options,
    );

    page.addEventListener(
      'focusin',
      ({ target }) => {
        if (!(target instanceof HTMLElement) || !stops.high) return;
        // The keyboard of a phone covers the sheet below: what is found needs the room.
        if (height !== 'high' && isTouch() && target.matches('input[type="search"]')) {
          stopHalt(panel);
          height = 'high';
          show(panel, target);
        } else if (
          cut &&
          target.matches(':focus-visible') &&
          target.getBoundingClientRect().top < bar.getBoundingClientRect().bottom
        ) {
          show(panel, target);
        }
      },
      options,
    );

    // The phone was turned, the map came or went, or the page became shorter.
    const sizes = new ResizeObserver(() => {
      const next = measure(panel);
      if (next.high !== stops.high || next.middle !== stops.middle) {
        stops = next;
        isMoving = false;
        restedAt = stops[height];
        scrollPage(panel, seenTop);
        lock(panel);
        follow(panel);
        onRest(stops.high ? height : null);
      } else if (cut > maxCut(panel) && height !== 'high') cutPage(panel, maxCut(panel));
    });
    sizes.observe(gap);
    sizes.observe(page);

    return () => {
      parts = null;
      clearTimeout(restTimer);
      stopHalt(panel);
      listeners.abort();
      sizes.disconnect();
    };
  };

  const raise = () => {
    if (parts && stops.high && height === 'low') moveSheet(parts, 'middle');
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
        scrollPage(parts, restores ? (positions.get(page) ?? 0) : 0);
        if (!isBack) raise();
        else if (stops.high && height === 'middle' && leftLow.has(page)) moveSheet(parts, 'low');
        const isLow = stops.high > 0 && height === 'low';
        const heading = parts.page.querySelector('h1') ?? parts.scroller;
        (isLow ? parts.handle : heading).focus({ preventScroll: true });
      }
      last = page;
    },
    show: (part: HTMLElement) => {
      if (parts) show(parts, part);
    },
    leave: (page: string) => {
      if (!parts) return;
      // The next page may already have taken the map away.
      const isSame = parts.gap.offsetHeight === stops.high;
      positions.set(page, isSame ? pageTop(parts) : seenTop);
      if (stops.high && height === 'low') leftLow.add(page);
      else leftLow.delete(page);
    },
    /** What the browser is about to open: a page one was on before, or one that was asked for */
    travel: (toBack: boolean) => {
      isBack = toBack;
    },
    /** From low to middle, and between middle and high */
    toggle: () => {
      if (parts && stops.high) moveSheet(parts, height === 'middle' ? 'high' : 'middle');
    },
    raise,
    say: onLine,
    /** So much of the lower end of the map is covered. A high sheet covers it for now: what counts is the map that comes back. */
    covered: () => {
      if (!parts || !stops.high) return 0;
      return (
        parts.scroller.clientHeight - (stops.high - stops[height === 'low' ? 'low' : 'middle'])
      );
    },
    /** Keeps a part of the map above the sheet. Returns what lets go of it. */
    carry: (element: HTMLElement) => {
      rider = element;
      if (parts) follow(parts);
      return () => {
        rider = null;
      };
    },
  };
}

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
