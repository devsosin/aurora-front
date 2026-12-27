import { createContext, use, useLayoutEffect } from 'react';
import { isMotionReduced, isTouch } from './screen';

/** So long after the last movement the panel rests. Not `scrollend`: older Safari has none. */
const REST_MS = 120;
const SMOOTH = '0.3s cubic-bezier(0.22, 1, 0.36, 1)';

/** The parts of the panel, in the order of `AppShell` */
interface Parts {
  scroller: HTMLElement;
  gap: HTMLElement;
  bar: HTMLElement;
  page: HTMLElement;
}

function partsOf(scroller: HTMLElement): Parts {
  const [gap, sheet] = scroller.children;
  const [bar, page] = sheet?.children ?? [];
  if (!(gap instanceof HTMLElement && bar instanceof HTMLElement && page instanceof HTMLElement)) {
    throw new Error('The panel lacks a part');
  }
  return { scroller, gap, bar, page };
}

/**
 * The panel scrolls instead of the window: where its pages were, and which one was last.
 *
 * On a phone it is also a sheet over the map. The same scroller then starts with a gap: at 0 the
 * sheet is at half height, once the gap is scrolled away it is full, and beyond that its page
 * scrolls. The browser does all of the moving, so one touch goes from the sheet to the page and back.
 *
 * A page that was scrolled when the sheet went down keeps its place by `cut`: so much of its top is
 * cut off until the sheet is full again and rests.
 */
export function createPanel(onCover: (isMapCovered: boolean) => void = () => undefined) {
  const positions = new Map<string, number>();
  let parts: Parts | null = null;
  let last: string | null = null;
  let isFull = false;
  let cut = 0;
  /** Height of the gap, 0 where the panel is no sheet, and how far the page was, when last seen */
  let gapHeight = 0;
  let seenTop = 0;
  let isTouched = false;
  let restTimer: ReturnType<typeof setTimeout> | undefined;

  /** How far the page is scrolled */
  const pageTop = ({ scroller, gap }: Parts) =>
    cut + Math.max(0, scroller.scrollTop - gap.offsetHeight);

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

  /** The most that can be cut off at half height without an empty end */
  const maxCut = ({ scroller, gap, bar, page }: Parts) =>
    Math.max(0, page.offsetHeight - (scroller.clientHeight - gap.offsetHeight - bar.offsetHeight));

  /** Scrolls the page, and leaves the sheet at its height. */
  const scrollPage = (panel: Parts, top: number, behavior?: ScrollBehavior) => {
    const gap = panel.gap.offsetHeight;
    seenTop = top;
    if (gap && !isFull) {
      cutPage(panel, Math.min(top, maxCut(panel)), behavior === 'smooth');
      panel.scroller.scrollTo({ top: 0 });
    } else {
      if (cut) cutPage(panel, 0);
      panel.scroller.scrollTo({ top: gap + top, ...(behavior && { behavior }) });
    }
  };

  /** The page stays as it is, but from here on the sheet can go down without scrolling it back. */
  const holdPage = (panel: Parts) => {
    const gap = panel.gap.offsetHeight;
    if (!gap || panel.scroller.scrollTop <= gap) return;
    cutPage(panel, pageTop(panel));
    panel.scroller.scrollTo({ top: gap });
  };

  const moveSheet = (panel: Parts, toFull: boolean) => {
    if (!toFull) holdPage(panel);
    isFull = toFull;
    panel.scroller.scrollTo({
      top: toFull ? panel.gap.offsetHeight : 0,
      behavior: isMotionReduced() ? 'auto' : 'smooth',
    });
  };

  /** Scrolls until this part of the page is at the top. */
  const show = (panel: Parts, part: HTMLElement) => {
    const edge = panel.gap.offsetHeight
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
    const gap = parts.gap.offsetHeight;
    if (gap && cut && parts.scroller.scrollTop >= gap - 1) scrollPage(parts, pageTop(parts));
    onCover(gap > 0 && isFull);
  };
  const restSoon = () => {
    clearTimeout(restTimer);
    restTimer = setTimeout(rest, REST_MS);
  };

  const attach = (scroller: HTMLElement) => {
    const panel = partsOf(scroller);
    const { gap, bar, page } = panel;
    parts = panel;
    gapHeight = gap.offsetHeight;
    const listeners = new AbortController();
    const options = { passive: true, signal: listeners.signal };

    scroller.addEventListener(
      'scroll',
      () => {
        // While the gap changes, the browser scrolls too: that is not the user.
        if (gap.offsetHeight === gapHeight) {
          if (gapHeight) isFull = scroller.scrollTop > gapHeight / 2;
          seenTop = pageTop(panel);
        }
        restSoon();
      },
      options,
    );

    const onTouch = (event: TouchEvent) => {
      isTouched = event.touches.length > 0;
      if (!isTouched) restSoon();
    };
    for (const type of ['touchstart', 'touchend', 'touchcancel'] as const) {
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

    // At half height there is nothing left to scroll back: what is cut off comes with the finger.
    let fingerY = 0;
    page.addEventListener(
      'touchstart',
      (event) => {
        fingerY = event.touches[0]?.clientY ?? 0;
      },
      options,
    );
    page.addEventListener(
      'touchmove',
      (event) => {
        const y = event.touches[0]?.clientY ?? 0;
        const down = y - fingerY;
        fingerY = y;
        const isInDialog = event.target instanceof Element && event.target.closest('dialog');
        if (cut && down > 0 && gap.offsetHeight && scroller.scrollTop <= 0 && !isInDialog) {
          cutPage(panel, Math.max(0, cut - down));
        }
      },
      options,
    );

    page.addEventListener(
      'focusin',
      ({ target }) => {
        if (!(target instanceof HTMLElement) || !gap.offsetHeight) return;
        // The keyboard of a phone covers the sheet at half height: what is found needs the room.
        if (!isFull && isTouch() && target.matches('input[type="search"]')) {
          isFull = true;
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
      if (gap.offsetHeight !== gapHeight) {
        gapHeight = gap.offsetHeight;
        scrollPage(panel, seenTop);
        onCover(gapHeight > 0 && isFull);
      } else if (cut > maxCut(panel) && !isFull) cutPage(panel, maxCut(panel));
    });
    sizes.observe(gap);
    sizes.observe(page);

    return () => {
      parts = null;
      clearTimeout(restTimer);
      listeners.abort();
      sizes.disconnect();
    };
  };

  return {
    /** Returns what detaches it. */
    attach,
    open: (page: string, restores: boolean) => {
      if (parts && last !== null && last !== page) {
        scrollPage(parts, restores ? (positions.get(page) ?? 0) : 0);
        (parts.page.querySelector('h1') ?? parts.scroller).focus({ preventScroll: true });
      }
      last = page;
    },
    show: (part: HTMLElement) => {
      if (parts) show(parts, part);
    },
    leave: (page: string) => {
      if (!parts) return;
      // The next page may already have taken the map away.
      const isSame = parts.gap.offsetHeight === gapHeight;
      positions.set(page, isSame ? pageTop(parts) : seenTop);
    },
    /** Between half height and full */
    toggle: () => {
      if (parts?.gap.offsetHeight) moveSheet(parts, !isFull);
    },
  };
}

export const PanelContext = createContext(createPanel());

/**
 * A new page starts at the top with the focus on its heading. With `restores`, a page one comes back
 * to is where it was.
 */
export function usePanelPage(page: string, restores = false) {
  const panel = use(PanelContext);
  useLayoutEffect(() => {
    panel.open(page, restores);
    return () => {
      panel.leave(page);
    };
  }, [panel, page, restores]);
}
